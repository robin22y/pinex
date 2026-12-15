/**
 * charts/terminal.js — the one inline script of a study page (kept under
 * 6 KB). Progressive enhancement only: with JS off the story strip still
 * scrolls (CSS scroll-snap, each card shows its own "3 / 14"), chapters
 * and panels are native <details>, and every link is a plain #anchor.
 *
 *  · links (#slug, #p-…, #src-…, old #ch3) and the URL hash: when the
 *    target is a closed <details> or inside one, open it (and its
 *    ancestors), scroll to it and focus its summary.
 *  · story strip: live "n / N" counter and ← → buttons (the arrows on
 *    desktop only, by CSS; both hidden when every card already fits);
 *    smooth scrolling unless reduced motion is set.
 *  · full study: "Open all / Close all"; on desktop (≥ 900px) the first
 *    chapter starts open.
 *  · tooltips: any [data-t] element (pointer or keyboard focus).
 *  · File Card (FileCard.jsx): reading depth (html[data-cf-depth] = 2 / 10
 *    / full, saved as localStorage "cf_depth"; default 2 on phones, 10 on
 *    desktop) closes or opens chapters and section cards; a long-view
 *    figure opens its drawer; the reader's checklist keeps its ticks in
 *    localStorage "cf_checklist_<slug>" (never sent anywhere).
 *
 * Safe to run again on a re-rendered page (the admin preview does): the
 * document listeners are added once (document.pxT); the per-page part runs
 * each time and marks what it set up.
 */
