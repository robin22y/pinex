/**
 * track-visit — record one page view in public.page_visits
 * (scripts/sql/page_visits.sql). Read in the admin panel → Visits.
 *
 * POST (navigator.sendBeacon or fetch keepalive), JSON body:
 *   { p: path, r: referrer, v: visitor id, s: session id, t?: access token, a: 'static' | 'app' }
 *
 * • Bots, crawlers and headless browsers are dropped (204, nothing stored).
 * • The user is taken only from a VERIFIED Supabase session (t is checked
 *   against auth/v1/user); never from anything else in the body.
 * • No IP address is stored. Country comes from Netlify's geo header,
 *   device / browser from the user agent.
 * • Do Not Track / Global Privacy Control: the visit is counted without
 *   visitor or session id.
 * Always answers 204 quickly: a failed write must never affect the page.
 *
 * Events: a body with e (one of EVENTS) and optional x (short detail, e.g.
 * 'google' or 'step2') goes to public.site_events instead
 * (scripts/sql/site_events_v1.sql), with the same visitor / session / user
 * rules. The funnel and return-visit views read both tables.
 *
 * Env: SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_SERVICE_KEY
 */

const NO_CONTENT = { statusCode: 204, headers: { 'Cache-Control': 'no-store' }, body: '' }
const BOT = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|quora link|whatsapp|telegram|discord|lighthouse|pagespeed|headless|phantom|puppeteer|playwright|selenium|python|curl|wget|httpclient|axios|node-fetch|go-http|java\/|monitor|uptime|pingdom|preview/i
const ID = /^[A-Za-z0-9_-]{8,64}$/
// The only event names stored (a typo or a made-up name is dropped).
const EVENTS = new Set([
  'cta_click', // homepage / page buttons; x = which button
  'signup_click', // a "create a free account" link; x = where
  'register_view', // the Register page opened
  'register_submit', // x = google | link | password
  'signup_complete', // a new account's first sign-in
  'welcome_step', // x = step2 | step3 | done | skip
  'follow', // x = study slug
  'save', // x = study slug
  'newsletter_signup', // x = page path
  'continue_click', // "Continue reading" / "Pick up where you left off"
  'glossary_open', // x = term
  'source_open', // a source pop-up
])
const DETAIL = /^[A-Za-z0-9 _./-]{1,80}$/

// Warm-instance cache: access token → user id, for 5 minutes.
const tokenCache = new Map()
const TOKEN_TTL = 5 * 60 * 1000

function device(ua) {
  if (/ipad|tablet|kindle|silk|(android(?!.*mobile))/i.test(ua)) return 'tablet'
  if (/mobi|iphone|ipod|android/i.test(ua)) return 'mobile'
  return 'desktop'
}

function browser(ua) {
  if (/edg\//i.test(ua)) return 'Edge'
  if (/opr\/|opera/i.test(ua)) return 'Opera'
  if (/samsungbrowser/i.test(ua)) return 'Samsung'
  if (/firefox|fxios/i.test(ua)) return 'Firefox'
  if (/chrome|crios/i.test(ua)) return 'Chrome'
  if (/safari/i.test(ua)) return 'Safari'
  return 'Other'
}

function country(headers) {
  const direct = headers['x-country'] || headers['X-Country']
  if (direct && /^[A-Z]{2}$/i.test(direct)) return direct.toUpperCase()
  const geo = headers['x-nf-geo'] || headers['X-Nf-Geo']
  if (geo) {
    try {
      const j = JSON.parse(Buffer.from(geo, 'base64').toString('utf8'))
      const c = j?.country?.code
      if (c && /^[A-Z]{2}$/i.test(c)) return c.toUpperCase()
    } catch {
      /* ignore */
    }
  }
  return null
}

function cleanPath(p) {
  if (typeof p !== 'string' || !p.startsWith('/')) return null
  // Keep the path and only the ?sector / ?q parameters; drop anything else
  // (tokens, emails or ids in other params never reach the table).
  let u
  try {
    u = new URL(p, 'https://x.invalid')
  } catch {
    return null
  }
  const keep = new URLSearchParams()
  for (const k of ['sector', 'q', 'tab']) if (u.searchParams.get(k)) keep.set(k, u.searchParams.get(k).slice(0, 60))
  const qs = keep.toString()
  return (u.pathname.slice(0, 200) + (qs ? `?${qs}` : '')) || '/'
}

function refHost(r, ownHost) {
  if (typeof r !== 'string' || !r) return null
  try {
    const h = new URL(r).hostname.replace(/^www\./, '')
    return h && h !== ownHost ? h.slice(0, 100) : null
  } catch {
    return null
  }
}

async function userFromToken(supabaseUrl, serviceKey, token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 4096) return null
  const hit = tokenCache.get(token)
  if (hit && hit.until > Date.now()) return hit.id
  try {
    const r = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: serviceKey, Authorization: `Bearer ${token}` } })
    const id = r.ok ? (await r.json())?.id || null : null
    if (tokenCache.size > 500) tokenCache.clear()
    tokenCache.set(token, { id, until: Date.now() + TOKEN_TTL })
    return id
  } catch {
    return null
  }
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: '' }
  const h = event.headers || {}
  const ua = h['user-agent'] || h['User-Agent'] || ''
  if (!ua || BOT.test(ua)) return NO_CONTENT

  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
  const serviceKey = process.env.SUPABASE_SERVICE_KEY || ''
  if (!supabaseUrl || !serviceKey) return NO_CONTENT

  let b
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body || ''
    if (raw.length > 8192) return NO_CONTENT
    b = JSON.parse(raw || '{}')
  } catch {
    return NO_CONTENT
  }
  const path = cleanPath(b.p)
  if (!path || path.startsWith('/admin')) return NO_CONTENT

  const noTrack = h.dnt === '1' || h.DNT === '1' || h['sec-gpc'] === '1' || h['Sec-GPC'] === '1'
  const ownHost = String(h.host || h.Host || '').replace(/^www\./, '').split(':')[0]
  const userId = await userFromToken(supabaseUrl, serviceKey, b.t)

  const row = {
    path,
    referrer_host: refHost(b.r, ownHost),
    user_id: userId,
    visitor_id: !noTrack && ID.test(String(b.v || '')) ? b.v : null,
    session_id: !noTrack && ID.test(String(b.s || '')) ? b.s : null,
    country: country(h),
    device: device(ua),
    browser: browser(ua),
    surface: b.a === 'app' ? 'app' : 'static',
  }
  const ev = typeof b.e === 'string' && EVENTS.has(b.e) ? b.e : null
  if (b.e !== undefined && !ev) return NO_CONTENT
  const target = ev ? 'site_events' : 'page_visits'
  const body = ev
    ? { event: ev, detail: DETAIL.test(String(b.x || '')) ? String(b.x) : null, path, user_id: row.user_id, visitor_id: row.visitor_id, session_id: row.session_id, device: row.device, surface: row.surface }
    : row
  try {
    await fetch(`${supabaseUrl}/rest/v1/${target}`, {
      method: 'POST',
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(body),
    })
  } catch {
    /* never fail the page */
  }
  return NO_CONTENT
}
