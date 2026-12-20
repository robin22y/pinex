// scripts/prerender_studies.mjs
//
// Static Company Study pages (Phase 5). Runs inside the Netlify build after
// `vite build` and prerender_pulse.mjs:
//
//   dist/company/<slug>/index.html   one page per published study
//   dist/company/index.html          directory (newest updated first)
//   dist/company/404.html            "study not found" (netlify.toml serves it)
//   dist/<lang>/company/<slug>/      translated study (e.g. /ml/company/<slug>/) —
//                                    only when every REQUIRED_FOR_PAGE unit (the
//                                    company text fields) has a published, fresh
//                                    translation (i18n.js); chapters and other
//                                    texts without one show in English
//   dist/<lang>/company/index.html   directory of the translated studies
//   dist/sitemap.xml                 study URLs appended; existing entries kept
//
// Translations never break or change English output: a translated page
// that throws is a WARNING and is skipped. English pages change only when
// a translation exists (hreflang links + the language switcher).
//
// Pages are plain HTML: study.css and the web-font CSS are inlined, no React
// or supabase-js is shipped. Rendering reuses src/components/study/* through
// react-dom/server, compiled by Vite's SSR loader (same as
// scripts/test_study_render.mjs; no new dependencies).
//
// Data: anon key only. RLS returns published content only, so whole tables
// are read in paginated requests (one per table, not one per study).
//
// Exit codes:
//   1  a published study rendered empty or threw (a broken page must not ship)
//   1  Supabase unreachable / HTTP errors after 3 retries (5 s, 15 s, 30 s):
//      failing the build keeps the previous deploy, with its study pages, live
//   0  everything else. 0 published studies is a success, not an error.
//      STUDIES_PRERENDER=0 skips the script entirely (study pages go offline).
//
// Usage:
//   node scripts/prerender_studies.mjs              (after vite build)
//   node scripts/prerender_studies.mjs --fixtures   (fixtures → scratch/site/, no Supabase)

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BRAND, applyBrand, applyBrandDeep, brandCss, storageKey } from '../src/brand.js'
import { minifyCss } from './css-min.mjs'
import { BOTTOM_NAV, navIconSvg } from '../src/lib/siteNav.js'
import { NAV } from '../src/config/nav.js'
import { BREADTH_QUERY, latestBreadth } from '../src/components/study/breadth.js'

// Capitalised wordmark lead, e.g. 'pine' -> 'Pine'.
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const FIXTURES = process.argv.includes('--fixtures')
// --image-report: print every published study's card/hero image check as a table.
const IMAGE_REPORT = process.argv.includes('--image-report')
const OUT = FIXTURES ? resolve(ROOT, 'scratch/site') : resolve(ROOT, 'dist')
const SITE = `${BRAND.url}`
const I18N_FONT = '/fonts/NotoSansMalayalam-wght.woff2'
const SIZE_WARN = 150 * 1024
const TAG = '[prerender_studies]'

const log = (...a) => console.log(TAG, ...a)
const warn = (...a) => console.warn(TAG, 'WARNING:', ...a)
function loud(msg) {
  const bar = '!'.repeat(72)
  console.error(`\n${bar}\n${TAG} ${msg}\n${TAG} Study pages were NOT generated in this build.\n${bar}\n`)
}

if (process.env.STUDIES_PRERENDER === '0' && !FIXTURES) {
  log('STUDIES_PRERENDER=0 — skipped.')
  process.exit(0)
}

