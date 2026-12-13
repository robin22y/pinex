/**
 * require-member — the caller check for members-only content.
 *
 *   const { requireMember } = require('../lib/require-member.cjs')
 *   const who = await requireMember(event)
 *   if (!who.ok) return { statusCode: who.statusCode, ... }
 *
 * A member is any registered, signed-in user: the request carries
 * `Authorization: Bearer <Supabase access token>`, and Supabase
 * (auth/v1/user) confirms it. Anonymous Supabase sessions are refused.
 * The token is never trusted on its own.
 *
 * Env: SUPABASE_URL (or VITE_SUPABASE_URL), and SUPABASE_ANON_KEY /
 * VITE_SUPABASE_ANON_KEY (or SUPABASE_SERVICE_KEY) for the apikey header.
 */

const deny = (statusCode, error) => ({ ok: false, statusCode, error })

function supabaseEnv() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
  const apikey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_KEY || ''
  return { url, apikey }
}

async function requireMember(event) {
  const { url, apikey } = supabaseEnv()
  if (!url || !apikey) return deny(501, 'The server is missing its Supabase settings.')

  const h = event?.headers || {}
  const auth = h.authorization || h.Authorization || ''
  const jwt = /^Bearer\s+(.+)$/i.exec(auth)?.[1]?.trim()
  if (!jwt) return deny(401, 'Not signed in.')

  let user
  try {
    const r = await fetch(`${url}/auth/v1/user`, { headers: { apikey, Authorization: `Bearer ${jwt}` } })
    if (!r.ok) return deny(401, 'Session expired or invalid.')
    user = await r.json()
  } catch {
    return deny(502, "Couldn't reach Supabase to check the sign-in.")
  }
  if (!user?.id || user.is_anonymous) return deny(401, 'Not a registered account.')
  return { ok: true, userId: user.id }
}

/** Renew a session with its refresh token (the static pages can't hold the anon key). */
async function refreshSession(refreshToken) {
  const { url, apikey } = supabaseEnv()
  if (!url || !apikey) return deny(501, 'The server is missing its Supabase settings.')
  try {
    const r = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
    if (!r.ok) return deny(401, 'Session could not be renewed.')
    return { ok: true, session: await r.json() }
  } catch {
    return deny(502, "Couldn't reach Supabase to renew the session.")
  }
}

module.exports = { requireMember, refreshSession }
