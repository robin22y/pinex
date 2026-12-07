// trackVisit.js — one page view → netlify/functions/track-visit →
// public.page_visits (admin → Visits). The static pages send the same
// beacon from their inline script (scripts/prerender_studies.mjs,
// VISIT_JS), with the same storage keys.
//
// visitor id: random, first-party, in localStorage; session id: in
// sessionStorage. Nothing is sent from localhost, for /admin pages, or
// for automated browsers. The server decides who the user is from the
// access token; it never trusts an id from here.
import { storageKey } from '../brand.js'
import { supabase, hasSupabaseEnv } from './supabase'

const ENDPOINT = '/.netlify/functions/track-visit'
export const VISITOR_KEY = storageKey('vid')
export const SESSION_KEY = storageKey('sid')

const rid = () => {
  const a = new Uint8Array(12)
  crypto.getRandomValues(a)
  return Array.from(a, (x) => x.toString(36).padStart(2, '0')).join('').slice(0, 20)
}

function idFrom(store, key) {
  try {
    let v = store.getItem(key)
    if (!v) {
      v = rid()
      store.setItem(key, v)
    }
    return v
  } catch {
    return null
  }
}

let last = ''

export async function trackVisit(path) {
  try {
    if (typeof window === 'undefined' || navigator.webdriver) return
    if (/^(localhost|127\.|\[::1\])/.test(location.hostname)) return
    if (!path || path.startsWith('/admin') || path === last) return
    last = path
    let token
    if (hasSupabaseEnv) {
      const { data } = await supabase.auth.getSession()
      token = data?.session?.access_token
    }
    const body = JSON.stringify({
      p: path,
      r: document.referrer || '',
      v: idFrom(localStorage, VISITOR_KEY),
      s: idFrom(sessionStorage, SESSION_KEY),
      t: token,
      a: 'app',
    })
    const blob = new Blob([body], { type: 'text/plain' })
    if (!(navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, blob))) {
      fetch(ENDPOINT, { method: 'POST', body, keepalive: true }).catch(() => {})
    }
  } catch {
    /* tracking never breaks the app */
  }
}
