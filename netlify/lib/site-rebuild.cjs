/**
 * site-rebuild.cjs — one Netlify build for any number of publishes.
 *
 * Publishing a study, its translations or the homepage does NOT start a
 * build. It records the change in site_content 'system.rebuild_pending'.
 * The scheduled function studies-rebuild-scheduled (every 5 minutes) starts
 * ONE build once nothing new was queued for QUIET_MS, or once the oldest
 * change has waited MAX_WAIT_MS. "Rebuild now" in the admin starts it at once.
 * Starting a build clears the queue: the build reads the database when it
 * runs, so it includes every change queued before it.
 *
 * db: (path, init) => fetch to Supabase REST with the service key.
 */

const BUILD_KEY = 'system.last_build_hook'
const PENDING_KEY = 'system.rebuild_pending'
const QUIET_MS = 5 * 60 * 1000
const MAX_WAIT_MS = 30 * 60 * 1000
const MAX_CHANGES = 100

async function readKey(db, key) {
  try {
    const r = await db(`site_content?key=eq.${encodeURIComponent(key)}&select=value`)
    if (r.ok) return (await r.json())[0]?.value || null
  } catch {
    /* treated as empty */
  }
  return null
}

const writeKey = (db, key, value) =>
  db('site_content?on_conflict=key', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ key, value, status: 'published' }),
  })

/** When the scheduled function will build a queue (ISO), or null. */
function autoBuildAt(pending) {
  if (!pending?.last_change_at) return null
  const quiet = Date.parse(pending.last_change_at) + QUIET_MS
  const cap = Date.parse(pending.since || pending.last_change_at) + MAX_WAIT_MS
  return new Date(Math.min(quiet, cap)).toISOString()
}

/** Add a change to the queue → { pending, error }. change: { action, slug, study_company_id, by } */
async function queueRebuild(db, change) {
  const now = new Date().toISOString()
  const prev = (await readKey(db, PENDING_KEY)) || null
  const changes = [...(prev?.changes || []), { ...change, at: now }].slice(-MAX_CHANGES)
  const pending = { since: prev?.since || now, last_change_at: now, count: (prev?.count || 0) + 1, changes }
  const w = await writeKey(db, PENDING_KEY, pending)
  return { pending: { ...pending, auto_at: autoBuildAt(pending) }, error: w.ok ? null : `Queueing the rebuild: HTTP ${w.status} ${(await w.text()).slice(0, 200)}` }
}

/** The queue (with auto_at), or null when nothing waits. */
async function readPending(db) {
  const p = await readKey(db, PENDING_KEY)
  return p?.count ? { ...p, auto_at: autoBuildAt(p) } : null
}

/** Is a queued rebuild due now? */
function isDue(pending, now = Date.now()) {
  const at = autoBuildAt(pending)
  return Boolean(at && Date.parse(at) <= now)
}

/**
 * Fire the build hook once and clear the queue.
 * → { queued, reason, warnings, at }
 */
async function startBuild(db, { title, by = null, action = 'rebuild', slug = null, studyId = null }) {
  const hook = process.env.NETLIFY_BUILD_HOOK_URL || ''
  const warnings = []
  if (!hook) return { queued: false, reason: 'NETLIFY_BUILD_HOOK_URL is not set on Netlify, so the live site was not rebuilt.', warnings }
  const pending = await readKey(db, PENDING_KEY)
  const now = new Date()
  try {
    const r = await fetch(`${hook}${hook.includes('?') ? '&' : '?'}trigger_title=${encodeURIComponent(title)}`, {
      method: 'POST',
      body: '{}',
      headers: { 'Content-Type': 'application/json' },
    })
    if (!r.ok) return { queued: false, reason: `Netlify refused the rebuild request (HTTP ${r.status}). Check NETLIFY_BUILD_HOOK_URL.`, warnings }
  } catch {
    return { queued: false, reason: "Netlify couldn't be reached to start the rebuild. Try again in a minute.", warnings }
  }
  const at = now.toISOString()
  const w = await writeKey(db, BUILD_KEY, { at, by, action, study_company_id: studyId, slug, changes: pending?.count || 0 })
  if (!w.ok) warnings.push(`Recording the build time: HTTP ${w.status}`)
  // Clear the queue (only the changes this build covers: anything queued after
  // we read it stays, and the next scheduled run builds it).
  const latest = await readKey(db, PENDING_KEY)
  if (latest && pending && latest.last_change_at === pending.last_change_at) {
    const d = await db(`site_content?key=eq.${encodeURIComponent(PENDING_KEY)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
    if (!d.ok) warnings.push(`Clearing the rebuild queue: HTTP ${d.status}`)
  }
  // last_built_at for every study this build covers.
  const ids = [...new Set([studyId, ...(pending?.changes || []).map((c) => c.study_company_id)].filter(Boolean))]
  if (ids.length) {
    const u = await db(`study_companies?id=in.(${ids.join(',')})`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ last_built_at: at }),
    })
    if (!u.ok) warnings.push(`Recording last_built_at: HTTP ${u.status}`)
  }
  return { queued: true, reason: null, warnings, at }
}

module.exports = { BUILD_KEY, PENDING_KEY, QUIET_MS, MAX_WAIT_MS, queueRebuild, readPending, readKey, isDue, startBuild, autoBuildAt }
