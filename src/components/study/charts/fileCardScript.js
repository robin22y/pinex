/**
 * charts/fileCardScript.js — the File Card's part of the page script
 * (FileCard.jsx). Runs after terminal.js; safe to run again.
 *
 *  · tap to learn: a 30-second row's drawer and the long-view drawer are
 *    filled from the glossary (src/lib/fileCardGlossary.js), fetched once
 *    as /file-card-glossary.json on the first tap (the admin preview sets
 *    window.pxFcG instead).
 *  · the long view: built from its JSON block when it comes near the
 *    screen (or 4 s after load at the latest), scrolled so the newest
 *    year shows.
 *  · the reader's checklist: its 8 boxes are built when it comes near;
 *    ticks stay in localStorage "cf_checklist_<slug>", never sent anywhere.
 *
 * Colours are inline styles from the study tokens, as on the server side.
 */
export const FILE_CARD_GLOSSARY_URL = '/file-card-glossary.json'

export const FILE_CARD_JS = `(function(){var d=document,W=window,M='var(--mute)',I='var(--ink)',P='var(--pn)',RL='1px solid var(--rule)';
function q(s,r){return Array.prototype.slice.call((r||d).querySelectorAll(s))}
function e(t,c,x,col){var n=d.createElement(t);if(c)n.className=c;if(x!=null)n.textContent=x;if(col)n.style.color=col;return n}
function G(cb){if(W.pxFcG)return cb(W.pxFcG);if(!W.pxFcP)W.pxFcP=fetch('${FILE_CARD_GLOSSARY_URL}').then(function(r){if(!r.ok)throw 0;return r.json()});W.pxFcP.then(function(j){W.pxFcG=j;cb(j)}).catch(function(){W.pxFcP=null})}
function fill(b,keys,src){G(function(j){b.textContent='';keys.split(',').forEach(function(k){var g=j.g[k];if(!g)return;var l=e('dl','fc-g');['what','how','check'].forEach(function(p){l.appendChild(e('dt',0,j.d[p],M));l.appendChild(e('dd',0,g[p],I))});b.appendChild(l)});var p=e('p','fc-src',j.d.source+': ',M);p.appendChild(e('span',0,src||j.d.no_source,I));b.appendChild(p);b.hidden=false})}
function near(n,f){if(!n||n.pxN)return;n.pxN=1;var done=0,o;function go(){if(done)return;done=1;if(o)o.disconnect();f()}if(!W.IntersectionObserver)return go();o=new IntersectionObserver(function(es){if(es.some(function(x){return x.isIntersecting}))go()},{rootMargin:'600px 0px'});o.observe(n);setTimeout(go,4000)}
function lv(w){var J;try{J=JSON.parse(w.querySelector('.fc-lv-data').textContent)}catch(_){return}var B=w.querySelector('.fc-lv'),t=e('table','fc-t num'),h=t.createTHead().insertRow(),b=t.createTBody();
function th(x,sc){var c=e('th',0,x,M);c.scope=sc;c.style.background=P;return c}
var f=th('','col');f.appendChild(e('span','sr-only','Figure'));h.appendChild(f);J.y.forEach(function(y){h.appendChild(th(y,'col'))});
J.r.forEach(function(r){var tr=b.insertRow();tr.style.borderTop=RL;tr.appendChild(th(r.l,'row'));r.c.forEach(function(v,i){var td=tr.insertCell();td.style.background=P;td.style.color=I;if(v){var k=e('button','fc-cell',v,I);k.type='button';k.dataset.g=r.g;k.dataset.src=J.s[r.i[i]]||'';k.dataset.at=r.l+' · '+J.y[i];td.appendChild(k)}if(r.o&&r.o[i])td.appendChild(e('span','fc-oo',r.o[i],M))})});
B.appendChild(t);B.scrollLeft=B.scrollWidth}
function ck(k){G(function(j){var K='cf_checklist_'+k.dataset.slug,v='',U=k.querySelector('ul'),I2=[];try{v=localStorage.getItem(K)||''}catch(_){}j.c.forEach(function(x,i){var li=e('li');li.style.borderTop=RL;var lb=e('label','cf-ci',null,I),c=e('input');c.type='checkbox';c.checked=v.charAt(i)==='1';I2.push(c);c.addEventListener('change',function(){try{localStorage.setItem(K,I2.map(function(y){return y.checked?'1':'0'}).join(''))}catch(_){}});lb.appendChild(c);lb.appendChild(e('span',0,x));li.appendChild(lb);U.appendChild(li)})})}
if(!d.pxFc){d.pxFc=1;d.addEventListener('toggle',function(v){var t=v.target,b;if(t.classList&&t.classList.contains('fc-tap')&&t.open&&(b=t.querySelector('.fc-drawer'))&&!b.pxF){b.pxF=1;fill(b,b.dataset.g,b.dataset.src)}},true);
d.addEventListener('click',function(v){var z=v.target.closest&&v.target.closest('.fc-cell,.fc-x');if(!z)return;var w=z.closest('.fc-long'),D=w&&w.querySelector('.fc-lvd');if(!D)return;if(z.classList.contains('fc-x')){D.hidden=true;return}D.querySelector('.fc-at').textContent=z.dataset.at;fill(D.querySelector('.fc-lvd-b'),z.dataset.g,z.dataset.src);D.hidden=false})}
q('.fc-long').forEach(function(w){near(w,function(){lv(w)})});q('.cf-check').forEach(function(k){near(k,function(){ck(k)})})})();`
