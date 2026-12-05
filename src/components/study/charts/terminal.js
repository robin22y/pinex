/**
 * charts/terminal.js — the one inline script of a study page (kept under
 * 6 KB). Everything works without it: drawers then all show (a <noscript>
 * style), panels are open <details>, chips and dials do nothing.
 *
 *  · dials: a tap opens that dial's drawer (closing the others); the same
 *    dial again closes it. aria-expanded follows. The drawer's .viz gets a
 *    copy of the linked panel's chart (.ch-body) the first time it opens.
 *  · chips: a dial chip opens that dial and scrolls to the dial row; a
 *    panel chip opens and scrolls to the panel.
 *  · "Open full panel ↓" and #p-… links open the panel they point at.
 *  · tooltips: any [data-t] element (pointer or keyboard focus).
 *
 * Safe to run again on a re-rendered page (the admin preview does): the
 * document listeners are added once (document.pxT); the per-page part
 * (panel toggles, first drawer, sync) runs each time.
 */
export const TERMINAL_JS = `(function(){var d=document,S=d.querySelector('.study-surface')||d.body,T;
function q(s,r){return Array.prototype.slice.call((r||d).querySelectorAll(s))}
function dr(c){return d.getElementById('dr-'+c)}
function sync(){q('.dial').forEach(function(b){var o=!dr(b.dataset.code).hidden;b.setAttribute('aria-expanded',o)});q('.chip[data-dial]').forEach(function(b){var x=dr(b.dataset.dial);b.setAttribute('aria-expanded',!!x&&!x.hidden)});q('.chip[data-panel]').forEach(function(b){var p=d.getElementById(b.dataset.panel);b.setAttribute('aria-expanded',!!p&&p.open)})}
function fill(x){var v=x.querySelector('.viz'),p=x.dataset.panel&&d.getElementById(x.dataset.panel);if(!v||v.firstChild||!p)return;var b=p.querySelector('.ch-body');if(!b){v.remove();return}var c=b.cloneNode(true);q('[id]',c).forEach(function(e){e.removeAttribute('id')});v.appendChild(c)}
function dial(c,keep){var x=dr(c);if(!x)return;var o=!x.hidden;q('.drawer').forEach(function(e){e.hidden=true});if(!o||keep){x.hidden=false;fill(x)}sync()}
function go(e){e&&e.scrollIntoView({block:'start'})}
function panel(id){var p=d.getElementById(id);if(!p)return;if(p.tagName==='DETAILS')p.open=true;go(p);sync()}
if(!d.pxT){d.pxT=1;d.addEventListener('click',function(e){var t=e.target,b=t.closest&&t.closest('.dial,.chip,a[href^="#p-"]');if(!b)return;
if(b.classList.contains('dial'))dial(b.dataset.code);
else if(b.dataset.dial){dial(b.dataset.dial,1);go(d.querySelector('.dialrow'))}
else if(b.dataset.panel)panel(b.dataset.panel);
else{e.preventDefault();panel(b.getAttribute('href').slice(1));history.replaceState(null,'',b.getAttribute('href'))}});
d.addEventListener('pointerover',s);d.addEventListener('focusin',s);d.addEventListener('pointerout',function(e){var r=e.relatedTarget;if(!r||!r.closest||!r.closest('[data-t]'))h()});d.addEventListener('keydown',function(e){if(e.key==='Escape')h()});addEventListener('scroll',h,{passive:true});addEventListener('resize',h)}
q('details.pnl').forEach(function(p){p.addEventListener('toggle',sync)});
var f=d.querySelector('.drawer:not([hidden])');if(f)fill(f);
if(/^#p-/.test(location.hash))panel(location.hash.slice(1));sync();
function h(){if(T)T.style.display='none'}
function s(e){var n=e.target,el=n&&n.closest&&n.closest('[data-t]');if(!el){h();return}if(!T){T=d.createElement('div');T.className='ch-tip';T.setAttribute('aria-hidden','true');S.appendChild(T)}T.textContent=el.getAttribute('data-t');T.style.display='block';var r=el.getBoundingClientRect(),w=T.offsetWidth,x=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2)),y=r.top-T.offsetHeight-8;if(y<8)y=r.bottom+8;T.style.left=x+scrollX+'px';T.style.top=y+scrollY+'px'}})();`
