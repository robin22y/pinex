// signup-reminder.js — inlined into the static pages (study pages, the
// directory and homepage by scripts/prerender_studies.mjs, the screener by
// scripts/generate_screener.py). The React app has the same reminder in
// src/components/SignupReminder.jsx; both share the timing key below.
//
// A guest (no Supabase session in localStorage) gets a small card at the
// bottom of the screen every 2 minutes, asking them to create a free
// account. Signed-in users never see it. Nothing is blocked: the card
// can be closed and the page works the same without it.
//
// Timing: localStorage['<storagePrefix>-signup-next'] (the inliner fills in
// __PX_SIGNUP_KEY__ from src/brand.js storageKey) holds when the card may show
// next (ms). Showing or closing it pushes that 2 minutes on, so it comes
// back every 2 minutes across pages. A time more than 30 minutes old (a new
// visit) restarts the 2 minutes, so nobody is met by it on arrival.
// Only counts while the tab is visible.
// Keep it small and old-browser friendly (ES5 plus optional catch binding).
(function () {
  var KEY = '__PX_SIGNUP_KEY__', GAP = 120000, STALE = 1800000
  var d = document, card = null
  if (/^\/(login|register|auth|admin)(\/|$)/.test(location.pathname)) return
  function signedIn() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i)
        if (/^sb-.*-auth-token$|^[a-z0-9_]+-auth$/.test(k) && /access_token/.test(localStorage.getItem(k) || '')) return true
      }
    } catch { /* storage blocked */ }
    return false
  }
  function getNext() { try { return Number(localStorage.getItem(KEY)) || 0 } catch { return 0 } }
  function setNext(t) { try { localStorage.setItem(KEY, String(t)) } catch { /* ignore */ } }
  var next = getNext(), now = Date.now()
  if (!next || next < now - STALE) { next = now + GAP; setNext(next) }
  function close() {
    if (card && card.parentNode) card.parentNode.removeChild(card)
    card = null
    next = Date.now() + GAP
    setNext(next)
  }
  function show() {
    if (card || signedIn() || d.querySelector('.px-ck')) return
    var n = encodeURIComponent(location.pathname + location.search)
    card = d.createElement('div')
    card.className = 'px-signup'
    card.setAttribute('role', 'dialog')
    card.setAttribute('aria-label', 'Create a free account')
    card.innerHTML =
      '<style>.px-signup{position:fixed;z-index:9999;right:16px;bottom:16px;max-width:340px;box-sizing:border-box;padding:16px 40px 16px 16px;border-radius:12px;' +
      'background:var(--pn,#fffaf0);color:var(--ink,#1f1b16);border:1px solid var(--rule,rgba(0,0,0,.15));box-shadow:0 10px 30px rgba(0,0,0,.25);font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}' +
      '.px-signup b{display:block;font-size:15px;margin:0 0 4px}.px-signup p{margin:0 0 12px;color:var(--mute,inherit)}' +
      '.px-signup .px-su-go{display:inline-block;background:var(--amb,#c47a1c);color:var(--on-acc,#fff);font-weight:700;text-decoration:none;padding:8px 14px;border-radius:8px;margin-right:12px}' +
      '.px-signup .px-su-in{color:inherit;font-weight:600}' +
      '.px-signup .px-su-x{position:absolute;top:6px;right:6px;width:32px;height:32px;border:0;background:none;color:inherit;font-size:20px;line-height:1;cursor:pointer;opacity:.7}' +
      '@media (max-width:560px){.px-signup{left:12px;right:12px;bottom:76px;max-width:none}}</style>' +
      '<button type="button" class="px-su-x" aria-label="Close">\u00d7</button>' +
      '<b>Create your free account</b>' +
      '<p>Sign up free to use the stock screener and get unlimited access to every company study.</p>' +
      '<a class="px-su-go" data-ev="signup_click" data-x="reminder" href="/register?next=' + n + '">Create free account</a>' +
      '<a class="px-su-in" href="/login?next=' + n + '">Log in</a>'
    card.querySelector('.px-su-x').addEventListener('click', close)
    d.body.appendChild(card)
    next = Date.now() + GAP
    setNext(next)
  }
  d.addEventListener('keydown', function (e) { if (card && e.key === 'Escape') close() })
  setInterval(function () {
    if (d.visibilityState === 'hidden') { next += 5000; return }
    var s = getNext()
    if (s > next) next = s // another tab or page showed it
    if (!card && Date.now() >= next) show()
  }, 5000)
})()