// ── .env.local autoloader (same as prerender_pulse.mjs) ───────────────
try {
  for (const line of readFileSync(resolve(ROOT, '.env.local'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
} catch {
  /* no .env.local */
}
const SUPABASE_URL = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '').replace(/\/$/, '')
const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || ''
// The members-only study tables are not readable with the anon key once
// scripts/sql/studies_v12_members_only.sql has run, so the build reads with
// the service key when the environment has it (server-side only: the key
// never reaches a page). Every query below still filters to published
// studies itself.
const READ_KEY = process.env.SUPABASE_SERVICE_KEY || ANON_KEY
const MEDIA_BASE = `${SUPABASE_URL}/storage/v1/object/public/study-media/`

// ── HTML helpers ──────────────────────────────────────────────────────

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
const has = (s) => typeof s === 'string' && s.trim() !== ''
// Escape < and the JS line separators (U+2028/2029) inside JSON-LD.
const LS_RE = new RegExp(String.fromCharCode(0x2028), "g")
const PS_RE = new RegExp(String.fromCharCode(0x2029), "g")
const jsonLd = (obj) => JSON.stringify(obj).replace(/</g, "\\u003c").replace(LS_RE, "\\u2028").replace(PS_RE, "\\u2029")

function clip(text, max = 160) {
  const t = String(text || '').replace(/\s+/g, ' ').replace(/[*_`#>[\]]/g, '').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max - 1)
  return `${cut.slice(0, cut.lastIndexOf(' ') > 80 ? cut.lastIndexOf(' ') : cut.length)}…`
}

const absUrl = (u) => (!u ? null : /^https?:\/\//.test(u) ? u : `${SITE}${u.startsWith('/') ? '' : '/'}${u}`)

/** Largest non-AVIF variant, preferring the 1600 one (OG / JSON-LD image). */
// ── Structured data helpers ──
// The brand as one Organization node (logo + public channels), referenced
// by @id from the homepage graph so Google can tie pages to one publisher.
const ORG_ID = `${SITE}/#org`
function orgLd() {
  const sameAs = [
    BRAND.social?.telegramChannel ? `https://t.me/${BRAND.social.telegramChannel}` : null,
    BRAND.social?.whatsappChannel ? `https://whatsapp.com/channel/${BRAND.social.whatsappChannel}` : null,
  ].filter(Boolean)
  return { '@type': 'Organization', '@id': ORG_ID, name: BRAND.name, url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}${BRAND.logo.pwa512}` }, ...(sameAs.length ? { sameAs } : {}) }
}
/** BreadcrumbList from [{ name, url }], last item = the page itself. */
function breadcrumbLd(items) {
  return { '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url })) }
}
/**
 * A study page's JSON-LD: the Article plus its breadcrumb trail, as one
 * @graph. When the rendered page holds a gated section (class "st-gated":
 * the part guests must sign in to read, filled in by a page script for
 * signed-in readers), the Article is marked as not free with that section
 * as the gated part — Google's markup for paywalled / login-walled
 * content, so the preview-only HTML is not read as cloaking.
 * https://developers.google.com/search/docs/appearance/structured-data/paywalled-content
 */
function studyLd(article, { crumbs, html }) {
  const { '@context': context, ...art } = article
  if (/class="[^"]*\bst-gated\b/.test(html || '')) {
    art.isAccessibleForFree = false
    art.hasPart = { '@type': 'WebPageElement', isAccessibleForFree: false, cssSelector: '.st-gated' }
  }
  return { '@context': context, '@graph': [art, breadcrumbLd(crumbs)] }
}

function shareImage(media) {
  const vs = (media?.variants || []).filter((v) => v?.path && v.format !== 'avif')
  if (!vs.length) return null
  const v = vs.find((x) => Number(x.width) === 1600) || vs.slice().sort((a, b) => (b.width || 0) - (a.width || 0))[0]
  const h = v.height || (media.width && media.height && v.width ? Math.round((media.height * v.width) / media.width) : null)
  return { url: absUrl(v.path), width: v.width || null, height: h, alt: media.alt_text, type: v.format === 'webp' ? 'image/webp' : v.format === 'png' ? 'image/png' : 'image/jpeg' }
}

// ── Fonts: self-hosted, inlined ───────────────────────────────────────
// src/styles/fonts.css (Inter + Newsreader, files in public/fonts/) — the
// same faces and URLs the SPA uses, so the browser caches them once. No
// third-party font request; font-display: swap.
function loadFonts() {
  const css = minifyCss(readFileSync(resolve(ROOT, 'src/styles/fonts.css'), 'utf8'))
  return { head: `<style>${css}</style>`, inlined: true }
}

// ── Page chrome ───────────────────────────────────────────────────────

// Page-level rules only; the header, progress bar and theme button are
// styled in study.css (the <body> carries .study-surface, so its tokens
// and both themes apply to the chrome too).
const CHROME_CSS = `
html{-webkit-text-size-adjust:100%}
html,body{margin:0}
body{min-height:100vh}
.px-intro{color:var(--st-muted);max-width:640px}
.px-page{max-width:1200px;margin:0 auto;padding:24px 20px}
`

// Before first paint: light unless the visitor saved "dark" (same key and
// values as the app: 'dark' | 'sepia'), or, with no saved choice, the OS
// prefers dark. The markup ships data-theme="sepia" (light) for no-JS.
const THEME_KEY = storageKey('theme', '-')

// Reader's language choice ('ml' | 'en'), set by clicking the switcher.
// English is the default (robin, 17 Dec 2026): an English study page sends
// the reader to its Malayalam version only when they picked Malayalam
// before. Crawlers are left alone so both versions stay indexed (hreflang).
const LANG_KEY = storageKey('lang', '-')
const DEFAULT_LANG = 'ml'
const LANG_PREF_JS = `document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('[data-lang-pref]');if(a)try{localStorage.setItem('${LANG_KEY}',a.getAttribute('data-lang-pref'))}catch(x){}})`
const langRedirectJs = (href) =>
  `(function(){try{if(/bot|crawl|spider|slurp|preview|lighthouse/i.test(navigator.userAgent))return;var p=localStorage.getItem('${LANG_KEY}');if(p!=='ml'||/[?&]lang=en\\b/.test(location.search))return;location.replace(${JSON.stringify(href)}+location.hash)}catch(e){}})();${LANG_PREF_JS}`
// Visit beacon ids — the same keys as src/lib/trackVisit.js (the app).
const VISITOR_KEY = storageKey('vid')
const SESSION_KEY = storageKey('sid')
const THEME_HEAD_JS = `(function(){try{var t=localStorage.getItem('${THEME_KEY}');if(t==='dark'||(t!=='sepia'&&window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.removeAttribute('data-theme')}catch(e){}try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^sb-.*-auth-token$|^[a-z0-9_]+-auth$/.test(k)&&/refresh_token/.test(localStorage.getItem(k)||'')){document.documentElement.className+=' px-in';break}}}catch(e){}})()`

// After the body: theme switch, reading progress, and the
// fade-in for cards below the fold. No dependencies, ~1.5 KB.
const PAGE_JS = `(function(){var d=document,r=d.documentElement,K='${THEME_KEY}';
function dark(){return r.getAttribute('data-theme')!=='sepia'}
function sync(){var on=dark()?'true':'false';d.querySelectorAll('.px-theme').forEach(function(b){b.setAttribute('aria-pressed',on)})}
d.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.px-theme');if(!b)return;var nd=!dark();if(nd)r.removeAttribute('data-theme');else r.setAttribute('data-theme','sepia');try{localStorage.setItem(K,nd?'dark':'sepia')}catch(_){}sync()});sync();
var IO='IntersectionObserver' in window,rm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
var bar=d.querySelector('.px-progress span'),art=d.getElementById('story')||d.getElementById('main');
if(bar&&art){var q=0;var up=function(){q=0;var a=art.getBoundingClientRect(),h=innerHeight,p=(h*.3-a.top)/Math.max(1,a.height-h*.4);bar.style.transform='scaleX('+Math.min(1,Math.max(0,p))+')'};addEventListener('scroll',function(){if(!q){q=1;requestAnimationFrame(up)}},{passive:true});up()}
if(IO&&!rm){var cs=[].slice.call(d.querySelectorAll('.dc,.st-study-card,.st-series-card')).filter(function(c){return c.getBoundingClientRect().top>innerHeight});if(cs.length){var ro=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;e.target.classList.add('rv-in');e.target.classList.remove('rv-wait');ro.unobserve(e.target)})},{rootMargin:'0px 0px -8% 0px'});cs.forEach(function(c){c.classList.add('rv-wait');ro.observe(c)})}}
var q=d.getElementById('hp-q');
d.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('.px-search');if(!a||!q)return;e.preventDefault();q.scrollIntoView({block:'center',behavior:rm?'auto':'smooth'});q.focus({preventScroll:true})});
if(q&&location.hash==='#search')setTimeout(function(){q.focus()},0);
try{for(var i=0;i<localStorage.length;i++){if(/^sb-.*-auth-token$|^[a-z0-9_]+-auth$/.test(localStorage.key(i))){d.querySelectorAll('.px-profile').forEach(function(a){a.href='/account'});d.querySelectorAll('[data-auth]').forEach(function(a){a.hidden=false});break}}}catch(_){}
if(q){var box=d.getElementById('hp-sr'),idx=null,ld=0,act=-1,hits=[];
var esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var load=function(){if(idx||ld)return;ld=1;fetch('/studies-index.json').then(function(r){return r.json()}).then(function(j){idx=j;if(q.value.trim())show()}).catch(function(){ld=0})};
var close=function(){box.hidden=true;q.setAttribute('aria-expanded','false');q.removeAttribute('aria-activedescendant');act=-1};
var show=function(){var v=q.value.trim(),l=v.toLowerCase();if(!v){close();return}
hits=idx?idx.map(function(s){var n=s.n.toLowerCase(),t=s.t.toLowerCase(),p=n.indexOf(l)===0||t===l?0:(' '+n).indexOf(' '+l)>=0||t.indexOf(l)===0?1:(n+' '+t+' '+s.s.toLowerCase()).indexOf(l)>=0?2:-1;return[p,s]}).filter(function(x){return x[0]>=0}).sort(function(a,b){return a[0]-b[0]}).slice(0,6).map(function(x){return x[1]}):[];
var h=hits.map(function(s,i){return'<li role="option" id="hp-o'+i+'" aria-selected="false"><a href="'+esc(s.u)+'"><b>'+esc(s.n)+'</b><span>'+esc([s.t,s.s].filter(Boolean).join(' · '))+'</span></a></li>'}).join('');
if(idx&&!hits.length)h='<li class="hp-sr-none" role="presentation">No study yet for “'+esc(v)+'”</li>';
h+='<li class="hp-sr-all" role="option" id="hp-oall" aria-selected="false"><a href="/search?q='+encodeURIComponent(v)+'">Search all listed stocks for “'+esc(v)+'”</a></li>';
box.innerHTML=h;box.hidden=false;q.setAttribute('aria-expanded','true');act=-1};
var mark=function(n){var os=box.querySelectorAll('[role=option]');if(!os.length)return;act=(n+os.length)%os.length;os.forEach(function(o,i){o.setAttribute('aria-selected',i===act?'true':'false')});q.setAttribute('aria-activedescendant',os[act].id)};
q.addEventListener('focus',load);q.addEventListener('input',function(){load();show()});
q.addEventListener('keydown',function(e){if(e.key==='ArrowDown'){e.preventDefault();if(box.hidden)show();mark(act+1)}else if(e.key==='ArrowUp'){e.preventDefault();mark(act-1)}else if(e.key==='Escape'){close()}else if(e.key==='Enter'){var os=box.querySelectorAll('[role=option] a'),a=act>=0?os[act]:hits.length?os[0]:null;if(a){e.preventDefault();location.href=a.href}}});
d.addEventListener('click',function(e){if(!(e.target.closest&&e.target.closest('.hp-search')))close()})}
var sp=(new URLSearchParams(location.search).get('sector')||'').replace(/[^a-z0-9-]/g,''),g=sp&&d.getElementById('sector-'+sp);
if(sp||location.hash==='#sectors')d.querySelectorAll('.px-tabs a').forEach(function(a){if(/#sectors$/.test(a.getAttribute('href')))a.setAttribute('aria-current','page');else if(a.getAttribute('href')==='/company')a.removeAttribute('aria-current')});
if(g){var rd=d.getElementById('dsec-'+sp),nt=d.querySelector('.dsx-note');if(rd)rd.checked=true;
d.querySelectorAll('.dlead,.dgrid>li').forEach(function(el){if(el.getAttribute('data-sec')!==sp)el.hidden=true});
g.classList.add('is-on');if(nt){var nm=g.querySelector('h3 a');nt.querySelector('b').textContent=nm?nm.textContent:sp;nt.hidden=false}
var top=d.querySelector('.dir-sec');if(top)top.scrollIntoView()}
var dt=d.querySelector('.dtools');if(dt){var ds=d.querySelector('.dir-sec'),dg=ds&&ds.querySelector('.dgrid'),dq=d.getElementById('dq'),so=d.getElementById('dsort'),dc=ds.querySelector('.dcount'),dn=ds.querySelector('.dnone');
if(dg&&dq&&so&&dc){var lis=[].slice.call(dg.children),tot=+dc.getAttribute('data-n'),allTxt=dc.textContent,ofT=dc.getAttribute('data-of')||'{n} of {total}',ga=function(el,k){return el.getAttribute(k)||''};
var cmp={new:function(a,b){return ga(b,'data-up').localeCompare(ga(a,'data-up'))},short:function(a,b){var x=+ga(a,'data-min')||1e9,y=+ga(b,'data-min')||1e9;return x-y||ga(a,'data-name').localeCompare(ga(b,'data-name'))},az:function(a,b){return ga(a,'data-name').localeCompare(ga(b,'data-name'))}};
var run=function(){var v=dq.value.trim().toLowerCase(),s=so.value,ck=ds.querySelector('.dsec:checked'),k=ck&&ck.id!=='dsec-all'?ck.id.slice(5):'',on=!!(v||k||s!=='lead'),n=0;
ds.classList.toggle('is-filtering',on);(cmp[s]?lis.slice().sort(cmp[s]):lis).forEach(function(li){dg.appendChild(li)});
lis.forEach(function(li){var dup=li.classList.contains('dlead-dup'),ok=(!dup||on)&&(!v||ga(li,'data-q').indexOf(v)>=0)&&(!k||ga(li,'data-sec')===k);li.hidden=!ok;if(ok)n++});
var ld=ds.querySelector('.dlead');if(ld)ld.hidden=on;if(!on)n++;
dc.textContent=on?ofT.replace('{n}',n).replace('{total}',tot):allTxt;if(dn)dn.hidden=n>0};
dt.hidden=false;dq.addEventListener('input',run);so.addEventListener('change',run);ds.addEventListener('change',function(e){if(e.target.classList.contains('dsec'))run()});if(sp)run()}}
var evLog=window.pxEvLog=[];window.pxEv=function(e,x){evLog.push([e,x||null]);try{var hn=location.hostname;if(navigator.webdriver||hn==='localhost'||hn.indexOf('127.')===0||hn==='[::1]')return;var ls=localStorage,tk,g=function(st,k){try{return st.getItem(k)}catch(_){return null}};
for(var i=0;i<ls.length;i++){if(/^sb-.*-auth-token$|^[a-z0-9_]+-auth$/.test(ls.key(i))){try{tk=JSON.parse(ls.getItem(ls.key(i))).access_token}catch(_){}break}}
var bd=JSON.stringify({e:e,x:x?String(x).slice(0,80):undefined,p:location.pathname,v:g(ls,'${VISITOR_KEY}'),s:g(sessionStorage,'${SESSION_KEY}'),t:tk,a:'static'}),U='/.netlify/functions/track-visit';
if(!(navigator.sendBeacon&&navigator.sendBeacon(U,new Blob([bd],{type:'text/plain'}))))fetch(U,{method:'POST',body:bd,keepalive:true}).catch(function(){})}catch(_){}};
d.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('[data-ev]');if(a)window.pxEv(a.getAttribute('data-ev'),a.getAttribute('data-x'))},true);
var sp_=null,spA=null,spClose=function(back){if(!sp_)return;sp_.parentNode.removeChild(sp_);sp_=null;if(back&&spA)spA.focus();spA=null};
d.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('.st-ref a');
if(a&&!(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)){var id=decodeURIComponent(a.getAttribute('href').slice(1)),li=d.getElementById(id);if(!li)return;e.preventDefault();var same=spA===a;spClose(false);if(same)return;
window.pxEv('source_open');spA=a;sp_=d.createElement('div');sp_.className='px-srcpop';sp_.setAttribute('role','dialog');sp_.setAttribute('aria-label',a.getAttribute('aria-label')||'Source');sp_.tabIndex=-1;
var body=d.createElement('div');body.className='px-srcpop-b';body.innerHTML='<b>['+(li.getAttribute('value')||'')+']</b> '+li.innerHTML;body.removeAttribute('id');
var lb=d.querySelector('.px-srcpop-l'),la=lb&&lb.getAttribute('data-all')||'All sources',lc=lb&&lb.getAttribute('data-close')||'Close',foot=d.createElement('p');foot.className='px-srcpop-f';foot.innerHTML='<a href="#'+id+'"></a><button type="button"></button>';foot.firstChild.textContent=la;foot.lastChild.textContent=lc;
sp_.appendChild(body);sp_.appendChild(foot);d.body.appendChild(sp_);
var r=a.getBoundingClientRect(),w=Math.min(380,innerWidth-24);if(innerWidth>=640){sp_.style.width=w+'px';sp_.style.left=Math.max(12,Math.min(innerWidth-w-12,r.left+scrollX-w/2))+'px';sp_.style.top=(r.bottom+scrollY+8)+'px'}else sp_.classList.add('is-sheet');
foot.querySelector('button').addEventListener('click',function(){spClose(true)});
foot.querySelector('a').addEventListener('click',function(){var dt=li.closest('details');if(dt)dt.open=true;spClose(false)});
sp_.focus({preventScroll:true});return}
if(sp_&&!(e.target.closest&&e.target.closest('.px-srcpop,.px-gl')))spClose(false)});
d.addEventListener('keydown',function(e){if(e.key==='Escape')spClose(true)});
var gd=d.getElementById('px-gl');if(gd){try{var GL=JSON.parse(gd.textContent),glL=gd.getAttribute('data-label')||'',lcl=(d.querySelector('.px-srcpop-l')||gd).getAttribute('data-close')||'Close',GS='a,button,h1,h2,h3,h4,summary,cite,code,table,figcaption,label,nav,footer,script,.st-sources,.px-rel,.px-nl,.st-disclaimer,.st-ref,.px-srcpop,.st-by,.fs-meta,.bar,.chip,.px-gl',left=GL.map(function(g,i){g.r=g.p.map(function(x){return new RegExp(x[0],x[1])});return i});
var gEls=d.querySelectorAll('.study-surface p,.study-surface li,.study-surface dd');
for(var gi=0;gi<gEls.length&&left.length;gi++){if(gEls[gi].closest(GS))continue;var gw=d.createTreeWalker(gEls[gi],4),gt,gn=[];while((gt=gw.nextNode()))if(!gt.parentNode.closest(GS))gn.push(gt);
gn.forEach(function(tn){while(tn&&left.length){var best=null;left.forEach(function(i){GL[i].r.forEach(function(re){var m=re.exec(tn.nodeValue);if(m&&(!best||m.index<best.m.index))best={i:i,m:m}})});if(!best)break;
var mid=tn.splitText(best.m.index),rest=mid.splitText(best.m[0].length),b=d.createElement('button');b.type='button';b.className='px-gl';b.setAttribute('data-i',best.i);b.setAttribute('aria-haspopup','dialog');b.textContent=mid.nodeValue;mid.parentNode.replaceChild(b,mid);left.splice(left.indexOf(best.i),1);tn=rest}})}
d.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.px-gl');if(!b)return;var same=spA===b;spClose(false);if(same)return;var g=GL[+b.getAttribute('data-i')];if(!g)return;
window.pxEv('glossary_open',g.t);spA=b;sp_=d.createElement('div');sp_.className='px-srcpop px-glpop';sp_.setAttribute('role','dialog');sp_.setAttribute('aria-label',g.t);sp_.tabIndex=-1;
var bd=d.createElement('div');bd.className='px-srcpop-b';var k=d.createElement('p');k.className='px-glk';k.textContent=glL;var h=d.createElement('b');h.textContent=g.t.charAt(0).toUpperCase()+g.t.slice(1);var x=d.createElement('p');x.appendChild(h);x.appendChild(d.createTextNode(': '+g.d));bd.appendChild(k);bd.appendChild(x);
var ft=d.createElement('p');ft.className='px-srcpop-f';var cb=d.createElement('button');cb.type='button';cb.textContent=lcl;var mo=d.createElement(g.u?'a':'span');if(g.u){mo.href=g.u;mo.textContent=gd.getAttribute('data-more')||'More';mo.setAttribute('data-ev','cta_click');mo.setAttribute('data-x','glossary_more')}ft.appendChild(mo);ft.appendChild(cb);sp_.appendChild(bd);sp_.appendChild(ft);d.body.appendChild(sp_);
var r=b.getBoundingClientRect(),w=Math.min(360,innerWidth-24);if(innerWidth>=640){sp_.style.width=w+'px';sp_.style.left=Math.max(12,Math.min(innerWidth-w-12,r.left+scrollX-w/2))+'px';sp_.style.top=(r.bottom+scrollY+8)+'px'}else sp_.classList.add('is-sheet');
cb.addEventListener('click',function(){spClose(true)});sp_.focus({preventScroll:true})})}catch(_){}}
var nf=d.querySelector('.px-nl-f');if(nf&&window.fetch){nf.addEventListener('submit',function(e){e.preventDefault();var sec=nf.parentNode,ok=sec.querySelector('.px-nl-ok'),er=sec.querySelector('.px-nl-err'),bt=nf.querySelector('button'),em=nf.elements.email;
if(!em.value.trim()||!em.checkValidity()){er.hidden=false;em.focus();return}er.hidden=true;bt.disabled=true;
fetch(nf.action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:em.value.trim(),src:nf.elements.src.value,website:nf.elements.website.value})}).then(function(r){if(!r.ok)throw 0;nf.hidden=true;ok.hidden=false;window.pxEv('newsletter_signup',location.pathname)}).catch(function(){er.hidden=false}).then(function(){bt.disabled=false})})}
try{var ls=localStorage,ss=sessionStorage,TV='/.netlify/functions/track-visit';if(!navigator.webdriver&&!/^(localhost|127\\.|\\[::1\\])/.test(location.hostname)){
var rid=function(){var a=new Uint8Array(12);crypto.getRandomValues(a);return Array.prototype.map.call(a,function(x){return x.toString(36).padStart(2,'0')}).join('').slice(0,20)},
vid=function(s,k){try{var v=s.getItem(k);if(!v){v=rid();s.setItem(k,v)}return v}catch(_){return null}},tk;
for(var i=0;i<ls.length;i++){if(/^sb-.*-auth-token$|^[a-z0-9_]+-auth$/.test(ls.key(i))){try{tk=JSON.parse(ls.getItem(ls.key(i))).access_token}catch(_){}break}}
var bd=JSON.stringify({p:location.pathname+location.search,r:d.referrer,v:vid(ls,'${VISITOR_KEY}'),s:vid(ss,'${SESSION_KEY}'),t:tk,a:'static'});
if(!(navigator.sendBeacon&&navigator.sendBeacon(TV,new Blob([bd],{type:'text/plain'}))))fetch(TV,{method:'POST',body:bd,keepalive:true}).catch(function(){})}}catch(_){}
})()`

// Reader glossary (English study pages): the terms that appear in the
// page's text, as JSON for the page script, which marks each term's first
// mention. '<' is escaped so the data can't end the script element.
// Each term carries u, its /glossary/<term>/ page (built below for every
// term a study uses). Returns { script, terms }.
function glossaryScript(C, html, site, label, more) {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'")
  const terms = C.glossaryFor(text, site).map((g) => ({ ...g, u: `/glossary/${C.termSlug(g.t)}/` }))
  if (!terms.length) return { script: '', terms }
  return { script: `<script type="application/json" id="px-gl" data-label="${esc(label)}" data-more="${esc(more)}">${JSON.stringify(terms).replace(/</g, '\\u003c')}</script>`, terms }
}

// Set once the study components are loaded (ThemeButton.jsx rendered to
// a string), so the string header and the React homepage header share it.
let THEME_BUTTON = ''

// Site links for the desktop header: src/config/nav.js, the same list as
// the app header and both tab bars. (site_content 'site.nav' is no longer
// read for them.) Hidden under 768px, where the tab bar (tabBar) takes
// over. auth items ship hidden; PAGE_JS shows them when a session is cached.
const SITE_NAV = NAV.map((n) => ({ label: n.label, href: n.path, auth: n.auth }))
const authAttr = (n) => (n.auth ? ' data-auth hidden' : '')
const navHref = (h) => (typeof h === 'string' && /^(\/|https?:\/\/)/.test(h) ? h : null)

const trimSlash = (h) => (h.length > 1 ? h.replace(/\/$/, '') : h)

// o.nav: links for a translated page (the English site.nav labels would be
// wrong there); o.current: href of the link to mark aria-current;
// o.home: this is the homepage (the search icon jumps to its search box).
// The profile icon points at /login; the page script swaps it to /account
// when a signed-in session is cached.
function topBar(o = {}) {
  const skip = o.skip || 'Skip to content'
  const studies = o.company || '/company'
  let links = (o.nav || SITE_NAV).filter((n) => n && n.visible !== false && n.label && navHref(n.href))
  if (!links.length) links = [{ label: o.companyLabel || 'Company studies', href: studies }]
  const cur = o.current === true ? studies : o.current
  return (
    `<a class="px-skip" href="#main">${esc(skip)}</a>` +
    '<header class="px-bar"><nav aria-label="Site">' +
    `<a class="px-mark" href="/" aria-label="${BRAND.name} home">${cap(BRAND.wordmark.lead)}<span>${BRAND.wordmark.accent}</span></a>` +
    '<span class="px-links">' +
    links.map((n) => `<a href="${esc(navHref(n.href))}"${authAttr(n)}${cur && trimSlash(n.href) === trimSlash(cur) ? ' aria-current="page"' : ''}>${esc(n.label)}</a>`).join('') +
    '</span><span class="px-grow"></span><span class="px-tools">' +
    `<a class="px-ic px-search" href="${o.home ? '#search' : '/#search'}" aria-label="Search companies">${navIconSvg('search')}</a>` +
    THEME_BUTTON +
    `<a class="px-ic px-profile" href="/login" aria-label="Your account">${navIconSvg('profile')}</a>` +
    '</span></nav></header>'
  )
}

// The mobile tab bar: the same tabs as the app (src/lib/siteNav.js).
// tab: the key to mark current ('home' | 'companies' | 'sectors' | …).
function tabBar(tab) {
  return (
    '<nav class="px-tabs" aria-label="Main">' +
    BOTTOM_NAV.map((t) => `<a href="${t.path}"${authAttr(t)}${t.key === tab ? ' aria-current="page"' : ''}>${navIconSvg(t.key)}<span>${esc(t.short || t.label)}</span></a>`).join('') +
    '</nav>'
  )
}

// bar: false leaves out the site top bar and the mobile tab bar; tab: the
// tab-bar key to mark current.
// lang: <html lang>; alternates: [{ hreflang, href }] (hreflang links, only
// when a translated version exists); extraHead: preload + i18n CSS;
// barOpts: topBar() text and links for a translated page.
function documentHtml({ title, description, canonical, robots, og, jsonld, fontsHead, css, body, script, bar = true, lang = 'en', alternates, extraHead = '', barOpts, progress = false, tab = 'companies' }) {
  const meta = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(title)}</title>`,
    description ? `<meta name="description" content="${esc(description)}">` : '',
    canonical ? `<link rel="canonical" href="${esc(canonical)}">` : '',
    ...(alternates || []).map((a) => `<link rel="alternate" hreflang="${esc(a.hreflang)}" href="${esc(a.href)}">`),
    `<meta name="robots" content="${robots || 'index, follow, max-image-preview:large'}">`,
    `<script>${THEME_HEAD_JS}</script>`,
    `<meta name="theme-color" content="${BRAND.themeColor}">`,
    `<link rel="icon" href="${BRAND.logo.mark}" type="image/svg+xml">`,
  ]
  if (og) {
    meta.push(
      `<meta property="og:type" content="${og.type || 'website'}">`,
      `<meta property="og:site_name" content="${BRAND.name}">`,
      `<meta property="og:title" content="${esc(og.title || title)}">`,
      description ? `<meta property="og:description" content="${esc(description)}">` : '',
      canonical ? `<meta property="og:url" content="${esc(canonical)}">` : '',
      `<meta property="og:locale" content="${lang === 'en' ? 'en_IN' : `${lang}_IN`}">`,
      `<meta name="twitter:card" content="${og.image ? 'summary_large_image' : 'summary'}">`,
      `<meta name="twitter:title" content="${esc(og.title || title)}">`,
      description ? `<meta name="twitter:description" content="${esc(description)}">` : '',
    )
    if (og.image) {
      meta.push(
        `<meta property="og:image" content="${esc(og.image.url)}">`,
        og.image.type ? `<meta property="og:image:type" content="${og.image.type}">` : '',
        og.image.width ? `<meta property="og:image:width" content="${og.image.width}">` : '',
        og.image.height ? `<meta property="og:image:height" content="${og.image.height}">` : '',
        og.image.alt ? `<meta property="og:image:alt" content="${esc(og.image.alt)}">` : '',
        `<meta name="twitter:image" content="${esc(og.image.url)}">`,
        og.image.alt ? `<meta name="twitter:image:alt" content="${esc(og.image.alt)}">` : '',
      )
    }
    if (og.published) meta.push(`<meta property="article:published_time" content="${esc(og.published)}">`)
    if (og.modified) meta.push(`<meta property="article:modified_time" content="${esc(og.modified)}">`)
  }
  if (jsonld) meta.push(`<script type="application/ld+json">${jsonLd(jsonld)}</script>`)
  return (
    `<!doctype html><html lang="${lang}" data-theme="sepia"><head>` +
    meta.filter(Boolean).join('') +
    `<style>${brandCss()}</style>` +
    fontsHead +
    extraHead +
    `<style>${CHROME_CSS}${css}</style>` +
    `</head><body class="study-surface">${progress ? '<div class="px-progress" aria-hidden="true"><span></span></div>' : ''}${bar ? topBar(barOpts) : '<a class="px-skip" href="#main">Skip to content</a>'}<main id="main">${body}</main>${bar ? tabBar(tab) : ''}` +
    `<script>${script ? `${script};` : ''}${PAGE_JS};${MY_STUDIES_JS};${SIGNUP_REMINDER_JS};${COOKIE_BANNER_JS}</script></body></html>`
  )
}

