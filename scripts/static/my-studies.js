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
    if (guest) { a.href = '/register?next=' + encodeURIComponent(location.pathname); a.textContent = l.getAttribute('data-join') }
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
  paint()
  // On page load, sync at most every 10 minutes; a change syncs at once.
  if (signedIn()) { try { var last = Number(sessionStorage.getItem(KEY + '-s')) || 0; if (Date.now() - last > 600000) { sessionStorage.setItem(KEY + '-s', String(Date.now())); sync() } } catch { sync() } }
})()
