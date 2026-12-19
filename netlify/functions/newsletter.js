/**
 * newsletter — weekly email sign-up and unsubscribe
 * (table: scripts/sql/newsletter_v1.sql).
 *
 * POST JSON  { email, src, website }        sign up (website = honeypot)
 * POST form  email=…&src=…&website=…        same, for browsers without JS:
 *                                           answers with a small HTML page
 * POST JSON  { unsubscribe: <token uuid> }   unsubscribe (Unsubscribe page)
 *
 * • The answer to a sign-up never says whether the address was already on
 *   the list (no address probing).
 * • Signing up again after unsubscribing clears unsubscribed_at; the token
 *   stays the same.
 * • Stores the email, the page path and the time. No IP address, no name.
 *
 * Env: SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_SERVICE_KEY
 */

const EMAIL = /^[^\s@<>()[\],;:"]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body),
})

const page = (statusCode, title, text) => ({
  statusCode,
  headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  body: `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><body style="font:17px/1.6 system-ui,sans-serif;max-width:560px;margin:64px auto;padding:0 20px"><h1 style="font-weight:600">${title}</h1><p>${text}</p><p><a href="/">Back to the homepage</a></p>`,
})

function cleanSrc(p) {
  if (typeof p !== 'string' || !p.startsWith('/') || p.startsWith('//')) return null
  return p.split(/[?#]/)[0].slice(0, 200)
}

function parse(event) {
  const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body || ''
  const type = String(event.headers?.['content-type'] || event.headers?.['Content-Type'] || '')
  if (type.includes('application/x-www-form-urlencoded')) {
    return { form: true, data: Object.fromEntries(new URLSearchParams(raw)) }
  }
  try {
    return { form: false, data: JSON.parse(raw || '{}') }
  } catch {
    return { form: false, data: null }
  }
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'POST only' })
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_KEY
  if (!supabaseUrl || !serviceKey) return json(500, { error: 'not configured' })
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' }

  const { form, data } = parse(event)
  if (!data || typeof data !== 'object') return json(400, { error: 'bad request' })

  // ── Unsubscribe ──────────────────────────────────────────────────────
  if (data.unsubscribe !== undefined) {
    const token = String(data.unsubscribe || '')
    if (!UUID.test(token)) return json(400, { error: 'invalid' })
    const r = await fetch(
      `${supabaseUrl}/rest/v1/newsletter_subscribers?unsubscribe_token=eq.${token}&unsubscribed_at=is.null`,
      { method: 'PATCH', headers: { ...headers, Prefer: 'return=representation' }, body: JSON.stringify({ unsubscribed_at: new Date().toISOString() }) },
    ).catch(() => null)
    if (!r || !r.ok) return json(502, { error: 'failed' })
    const rows = await r.json().catch(() => [])
    if (rows.length) return json(200, { ok: true })
    // Already unsubscribed counts as done; an unknown token does not.
    const chk = await fetch(`${supabaseUrl}/rest/v1/newsletter_subscribers?unsubscribe_token=eq.${token}&select=id`, { headers }).catch(() => null)
    const found = chk && chk.ok ? await chk.json().catch(() => []) : []
    return found.length ? json(200, { ok: true }) : json(404, { error: 'invalid' })
  }

  // ── Sign up ──────────────────────────────────────────────────────────
  const email = String(data.email || '').trim().toLowerCase()
  const done = () => (form
    ? page(200, 'You’re signed up', 'Thanks. The weekly email will come to this address. Every email has a one-click unsubscribe link.')
    : json(200, { ok: true }))
  if (data.website) return done() // honeypot: look the same, store nothing
  if (!EMAIL.test(email) || email.length > 254) {
    return form ? page(400, 'Check your email address', 'That doesn’t look like an email address. Go back and try again.') : json(400, { error: 'email' })
  }

  const r = await fetch(`${supabaseUrl}/rest/v1/newsletter_subscribers?on_conflict=email`, {
    method: 'POST',
    headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ email, source: cleanSrc(data.src), consented_at: new Date().toISOString(), unsubscribed_at: null }),
  }).catch(() => null)
  if (!r || !r.ok) {
    console.error('[newsletter] insert failed', r && r.status, r && (await r.text().catch(() => '')))
    return form ? page(502, 'Something went wrong', 'We couldn’t save that just now. Please try again in a minute.') : json(502, { error: 'failed' })
  }
  return done()
}