// ── Data: Supabase (anon, paginated) ──────────────────────────────────

/** Network or HTTP failure talking to Supabase (retried; fails the build if it persists). */
const netError = (msg, cause) => Object.assign(new Error(msg, { cause }), { network: true })

async function rest(path, params = {}, init = {}) {
  const url = new URL(`${SUPABASE_URL}/rest/v1/${path}`)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  let res
  try {
    res = await fetch(url, {
      ...init,
      headers: { apikey: READ_KEY, Authorization: `Bearer ${READ_KEY}`, Accept: 'application/json', 'Content-Type': 'application/json', ...(init.headers || {}) },
      signal: AbortSignal.timeout(20000),
    })
  } catch (e) {
    throw netError(`${path}: ${e?.cause?.code || e?.name || 'network error'} ${e?.message || ''}`.trim(), e)
  }
  if (!res.ok) throw netError(`${path}: HTTP ${res.status} ${(await res.text().catch(() => '')).slice(0, 300)}`)
  let body
  try {
    body = await res.json()
  } catch (e) {
    throw netError(`${path}: response body was not JSON (${e.message})`, e)
  }
  // Copy stored in Supabase may say {{brand}} instead of the name (see
  // docs/RENAME.md); fill it in for every row before anything renders.
  return applyBrandDeep(body)
}

