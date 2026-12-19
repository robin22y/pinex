// Lazy wrapper around posthog-js. Keeps the ~80 KB analytics SDK off the
// critical-path bundle and out of first paint. main.jsx warms the import
// after first paint via requestIdleCallback (see startPosthog below).
//
// Other call sites (AuthContext, lib/analytics) use identify/reset/capture
// and never import posthog-js directly — so the SDK only ever ships in its
// own dynamically-imported chunk. Calls fired before init resolves are
// chained onto the ensure-loaded promise and replayed once it lands.

import { BRAND } from '../brand.js'

const KEY = import.meta.env.VITE_POSTHOG_KEY

// Cookie choice from CookieBanner: '1' (accept all), 'necessary' (reject
// analytics), or unset (not answered yet).
export const COOKIE_KEY = `${BRAND.storagePrefix}_cookies_accepted`

/** Analytics load only after the visitor chose "Accept all" (robin, 18 Dec 2026). */
export function analyticsAllowed() {
  try { return localStorage.getItem(COOKIE_KEY) === '1' } catch { return false }
}

let ready = null

function ensure() {
  if (!KEY || !analyticsAllowed()) return Promise.resolve(null)
  if (!ready) {
    ready = import('posthog-js')
      .then(({ default: posthog }) => {
        posthog.init(KEY, {
          api_host: 'https://eu.i.posthog.com',
          defaults: '2026-05-30',
          person_profiles: 'identified_only',
          capture_pageview: true,
          capture_pageleave: true,
          autocapture: true,
        })
        return posthog
      })
      .catch(() => null)
  }
  return ready
}

// Warm the import after first paint, or when the visitor accepts cookies.
// Safe to call repeatedly — ensure() memoises; does nothing until consent.
export function startPosthog() {
  ensure()
}

export function identify(id, props) {
  ensure().then((p) => p && p.identify(id, props))
}

export function reset() {
  ensure().then((p) => p && p.reset())
}

export function capture(event, props) {
  ensure().then((p) => p && p.capture(event, props))
}

/**
 * The visitor chose "Necessary only": stop capturing now if the SDK is
 * already running. ensure() never loads it again while the choice stands.
 */
export function optOut() {
  if (!ready) return
  ready.then((p) => {
    if (!p) return
    try { p.opt_out_capturing(); p.reset() } catch { /* ignore */ }
  })
  ready = Promise.resolve(null)
}
