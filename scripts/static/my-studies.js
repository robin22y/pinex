// my-studies.js — inlined into the study pages, the directory and the
// homepage by scripts/prerender_studies.mjs. "Follow" and "Save" for a
// study, kept in this browser and, for a signed-in reader, in the account
// (Netlify function my-studies, table reader_studies). The React app reads
// and syncs the same list (src/lib/myStudies.js, the My studies page).
//
// Storage: localStorage['__PX_MY_KEY__'] =
//   { items: { <slug>: { n: name, f: followed ms or 0, s: saved ms or 0, c: changed ms } } }
// An unfollow keeps the row (f: 0) with a new c, so the newest change
// wins when two devices sync.
//
// Markup it wires up (rendered hidden, shown here, so nothing shows
// without JavaScript):
//   .px-act[data-slug][data-name]   the study page row; buttons inside
//                                   carry data-k="f" (follow) or "s" (save)
//                                   and data-on / data-off labels
//   button.dc-save[data-slug][data-name]   save on a directory card
//   .px-my-l                        toast text: data-guest, data-join,
//                                   data-member, data-my
//
// Reading progress, browser only: localStorage['__PX_READ_KEY__'] =
//   { <slug>: { n: name, u: path, p: furthest % scrolled, h: section id,
//               t: section title, at: ms } }   (12 most recent kept)
// On a study page it records where the reader is; coming back to a study
// left part-way offers "Pick up where you left off". .px-cont (homepage,
// directory) is filled with the newest study left between 5% and 90%.
// Keep it small and old-browser friendly (ES5 plus optional catch binding).
(function () {
  var KEY = '__PX_MY_KEY__', F = '/.netlify/functions/my-studies', d = document
  function load() {
    try { var j = JSON.parse(localStorage.getItem(KEY) || '{}'); return j && j.items ? j : { items: {} } } catch { return { items: {} } }
  }
  function store(j) { try { localStorage.setItem(KEY, JSON.stringify(j)) } catch { /* storage blocked */ } }
  function token() {
    var best = null, exp = -1
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i)
        if (!/^sb-.*-auth-token$|^[a-z0-9_]+-auth$/.test(k)) continue
        var s = JSON.parse(localStorage.getItem(k) || 'null')
        if (s && s.access_token && (Number(s.expires_at) || 0) > exp) { best = s; exp = Number(s.expires_at) || 0 }
      }
    } catch { /* ignore */ }
    return best
  }
  function signedIn() { return !!token() }
  // Send the whole list; take the account's merged list back.
  function sync() {
    var t = token()
    if (!t || !window.fetch || (Number(t.expires_at) || 0) * 1000 < Date.now()) return
    var j = load(), out = []
    for (var k in j.items) { var x = j.items[k]; out.push({ slug: k, name: x.n, follow_at: x.f || null, save_at: x.s || null, changed_at: x.c }) }
    if (!out.length) return
    fetch(F, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t.access_token }, body: JSON.stringify({ items: out }) })
      .then(function (r) { return r.ok ? r.json() : null })
      .then(function (a) {
        if (!a || !a.items) return
        var m = load(), ms = function (v) { return v ? new Date(v).getTime() : 0 }
        a.items.forEach(function (r) {
          var c = ms(r.changed_at), cur = m.items[r.slug]
          if (!cur || cur.c <= c) m.items[r.slug] = { n: r.name || (cur && cur.n) || r.slug, f: ms(r.follow_at), s: ms(r.save_at), c: c }
        })
        store(m); paint()
      })
      .catch(function () { /* offline: the app syncs later */ })
  }
  function lbl(b, on) { var t = b.getAttribute(on ? 'data-on' : 'data-off'); if (t) { var sp = b.querySelector('span'); (sp || b).textContent = t } }
  function paint() {
    var j = load(), any = false
    for (var k in j.items) if (j.items[k].f || j.items[k].s) { any = true; break }
    var rows = d.querySelectorAll('.px-act')
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i], it = j.items[row.getAttribute('data-slug')] || {}
      row.hidden = false
      var bs = row.querySelectorAll('button[data-k]')
      for (var b = 0; b < bs.length; b++) { var on = !!it[bs[b].getAttribute('data-k')]; bs[b].setAttribute('aria-pressed', on ? 'true' : 'false'); lbl(bs[b], on) }
      var my = row.querySelector('.px-act-my'); if (my) my.hidden = !any
    }
    var cs = d.querySelectorAll('button.dc-save')
    for (var c = 0; c < cs.length; c++) { var x = j.items[cs[c].getAttribute('data-slug')]; cs[c].hidden = false; cs[c].setAttribute('aria-pressed', x && x.s ? 'true' : 'false') }
  }
  var toastEl = null, toastT = 0
  function toast() {
    var l = d.querySelector('.px-my-l'); if (!l) return
    var guest = !signedIn()
    // A guest sees the "keep it on every device" offer once per visit.
    if (guest) { try { if (sessionStorage.getItem(KEY + '-t')) return; sessionStorage.setItem(KEY + '-t', '1') } catch { /* ignore */ } }
    if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl)
    toastEl = d.createElement('div'); toastEl.className = 'px-toast'; toastEl.setAttribute('role', 'status')
    var p = d.createElement('p'); p.textContent = l.getAttribute(guest ? 'data-guest' : 'data-member'); toastEl.appendChild(p)
    var a = d.createElement('a')
    if (guest) { a.href = '/register?next=' + encodeURIComponent(location.pathname); a.textContent = l.getAttribute('data-join'); a.setAttribute('data-ev', 'signup_click'); a.setAttribute('data-x', 'follow_toast') }
    else { a.href = '/my-studies'; a.textContent = l.getAttribute('data-my') }
    toastEl.appendChild(a)
    var x = d.createElement('button'); x.type = 'button'; x.className = 'px-toast-x'; x.setAttribute('aria-label', l.getAttribute('data-close') || 'Close'); x.textContent = '\u00d7'
    x.addEventListener('click', function () { if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl) })
    toastEl.appendChild(x)
    d.body.appendChild(toastEl)
    clearTimeout(toastT); toastT = setTimeout(function () { if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl) }, guest ? 12000 : 5000)
  }
  function flip(slug, name, k) {
    var j = load(), it = j.items[slug] || { n: name, f: 0, s: 0, c: 0 }, now = Date.now()
    it[k] = it[k] ? 0 : now; it.c = now; if (name) it.n = name
    j.items[slug] = it; store(j); paint(); sync()
    if (it[k] && window.pxEv) window.pxEv(k === 'f' ? 'follow' : 'save', slug)
    if (it[k]) toast()
  }
  d.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.px-act button[data-k], button.dc-save')
    if (!b) return
    e.preventDefault(); e.stopPropagation()
    var host = b.classList.contains('dc-save') ? b : b.closest('.px-act')
    flip(host.getAttribute('data-slug'), host.getAttribute('data-name'), b.classList.contains('dc-save') ? 's' : b.getAttribute('data-k'))
  })
  window.addEventListener('storage', function (e) { if (e.key === KEY) paint() })
  // ── Reading progress ──
  var RK = '__PX_READ_KEY__'
  function rload() { try { return JSON.parse(localStorage.getItem(RK) || '{}') || {} } catch { return {} } }
  function rstore(r) {
    var ks = Object.keys(r).sort(function (a, b) { return r[b].at - r[a].at })
    for (var i = 12; i < ks.length; i++) delete r[ks[i]]
    try { localStorage.setItem(RK, JSON.stringify(r)) } catch { /* ignore */ }
  }
  var act = d.querySelector('.px-act'), MONTH = 2592000000
  if (act) {
    var slug = act.getAttribute('data-slug'), name = act.getAttribute('data-name'), prev = rload()[slug], rt = 0
    var marks = function () { return d.querySelectorAll('#glance,#cards,#data,#story,details.chap,#sections > section[id],#sections > div[id]') }
    var titleOf = function (el) { var h = el.querySelector('summary h3, summary h2, h2, h3'); return h ? h.textContent.replace(/\s+/g, ' ').trim().slice(0, 80) : '' }
    var save = function () {
      rt = 0
      var max = Math.max(1, d.documentElement.scrollHeight - innerHeight), p = Math.round(Math.min(100, Math.max(0, scrollY / max * 100)))
      var ms = marks(), cur = null
      for (var i = 0; i < ms.length; i++) if (ms[i].getBoundingClientRect().top < innerHeight * 0.4 && ms[i].offsetParent !== null) cur = ms[i]
      var r = rload(), o = r[slug] || { p: 0 }
      if (p < 3 && !o.p) return
      r[slug] = { n: name, u: location.pathname, p: Math.max(o.p || 0, p), h: cur ? cur.id : o.h, t: cur ? titleOf(cur) : o.t, at: Date.now() }
      rstore(r)
    }
    addEventListener('scroll', function () { if (!rt) rt = setTimeout(save, 1200) }, { passive: true })
    addEventListener('pagehide', save)
    // Back on a study left part-way, at the top, with no #link: offer to jump.
    if (prev && prev.h && prev.p >= 5 && prev.p < 95 && !location.hash && scrollY < 200 && Date.now() - prev.at < MONTH) {
      var tgt = d.getElementById(prev.h), lb = d.querySelector('.px-back-l')
      if (tgt && lb) {
        var bk = d.createElement('div'); bk.className = 'px-toast px-back'; bk.setAttribute('role', 'status')
        var go = d.createElement('button'); go.type = 'button'; go.className = 'px-back-go'
        go.textContent = lb.getAttribute('data-label') + (prev.t ? ': ' + prev.t : '')
        var bx = d.createElement('button'); bx.type = 'button'; bx.className = 'px-toast-x'; bx.setAttribute('aria-label', (d.querySelector('.px-my-l') || lb).getAttribute('data-close') || 'Close'); bx.textContent = '\u00d7'
        var shut = function () { if (bk.parentNode) bk.parentNode.removeChild(bk) }
        go.setAttribute('data-ev', 'continue_click'); go.setAttribute('data-x', 'back')
        go.addEventListener('click', function () { if (tgt.tagName === 'DETAILS') tgt.open = true; tgt.scrollIntoView({ block: 'start' }); shut() })
        bx.addEventListener('click', shut)
        bk.appendChild(go); bk.appendChild(bx); d.body.appendChild(bk)
        setTimeout(shut, 15000)
        addEventListener('scroll', function () { if (scrollY > 600) shut() }, { passive: true })
      }
    }
  }
  var cont = d.querySelectorAll('.px-cont')
  if (cont.length) {
    var rr = rload(), best = null
    for (var k2 in rr) { var x2 = rr[k2]; if (x2.p >= 5 && x2.p < 90 && Date.now() - x2.at < MONTH && x2.u && x2.u.charAt(0) === '/' && x2.u.charAt(1) !== '/' && (!best || x2.at > best.at)) best = x2 }
    if (best) for (var ci = 0; ci < cont.length; ci++) {
      var cel = cont[ci], la = d.createElement('span'), lk = d.createElement('a'), pc = d.createElement('span')
      la.className = 'px-cont-l'; la.textContent = cel.getAttribute('data-label')
      lk.href = best.u; lk.textContent = best.n; lk.setAttribute('data-ev', 'continue_click'); lk.setAttribute('data-x', 'strip')
      pc.className = 'px-cont-p'; pc.textContent = (cel.getAttribute('data-read') || '{n}%').replace('{n}', best.p)
      cel.appendChild(la); cel.appendChild(lk); cel.appendChild(pc); cel.hidden = false
    }
  }
  paint()
  // On page load, sync at most every 10 minutes; a change syncs at once.
  if (signedIn()) { try { var last = Number(sessionStorage.getItem(KEY + '-s')) || 0; if (Date.now() - last > 600000) { sessionStorage.setItem(KEY + '-s', String(Date.now())); sync() } } catch { sync() } }
})()
