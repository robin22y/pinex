/**
 * member-content — content only registered, signed-in users get.
 *
 *   GET  ?what=screener                    → the screener rows (JSON)
 *   POST ?what=refresh  { refresh_token }  → a renewed Supabase session
 *
 * GETs need `Authorization: Bearer <Supabase access token>`
 * (netlify/lib/require-member.cjs). The static pages send it with
 * scripts/static/member-session.js.
 *
 * Company studies are open to everyone now: the static study pages carry
 * the whole study, so there is no study route here any more.
 *
 * Files are bundled with the function, never published as pages
 * (netlify.toml included_files):
 *   netlify/data/screener.json                written by the daily workflow
 */
const fs = require('node:fs')
const path = require('node:path')
const { requireMember, refreshSession } = require('../lib/require-member.cjs')

const PRIVATE = { 'Cache-Control': 'private, no-store', Vary: 'Authorization' }
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json; charset=utf-8', ...PRIVATE }, body: JSON.stringify(body) })

/** Find a bundled file: Netlify puts included_files under the function's root. */
function readBundled(rel) {
  const roots = [process.env.LAMBDA_TASK_ROOT, process.cwd(), __dirname, path.resolve(__dirname, '..'), path.resolve(__dirname, '../..')]
  for (const root of roots) {
    if (!root) continue
    const p = path.join(root, rel)
    try {
      return fs.readFileSync(p, 'utf8')
    } catch {
      /* try the next root */
    }
  }
  return null
}

exports.handler = async (event) => {
  const q = event.queryStringParameters || {}
  const what = String(q.what || '')

  if (what === 'refresh') {
    if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'POST only.' })
    let token = ''
    try {
      token = String(JSON.parse(event.body || '{}').refresh_token || '')
    } catch {
      /* bad body */
    }
    if (!token || token.length > 512) return json(400, { ok: false, error: 'refresh_token missing.' })
    const r = await refreshSession(token)
    return r.ok ? json(200, r.session) : json(r.statusCode, { ok: false, error: r.error })
  }

  if (event.httpMethod !== 'GET') return json(405, { ok: false, error: 'GET only.' })
  const who = await requireMember(event)
  if (!who.ok) return json(who.statusCode, { ok: false, error: who.error })

  if (what === 'screener') {
    const body = readBundled('netlify/data/screener.json')
    if (body == null) return json(404, { ok: false, error: 'Screener data not found.' })
    return { statusCode: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', ...PRIVATE }, body }
  }

  return json(400, { ok: false, error: 'Unknown request.' })
}
