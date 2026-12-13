// returnTo.js — send a user back to the page that asked them to log in.
//
// The static pages (study pages, the screener) link to
// /login?next=<path> and /register?next=<path>. Login and Register call
// rememberReturnTo() on mount; it keeps the path in localStorage so it
// survives the Google OAuth round trip and email confirmation. After a
// successful sign-in, takeReturnTo() hands it back once.
//
// Only same-site paths are accepted ("/x", never "//host" or a URL).
import { BRAND } from '../brand.js'

const KEY = `${BRAND.storagePrefix}_return_to`
const MAX_AGE_MS = 24 * 60 * 60 * 1000

function safePath(p) {
  if (typeof p !== 'string') return null
  if (!p.startsWith('/') || p.startsWith('//') || p.includes('\\')) return null
  if (p.length > 300) return null
  return p
}

export function rememberReturnTo(next) {
  const p = safePath(next)
  if (!p) return
  try { localStorage.setItem(KEY, JSON.stringify({ p, t: Date.now() })) } catch { /* private mode */ }
}

/** The remembered path (once), or null. */
export function takeReturnTo() {
  try {
    const raw = localStorage.getItem(KEY)
    localStorage.removeItem(KEY)
    const v = raw ? JSON.parse(raw) : null
    if (!v || Date.now() - Number(v.t) > MAX_AGE_MS) return null
    return safePath(v.p)
  } catch {
    return null
  }
}

/**
 * Go to the remembered path with a full page load (the static pages live
 * outside the app), or to `fallback` inside the app. Returns true when it
 * left for a remembered path.
 */
export function goReturnTo(navigate, fallback) {
  const p = takeReturnTo()
  if (p) {
    window.location.assign(p)
    return true
  }
  navigate(fallback, { replace: true })
  return false
}
