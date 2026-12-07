/**
 * require-admin — the caller check for admin Netlify functions.
 *
 *   const { requireAdmin } = require('../lib/require-admin.cjs')
 *   const who = await requireAdmin(event)
 *   if (!who.ok) return { statusCode: who.statusCode, headers, body: JSON.stringify({ ok: false, error: who.error }) }
 *
 * 1. Reads `Authorization: Bearer <Supabase access token>`.
 * 2. Verifies it with Supabase (auth/v1/user) — the token is never trusted
 *    on its own.
 * 3. Allows profiles.role 'admin' or 'superadmin' (read with the service
 *    key), or the ADMIN_EMAIL env var if set. Same rule as
 *    admin-publish-study.js.
 *
 * The browser side sends the header with adminFetch / adminHeaders
 * (src/lib/adminFetch.js).
 *
 * Env: SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_SERVICE_KEY, ADMIN_EMAIL (optional)
 */

const deny = (statusCode, error) => ({ ok: false, statusCode, error })

async function requireAdmin(event) {
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
  const serviceKey = process.env.SUPABASE_SERVICE_KEY || ''
  if (!supabaseUrl || !serviceKey) return deny(501, 'The server is missing SUPABASE_URL or SUPABASE_SERVICE_KEY.')

  const h = event?.headers || {}
  const auth = h.authorization || h.Authorization || ''
  const jwt = /^Bearer\s+(.+)$/i.exec(auth)?.[1]?.trim()
  if (!jwt) return deny(401, 'You are not signed in. Sign in again and retry.')

  let user
  try {
    const r = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: serviceKey, Authorization: `Bearer ${jwt}` } })
    if (!r.ok) return deny(401, 'Your session has expired or is invalid. Sign in again and retry.')
    user = await r.json()
  } catch {
    return deny(502, "Couldn't reach Supabase to check your sign-in. Try again in a minute.")
  }
  if (!user?.id) return deny(401, 'Your session could not be verified. Sign in again.')

  const adminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase()
  if (adminEmail && String(user.email || '').toLowerCase() === adminEmail) return { ok: true, userId: user.id, email: user.email }

  try {
    const r = await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=role`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    })
    if (!r.ok) return deny(502, `Checking your role failed (HTTP ${r.status}).`)
    const role = (await r.json())[0]?.role
    if (!['admin', 'superadmin'].includes(role)) return deny(403, 'This needs an admin account.')
  } catch {
    return deny(502, "Couldn't reach Supabase to check your role. Try again in a minute.")
  }
  return { ok: true, userId: user.id, email: user.email }
}

module.exports = { requireAdmin }
