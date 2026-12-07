// adminFetch.js — calls to admin Netlify functions carry the signed-in
// admin's Supabase access token, which the function verifies
// (netlify/lib/require-admin.cjs). Without it they answer 401.
import { hasSupabaseEnv, supabase } from './supabase'

/** Headers with `Authorization: Bearer <access token>` added (if signed in). */
export async function adminHeaders(extra = {}) {
  const headers = { ...extra }
  if (hasSupabaseEnv) {
    const { data } = await supabase.auth.getSession()
    const token = data?.session?.access_token
    if (token) headers.Authorization = `Bearer ${token}`
  }
  return headers
}

/** fetch() with the admin's token added to options.headers. */
export async function adminFetch(url, options = {}) {
  return fetch(url, { ...options, headers: await adminHeaders(options.headers || {}) })
}
