/**
 * my-studies — sync a signed-in reader's followed / saved studies
 * (table: scripts/sql/my_studies_v1.sql).
 *
 * POST JSON { items: [{ slug, name, follow_at, save_at, changed_at }] }
 *   with Authorization: Bearer <Supabase access token>.
 *   Times are ISO strings or epoch ms; follow_at / save_at null = off.
 *   Each item is written only when it is newer (changed_at) than the
 *   stored row, so the latest change on any device wins.
 * Answers { items: [...] }: every row the reader has, after the merge, so
 * the browser can take the account's list as its own.
 *
 * Env: SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_SERVICE_KEY
 */
const { requireMember } = require('../lib/require-member.cjs')

const SLUG = /^[a-z0-9-]{1,120}$/
const MAX = 300

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body),
})

/** ISO string from an ISO string or epoch ms; null when empty or invalid. Future times are clamped to now. */
function when(v) {
  if (v === null || v === undefined || v === '' || v === 0) return null
  const d = new Date(typeof v === 'number' ? v : String(v))
  if (Number.isNaN(d.getTime())) return null
  return new Date(Math.min(d.getTime(), Date.now())).toISOString()
}

function clean(items) {
  const out = new Map()
  for (const it of Array.isArray(items) ? items.slice(0, MAX) : []) {
    const slug = typeof it?.slug === 'string' ? it.slug.trim().toLowerCase() : ''
    if (!SLUG.test(slug)) continue
    const changed = when(it.changed_at)
    if (!changed) continue
    const row = {
      slug,
      name: typeof it.name === 'string' ? it.name.trim().slice(0, 200) || null : null,
      follow_at: when(it.follow_at),
      save_at: when(it.save_at),
      changed_at: changed,
    }
    const prev = out.get(slug)
    if (!prev || prev.changed_at < row.changed_at) out.set(slug, row)
  }
  return [...out.values()]
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only' })
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
  const key = process.env.SUPABASE_SERVICE_KEY
  if (!url || !key) return json(500, { error: 'not configured' })

  const who = await requireMember(event)
  if (!who.ok) return json(who.statusCode, { error: who.error })

  let data
  try {
    data = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body || '{}')
  } catch {
    return json(400, { error: 'bad request' })
  }
  const incoming = clean(data?.items)
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
  const base = `${url}/rest/v1/reader_studies`
  const uid = encodeURIComponent(who.userId)
  const sel = `${base}?user_id=eq.${uid}&select=slug,name,follow_at,save_at,changed_at&order=changed_at.desc`

  try {
    const r0 = await fetch(sel, { headers })
    if (!r0.ok) return json(502, { error: 'could not read the list' })
    const stored = new Map((await r0.json()).map((x) => [x.slug, x]))
    const newer = incoming.filter((x) => {
      const s = stored.get(x.slug)
      return !s || new Date(s.changed_at).getTime() < new Date(x.changed_at).getTime()
    })
    if (newer.length) {
      const r1 = await fetch(`${base}?on_conflict=user_id,slug`, {
        method: 'POST',
        headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(newer.map((x) => ({ ...x, user_id: who.userId }))),
      })
      if (!r1.ok) return json(502, { error: 'could not save the list' })
    }
    const r2 = newer.length ? await fetch(sel, { headers }) : null
    const rows = r2 ? (r2.ok ? await r2.json() : null) : [...stored.values()]
    if (!rows) return json(502, { error: 'could not read the list' })
    return json(200, { items: rows })
  } catch {
    return json(502, { error: 'database unreachable' })
  }
}
