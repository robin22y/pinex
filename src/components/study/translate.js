/**
 * translate.js — the "മലയാളം / EN" toggle on English study pages.
 *
 * In-browser machine translation with the Google Translate website element
 * (translate.google.com/translate_a/element.js). Nothing is stored on our
 * side: the only state is Google's own `googtrans` cookie, which keeps the
 * reader in Malayalam as they move between study pages until they pick EN.
 *
 *  · The toggle (TranslateToggle in Terminal.jsx) is server-rendered with
 *    `hidden`; this script shows it, so with JS off there is no dead button.
 *  · Google's script is loaded only when the reader picks മലയാളം (or the
 *    cookie says they already did). English readers load nothing extra.
 *  · Before translating, numbers, currency values, percentages, fiscal
 *    periods, the company's name and ticker and financial terms (ROCE, ROE,
 *    EBITDA, receivables …) are wrapped in
 *    <span class="notranslate" translate="no"> so they stay in English.
 *    Charts (SVG) and the site wordmark are marked the same way. The English DOM is untouched
 *    until the reader asks for Malayalam.
 *  · EN clears the cookie and reloads, which restores the original page.
 *  · Google's banner bar, tooltip and highlight are hidden by
 *    study-i18n.css (html.gtx-on rules).
 */

// Financial terms kept in English. Acronyms match case-sensitively; words
// match with either a capital or lower-case first letter.
const ACRONYMS = [
  'ROCE', 'ROE', 'ROA', 'ROIC', 'RoCE', 'RoE', 'RoA', 'EBITDA', 'EBIT', 'PAT', 'PBT', 'PBDIT', 'EPS', 'DPS', 'P/E', 'P/B', 'PEG',
  'EV/EBITDA', 'EV', 'CAGR', 'YoY', 'QoQ', 'TTM', 'LTM', 'OPM', 'NPM', 'GPM', 'NIM', 'GNPA', 'NNPA', 'NPA', 'PCR', 'AUM', 'CASA',
  'CRAR', 'CAR', 'CET1', 'LCR', 'RoRWA', 'ALM', 'FCF', 'OCF', 'CFO', 'CFI', 'CFF', 'CWIP', 'D/E', 'IPO', 'QIP', 'OFS', 'FPO',
  'FII', 'FPI', 'DII', 'MF', 'ESOP', 'NSE', 'BSE', 'SEBI', 'RBI', 'GST', 'Ind AS', 'IFRS', 'GAAP', 'PLI', 'ARPU', 'ARR', 'SaaS',
  'B2B', 'B2C', 'OEM', 'API', 'CDMO', 'CRAMS', 'R&D', 'M&A', 'TAM', 'KPI',
]
const WORDS = [
  'working capital', 'free cash flow', 'operating cash flow', 'cash flow', 'gross margin', 'operating margin', 'net margin',
  'EBITDA margin', 'net profit', 'operating profit', 'gross profit', 'profit after tax', 'profit before tax', 'book value',
  'market cap', 'market capitalisation', 'market capitalization', 'enterprise value', 'order book', 'order inflow',
  'receivables', 'receivable days', 'debtor days', 'payables', 'payable days', 'inventory days', 'inventories', 'inventory',
  'cash conversion cycle', 'capex', 'opex', 'depreciation', 'amortisation', 'amortization', 'goodwill', 'impairment',
  'dividend payout', 'dividend yield', 'dividend', 'buyback', 'promoter holding', 'pledge', 'pledged',
  'net worth', 'reserves', 'borrowings', 'net debt', 'debt-to-equity', 'interest coverage', 'asset turnover',
  'contingent liabilities', 'other income', 'exceptional items', 'deferred tax', 'tax rate', 'revenue', 'turnover',
]

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
const word = (w) => esc(w).replace(/^([a-z])/i, (m) => `[${m.toUpperCase()}${m.toLowerCase()}]`)
const TERM_SRC = [...ACRONYMS.map(esc), ...WORDS.map(word)].sort((a, b) => b.length - a.length).join('|')

// Currency + number + unit; fiscal periods (FY25, Q3FY25, H1 FY2024-25, 9MFY25).
const NUM_SRC =
  "(?:(?:₹|Rs\\.?|INR|US\\$|USD|\\$|€|£|EUR|GBP)\\s?)?[-+−±]?\\d(?:[\\d,]*\\d)?(?:\\.\\d+)?(?:\\s?(?:%|×|x\\b|bps\\b|pp\\b|lakh crore|lakh|lac\\b|crores?|cr\\b|Cr\\b|mn\\b|bn\\b|million|billion|trillion|tn\\b|k\\b|K\\b|L\\b))?" +
  "|\\b(?:Q[1-4]\\s?|H[12]\\s?|9M\\s?)?FY\\s?'?\\d{2,4}(?:\\s?[-–/]\\s?\\d{2,4})?\\b|\\bQ[1-4]\\b|\\bH[12]\\b"