// Retries after 5 s, 15 s and 30 s. An empty result (0 published studies) is
// a success — only network / HTTP errors are retried.
const RETRY_DELAYS_MS = [5000, 15000, 30000]

async function withRetries(load) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await load()
    } catch (e) {
      if (!e?.network || attempt >= RETRY_DELAYS_MS.length) throw e
      const wait = RETRY_DELAYS_MS[attempt]
      warn(`Supabase read failed (${e.message}). Retry ${attempt + 1}/${RETRY_DELAYS_MS.length} in ${wait / 1000}s…`)
      await new Promise((r) => setTimeout(r, wait))
    }
  }
}

/** Every row the anon role may read, 1000 at a time. */
async function all(table, params = {}) {
  const out = []
  for (let offset = 0; ; offset += 1000) {
    const page = await rest(table, { select: '*', order: 'id', ...params, limit: '1000', offset: String(offset) })
    out.push(...page)
    if (page.length < 1000) return out
  }
}

/**
 * Like all(), but a table/view that does not exist yet (its migration has
 * not been run) reads as empty with a warning instead of failing the build.
 * Used for study_kpis_latest (studies_v7_kpis.sql), study_chart_settings
 * (studies_v8_charts.sql), study_dials (studies_v9_dials.sql) and the
 * home_whats_new view (studies_v4_site_content.sql).
 */
const MIGRATION_FOR = {
  study_kpis_latest: ['studies_v7_kpis.sql', 'Key metrics are skipped'],
  study_chart_settings: ['studies_v8_charts.sql', 'Charts use their default titles'],
  study_dials: ['studies_v9_dials.sql', 'Dials are generated from the data'],
  home_whats_new: ['studies_v4_site_content.sql', "The homepage What's new list is skipped"],
  study_translations: ['studies_v10_i18n.sql', 'No translated pages are built'],
  global_breadth: ['global_breadth.sql', 'The US and UK Market Overview panels are hidden'],
}
async function allIfExists(table, params = {}, load = all) {
  try {
    return await load(table, params)
  } catch (e) {
    if (/HTTP 404|PGRST205|42P01|does not exist|Could not find the table/i.test(e?.message || '')) {
      const [file, effect] = MIGRATION_FOR[table] || ['the latest studies_v*.sql', 'It is skipped']
      warn(`${table} is not in the database yet (run scripts/sql/${file}). ${effect}.`)
      return []
    }
    throw e
  }
}

// site_content keys per supported language (rpc site_content_published has no prefix match).
const I18N_SITE_KEYS = ['ml', 'hi', 'ta'].flatMap((l) => [`i18n.${l}.site.labels`, `i18n.${l}.company.directory`, `i18n.${l}.switcher`])

const groupBy = (rows, key) => {
  const m = new Map()
  for (const r of rows) {
    const k = r[key]
    if (!m.has(k)) m.set(k, [])
    m.get(k).push(r)
  }
  return m
}

