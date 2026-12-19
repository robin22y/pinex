// cookie-banner.js — inlined into the static pages (homepage, /company,
// study pages by scripts/prerender_studies.mjs; the screener by
// scripts/generate_screener.py). Most visitors only see these pages, so
// the app's banner (src/components/CookieBanner.jsx) alone never reached
// them. Both use the same key and values:
//   '1'          Accept all: the app may load PostHog analytics
//   'necessary'  Necessary only: analytics stay off
// (the inliner fills in __PX_COOKIE_KEY__ from src/brand.js). The static
// pages load no analytics themselves; this only records the choice.
// Shown 4 s after load (outside the layout-shift window), until answered.
// Keep it small and old-browser friendly (ES5 plus optional catch binding).
(function () {
  var KEY = '__PX_COOKIE_KEY__', d = document
  try { if (localStorage.getItem(KEY)) return } catch { return }
  setTimeout(function () {
    var b = d.createElement('div')
    b.className = 'px-ck'
    b.setAttribute('role', 'region')
    b.setAttribute('aria-label', 'Cookie choices')
    b.innerHTML =
      '<style>.px-ck{position:fixed;z-index:10000;left:12px;right:12px;bottom:16px;margin:0 auto;max-width:640px;box-sizing:border-box;display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:14px 16px;border-radius:12px;' +
      'background:var(--pn,#fff);color:var(--ink,#141b34);border:1px solid var(--st-border-strong,#c3c8d2);box-shadow:0 10px 30px rgba(0,0,0,.2);font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}' +
      '.px-ck p{flex:1 1 260px;margin:0;color:var(--st-text-2,inherit)}.px-ck a{color:var(--amb,#4a43b0)}' +
      '.px-ck span{display:flex;gap:8px;flex-wrap:wrap}.px-ck button{min-height:44px;padding:0 16px;border-radius:10px;font:600 14px system-ui,-apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer}' +
      '.px-ck .n{background:transparent;color:inherit;border:1px solid var(--st-border-strong,#c3c8d2)}.px-ck .y{background:var(--amb,#4a43b0);color:var(--on-acc,#fff);border:1px solid var(--amb,#4a43b0)}' +
      '@media (max-width:767px){.px-ck{bottom:76px}}</style>' +
      '<p>We use analytics cookies to see which pages help readers. Sign-in works either way. <a href="/privacy">Privacy Policy</a></p>' +
      '<span><button type="button" class="n">Necessary only</button><button type="button" class="y">Accept all</button></span>'
    function choose(v) {
      try { localStorage.setItem(KEY, v) } catch { /* ignore */ }
      if (b.parentNode) b.parentNode.removeChild(b)
    }
    b.querySelector('.n').addEventListener('click', function () { choose('necessary') })
    b.querySelector('.y').addEventListener('click', function () { choose('1') })
    d.body.appendChild(b)
  }, 4000)
})()