export const TRANSLATE_JS = `(function(){var d=document,W=window,B=d.querySelector('.gtx');if(!B)return;
var S=B.closest('.study-surface')||d.body,E=d.documentElement,K='googtrans';
var KEEP=(B.getAttribute('data-keep')||'').split('|').filter(function(x){return x.length>1}).map(function(x){return x.replace(/[.*+?^\${}()|[\\]\\\\/]/g,'\\\\$&')}).sort(function(a,b){return b.length-a.length});
var RE=new RegExp('(?:'+(KEEP.length?KEEP.join('|')+'|':'')+'\\\\b(?:'+${JSON.stringify(TERM_SRC)}+')\\\\b|'+${JSON.stringify(NUM_SRC)}+')','g');
function on(){return /(?:^|;\\s*)googtrans=\\/en\\/ml(?:;|$)/.test(d.cookie)}
function nt(e){e.classList.add('notranslate');e.setAttribute('translate','no')}
function mark(){if(S.getAttribute('data-gtx'))return;S.setAttribute('data-gtx','1');
Array.prototype.forEach.call(S.querySelectorAll('svg,.code,.tape,code,pre,kbd'),nt);Array.prototype.forEach.call(d.querySelectorAll('.px-mark'),nt);
var w=d.createTreeWalker(S,4,null),n,A=[],L=[];while((n=w.nextNode())){n.gtxI=A.length;A.push(n);var p=n.parentElement;if(!p||!/\\S/.test(n.nodeValue)||p.closest('.notranslate,[translate="no"],script,style,svg,noscript'))continue;L.push(n)}
function near(i,k){for(var j=i+k;j>=0&&j<A.length;j+=k){var v=A[j].nodeValue;if(v)return k<0?v.charAt(v.length-1):v.charAt(0)}return''}
L.forEach(function(t){var s=t.nodeValue,i=0,m,f=null;RE.lastIndex=0;while((m=RE.exec(s))){if(!m[0]){RE.lastIndex++;continue}if(!/[\\w₹$€£%]/.test(m[0]))continue;
var a=m.index,b=a+m[0].length,pre='',post='';if(a>i&&/\\s/.test(s.charAt(a-1))){a--;pre=' '}else if(a===0&&/\\s/.test(near(t.gtxI,-1)))pre=' ';if(b<s.length&&/\\s/.test(s.charAt(b))){b++;post=' '}else if(b===s.length&&/\\s/.test(near(t.gtxI,1)))post=' ';
f=f||d.createDocumentFragment();if(a>i)f.appendChild(d.createTextNode(s.slice(i,a)));var x=d.createElement('span');nt(x);x.setAttribute('lang','en');x.textContent=pre+m[0]+post;f.appendChild(x);i=b;RE.lastIndex=b}
if(f){if(i<s.length)f.appendChild(d.createTextNode(s.slice(i)));t.parentNode.replaceChild(f,t)}})}
function state(ml){B.querySelectorAll('button').forEach(function(b){b.setAttribute('aria-pressed',String((b.getAttribute('data-gtx')==='ml')===ml))});E.classList.toggle('gtx-on',ml);if(ml)S.setAttribute('lang','ml')}
function pick(k){var c=d.querySelector('#gtx-el select.goog-te-combo');if(!c){if(k<80)setTimeout(function(){pick(k+1)},100);else fail();return}
if(c.value!=='ml'){c.value='ml';c.dispatchEvent(new Event('change'))}
if(k<2)setTimeout(function(){if(!/translated-/.test(E.className))pick(k+1)},1200)}
function fail(){d.cookie=K+'=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';state(false);B.setAttribute('data-err','1');var b=B.querySelector('[data-gtx=ml]');if(b)b.title='Malayalam translation could not load (Google Translate is blocked or offline)'}
W.gtxInit=function(){try{if(!W.gtxEl)W.gtxEl=new google.translate.TranslateElement({pageLanguage:'en',includedLanguages:'ml',autoDisplay:false},'gtx-el');pick(0)}catch(e){fail()}};
function ml(){mark();state(true);d.cookie=K+'=/en/ml; path=/';if(W.google&&google.translate&&google.translate.TranslateElement){W.gtxInit();return}
if(d.getElementById('gtx-s'))return;var s=d.createElement('script');s.id='gtx-s';s.async=true;s.src='https://translate.google.com/translate_a/element.js?cb=gtxInit';s.onerror=fail;d.head.appendChild(s)}
function en(){var h=location.hostname,p=h.split('.');['',h,'.'+h,'.'+p.slice(-2).join('.')].forEach(function(x){d.cookie=K+'=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'+(x?'; domain='+x:'')});location.reload()}
B.addEventListener('click',function(e){var b=e.target.closest('button[data-gtx]');if(!b||b.getAttribute('aria-pressed')==='true')return;if(b.getAttribute('data-gtx')==='ml')ml();else en()});
B.hidden=false;if(on())ml()})()`
