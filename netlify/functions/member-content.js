/**
 * member-content — content kept off the public pages.
 *
 *   GET  ?what=screener                    → the screener rows (JSON)
 *   GET  ?what=study&lang=en&slug=<slug>   → the full text of a study page
 *                                            (HTML fragment)
 *   POST ?what=refresh  { refresh_token }  → a renewed Supabase session
 *
 * The screener needs `Authorization: Bearer <Supabase access token>`
 * (netlify/lib/require-member.cjs); the static pages send it with
 * scripts/static/member-session.js. Study text needs no token: guests get
 * one study in full, metered in the browser (FREE_STUDY_LIMIT in
 * scripts/prerender_studies.mjs), so the page script fetches it for them
 * too. It is still never a public page (noindex, not in the sitemap).
 *
 * Files are bundled with the function, never published as pages
 * (netlify.toml included_files):
 *   private_build/studies/<lang>/<slug>.html  written by scripts/prerender_studies.mjs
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

  if (what === 'study') {
    const lang = String(q.lang || 'en')
    const slug = String(q.slug || '')
    if (!/^[a-z]{2}$/.test(lang) || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,150}$/.test(slug)) return json(400, { ok: false, error: 'Bad study.' })
    const body = readBundled(`private_build/studies/${lang}/${slug}.html`)
    if (body == null) return json(404, { ok: false, error: 'Study not found.' })
    return { statusCode: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex', ...PRIVATE }, body }
  }

  const who = await requireMember(event)
  if (!who.ok) return json(who.statusCode, { ok: false, error: who.error })

  if (what === 'screener') {
    const body = readBundled('netlify/data/screener.json')
    if (body == null) return json(404, { ok: false, error: 'Screener data not found.' })
    return { statusCode: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', ...PRIVATE }, body }
  }

  return json(400, { ok: false, error: 'Unknown request.' })
}