async function loadLive(withMediaBase) {
  const companies = await all('study_companies', { status: 'eq.published', order: 'updated_at.desc,id' })
  const ids = new Set(companies.map((c) => c.id))
  const tables = {
    sources: ['study_sources'],
    founders: ['study_founders'],
    timeline: ['study_timeline'],
    products: ['study_products'],
    tam: ['study_tam'],
    developments: ['study_developments'],
    risks: ['study_risks'],
    watch_items: ['study_watch_items'],
    financial_periods: ['study_financials_latest', { order: 'study_company_id,period_end' }],
    segment_periods: ['study_segments_latest', { order: 'study_company_id,period_end' }],
    shareholding: ['study_shareholding_latest', { order: 'study_company_id,period_end' }],
    ownership_changes: ['study_ownership_changes'],
    period_notes: ['study_period_notes'],
    kpi_periods: ['study_kpis_latest', { order: 'study_company_id,period_end,period_type,metric_key' }, allIfExists],
    chart_settings: ['study_chart_settings', { order: 'study_company_id,sort_order,chart_key' }, allIfExists],
    dials: ['study_dials', { order: 'study_company_id,sort_order,code' }, allIfExists],
  }
  const entries = await Promise.all(Object.entries(tables).map(async ([k, [t, p, load = all]]) => [k, groupBy((await load(t, p)).filter((r) => ids.has(r.study_company_id)), 'study_company_id')]))
  const child = Object.fromEntries(entries)

  const [mediaRows, seriesRows, links, siteRows, whatsNew, translations, marketRows, breadthRows] = await Promise.all([
    all('study_media'),
    all('study_series', { is_active: 'eq.true', order: 'sort_order,id' }),
    all('study_company_series', { order: 'series_id' }),
    rest('rpc/site_content_published', {}, {
      method: 'POST',
      body: JSON.stringify({
        p_keys: [
          'site.labels', 'study.sections', 'site.disclaimer', 'home.sections', 'company.directory', 'home.hero', 'home.value_props', 'site.brand', 'site.nav', 'site.footer',
          'home.popular', 'home.nav_cards', 'home.library', 'study.glossary',
          // Translations: the published 'i18n.*' keys (one set per supported language).
          'i18n.languages', ...I18N_SITE_KEYS,
        ],
      }),
    }),
    // Homepage "What's new": newest first, 8 rows (one page, so rest() not all()).
    allIfExists('home_whats_new', { select: '*', order: 'date.desc.nullslast,id', limit: '8' }, rest),
    // Published translations only (RLS returns published rows of public studies).
    allIfExists('study_translations', { status: 'eq.published' }),
    // Homepage Market Overview: the latest market_internals row. Figures are
    // as of this build; the daily pipeline's publish commit rebuilds the site
    // after market_internals updates, and the page prints the as-of date.
    allIfExists(
      'market_internals',
      { select: 'date,nifty_close,nifty_change_1d,advances,declines,new_52w_highs,new_52w_lows,above_ma30w_pct', order: 'date.desc', limit: '1' },
      rest,
    ),
    // Market Overview US / UK panels: the newest global_breadth row per
    // market (filled nightly by scripts/fetch_global_breadth.py). A missing
    // table just hides those panels.
    allIfExists('global_breadth', BREADTH_QUERY, rest),
  ])
  const media = new Map(mediaRows.map((m) => [m.id, withMediaBase(m, MEDIA_BASE)]))
  const site = Object.fromEntries(siteRows.map((r) => [r.key, r.value]))
  const m0 = (id) => (id ? media.get(id) || null : null)
  if (site['home.hero']) site['home.hero'] = { ...site['home.hero'], image: m0(site['home.hero'].image_id) }
  if (site['home.library']) site['home.library'] = { ...site['home.library'], image: m0(site['home.library'].image_id) }

  const m = (id) => (id ? media.get(id) || null : null)
  const studies = companies.map((c) => {
    const rows = (k) => child[k].get(c.id) || []
    const img = (list) => list.map((r) => ({ ...r, image: m(r.image_id) }))
    return {
      company: { ...c, hero_image: m(c.hero_image_id), card_image: m(c.card_image_id), logo_image: m(c.logo_image_id) },
      sources: rows('sources'),
      founders: img(rows('founders')),
      timeline: img(rows('timeline')),
      products: img(rows('products')),
      tam: rows('tam'),
      developments: rows('developments'),
      risks: rows('risks'),
      watch_items: rows('watch_items'),
      financial_periods: rows('financial_periods'),
      segment_periods: rows('segment_periods'),
      shareholding: rows('shareholding'),
      ownership_changes: rows('ownership_changes'),
      period_notes: rows('period_notes'),
      kpi_periods: rows('kpi_periods'),
      chart_settings: rows('chart_settings'),
      dials: rows('dials'),
    }
  })
  const counts = new Map()
  for (const l of links) if (ids.has(l.study_company_id)) counts.set(l.series_id, (counts.get(l.series_id) || 0) + 1)
  const series = seriesRows.map((s) => ({ ...s, image: m(s.image_id), study_count: counts.get(s.id) || 0 })).filter((s) => s.study_count > 0)
  return { studies, series, site, whatsNew, market: marketRows[0] || null, breadth: latestBreadth(breadthRows), translations: translations.filter((r) => ids.has(r.study_company_id)) }
}

// ── Data: fixtures (local test) ───────────────────────────────────────

async function loadFixtures(server) {
  const fx = await server.ssrLoadModule('/src/components/study/__fixtures__/sample-study.js')
  // Fixture media point at example.com. Make real local files with sharp
  // (a devDependency) so images load when scratch/site is served.
  const { default: sharp } = await import('sharp')
  const made = new Map()
  const COLORS = ['#3F6E5A', '#7A5C3E', '#2F4F6F', '#6B3F5E', '#55603A']
  async function localise(media) {
    if (!media?.variants) return media
    const variants = []
    for (const v of media.variants) {
      const file = v.path.split('/').pop()
      const local = `/media/${file}`
      if (!made.has(file)) {
        const w = Number(v.width) || 400
        const h = Math.max(1, Math.round((w * (media.height || 1)) / (media.width || 1)))
        const c = COLORS[made.size % COLORS.length]
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="#E9E4D6"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w * (media.focal_x ?? 0.5)}" cy="${h * (media.focal_y ?? 0.5)}" r="${Math.min(w, h) / 10}" fill="#fff" opacity=".7"/></svg>`
        const fmt = v.format === 'jpeg' || /\.jpe?g$/.test(file) ? 'jpeg' : v.format || 'png'
        mkdirSync(resolve(OUT, 'media'), { recursive: true })
        await sharp(Buffer.from(svg)).toFormat(fmt, { quality: 70 }).toFile(resolve(OUT, 'media', file))
        made.set(file, true)
      }
      variants.push({ ...v, path: local })
    }
    return { ...media, variants, storage_path: variants[variants.length - 1]?.path }
  }
  async function localiseStudy(s, status = 'published') {
    const c = s.company
    const withImgs = async (rows) => Promise.all((rows || []).map(async (r) => ({ ...r, image: await localise(r.image) })))
    return {
      ...s,
      company: { ...c, status, hero_image: await localise(c.hero_image), card_image: await localise(c.card_image), logo_image: await localise(c.logo_image) },
      founders: await withImgs(s.founders),
      products: await withImgs(s.products),
      timeline: await withImgs(s.timeline),
    }
  }
  const studies = [await localiseStudy(fx.sampleStudyInr), await localiseStudy(fx.sampleStudyUsd), await localiseStudy(fx.sampleStudyMinimal)]
  studies[0].company.card_image = await localise(fx.mediaProduct)
  const series = await Promise.all(
    fx.sampleHome.series.filter((s) => s.is_active !== false).map(async (s) => ({ ...s, image: await localise(s.image) })),
  )
  return {
    studies,
    series,
    site: {
      'site.labels': fx.sampleLabels,
      'study.sections': fx.sampleSectionTitles,
      'home.sections': fx.sampleHome.sections,
      'home.hero': fx.sampleHome.hero,
      'home.value_props': fx.sampleHome.valueProps,
      'site.brand': fx.sampleHome.brand,
      'site.nav': fx.sampleHome.nav,
      'site.footer': fx.sampleHome.footer,
      'home.popular': fx.sampleHome.popular,
      ...fx.sampleI18nSite,
    },
    whatsNew: fx.sampleHome.whatsNew,
    market: fx.sampleHome.market || null,
    breadth: latestBreadth(fx.sampleHome.breadth || []),
    // One study fully translated, one partly (its /ml page must be skipped).
    translations: JSON.parse(readFileSync(resolve(ROOT, 'src/components/study/__fixtures__/sample-translations.json'), 'utf8')),
  }
}

// ── Sitemap ───────────────────────────────────────────────────────────

