/**
 * Reader glossary: plain-English meanings for finance terms, shown when a
 * reader taps the term in a study (page script in prerender_studies.mjs).
 *
 * GLOSSARY_DEFAULTS is the fallback. site_content 'study.glossary'
 * ({ terms: [{ term, also?: [...], def }] }) replaces a default with the
 * same term, adds new ones, and an empty def removes one. English only:
 * translated pages get no glossary until the definitions are translated.
 *
 * Matching: a term in capitals (EBITDA, PAT) matches case-sensitively as a
 * whole word; anything else matches case-insensitively. Only the first
 * mention on a page is marked.
 */
export const GLOSSARY_DEFAULTS = [
  { term: 'EBITDA margin', def: 'EBITDA as a share of revenue. It shows how much of each rupee (or dollar) of sales is left after day-to-day operating costs.' },
  { term: 'EBITDA', def: 'Earnings before interest, tax, depreciation and amortisation. A rough measure of profit from day-to-day operations, before borrowing costs, tax and the wearing out of assets.' },
  { term: 'PAT', also: ['profit after tax', 'net profit'], def: 'Profit after tax: what is left for shareholders after all costs, interest and tax.' },
  { term: 'PBT', also: ['profit before tax'], def: 'Profit before tax: profit after all costs and interest, before income tax.' },
  { term: 'OCF', also: ['operating cash flow', 'cash from operations'], def: 'Operating cash flow: cash the business actually brought in from its operations. It can differ from profit, for example when customers pay late.' },
  { term: 'free cash flow', also: ['FCF'], def: 'Operating cash flow minus capital expenditure: the cash left after paying for the assets the business needs.' },
  { term: 'capex', also: ['capital expenditure'], def: 'Capital expenditure: money spent on long-lasting assets such as factories, machines or software.' },
  { term: 'EPS', also: ['earnings per share'], def: 'Earnings per share: profit after tax divided by the number of shares.' },
  { term: 'ROE', also: ['return on equity'], def: "Return on equity: profit after tax as a percentage of shareholders' equity, the money owners have put in or left in the business." },
  { term: 'ROCE', also: ['return on capital employed'], def: 'Return on capital employed: operating profit as a percentage of all the capital the business uses, from shareholders and lenders.' },
  { term: 'CAGR', def: 'Compound annual growth rate: the steady yearly growth rate that would take a figure from its starting value to its ending value over the period.' },
  { term: 'debt-to-equity', also: ['debt to equity'], def: "Borrowings divided by shareholders' equity. A higher number means the company relies more on borrowed money." },
  { term: 'working capital', def: 'Money tied up in day-to-day operations: stock plus money owed by customers, minus money owed to suppliers.' },
  { term: 'gross margin', def: 'Revenue minus the direct cost of what was sold, as a share of revenue.' },
  { term: 'operating margin', def: 'Operating profit as a share of revenue.' },
  { term: 'market cap', also: ['market capitalisation', 'market capitalization'], def: 'Market capitalisation: the share price multiplied by the number of shares. What the market values the whole company at on that day.' },
  { term: 'order book', def: 'The value of orders a company has received but not yet delivered.' },
  { term: 'promoter', also: ['promoters'], def: "In India, the founders or controlling group named as promoters in the company's filings." },
  { term: 'pledged', also: ['pledge'], def: 'Shares a holder has given to a lender as security for a loan. If the loan is not repaid, the lender can sell them.' },
  { term: 'FII', also: ['FPI'], def: 'Foreign institutional or portfolio investors: funds and institutions based outside India that hold the shares.' },
  { term: 'DII', def: 'Domestic institutional investors: Indian mutual funds, insurers, banks and pension funds.' },
  { term: 'basis points', also: ['bps'], def: 'One hundredth of a percentage point. 50 basis points is 0.5 percentage points.' },
  { term: 'YoY', also: ['year on year', 'year-on-year'], def: 'Year on year: compared with the same period a year earlier.' },
  { term: 'QoQ', also: ['quarter on quarter', 'quarter-on-quarter'], def: 'Quarter on quarter: compared with the previous quarter.' },
  { term: 'TAM', also: ['total addressable market'], def: 'Total addressable market: an estimate of the total demand for a product or service. It is an estimate, not a forecast of sales.' },
  { term: 'NPA', also: ['non-performing asset', 'non-performing assets'], def: 'Non-performing asset: a loan on which interest or repayment has been overdue for more than 90 days.' },
  { term: 'NIM', also: ['net interest margin'], def: 'Net interest margin: interest earned minus interest paid, as a share of the assets that earn interest.' },
  { term: 'consolidated', def: 'Figures for the company together with its subsidiaries, as one group.' },
  { term: 'standalone', def: 'Figures for the listed company on its own, without its subsidiaries.' },
]

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const caps = (s) => /^[A-Z]{2,}$/.test(s)

/** A RegExp source for one phrase (whole word; case decided by caps()). */
export function termPattern(phrase) {
  return `\\b${esc(phrase).replace(/\s+/g, '\\s+')}\\b`
}

/** Defaults merged with site_content 'study.glossary'. */
export function resolveGlossary(site) {
  const byTerm = new Map(GLOSSARY_DEFAULTS.map((g) => [g.term.toLowerCase(), g]))
  const extra = Array.isArray(site?.terms) ? site.terms : []
  for (const g of extra) {
    const term = typeof g?.term === 'string' ? g.term.trim() : ''
    if (!term) continue
    const def = typeof g.def === 'string' ? g.def.trim() : ''
    if (!def) byTerm.delete(term.toLowerCase())
    else byTerm.set(term.toLowerCase(), { term, also: Array.isArray(g.also) ? g.also.filter((x) => typeof x === 'string' && x.trim()) : [], def })
  }
  return [...byTerm.values()]
}

/**
 * The entries whose term (or an alternative) appears in text, longest
 * phrases first so "EBITDA margin" wins over "EBITDA". Each entry:
 * { t: term, d: definition, p: [[pattern, flags], ...] }, ready for the
 * page script.
 */
export function glossaryFor(text, site) {
  const src = String(text || '')
  if (!src) return []
  const out = []
  for (const g of resolveGlossary(site)) {
    const pats = [g.term, ...(g.also || [])].map((w) => [termPattern(w), caps(w) ? '' : 'i'])
    if (pats.some(([p, f]) => new RegExp(p, f).test(src))) out.push({ t: g.term, d: g.def, p: pats, n: Math.max(...[g.term, ...(g.also || [])].map((w) => w.length)) })
  }
  return out.sort((a, b) => b.n - a.n).map(({ n, ...g }) => g) // eslint-disable-line no-unused-vars
}

/** URL slug for a term: "EBITDA margin" → "ebitda-margin". */
export function termSlug(term) {
  return String(term || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
