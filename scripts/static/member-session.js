// member-session.js — inlined into the static pages (study pages by
// scripts/prerender_studies.mjs, the screener by scripts/generate_screener.py).
//
// window.pxMember(query) → Promise<Response | null>
//   Calls /.netlify/functions/member-content?<query> with the Supabase access
//   token the app left in localStorage (key '<BRAND.storagePrefix>-auth', the
//   storageKey in src/lib/supabase.js, or supabase-js's default
//   sb-<ref>-auth-token). Resolves
//   null when nobody is signed in or the session can't be renewed, so the
//   page shows its log-in prompt. An expired token is renewed once through
//   the same function (?what=refresh) and written back in the format
//   supabase-js uses, so the app picks the new session up too.
// Keep it small and old-browser friendly (ES5 plus optional catch
// binding): it ships inline on every study page.
(function () {
  var F = '/.netlify/functions/member-content'
  // A browser can hold more than one session key: an old
  // sb-<ref>-auth-token from before the app set its own storageKey, next to
  // the live '<prefix>-auth'. Use the one that expires last, never the
  // first found: a stale one fails to renew and the page would show the
  // log-in prompt to a signed-in user.
  function key() {
    var best = null, bestExp = -1
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i)
        if (!/^sb-.*-auth-token$|^[a-z0-9_]+-auth$/.test(k)) continue
        var s = read(k)
        if (!s) continue
        var e = Number(s.expires_at) || 0
        if (e > bestExp) { best = k; bestExp = e }
      }
    } catch { /* storage blocked */ }
    return best
  }
  function read(k) {
    try {
      var s = JSON.parse(localStorage.getItem(k))
      return s && s.access_token ? s : null
    } catch { return null }
  }
  function renew(k, s) {
    if (!s.refresh_token) return Promise.resolve(null)
    return fetch(F + '?what=refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh_token }),
    }).then(function (r) { return r.ok ? r.json() : null }).then(function (n) {
      if (!n || !n.access_token) return null
      var m = {}, x
      for (x in s) m[x] = s[x]
      for (x in n) m[x] = n[x]
      if (!n.expires_at && n.expires_in) m.expires_at = Math.floor(Date.now() / 1000) + n.expires_in
      try { localStorage.setItem(k, JSON.stringify(m)) } catch { /* ignore */ }
      return m
    }).catch(function () { return null })
  }
  function get(q, s) {
    return fetch(F + '?' + q, { headers: { Authorization: 'Bearer ' + s.access_token }, credentials: 'omit', cache: 'no-store' })
  }
  window.pxSignedIn = function () { return !!key() }
  window.pxMember = function (q) {
    var k = key(), s = k && read(k)
    if (!s) return Promise.resolve(null)
    var stale = s.expires_at && s.expires_at * 1000 < Date.now() + 60000
    return (stale ? renew(k, s) : Promise.resolve(s)).then(function (t) {
      if (!t) return null
      return get(q, t).then(function (r) {
        if (r.status !== 401 || stale) return r.status === 401 ? null : r
        return renew(k, t).then(function (n) {
          if (!n) return null
          return get(q, n).then(function (r2) { return r2.status === 401 ? null : r2 })
        })
      })
    })
  }
})()