function updateSitemap(entries) {
  const path = resolve(OUT, 'sitemap.xml')
  let xml = existsSync(path)
    ? readFileSync(path, 'utf8')
    : FIXTURES && existsSync(resolve(ROOT, 'public/sitemap.xml'))
      ? readFileSync(resolve(ROOT, 'public/sitemap.xml'), 'utf8')
      : '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n</urlset>\n'
  // public/sitemap.xml and public/robots.txt write the site origin as
  // {{brand_url}} so a rename needs no edit there; fill it in here.
  xml = applyBrand(xml)
  const robots = resolve(OUT, 'robots.txt')
  if (existsSync(robots)) writeFileSync(robots, applyBrand(readFileSync(robots, 'utf8')))
  let added = 0
  const block = entries
    .filter((e) => {
      if (e.replace && xml.includes(`<loc>${e.loc}</loc>`)) {
        // Refresh lastmod + priority of an entry that is already listed (the "/" row).
        const start = xml.indexOf(`<loc>${e.loc}</loc>`)
        const open = xml.lastIndexOf('<url>', start)
        const close = xml.indexOf('</url>', start)
        if (open !== -1 && close !== -1) {
          const row = `<url>\n    <loc>${esc(e.loc)}</loc>\n${e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>\n` : ''}    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>`
          xml = xml.slice(0, open) + row + xml.slice(close + '</url>'.length)
        }
        return false
      }
      if (xml.includes(`<loc>${e.loc}</loc>`)) return false
      added++
      return true
    })
    .map(
      (e) =>
        `  <url>\n    <loc>${esc(e.loc)}</loc>\n${e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>\n` : ''}    <changefreq>${e.changefreq}</changefreq>\n    <priority>${e.priority}</priority>\n  </url>\n`,
    )
    .join('')
  if (!/<\/urlset>/.test(xml)) xml += '\n</urlset>\n'
  xml = xml.replace(/<\/urlset>\s*$/, `${block}</urlset>\n`)
  writeFileSync(path, xml, 'utf8')
  return added
}

// ── Sign-up reminder ──────────────────────────────────────────────────

// scripts/static/signup-reminder.js, minus its comment lines (inlined on
// every page documentHtml writes): a guest gets a "create a free account"
// card every 2 minutes. Studies themselves are open to everyone.
const SIGNUP_REMINDER_JS = readFileSync(resolve(ROOT, 'scripts/static/signup-reminder.js'), 'utf8')
  .replace(/^\s*\/\/.*$/gm, '')
  .replace(/\n\s*/g, '\n')
  .replace('__PX_SIGNUP_KEY__', storageKey('signup-next', '-'))
  .trim()

// scripts/static/cookie-banner.js, same treatment: "Accept all" /
// "Necessary only", the same key as the app's CookieBanner.jsx.
const COOKIE_BANNER_JS = readFileSync(resolve(ROOT, 'scripts/static/cookie-banner.js'), 'utf8')
  .replace(/^\s*\/\/.*$/gm, '')
  .replace(/\n\s*/g, '\n')
  .replace('__PX_COOKIE_KEY__', storageKey('cookies_accepted', '_'))
  .trim()

// scripts/static/my-studies.js, same treatment: Follow / Save on study
// pages and directory cards, synced to the account when signed in.
const MY_STUDIES_JS = readFileSync(resolve(ROOT, 'scripts/static/my-studies.js'), 'utf8')
  .replace(/^\s*\/\/.*$/gm, '')
  .replace(/\n\s*/g, '\n')
  .replace('__PX_MY_KEY__', storageKey('mystudies', '-'))
  .replace('__PX_READ_KEY__', storageKey('reading', '-'))
  .trim()

/** The inline script of a study page: terminal.js as pxTerm(). */
function studyScript(terminalJs) {
  return `window.pxTerm=function(){${terminalJs}};pxTerm()`
}

// ── Main ──────────────────────────────────────────────────────────────

if (!FIXTURES) {
  if (!SUPABASE_URL || !ANON_KEY) {
    loud('Supabase URL / anon key missing in the build environment.')
    process.exit(0)
  }
  if (!existsSync(resolve(OUT, 'index.html'))) {
    loud(`${OUT}/index.html not found — did vite build run?`)
    process.exit(0)
  }
}

const { createServer } = await import('vite')
const { default: react } = await import('@vitejs/plugin-react')
const server = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  plugins: [react()],
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
})

let exitCode = 0
try {
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { createElement } = await import('react')
  const C = await server.ssrLoadModule('/src/components/study/index.js')
  const css = minifyCss(readFileSync(resolve(ROOT, 'src/styles/study.css'), 'utf8'))
  // Homepage + sector index styles: only on the homepage and /company pages.
  const homeCss = minifyCss(readFileSync(resolve(ROOT, 'src/styles/home.css'), 'utf8'))

  let data
  try {
    data = FIXTURES ? await loadFixtures(server) : await withRetries(() => loadLive(C.withMediaBase))
  } catch (e) {
    // Fail the build: Netlify then keeps the previous deploy (with its study
    // pages) live. Exiting 0 would ship a deploy without them.
    exitCode = 1
    if (e?.network) {
      loud(
        `Studies prerender: Supabase unreachable after ${RETRY_DELAYS_MS.length} retries — failing build to keep previous deploy live. ` +
          `Set STUDIES_PRERENDER=0 only if you accept study pages going offline.\n  Last error: ${e.message}`,
      )
    } else {
      loud(`Studies prerender: could not assemble study data — failing build to keep previous deploy live.\n  ${e?.stack || e}`)
    }
    throw Object.assign(new Error('data'), { handled: true })
  }
  const { studies, series, site, whatsNew = [], market = null, breadth = latestBreadth([]) } = data
  const labels = site['site.labels'] || undefined
  const sectionTitles = site['study.sections'] || undefined
  const discRaw = site['site.disclaimer']
  const disclaimer = typeof discRaw === 'string' ? discRaw : discRaw?.text
  // ── image check ──
  // Story pages show an image only when hasMedia() passes (alt text, credit,
  // width, height, a file). A card or hero image that is set but fails it
  // silently shows nothing there, so name the missing field. Warning only.
  const imageRows = []
  for (const s of studies) {
    const c = s.company
    for (const [kind, id, media] of [['card', c.card_image_id, c.card_image], ['hero', c.hero_image_id, c.hero_image]]) {
      if (!id) {
        imageRows.push({ slug: c.slug, kind, id: null, story: null, card: null, missing: [] })
        continue
      }
      const missing = C.mediaProblems(media)
      imageRows.push({ slug: c.slug, kind, id, story: missing.length === 0, card: C.hasCardMedia(media, c.name), missing })
      if (missing.length) {
        warn(`${c.slug}: ${kind} image ${id} will not show on the study page — missing ${missing.join(', ')}${C.hasCardMedia(media, c.name) ? ' (card previews still show it)' : ''}.`)
      }
    }
  }
  if (IMAGE_REPORT) {
    const cell = (r) => (r.id ? `${r.id.slice(0, 8)}… story:${r.story ? 'yes' : 'NO'} card:${r.card ? 'yes' : 'NO'}${r.missing.length ? ` (missing ${r.missing.join(', ')})` : ''}` : '—')
    console.log(`${TAG} image report`)
    console.log('slug | card_image | hero_image')
    for (const slug of [...new Set(imageRows.map((r) => r.slug))]) {
      const card = imageRows.find((r) => r.slug === slug && r.kind === 'card')
      const hero = imageRows.find((r) => r.slug === slug && r.kind === 'hero')
      console.log(`${slug} | ${cell(card)} | ${cell(hero)}`)
    }
  }

  const fonts = loadFonts()
  THEME_BUTTON = renderToStaticMarkup(createElement(C.ThemeButton))

  mkdirSync(resolve(OUT, 'company'), { recursive: true })
  if (!FIXTURES) log(`reading studies with the ${READ_KEY === ANON_KEY ? 'anon' : 'service'} key`)
  const fatal = []
  const sizes = []
  const sitemap = []

  // ── translated pages (/ml/company/…) ──
  // Built FIRST, so the English pages link (hreflang, switcher) only to
  // translated pages that were actually written. Nothing here is fatal: a
  // problem is a WARNING and that page is skipped; English is unaffected.
  const enLabels = C.resolveLabels(site, 'en')
  const i18nCss = minifyCss(readFileSync(resolve(ROOT, 'src/styles/study-i18n.css'), 'utf8'))
  const langs = (Array.isArray(site['i18n.languages']) ? site['i18n.languages'] : []).filter((l) => l?.enabled && C.i18n.I18N_LANGS.includes(l?.code))
  const trByStudy = groupBy(data.translations || [], 'study_company_id')
  const builtLang = new Map() // lang code → Set of slugs with a translated page
  const langDirs = [] // [{ L, studies }] for the translated directories
  for (const L of langs) {
    const code = L.code
    const prefix = `/${code}`
    const built = new Set()
    builtLang.set(code, built)
    const labelsL = C.resolveLabels(site, code)
    const sectionsL = { ...(sectionTitles || {}), ...C.resolveSectionTitles(site, code) }
    const notice = site[`i18n.${code}.switcher`]?.notice
    const translated = []
    for (const s of studies) {
      const c = s.company
      const slug = c.slug
      if (!slug) continue
      try {
        const rows = (trByStudy.get(c.id) || []).filter((r) => r.lang === code && r.status === 'published')
        const states = await C.i18n.classify(C.i18n.englishUnits(s), rows, code)
        const missing = states.filter((x) => C.i18n.isRequiredUnit(x.unit) && x.state !== 'published')
        if (missing.length) {
          const what = missing.map((x) => `${x.unit.title || x.unit.field} (${x.state === 'stale' ? 'stale' : 'missing'})`)
          log(`${code}/company/${slug}: not built — ${missing.length} required text(s) not published and fresh: ${what.slice(0, 12).join(', ')}${what.length > 12 ? ` and ${what.length - 12} more` : ''}`)
          continue
        }
        const { study: tr } = await C.i18n.applyTranslations(s, rows, { lang: code })
        const tc = tr.company
        const links = [
          { lang: 'en', name: 'English', href: `/company/${encodeURIComponent(slug)}` },
          { lang: code, name: L.name || code, href: `${prefix}/company/${encodeURIComponent(slug)}`, current: true },
        ]
        const pageProps = { study: tr, labels: labelsL, sectionTitles: sectionsL, disclaimer: labelsL.disclaimer || disclaimer, lang: code, languages: links, notice, path: `${prefix}/company/${encodeURIComponent(slug)}`, related: C.relatedStudies(studies, c) }
        // The whole study, open to everyone (guests included).
        const body = C.withUi({ lang: code, labels: labelsL, prefix }, () =>
          renderToStaticMarkup(createElement(C.StudyPage, { ...pageProps, part: 'all' })),
        )
        if (!body || body.length < 200 || !/<h1\b/.test(body)) throw new Error(`rendered empty (${body?.length ?? 0} bytes)`)
        const canonical = `${SITE}${prefix}/company/${encodeURIComponent(slug)}`
        const enUrl = `${SITE}/company/${encodeURIComponent(slug)}`
        const description = clip(has(tc.summary) ? tc.summary : tc.story_hook || tc.headline || c.name)
        const image = shareImage(c.hero_image) || shareImage(c.card_image)
        const pageTitle = C.withUi({ lang: code, labels: labelsL }, () => C.t('study_page_title', { name: c.name }))
        const page = documentHtml({
          title: `${pageTitle} | ${BRAND.name}`,
          description,
          canonical,
          lang: code,
          alternates: [
            { hreflang: 'en', href: enUrl },
            { hreflang: code, href: canonical },
            { hreflang: 'x-default', href: enUrl },
          ],
          fontsHead: fonts.head,
          extraHead: `<link rel="preload" as="font" type="font/woff2" href="${I18N_FONT}" crossorigin><script>${LANG_PREF_JS}</script>`,
          css: css + i18nCss,
          barOpts: { nav: [{ label: labelsL.nav_company_studies || C.UI_DEFAULTS.nav_company_studies, href: `${prefix}/company` }], company: `${prefix}/company`, companyLabel: labelsL.nav_company_studies || C.UI_DEFAULTS.nav_company_studies, skip: labelsL.skip_to_content || C.UI_DEFAULTS.skip_to_content },
          script: studyScript(C.TERMINAL_JS),
          progress: true,
          og: { type: 'article', title: pageTitle, image, published: c.published_at, modified: c.updated_at },
          jsonld: studyLd({
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: clip(has(tc.headline) ? tc.headline : c.name, 110),
            description,
            ...(image ? { image: [image.url] } : {}),
            ...(c.published_at ? { datePublished: c.published_at } : {}),
            ...(c.updated_at ? { dateModified: c.updated_at } : {}),
            author: { '@type': 'Organization', name: `${BRAND.research}`, url: SITE },
            publisher: { '@type': 'Organization', name: `${BRAND.research}`, url: SITE, logo: { '@type': 'ImageObject', url: `${SITE}${BRAND.logo.pwa512}` } },
            mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
            about: { '@type': 'Organization', name: c.name, ...(has(c.website) ? { url: c.website } : {}) },
            inLanguage: code,
            translationOfWork: { '@type': 'Article', '@id': enUrl },
          }, {
            html: body,
            crumbs: [
              { name: BRAND.name, url: `${SITE}/` },
              { name: labelsL.nav_company_studies || C.UI_DEFAULTS.nav_company_studies, url: `${SITE}${prefix}/company` },
              { name: c.name, url: canonical },
            ],
          }),
          body,
        })
        const dir = resolve(OUT, code, 'company', slug)
        mkdirSync(dir, { recursive: true })
        writeFileSync(resolve(dir, 'index.html'), page, 'utf8')
        sizes.push([`${code}/company/${slug}/index.html`, Buffer.byteLength(page)])
        sitemap.push({ loc: canonical, lastmod: String(c.updated_at || '').slice(0, 10) || null, changefreq: 'weekly', priority: '0.6' })
        built.add(slug)
        translated.push(tr)
      } catch (e) {
        warn(`${code}/company/${slug}: translated page skipped — ${e?.message || e}`)
      }
    }
    langDirs.push({ L, labelsL, notice, studies: translated })
    log(`${code}: ${built.size} of ${studies.length} stud${studies.length === 1 ? 'y' : 'ies'} translated`)
  }
  /** Switcher links for an English page, or undefined when no translation was built. */
  const enSwitch = (pathFor, has_) => {
    const others = langs.filter((L) => has_(L.code))
    if (!others.length) return undefined
    return [{ lang: 'en', name: 'English', href: pathFor(''), current: true }, ...others.map((L) => ({ lang: L.code, name: L.name || L.code, href: pathFor(`/${L.code}`) }))]
  }
  const enAlternates = (path, has_) => {
    const others = langs.filter((L) => has_(L.code))
    if (!others.length) return undefined
    return [{ hreflang: 'en', href: `${SITE}${path}` }, ...others.map((L) => ({ hreflang: L.code, href: `${SITE}/${L.code}${path}` })), { hreflang: 'x-default', href: `${SITE}${path}` }]
  }

  // term → [{ slug, name, headline }]: which English studies use each glossary term.
  const glossaryUsage = new Map()
  // ── study pages ──
  for (const s of studies) {
    const c = s.company
    const slug = c.slug
    let html
    try {
      const sw = enSwitch((pre) => `${pre}/company/${encodeURIComponent(slug)}`, (code) => builtLang.get(code)?.has(slug))
      const pageProps = { study: s, labels, sectionTitles, disclaimer, lang: 'en', languages: sw, path: `/company/${encodeURIComponent(slug)}`, related: C.relatedStudies(studies, c) }
      // The whole study, open to everyone (guests included).
      html = C.withUi({ lang: 'en', labels: enLabels }, () => renderToStaticMarkup(createElement(C.StudyPage, { ...pageProps, part: 'all' })))
      const gl = glossaryScript(C, html, site['study.glossary'], C.withUi({ lang: 'en', labels: enLabels }, () => C.t('gl_label')), C.withUi({ lang: 'en', labels: enLabels }, () => C.t('gl_more')))
      html += gl.script
      for (const g of gl.terms) {
        if (!glossaryUsage.has(g.t)) glossaryUsage.set(g.t, [])
        glossaryUsage.get(g.t).push({ slug, name: c.name, headline: c.headline })
      }
    } catch (e) {
      fatal.push(`${slug || c.id}: render threw — ${e?.stack || e}`)
      continue
    }
    if (!slug || !html || html.length < 200 || !/<h1\b/.test(html)) {
      fatal.push(`${slug || c.id}: rendered empty (${html?.length ?? 0} bytes)`)
      continue
    }
    const canonical = `${SITE}/company/${encodeURIComponent(slug)}`
    const description = clip(has(c.summary) ? c.summary : c.story_hook || c.headline || `${c.name}: a ${BRAND.name} company study.`)
    const image = shareImage(c.hero_image) || shareImage(c.card_image)
    const headline = clip(has(c.headline) ? c.headline : c.name, 110)
    const alternates = enAlternates(`/company/${encodeURIComponent(slug)}`, (code) => builtLang.get(code)?.has(slug))
    const defaultHref = builtLang.get(DEFAULT_LANG)?.has(slug) ? `/${DEFAULT_LANG}/company/${encodeURIComponent(slug)}` : null
    const page = documentHtml({
      extraHead: defaultHref ? `<script>${langRedirectJs(defaultHref)}</script>` : alternates ? `<script>${LANG_PREF_JS}</script>` : '',
      title: `${c.name} — Company Study | ${BRAND.name}`,
      description,
      canonical,
      alternates,
      fontsHead: fonts.head,
      css: alternates ? css + i18nCss : css,
      // Dials, drawers, chips and tooltips (charts/terminal.js).
      script: studyScript(C.TERMINAL_JS),
      progress: true,
      barOpts: { current: true },
      og: { type: 'article', title: `${c.name} — Company Study`, image, published: c.published_at, modified: c.updated_at },
      jsonld: studyLd({
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline,
        description,
        ...(image ? { image: [image.url] } : {}),
        ...(c.published_at ? { datePublished: c.published_at } : {}),
        ...(c.updated_at ? { dateModified: c.updated_at } : {}),
        author: { '@type': 'Organization', name: `${BRAND.research}`, url: SITE },
        publisher: { '@type': 'Organization', name: `${BRAND.research}`, url: SITE, logo: { '@type': 'ImageObject', url: `${SITE}${BRAND.logo.pwa512}` } },
        mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
        about: { '@type': 'Organization', name: c.name, ...(has(c.website) ? { url: c.website } : {}) },
        inLanguage: 'en',
      }, {
        html,
        crumbs: [
          { name: BRAND.name, url: `${SITE}/` },
          { name: site['company.directory']?.title || 'Company studies', url: `${SITE}/company` },
          { name: c.name, url: canonical },
        ],
      }),
      body: html,
    })
    const dir = resolve(OUT, 'company', slug)
    mkdirSync(dir, { recursive: true })
    writeFileSync(resolve(dir, 'index.html'), page, 'utf8')
    sizes.push([`company/${slug}/index.html`, Buffer.byteLength(page)])
    sitemap.push({ loc: canonical, lastmod: String(c.updated_at || '').slice(0, 10) || null, changefreq: 'weekly', priority: '0.8' })
  }

  // ── directory ──
  // Featured first, then newest — the same order as StudyDirectory, so
  // cards[0] is the lead study and its image is the og:image.
  const dirStudies = studies
    .filter((s) => s.company?.slug)
    .sort(
      (a, b) =>
        Number(Boolean(b.company.featured)) - Number(Boolean(a.company.featured)) ||
        String(b.company.updated_at || '').localeCompare(String(a.company.updated_at || '')),
    )
  const cards = dirStudies.map((s) => s.company)
  const newestUpdated = dirStudies.map((s) => String(s.company.updated_at || '')).sort().pop() || ''
  const dirText = site['company.directory'] || {}
  const homeSec = site['home.sections'] || {}
  const dirTitle = dirText.title || 'Company studies'
  const dirIntro = dirText.intro || 'Long-form studies of listed companies: how they started, what they make, how the numbers have moved and what we are watching. Research, not recommendations.'
  const dirSwitch = enSwitch((pre) => `${pre}/company`, (code) => builtLang.get(code)?.size > 0)
  const dirAlternates = enAlternates('/company', (code) => builtLang.get(code)?.size > 0)
  const dirBody = renderToStaticMarkup(
    createElement(
      C.StudyLayout,
      { width: 'wide', lang: 'en' },
      createElement(
        C.StudyDirectory,
        { title: dirTitle, intro: dirIntro, listTitle: dirText.list_title || 'All studies', allLabel: dirText.filter_all || 'All', empty: dirText.empty, studies: dirStudies, labels, switcher: dirSwitch ? createElement(C.LangSwitch, { links: dirSwitch }) : null },
        createElement('div', { className: 'wrap secs' }, createElement(C.SeriesList, { title: homeSec.popular_series?.title || 'Series', series, labels })),
      ),
    ),
  )
  const dirPage = documentHtml({
    title: `${dirTitle} | ${BRAND.name}`,
    description: clip(dirIntro),
    canonical: `${SITE}/company`,
    alternates: dirAlternates,
    extraHead: dirAlternates ? `<script>${LANG_PREF_JS}</script>` : '',
    fontsHead: fonts.head,
    css: css + homeCss + (dirAlternates ? i18nCss : ''),
    barOpts: { current: true },
    og: { type: 'website', title: dirTitle, image: shareImage(cards[0]?.card_image) || shareImage(cards[0]?.hero_image) },
    jsonld: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: dirTitle,
      url: `${SITE}/company`,
      publisher: { '@type': 'Organization', name: `${BRAND.research}`, url: SITE },
      hasPart: cards.map((c) => ({ '@type': 'Article', headline: clip(c.headline || c.name, 110), url: `${SITE}/company/${encodeURIComponent(c.slug)}` })),
    },
    body: dirBody,
  })
  writeFileSync(resolve(OUT, 'company/index.html'), dirPage, 'utf8')
  sizes.push(['company/index.html', Buffer.byteLength(dirPage)])
  sitemap.unshift({ loc: `${SITE}/company`, lastmod: newestUpdated.slice(0, 10) || null, changefreq: 'weekly', priority: '0.7' })

  // ── homepage (served at "/" by a netlify.toml rewrite) ──
  // Copy comes from site_content; these defaults only cover keys that are
  // missing or empty, the same pattern as dirTitle / dirIntro above.
  const brand = { name: `${BRAND.name}`, tagline: 'Carefully researched company studies, built from filings.', ...(site['site.brand'] || {}) }
  // Hero, sections, nav cards, library and popular defaults live in
  // src/components/study/homeConfig.js (shared with the admin preview).
  const heroSc = C.heroCopy(site['home.hero'])
  const homeSections = C.homeSections(site['home.sections'])
  const homeSite = {
    'site.brand': brand,
    'site.nav': site['site.nav'] || [],
    'home.hero': site['home.hero'] || {},
    'home.value_props': site['home.value_props'] || [],
    'home.sections': site['home.sections'] || {},
    'home.popular': site['home.popular'] || [],
    'home.nav_cards': site['home.nav_cards'] || [],
    'home.library': site['home.library'] || {},
    'site.footer': site['site.footer'] || {},
  }
  // Search index for the homepage's study search (fetched on first focus).
  writeFileSync(resolve(OUT, 'studies-index.json'), JSON.stringify(C.searchIndex(dirStudies)), 'utf8')
  try {
    const homeBody = renderToStaticMarkup(createElement(C.HomePage, { site: homeSite, studies: dirStudies, series, whatsNew, labels, disclaimer, market, breadth }))
    if (!homeBody || (homeBody.match(/<h1[ >]/g) || []).length !== 1) {
      fatal.push(`homepage: rendered without exactly one <h1> (${homeBody?.length ?? 0} bytes)`)
    } else {
      const featured = C.featuredStudy(dirStudies, heroSc)?.company
      const homeImage = shareImage(heroSc.image) || shareImage(featured?.hero_image) || shareImage(featured?.card_image)
      const homeTitle = `${brand.name} — ${brand.tagline}`
      // Tagline alone is a few words; add the directory intro (both are
      // site_content copy) so the meta description says what the site is.
      const homeDesc = clip([brand.tagline, dirIntro].filter(has).join(' '))
      const homePage = documentHtml({
        title: homeTitle,
        description: homeDesc,
        canonical: `${SITE}/`,
        fontsHead: fonts.head,
        css: css + homeCss,
        barOpts: { home: true },
        tab: 'home',
        og: { type: 'website', title: homeTitle, image: homeImage },
        jsonld: {
          '@context': 'https://schema.org',
          '@graph': [
            orgLd(),
            { '@type': 'WebSite', '@id': `${SITE}/#website`, name: brand.name, description: homeDesc, url: `${SITE}/`, publisher: { '@id': ORG_ID } },
            {
              '@type': 'ItemList',
              name: homeSections.sec.latest_studies.title || brand.name,
              itemListElement: dirStudies.map((st, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/company/${encodeURIComponent(st.company.slug)}`, name: st.company.name })),
            },
          ],
        },
        body: homeBody,
      })
      writeFileSync(resolve(OUT, 'studies-home.html'), homePage, 'utf8')
      sizes.push(['studies-home.html', Buffer.byteLength(homePage)])
      sitemap.unshift({ loc: `${SITE}/`, lastmod: newestUpdated.slice(0, 10) || null, changefreq: 'daily', priority: '1.0', replace: true })
    }
  } catch (e) {
    fatal.push(`homepage: render threw — ${e?.stack || e}`)
  }

  // ── translated directories (/ml/company) ──
  for (const { L, labelsL, notice, studies: trStudies } of langDirs) {
    if (!trStudies.length) continue
    const code = L.code
    const prefix = `/${code}`
    try {
      const dt = { ...dirText, ...(site[`i18n.${code}.company.directory`] || {}) }
      const title = dt.title || dirTitle
      const intro = dt.intro || dirIntro
      const sorted = trStudies.slice().sort(
        (a, b) => Number(Boolean(b.company.featured)) - Number(Boolean(a.company.featured)) || String(b.company.updated_at || '').localeCompare(String(a.company.updated_at || '')),
      )
      const links = [
        { lang: 'en', name: 'English', href: '/company' },
        { lang: code, name: L.name || code, href: `${prefix}/company`, current: true },
      ]
      const body = C.withUi({ lang: code, labels: labelsL, prefix }, () =>
        renderToStaticMarkup(
          createElement(
            C.StudyLayout,
            { width: 'wide', lang: code },
            createElement(C.StudyDirectory, {
              title,
              intro,
              listTitle: dt.list_title || C.t('all_studies'),
              allLabel: dt.filter_all || 'All',
              empty: dt.empty,
              studies: sorted,
              labels: labelsL,
              switcher: createElement(C.LangSwitch, { links }),
              notice: has(notice) ? createElement(C.LangNotice, { text: notice }) : null,
            }),
          ),
        ),
      )
      const canonical = `${SITE}${prefix}/company`
      const page = documentHtml({
        title: `${title} | ${BRAND.name}`,
        description: clip(intro),
        canonical,
        lang: code,
        alternates: [
          { hreflang: 'en', href: `${SITE}/company` },
          { hreflang: code, href: canonical },
          { hreflang: 'x-default', href: `${SITE}/company` },
        ],
        fontsHead: fonts.head,
        extraHead: `<link rel="preload" as="font" type="font/woff2" href="${I18N_FONT}" crossorigin><script>${LANG_PREF_JS}</script>`,
        css: css + homeCss + i18nCss,
        barOpts: { current: true, nav: [{ label: labelsL.nav_company_studies || C.UI_DEFAULTS.nav_company_studies, href: `${prefix}/company` }], company: `${prefix}/company`, companyLabel: labelsL.nav_company_studies || C.UI_DEFAULTS.nav_company_studies, skip: labelsL.skip_to_content || C.UI_DEFAULTS.skip_to_content },
        og: { type: 'website', title, image: shareImage(sorted[0]?.company.card_image) || shareImage(sorted[0]?.company.hero_image) },
        jsonld: {
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: title,
          url: canonical,
          inLanguage: code,
          publisher: { '@type': 'Organization', name: `${BRAND.research}`, url: SITE },
          hasPart: sorted.map((st) => ({ '@type': 'Article', headline: clip(st.company.headline || st.company.name, 110), url: `${SITE}${prefix}/company/${encodeURIComponent(st.company.slug)}` })),
        },
        body,
      })
      mkdirSync(resolve(OUT, code, 'company'), { recursive: true })
      writeFileSync(resolve(OUT, code, 'company/index.html'), page, 'utf8')
      sizes.push([`${code}/company/index.html`, Buffer.byteLength(page)])
      sitemap.push({ loc: canonical, lastmod: newestUpdated.slice(0, 10) || null, changefreq: 'weekly', priority: '0.5' })
    } catch (e) {
      warn(`${code}/company: translated directory skipped — ${e?.message || e}`)
    }
  }

  // ── glossary (/glossary/ and /glossary/<term>/) ──
  // Every reader-glossary term on the index; a page per term a study uses.
  {
    const allTerms = C.resolveGlossary(site['study.glossary'])
    const glCss = css + homeCss
    const glSet = `${SITE}/glossary/`
    const idxBody = renderToStaticMarkup(createElement(C.StudyLayout, { lang: 'en' }, createElement(C.GlossaryIndex, { terms: allTerms, usage: glossaryUsage })))
    const idxPage = documentHtml({
      title: `Finance terms in plain English | ${BRAND.name}`,
      description: 'EBITDA, ROCE, promoter pledges and other terms from our company studies, explained in plain English, with the studies that use each one.',
      canonical: glSet,
      fontsHead: fonts.head,
      css: glCss,
      barOpts: {},
      og: { type: 'website', title: 'Finance terms in plain English' },
      jsonld: {
        '@context': 'https://schema.org',
        '@type': 'DefinedTermSet',
        name: `${BRAND.name} glossary`,
        url: glSet,
        hasDefinedTerm: allTerms.map((g) => ({ '@type': 'DefinedTerm', name: g.term, description: g.def, ...(glossaryUsage.has(g.term) ? { url: `${SITE}/glossary/${C.termSlug(g.term)}/` } : {}) })),
      },
      body: idxBody,
    })
    mkdirSync(resolve(OUT, 'glossary'), { recursive: true })
    writeFileSync(resolve(OUT, 'glossary/index.html'), idxPage, 'utf8')
    sizes.push(['glossary/index.html', Buffer.byteLength(idxPage)])
    sitemap.push({ loc: glSet, lastmod: newestUpdated.slice(0, 10) || null, changefreq: 'monthly', priority: '0.5' })
    for (const g of allTerms) {
      const used = glossaryUsage.get(g.term)
      if (!used?.length) continue
      const tslug = C.termSlug(g.term)
      if (!tslug) continue
      const url = `${SITE}/glossary/${tslug}/`
      const label = /^[A-Z]{2,}$/.test(g.term) ? g.term : g.term.toLowerCase()
      const body = renderToStaticMarkup(createElement(C.StudyLayout, { lang: 'en' }, createElement(C.GlossaryTerm, { entry: g, studies: used })))
      const page = documentHtml({
        title: `What is ${label}? Meaning in plain English | ${BRAND.name}`,
        description: clip(g.def),
        canonical: url,
        fontsHead: fonts.head,
        css: glCss,
        barOpts: {},
        og: { type: 'article', title: `What is ${label}?` },
        jsonld: {
          '@context': 'https://schema.org',
          '@type': 'DefinedTerm',
          name: g.term,
          description: g.def,
          url,
          ...(g.also?.length ? { alternateName: g.also } : {}),
          inDefinedTermSet: glSet,
        },
        body,
      })
      mkdirSync(resolve(OUT, 'glossary', tslug), { recursive: true })
      writeFileSync(resolve(OUT, 'glossary', tslug, 'index.html'), page, 'utf8')
      sizes.push([`glossary/${tslug}/index.html`, Buffer.byteLength(page)])
      sitemap.push({ loc: url, lastmod: newestUpdated.slice(0, 10) || null, changefreq: 'monthly', priority: '0.4' })
    }
    log(`glossary: ${allTerms.length} terms, ${[...glossaryUsage.keys()].length} with their own page`)
  }

  // ── 404 ──
  const nfBody = renderToStaticMarkup(
    createElement(
      C.StudyLayout,
      { lang: 'en' },
      createElement('div', { className: 'px-page' },
      createElement('h1', null, 'Study not found'),
      createElement('p', { className: 'px-intro' }, 'There is no published study at this address. It may have moved or been withdrawn.'),
      createElement('p', { className: 'px-intro' }, createElement('a', { href: '/company' }, 'See all company studies')),
      ),
    ),
  )
  const nfPage = documentHtml({ title: `Study not found | ${BRAND.name}`, robots: 'noindex', fontsHead: fonts.head, css, body: nfBody })
  writeFileSync(resolve(OUT, 'company/404.html'), nfPage, 'utf8')
  sizes.push(['company/404.html', Buffer.byteLength(nfPage)])

  const added = updateSitemap(sitemap)

  // ── report ──
  for (const [file, bytes] of sizes) {
    const kb = (bytes / 1024).toFixed(1)
    if (bytes > SIZE_WARN) warn(`${file} is ${kb} KB (over 150 KB)`)
    else log(`${file}  ${kb} KB`)
  }
  log(`${studies.length} published stud${studies.length === 1 ? 'y' : 'ies'}, ${added} sitemap URL(s) added, fonts ${fonts.inlined ? 'inlined' : 'linked'} → ${OUT}`)
  if (fatal.length) {
    console.error(`${TAG} FAILED — a published study did not render:\n  ${fatal.join('\n  ')}`)
    exitCode = 1
  }
} catch (e) {
  if (!e?.handled) {
    // Unexpected error outside a single study's render (e.g. the SSR loader).
    loud(`Unexpected error: ${e?.stack || e}`)
  }
} finally {
  await server.close()
}
process.exit(exitCode)
