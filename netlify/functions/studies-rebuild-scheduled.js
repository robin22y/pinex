/**
 * studies-rebuild-scheduled — every 5 minutes (netlify.toml), start ONE
 * site build for everything published since the last one.
 *
 * Builds when the queue (site_content 'system.rebuild_pending', written by
 * admin-publish-study) has had no new change for 5 minutes, or its oldest
 * change has waited 30 minutes. Nothing queued → does nothing.
 * See netlify/lib/site-rebuild.cjs.
 *
 * Env: SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_SERVICE_KEY,
 *      NETLIFY_BUILD_HOOK_URL
 */

const { isDue, readPending, startBuild } = require('../lib/site-rebuild.cjs')

exports.handler = async () => {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
  const serviceKey = process.env.SUPABASE_SERVICE_KEY || ''
  if (!supabaseUrl || !serviceKey) {
    console.error('[rebuild] SUPABASE_URL / SUPABASE_SERVICE_KEY missing')
    return { statusCode: 501 }
  }
  const svc = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' }
  const db = (path, init = {}) => fetch(`${supabaseUrl}/rest/v1/${path}`, { ...init, headers: { ...svc, ...(init.headers || {}) } })

  const pending = await readPending(db)
  if (!pending) return { statusCode: 200, body: 'nothing queued' }
  if (!isDue(pending)) return { statusCode: 200, body: `waiting until ${pending.auto_at}` }

  const b = await startBuild(db, { title: `Studies: ${pending.count} queued change(s)`, action: 'scheduled' })
  if (!b.queued) console.error('[rebuild]', b.reason)
  if (b.warnings.length) console.warn('[rebuild]', b.warnings.join('; '))
  return { statusCode: 200, body: b.queued ? `build started for ${pending.count} change(s)` : b.reason }
}
