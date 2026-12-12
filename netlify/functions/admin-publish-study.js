/**
 * admin-publish-study — publish / unpublish / archive a Company Study, and
 * queue or start a rebuild of the static site.
 *
 * POST { study_company_id, action: 'publish' | 'unpublish' | 'archive' | 'queue' | 'rebuild' }
 *   Authorization: Bearer <the admin's Supabase access token>
 *   (study_company_id is optional for 'queue' and 'rebuild')
 *
 * 1. Verifies the caller's Supabase JWT (auth/v1/user), then checks
 *    profiles.role in ('admin','superadmin') with the service key.
 * 2. Applies the status change with the service key
 *    (publish → 'published', unpublish → 'reviewed', archive → 'archived').
 * 3. Rebuild (netlify/lib/site-rebuild.cjs):
 *    publish / unpublish / archive / queue → the change joins the rebuild
 *      queue; no build starts. studies-rebuild-scheduled starts ONE build
 *      about 5 minutes after the last queued change, so any number of
 *      publishes costs one Netlify deploy. Response: { queued: false, pending }.
 *    rebuild → starts a build now (unless one started in the last minute)
 *      and clears the queue. Response: { queued: true }.
 *
 * The hook URL never leaves the server. Errors are plain words.
 *
 * Env: SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_SERVICE_KEY,
 *      NETLIFY_BUILD_HOOK_URL
 */

const { BUILD_KEY, queueRebuild, readKey, readPending, startBuild } = require('../lib/site-rebuild.cjs')

const HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
const ACTIONS = { publish: 'published', unpublish: 'reviewed', archive: 'archived', queue: null, rebuild: null }
// Guards "Rebuild now" against double clicks only.
const DEBOUNCE_MS = 60 * 1000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const reply = (statusCode, body) => ({ statusCode, headers: HEADERS, body: JSON.stringify(body) })
const fail = (statusCode, error) => reply(statusCode, { ok: false, error })

function dbError(prefix, status, text) {
  let msg = text
  try {
    const j = JSON.parse(text)
    msg = j.message || j.error || j.msg || text
  } catch {
    /* plain text */
  }
  if (status === 401 || status === 403) return `${prefix}: the server's database key was rejected. Check SUPABASE_SERVICE_KEY on Netlify.`
  if (/last_built_at/.test(msg)) return `${prefix}: column last_built_at is missing — run scripts/sql/studies_v6_publish.sql.`
  return `${prefix}: ${msg || `HTTP ${status}`}`
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return fail(405, 'Use POST.')

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
  const serviceKey = process.env.SUPABASE_SERVICE_KEY || ''
  if (!supabaseUrl || !serviceKey) return fail(501, 'The server is missing SUPABASE_URL or SUPABASE_SERVICE_KEY. Set them in Netlify → Site configuration → Environment variables.')

  // ── body ──
  let body
  try {
    body = JSON.parse(event.body || '{}')
  } catch {
    return fail(400, 'The request was not valid JSON.')
  }
  const action = String(body.action || '')
  const studyId = body.study_company_id ? String(body.study_company_id) : null
  if (!(action in ACTIONS)) return fail(400, 'Unknown action. Use publish, unpublish, archive, queue or rebuild.')
  if (!['rebuild', 'queue'].includes(action) && !studyId) return fail(400, 'study_company_id is required.')
  if (studyId && !UUID.test(studyId)) return fail(400, 'study_company_id is not a valid id.')

  // ── who is calling? ──
  const auth = event.headers?.authorization || event.headers?.Authorization || ''
  const jwt = /^Bearer\s+(.+)$/i.exec(auth)?.[1]
  if (!jwt) return fail(401, 'You are not signed in. Sign in again and retry.')

  const svc = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' }
  const db = (path, init = {}) => fetch(`${supabaseUrl}/rest/v1/${path}`, { ...init, headers: { ...svc, ...(init.headers || {}) } })

  let userId
  try {
    const r = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: serviceKey, Authorization: `Bearer ${jwt}` } })
    if (!r.ok) return fail(401, 'Your session has expired or is invalid. Sign in again and retry.')
    userId = (await r.json())?.id
  } catch {
    return fail(502, "Couldn't reach Supabase to check your sign-in. Try again in a minute.")
  }
  if (!userId) return fail(401, 'Your session could not be verified. Sign in again.')

  try {
    const r = await db(`profiles?id=eq.${userId}&select=role`)
    if (!r.ok) return fail(502, dbError('Checking your role', r.status, await r.text()))
    const role = (await r.json())[0]?.role
    if (!['admin', 'superadmin'].includes(role)) return fail(403, `Your account's role is "${role || 'none'}". Publishing needs admin or superadmin.`)
  } catch {
    return fail(502, "Couldn't reach Supabase to check your role. Try again in a minute.")
  }

  // ── status change ──
  let study = null
  const warnings = []
  try {
    if (studyId) {
      const r = await db(`study_companies?id=eq.${studyId}&select=id,slug,name,status`)
      if (!r.ok) return fail(502, dbError('Reading the study', r.status, await r.text()))
      study = (await r.json())[0]
      if (!study) return fail(404, 'That study no longer exists.')
    }
    const target = ACTIONS[action]
    if (target && study.status !== target) {
      const r = await db(`study_companies?id=eq.${studyId}&select=id,slug,name,status,published_at,updated_at,version`, {
        method: 'PATCH',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ status: target }),
      })
      if (!r.ok) return fail(502, dbError('Changing the status', r.status, await r.text()))
      study = (await r.json())[0] || study
    }
  } catch {
    return fail(502, "Couldn't reach Supabase to change the status. Nothing was changed.")
  }

  // ── rebuild: queue it, or start it now ──
  const now = new Date()
  let queued = false
  let reason = null
  let pending = null
  const lastBuild = await readKey(db, BUILD_KEY)

  if (action === 'rebuild') {
    const ago = lastBuild?.at ? now - new Date(lastBuild.at) : Infinity
    if (ago < DEBOUNCE_MS) {
      reason = `A rebuild was started ${Math.round(ago / 1000)} seconds ago; it includes everything saved before it. Not started again.`
    } else {
      const b = await startBuild(db, { title: `Studies: rebuild${study?.slug ? ` ${study.slug}` : ''}`, by: userId, action, slug: study?.slug || null, studyId })
      queued = b.queued
      reason = b.reason
      warnings.push(...b.warnings)
    }
    if (!queued) pending = await readPending(db)
  } else {
    const q = await queueRebuild(db, { action, slug: study?.slug || null, study_company_id: studyId, by: userId })
    pending = q.pending
    if (q.error) warnings.push(q.error)
    if (!process.env.NETLIFY_BUILD_HOOK_URL) warnings.push('NETLIFY_BUILD_HOOK_URL is not set on Netlify, so queued changes will not be built.')
  }

  return reply(200, {
    ok: true,
    action,
    study: study ? { id: study.id, slug: study.slug, name: study.name, status: study.status, published_at: study.published_at, updated_at: study.updated_at, version: study.version } : null,
    queued,
    pending,
    reason,
    built_at: queued ? now.toISOString() : lastBuild?.at || null,
    page_url: study?.slug ? `/company/${study.slug}` : null,
    warnings,
  })
}
