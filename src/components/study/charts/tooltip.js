/**
 * charts/tooltip.js — the one script a study page loads (inlined by
 * scripts/prerender_studies.mjs, only when the page has charts). Shows the
 * data-t text of the hovered / focused chart element. Every value is also
 * printed on the page, so the page reads the same without it.
 * Keep under 4 KB.
 */
export const CHART_TOOLTIP_JS = `(function(){var d=document,t;function h(){if(t)t.style.display='none'}function s(e){var n=e.target,el=n&&n.closest&&n.closest('[data-t]');if(!el){h();return}if(!t){t=d.createElement('div');t.className='ch-tip';t.setAttribute('aria-hidden','true');(d.querySelector('.study-surface')||d.body).appendChild(t)}t.textContent=el.getAttribute('data-t');t.style.display='block';var r=el.getBoundingClientRect(),w=t.offsetWidth,x=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2)),y=r.top-t.offsetHeight-8;if(y<8)y=r.bottom+8;t.style.left=x+scrollX+'px';t.style.top=y+scrollY+'px'}d.addEventListener('pointerover',s);d.addEventListener('focusin',s);d.addEventListener('pointerout',function(e){var r=e.relatedTarget;if(!r||!r.closest||!r.closest('[data-t]'))h()});d.addEventListener('keydown',function(e){if(e.key==='Escape')h()});addEventListener('scroll',h,{passive:true});addEventListener('resize',h)})();`