export const TERMINAL_JS = `(function(){var d=document,W=window,S=d.querySelector('.study-surface')||d.body,T,rm=W.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches,B=rm?'auto':'smooth';
function q(s,r){return Array.prototype.slice.call((r||d).querySelectorAll(s))}
function el(h){if(!h)return null;try{h=decodeURIComponent(h)}catch(e){}var m=/^ch(\\d+)$/.exec(h);return d.getElementById(h)||(m?d.querySelector('details.chap[data-n="'+m[1]+'"]'):null)}
function shut(e){return e.tagName==='DETAILS'&&!e.open||!!(e.parentElement&&e.parentElement.closest('details:not([open])'))}
function show(e,f){for(var p=e;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;e.scrollIntoView({block:'start',behavior:B});var s=e.tagName==='DETAILS'&&e.querySelector('summary');if(f&&s)s.focus({preventScroll:true})}
function chs(){return q('.fs details.chap')}
function lab(){var o=chs().some(function(c){return!c.open});q('.fs-all').forEach(function(b){b.textContent=o?b.dataset.open:b.dataset.close;b.setAttribute('aria-expanded',o?'false':'true')})}
var R=d.documentElement,DK='cf_depth';
function ok(v){return v==='2'||v==='10'||v==='full'}
function dep(){return R.getAttribute('data-cf-depth')}
function setD(v,save){R.setAttribute('data-cf-depth',v);if(save)try{localStorage.setItem(DK,v)}catch(e){}q('.cf-d').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.depth===v?'true':'false')});var F=v==='full';chs().forEach(function(c){c.open=F});q('#sections details.scard').forEach(function(c){c.open=F||v==='10'&&c.id==='risks'});lab()}
function fc(z){if(z.classList.contains('cf-d')){setD(z.dataset.depth,1);return}var w=z.closest('.fc-long'),D=w&&w.querySelector('.fc-lvd');if(!D)return;if(z.classList.contains('fc-x')){D.hidden=true;return}
var tp=w.querySelector('template[data-fc-g="'+z.dataset.g+'"]'),B=D.querySelector('.fc-lvd-b');D.querySelector('.fc-at').textContent=z.dataset.at;B.innerHTML='';if(tp)B.appendChild(tp.content.cloneNode(true));var s=B.querySelector('.fc-src span');if(s&&z.dataset.src)s.textContent=z.dataset.src;D.hidden=false}
function step(L){var c=L.children;return c.length>1?c[1].offsetLeft-c[0].offsetLeft:L.clientWidth}
if(!d.pxT){d.pxT=1;d.addEventListener('click',function(e){var t=e.target,a=t.closest&&t.closest('a[href^="#"]');
if(a){var x=el(a.getAttribute('href').slice(1));if(x&&shut(x)){e.preventDefault();show(x,1);history.replaceState(null,'','#'+x.id)}return}
var z=t.closest&&t.closest('.cf-d,.fc-cell,.fc-x');if(z){fc(z);return}
var b=t.closest&&t.closest('.fs-all,.cs-btn');if(!b)return;
if(b.classList.contains('fs-all')){var o=chs().some(function(c){return!c.open});chs().forEach(function(c){c.open=o});lab()}
else{var L=b.closest('.cards').querySelector('.cs');L.scrollBy({left:+b.dataset.dir*step(L),behavior:B})}});
d.addEventListener('toggle',function(e){var c=e.target.classList;if(c&&c.contains('chap'))lab()},true);
addEventListener('hashchange',function(){var x=el(location.hash.slice(1));if(x&&shut(x))show(x)});
d.addEventListener('pointerover',s);d.addEventListener('focusin',s);d.addEventListener('pointerout',function(e){var r=e.relatedTarget;if(!r||!r.closest||!r.closest('[data-t]'))h()});d.addEventListener('keydown',function(e){if(e.key==='Escape')h()});addEventListener('scroll',h,{passive:true});addEventListener('resize',h)}
q('.cards').forEach(function(sc){var L=sc.querySelector('.cs'),N=sc.querySelector('.cs-nav'),C=sc.querySelector('.cs-count'),K=q('.cs-btn',sc),n,k=0;if(!L||!N||L.pxC)return;L.pxC=1;n=L.children.length;
function up(){k=0;N.hidden=L.scrollWidth<=L.clientWidth+4;var end=L.scrollLeft+L.clientWidth>=L.scrollWidth-4,i=end?n-1:Math.max(0,Math.min(n-1,Math.round(L.scrollLeft/step(L))));if(C)C.textContent=C.dataset.tpl.replace('#',i+1);if(K[0])K[0].disabled=L.scrollLeft<4;if(K[1])K[1].disabled=end}
L.addEventListener('scroll',function(){if(!k){k=1;requestAnimationFrame(up)}},{passive:true});addEventListener('resize',up);up()});
q('.fs-all').forEach(function(b){b.hidden=false});
var bar=d.getElementById('cf-depth');if(bar){var v=dep();if(!ok(v)){try{v=localStorage.getItem(DK)}catch(e){}if(!ok(v))v=W.matchMedia&&matchMedia('(min-width: 768px)').matches?'10':'2'}bar.hidden=false;setD(v)}
q('.fc-lv').forEach(function(l){l.scrollLeft=l.scrollWidth});
q('.cf-check').forEach(function(k){if(k.pxK)return;k.pxK=1;var K='cf_checklist_'+k.dataset.slug,v='',I=q('input[data-i]',k);try{v=localStorage.getItem(K)||''}catch(e){}I.forEach(function(i){i.checked=v.charAt(+i.dataset.i)==='1';i.addEventListener('change',function(){try{localStorage.setItem(K,I.map(function(x){return x.checked?'1':'0'}).join(''))}catch(e){}})})});
var x=el(location.hash.slice(1));if(x&&shut(x))show(x);
else if(!bar&&!location.hash&&W.matchMedia&&matchMedia('(min-width: 900px)').matches){var f=chs()[0];if(f)f.open=true}
lab();
function h(){if(T)T.style.display='none'}
function s(e){var n=e.target,el=n&&n.closest&&n.closest('[data-t]');if(!el){h();return}if(!T){T=d.createElement('div');T.className='ch-tip';T.setAttribute('aria-hidden','true');S.appendChild(T)}T.textContent=el.getAttribute('data-t');T.style.display='block';var r=el.getBoundingClientRect(),w=T.offsetWidth,x=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2)),y=r.top-T.offsetHeight-8;if(y<8)y=r.bottom+8;T.style.left=x+scrollX+'px';T.style.top=y+scrollY+'px'}})();`
