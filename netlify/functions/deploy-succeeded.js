/**
 * deploy-succeeded — Netlify runs this after every successful deploy
 * (event-triggered function: the file name is the event name; Netlify
 * signs the event, so it is not callable from outside).
 *
 * On a production deploy it sends the new and changed URLs to IndexNow
 * (Bing and the other IndexNow engines), now that they are live. The list
 * is private_build/indexnow.json, written by scripts/prerender_studies.mjs
 * through scripts/indexnow.mjs and bundled with this function
 * (netlify.toml included_files).
 *
 * Never throws: a failed submission only means Bing finds the change on
 * its next crawl of the sitemap.
 */
const fs = require('node:fs')
const path = require('node:path')

const ENDPOINT = 'https://api.indexnow.org/indexnow'

function readBundled(rel) {
  const roots = [process.env.LAMBDA_TASK_ROOT, process.cwd(), __dirname, path.resolve(__dirname, '..'), path.resolve(__dirname, '../..')]
  for (const root of roots) {
    if (!root) continue
    const p = path.join(root, rel)
    if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8')
  }
  return null
}

exports.handler = async (event) => {
  let payload = {}
  try {
    payload = JSON.parse(event.body || '{}').payload || {}
  } catch {
    /* not a deploy event */
  }
  if (payload.context !== 'production') {
    console.log(`[indexnow] ${payload.context || 'unknown'} deploy — nothing sent`)
    return { statusCode: 200, body: 'skipped' }
  }
  const raw = readBundled('private_build/indexnow.json')
  if (!raw) {
    console.log('[indexnow] no private_build/indexnow.json in this deploy — nothing sent')
    return { statusCode: 200, body: 'no manifest' }
  }
  let m
  try {
    m = JSON.parse(raw)
  } catch (e) {
    console.log(`[indexnow] unreadable manifest: ${e.message}`)
    return { statusCode: 200, body: 'bad manifest' }
  }
  if (!m.urls?.length) {
    console.log('[indexnow] no new or changed URLs')
    return { statusCode: 200, body: 'none' }
  }
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: m.host, key: m.key, keyLocation: m.keyLocation, urlList: m.urls }),
      signal: AbortSignal.timeout(15000),
    })
    // 200 ok, 202 accepted (key check pending); 403 key not found on the
    // host; 422 URLs not on the host; 429 too many requests.
    console.log(`[indexnow] sent ${m.urls.length} URL(s) for ${m.host}: HTTP ${res.status}`)
  } catch (e) {
    console.log(`[indexnow] request failed: ${e.message}`)
  }
  return { statusCode: 200, body: 'done' }
}
