/**
 * fileCard.js — the File Card at the top of a study page (pure, no React).
 *
 * Facts only: fixed template sentences filled with numbers, no scores, no
 * verdicts. Everything reads what the page already loads:
 *   study.company           study_companies (card_summary, country, sector,
 *                           industry, reporting_currency, reporting_unit, slug)
 *   study.financial_periods study_financials_latest — latest revision per
 *                           period and basis (financialSeries() keeps one basis)
 *   study.kpi_periods       study_kpis_latest
 *   study.shareholding      study_shareholding_latest
 *   study.period_notes      study_period_notes
 *   study.sources           study_sources (drawer "Source" line)
 *
 * Rules
 *   - FY rows only for the 30-second view, the long view and the fact check;
 *     the last 7 at most.
 *   - Amounts stay in the company's own currency and unit; nothing is
 *     converted or compared across currencies.
 *   - Anything computed here says "(our calculation)". ROCE and ROE always
 *     do, whether from study_kpi_periods or the formula.
 *   - A row whose inputs are missing is left out (never 0, never a dash).
 *
 * Company type is detected once (companyType) and reused everywhere.
 */
import { financialSeries, kpiRows, arr, hasText, monthIndex, byPeriodAsc } from './series.js'
import { currencySymbol, fiscalLabel, formatMonthYear, formatNumber, givenDecimals, toNum, usesIndianGrouping } from './format.js'
import { calcDebtEquity, calcRoce, calcRoe, isLender } from './keyNumbers.js'

const n = toNum
export const CALC = '(our calculation)'
export const FILE_CARD_FOOTER = 'From company filings · our calculations marked · not investment advice'
const YEARS = 7

// ── Company type ────────────────────────────────────────────────────────

/** 'IN' | 'GB' | 'US' | other ISO code | null. INR without a country reads as IN. */
function marketOf(c, currency) {
  const code = String(c?.country || '').toUpperCase()
  if (code) return code
  return String(currency || '').toUpperCase() === 'INR' ? 'IN' : null
}

/** Detected once per study: lender, market, currency, unit. */
export function companyType(study) {
  const c = study?.company || {}
  const fy = financialSeries(study?.financial_periods, 'FY')
  const last = fy[fy.length - 1] || {}
  const currency = last.currency || c.reporting_currency || null
  const unit = last.unit || c.reporting_unit || null
  const market = marketOf(c, currency)
  return { lender: isLender(c), market, promoters: market === 'IN', currency, unit }
}

// ── Formatting ──────────────────────────────────────────────────────────

const UNIT_SHORT = { crore: ' cr', lakh: ' lakh', million: 'm', billion: 'bn', thousand: 'k' }

/** 1,713 · 48.3 · 4.2 · 73 · 0.45 — whole numbers lose their ".0". */
function amountDecimals(v) {
  const a = Math.abs(v)
  if (a >= 100 || a === 0) return 0
  if (a >= 1) return Number.isInteger(Math.round(a * 10) / 10) ? 0 : 1
  return 2
}

/** "₹1,713 cr", "£312m", "US$48.3m", "US$4.2bn", "−₹12.4 cr". */
export function money(value, currency, unit) {
  const v = n(value)
  if (v === null) return null
  const body = formatNumber(Math.abs(v), { indian: usesIndianGrouping(currency, unit), decimals: amountDecimals(v) })
  const suffix = unit ? UNIT_SHORT[unit] ?? ` ${unit}` : ''
  return `${v < 0 ? '−' : ''}${currencySymbol(currency)}${body}${suffix}`
}

/** A plain figure for the long view (unit in the caption). */
export function figure(value, currency, unit) {
  const v = n(value)
  if (v === null) return null
  return formatNumber(v, { indian: usesIndianGrouping(currency, unit), decimals: amountDecimals(v) })
}

const pct = (v, d = 1) => `${formatNumber(v, { decimals: d })}%`
const num = (v, d = 1) => formatNumber(v, { decimals: d })
const times = (v) => `${formatNumber(v, { decimals: 2 })}x`

/** The kpi unit "INR million" → { currency: 'INR', unit: 'million' }. */
function kpiMoneyUnit(u) {
  const m = /^([A-Z]{3})\s+(thousand|million|billion|lakh|crore)$/i.exec(String(u || '').trim())
  return m ? { currency: m[1].toUpperCase(), unit: m[2].toLowerCase() } : null
}

/**
 * Direction against an earlier figure: "↑ up from ₹2,067 cr (FY25)".
 * show(v) formats the earlier figure the same way as the current one.
 */
function direction(curr, prev, prevLabel, show) {
  const a = n(curr)
  const b = n(prev)
  if (a === null || b === null) return null
  const when = prevLabel ? ` (${prevLabel})` : ''
  const same = show(a) === show(b)
  if (same) return { arrow: '→', text: `unchanged from ${show(b)}${when}` }
  return a > b ? { arrow: '↑', text: `up from ${show(b)}${when}` } : { arrow: '↓', text: `down from ${show(b)}${when}` }
}

// ── Data helpers ────────────────────────────────────────────────────────

/** The last 7 FY rows of the page's basis, oldest first. */
export function fyRows(study) {
  return financialSeries(study?.financial_periods, 'FY').slice(-YEARS)
}

const sameDay = (a, b) => String(a).slice(0, 10) === String(b).slice(0, 10)

/** Latest-revision kpi rows of one metric (any of the keys), oldest first. */
function kpiSeries(study, keys) {
  const ks = [].concat(keys)
  return kpiRows(study)
    .filter((k) => ks.includes(k.metric_key))
    .sort(byPeriodAsc)
}

/** The kpi value for an FY row (metric keys in order of preference). */
function kpiAt(study, row, keys) {
  for (const key of [].concat(keys)) {
    const hit = kpiRows(study).find((k) => k.metric_key === key && k.period_type === 'FY' && sameDay(k.period_end, row.period_end))
    if (hit) return { value: n(hit.value), row: hit }
  }
  return null
}

/** The entry about a year before the last one (12 months back), else the one before it. */
function yearEarlier(rows) {
  const last = rows[rows.length - 1]
  if (!last || rows.length < 2) return null
  const m = monthIndex(last.period_end)
  const back = rows.slice(0, -1).filter((r) => m !== null && monthIndex(r.period_end) !== null && monthIndex(r.period_end) <= m - 12)
  return back.length ? back[back.length - 1] : null
}

/** ROE for an FY row: the study's key metric, else PAT ÷ equity. */
function roeAt(study, row) {
  const k = kpiAt(study, row, 'roe')
  if (k && k.value !== null) return { value: k.value, source_id: k.row.source_id }
  const v = calcRoe(row)
  return v === null ? null : { value: v, source_id: row.source_id }
}

/** ROCE for an FY row: the study's key metric, else the formula. */
function roceAt(study, row) {
  const k = kpiAt(study, row, 'roce')
  if (k && k.value !== null) return { value: k.value, source_id: k.row.source_id }
  const v = calcRoce(row)
  return v === null ? null : { value: v, source_id: row.source_id }
}

/** Debt to equity for an FY row: the formula, else the study's key metric. */
function deAt(study, row) {
  const v = calcDebtEquity(row)
  if (v !== null) return { value: v, source_id: row.source_id }
  const k = kpiAt(study, row, 'debt_equity')
  return k && k.value !== null ? { value: k.value, source_id: k.row.source_id } : null
}

/** Sum of cfo and pat over the `len` FY rows ending at index `end` (both present in every year). */
function cashWindow(rows, end, len) {
  if (end - len + 1 < 0) return null
  const w = rows.slice(end - len + 1, end + 1)
  if (w.some((r) => n(r.cfo) === null || n(r.pat) === null)) return null
  const cfo = w.reduce((s, r) => s + n(r.cfo), 0)
  const pat = w.reduce((s, r) => s + n(r.pat), 0)
  if (pat <= 0) return null
  return { cfo, pat, ratio: (cfo / pat) * 100, years: len }
}

/** The longest window (5 down to 3 years) ending at `end` with cfo and pat in every year. */
function bestCashWindow(rows, end) {
  for (let len = 5; len >= 3; len--) {
    const w = cashWindow(rows, end, len)
    if (w) return w
  }
  return null
}

/** Shareholding rows of one category, latest revision, oldest first. */
function holdingSeries(study, category) {
  return arr(study?.shareholding)
    .filter((r) => r?.category === category && r.period_end && (n(r.pct) !== null || n(r.pledged_pct) !== null))
    .sort(byPeriodAsc)
}

/** First sentence of a markdown note, as plain text. */
export function firstSentence(md) {
  const plain = String(md || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|[-*+]|\d+\.)\s+/gm, '')
    .replace(/(\*\*|__|\*|_|`)/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!plain) return ''
  const m = /^(.+?[.!?])(\s|$)/.exec(plain)
  return m ? m[1] : plain
}

/**
 * "Includes one-off items of £138m — see story" when exceptional_items is
 * non-zero and larger than 20% of that year's PAT (absolute). When PAT is
 * not filed the share cannot be tested, so a non-zero amount shows.
 */
export function oneOffNote(row, currency, unit) {
  const ex = n(row?.exceptional_items)
  if (ex === null || ex === 0) return null
  const pat = n(row.pat)
  if (pat !== null && Math.abs(ex) <= 0.2 * Math.abs(pat)) return null
  return `Includes one-off items of ${money(ex, currency, unit)} — see story`
}

// ── 1. What it does ─────────────────────────────────────────────────────

function whatItDoes(c) {
  const summary = hasText(c.card_summary) ? c.card_summary.trim() : hasText(c.summary) ? c.summary.trim() : null
  const where = [c.sector, c.industry].filter(hasText).map((x) => x.trim())
  const line2 = [...new Set(where)].join(' · ')
  if (!summary && !line2) return null
  return { summary, sector: line2 || null }
}

// ── 2. The 30-second view ───────────────────────────────────────────────

function thirtySecondView(study, type, rows) {
  const out = []
  const { currency, unit, lender } = type
  const cur = currencySymbol(currency)
  const amt = (v) => money(v, currency, unit)
  const last = rows[rows.length - 1]
  const prev = rows[rows.length - 2] || null
  if (!last) return out
  const P = prev ? fiscalLabel(prev) : null
  const add = (row) => out.push(row)

  // 1. Size
  const rev = n(last.revenue)
  if (rev !== null) {
    let sub = null
    const first = rows.length > 1 ? rows[Math.max(0, rows.length - 6)] : null
    const yrs = first ? rows.length - 1 - rows.indexOf(first) : 0
    if (first && yrs >= 1 && n(first.revenue) > 0 && rev > 0) {
      const g = (Math.pow(rev / n(first.revenue), 1 / yrs) - 1) * 100
      sub = `${g >= 0 ? 'Grew' : 'Shrank'} ${pct(Math.abs(g))} ${yrs === 1 ? 'in 1 year' : `a year over ${yrs} years`} ${CALC}`
    }
    add({
      key: 'size', label: 'Size', figure: amt(rev), sub,
      dir: prev ? direction(rev, prev.revenue, P, amt) : null,
      line: `The company took in ${amt(rev)} from customers last year.`,
      learn: ['revenue'], source_id: last.source_id,
    })
  }

  // 2. Profit
  const pat = n(last.pat)
  if (pat !== null) {
    const m = rev !== null && rev > 0 ? (pat / rev) * 100 : null
    const line = m === null
      ? null
      : m >= 0
        ? `Out of every ${cur}100 of sales, ${cur}${num(m)} was left as profit after all costs and tax.`
        : `Out of every ${cur}100 of sales, it lost ${cur}${num(Math.abs(m))} after all costs and tax.`
    add({
      key: 'profit', label: 'Profit', figure: amt(pat),
      sub: m === null ? null : `Margin ${pct(m)} ${CALC}`,
      dir: prev ? direction(pat, prev.pat, P, amt) : null,
      line, note: oneOffNote(last, currency, unit), learn: ['profit', 'profit_margin'], source_id: last.source_id,
    })
  }

  // 3. Cash (lenders: Gross NPA)
  if (lender) {
    const g = kpiSeries(study, 'gnpa')
    const gl = g[g.length - 1]
    if (gl) {
      const d = givenDecimals(gl.value)
      const before = yearEarlier(g)
      add({
        key: 'gnpa', label: 'Gross NPA', figure: pct(n(gl.value), d), sub: `At ${fiscalLabel(gl)}`,
        dir: before ? direction(gl.value, before.value, fiscalLabel(before), (v) => pct(v, d)) : null,
        line: `Out of every ${cur}100 lent, ${cur}${num(n(gl.value), d)} is in loans where payments have stopped.`,
        learn: ['gnpa'], source_id: gl.source_id,
      })
    }
  } else {
    const w = bestCashWindow(rows, rows.length - 1)
    if (w) {
      const wp = cashWindow(rows, rows.length - 2, w.years)
      const c = Math.round(w.ratio)
      add({
        key: 'cash', label: 'Cash', figure: `${pct(w.ratio, 0)}`, sub: `of profit, ${w.years} years ${CALC}`,
        dir: wp ? direction(Math.round(w.ratio), Math.round(wp.ratio), `${w.years} years to ${P}`, (v) => pct(v, 0)) : null,
        line: `Over ${w.years} years, every ${cur}100 of reported profit came with ${cur}${c} of cash from operations.`,
        learn: ['cash_conversion', 'operating_cash'], source_id: last.source_id,
      })
    }
  }

  // 4. Debt
  const cash = n(last.cash)
  const debt = n(last.total_debt)
  const de = deAt(study, last)
  const dePrev = prev ? deAt(study, prev) : null
  if (lender) {
    if (de) {
      add({
        key: 'debt', label: 'Debt', figure: times(de.value), sub: `Debt to equity ${CALC}`,
        dir: dePrev ? direction(de.value, dePrev.value, P, times) : null,
        line: `For every ${cur}100 of its own money, it has borrowed ${cur}${num(de.value * 100, 0)} to lend on.`,
        learn: ['debt_to_equity'], source_id: de.source_id,
      })
    }
  } else if (cash !== null && debt !== null) {
    const net = cash - debt
    const pNet = prev && n(prev.cash) !== null && n(prev.total_debt) !== null ? n(prev.cash) - n(prev.total_debt) : null
    let dir = null
    if (pNet !== null) {
      if (Math.sign(pNet) === Math.sign(net) || net === 0 || pNet === 0) {
        const lab = net >= 0 ? 'net cash' : 'net debt'
        dir = direction(Math.abs(net), Math.abs(pNet), P, (v) => `${lab} ${amt(v)}`)
      } else {
        dir = { arrow: '', text: `was ${pNet >= 0 ? 'net cash' : 'net debt'} ${amt(Math.abs(pNet))} (${P})` }
      }
    }
    add({
      key: 'debt', label: net >= 0 ? 'Net cash' : 'Net debt', figure: amt(Math.abs(net)),
      sub: [`${CALC}`, de ? `Debt to equity ${times(de.value)} ${CALC}` : null].filter(Boolean).join(' · '),
      dir,
      line: net >= 0 ? 'It holds more cash than it owes lenders.' : `It owes lenders ${amt(Math.abs(net))} more than it holds in cash.`,
      learn: de ? ['net_debt', 'debt_to_equity'] : ['net_debt'], source_id: last.source_id,
    })
  } else if (de) {
    add({
      key: 'debt', label: 'Debt', figure: times(de.value), sub: `Debt to equity ${CALC}`,
      dir: dePrev ? direction(de.value, dePrev.value, P, times) : null,
      line: null, learn: ['debt_to_equity'], source_id: de.source_id,
    })
  }

  // 5. Returns
  const roce = lender ? null : roceAt(study, last)
  const roe = roeAt(study, last)
  if (roce || roe) {
    const main = roce || roe
    const mainPrev = prev ? (roce ? roceAt(study, prev) : roeAt(study, prev)) : null
    const figs = [roce ? `ROCE ${pct(roce.value)}` : null, roe ? `ROE ${pct(roe.value)}` : null].filter(Boolean)
    add({
      key: 'returns', label: 'Returns', figure: figs.join(' · '), sub: CALC,
      dir: mainPrev ? direction(main.value, mainPrev.value, P, (v) => `${roce ? 'ROCE' : 'ROE'} ${pct(v)}`) : null,
      line: roce
        ? `${cur}${num(roce.value)} of operating profit for every ${cur}100 put into the business by owners and lenders.`
        : `${cur}${num(roe.value)} of profit for every ${cur}100 of the owners’ own money.`,
      learn: [roce ? 'roce' : null, roe ? 'roe' : null].filter(Boolean), source_id: main.source_id,
    })
  }

  // 6. Owners
  const h = holdingSeries(study, 'promoter_insider').filter((r) => n(r.pct) !== null)
  const hl = h[h.length - 1]
  if (hl) {
    const before = yearEarlier(h)
    const when = (r) => formatMonthYear(r.period_end)
    const dir = before ? direction(hl.pct, before.pct, when(before), (v) => pct(v, 2)) : null
    if (type.promoters) {
      const q = n(hl.pledged_pct)
      const line = `Promoters own ${pct(n(hl.pct), 2)}.${q ? ` They have pledged ${pct(q, 2)} of their shares as loan security.` : ''}`
      add({
        key: 'owners', label: 'Owners', figure: pct(n(hl.pct), 2), sub: `Promoters, ${when(hl)}`, dir, line,
        learn: q ? ['promoter', 'pledge'] : ['promoter'], source_id: hl.source_id,
      })
    } else {
      add({
        key: 'owners', label: 'Owners', figure: pct(n(hl.pct), 2), sub: `Directors and insiders, ${when(hl)}`, dir,
        line: `Directors and insiders own ${pct(n(hl.pct), 2)}.`, learn: ['insiders'], source_id: hl.source_id,
      })
    }
  }
  return out
}

// ── 3. What changed ─────────────────────────────────────────────────────

function whatChanged(study) {
  return arr(study?.period_notes)
    .filter((r) => r?.period_end && hasText(r.what_changed_md))
    .slice()
    .sort((a, b) => String(b.period_end).localeCompare(String(a.period_end)))
    .slice(0, 3)
    .map((r) => ({ id: r.id || r.period_end, label: hasText(r.fiscal_label) ? r.fiscal_label.trim() : formatMonthYear(r.period_end), line: firstSentence(r.what_changed_md), md: r.what_changed_md }))
}

// ── 4. The long view ────────────────────────────────────────────────────

function longView(study, type, rows) {
  if (!rows.length) return null
  const { currency, unit, lender } = type
  const show = (v) => figure(v, currency, unit)
  const line = (key, label, learn, get) => {
    const cells = rows.map((r) => {
      const got = get(r)
      const note = key === 'profit' ? oneOffNote(r, currency, unit) : null
      if (!got && !note) return null
      return { value: got ? got.text : '', source_id: got ? got.source_id : r.source_id, note }
    })
    return cells.some(Boolean) ? { key, label, learn, cells } : null
  }
  const fin = (k) => (r) => (n(r[k]) === null ? null : { text: show(r[k]), source_id: r.source_id })
  const out = [
    line('revenue', 'Revenue', 'revenue', fin('revenue')),
    line('profit', 'Profit', 'profit', fin('pat')),
    lender ? null : line('cfo', 'Op. cash', 'operating_cash', fin('cfo')),
    line('equity', 'Equity', 'equity', fin('equity')),
    line('debt', 'Debt', 'debt', fin('total_debt')),
    line('roe', `ROE ${CALC}`, 'roe', (r) => {
      const v = roeAt(study, r)
      return v ? { text: pct(v.value), source_id: v.source_id } : null
    }),
  ]
  let aumUnit = null
  if (lender) {
    const aum = line('aum', 'AUM', 'aum', (r) => {
      const k = kpiAt(study, r, 'aum')
      if (!k || k.value === null) return null
      const mu = kpiMoneyUnit(k.row.unit)
      if (mu && (mu.currency !== String(currency || '').toUpperCase() || mu.unit !== unit)) aumUnit = mu
      return { text: mu ? figure(k.value, mu.currency, mu.unit) : num(k.value, givenDecimals(k.value)), source_id: k.row.source_id }
    })
    out.push(aum)
    if (aum && aumUnit) aum.label = `AUM (${currencySymbol(aumUnit.currency).trim()} ${UNIT_SHORT[aumUnit.unit]?.trim() || aumUnit.unit})`
  }
  return {
    years: rows.map((r) => fiscalLabel(r)),
    unitLabel: [currencySymbol(currency).trim(), unit ? UNIT_SHORT[unit]?.trim() || unit : null].filter(Boolean).join(' '),
    rows: out.filter(Boolean),
  }
}

// ── 5. Fact check ───────────────────────────────────────────────────────

const YES = 'YES'
const NO = 'NO'
const NA = 'N/A'
const NOT_HERE = '(not used in this market)'

/**
 * The last values of `get` over FY rows, NULL years skipped, at most
 * `max` changes. → { values, n } or null when fewer than `min` values.
 */
function lastValues(rows, get, max, min = 3) {
  const v = rows.map(get).filter((x) => x !== null)
  const w = v.slice(-(max + 1))
  return w.length >= min ? { values: w, n: w.length - 1 } : null
}

/** "rose in 3 of the last 3 years" / "rose in at least 4 of the last 5 years". */
function risesLine(what, rows, get) {
  const s = lastValues(rows, get, 5)
  if (!s) return null
  const need = s.n <= 3 ? s.n : s.n - 1
  let up = 0
  for (let i = 1; i < s.values.length; i++) if (s.values[i] > s.values[i - 1]) up++
  const text = need === s.n ? `${what} rose in ${need} of the last ${s.n} years` : `${what} rose in at least ${need} of the last ${s.n} years`
  return { text, answer: up >= need ? YES : NO }
}

/** FY share counts (shares_outstanding on the row, else the kpi), NULL years skipped. */
function sharesAt(study, row) {
  const own = n(row.shares_outstanding)
  if (own !== null && own > 0) return own
  const k = kpiAt(study, row, 'shares_outstanding')
  return k && k.value !== null && k.value > 0 ? k.value : null
}

/**
 * Lines without enough data are left out. The India-only lines (promoter
 * holding, pledges) say "(not used in this market)" elsewhere.
 */
function factCheck(study, type, rows) {
  const last = rows[rows.length - 1]
  const lines = []
  const add = (key, text, answer, note = null) => lines.push({ key, text, answer, note })
  const yn = (ok) => (ok ? YES : NO)
  const at = (r, k) => (r ? n(r[k]) : null)

  const rev = risesLine('Revenue', rows, (r) => at(r, 'revenue'))
  if (rev) add('revenue', rev.text, rev.answer)
  const pat = risesLine('Profit', rows, (r) => at(r, 'pat'))
  if (pat) add('profit', pat.text, pat.answer)

  if (type.lender) {
    const g = kpiSeries(study, 'gnpa')
    const gl = g[g.length - 1]
    if (gl) add('gnpa', 'Gross NPA below 2% at the latest date', yn(n(gl.value) < 2))
    const cr = kpiSeries(study, ['crar', 'car'])
    const cl = cr[cr.length - 1]
    if (cl) add('crar', 'Capital adequacy above 15% at the latest date', yn(n(cl.value) > 15))
    const de = last ? deAt(study, last) : null
    if (de) add('de4', 'Debt to equity below 4x at the latest year-end', yn(de.value < 4))
  } else {
    const both = rows.filter((r) => at(r, 'cfo') !== null && at(r, 'pat') !== null).slice(-5)
    if (both.length >= 3) {
      const k = both.length
      const cfo = both.reduce((s, r) => s + at(r, 'cfo'), 0)
      const sum = both.reduce((s, r) => s + at(r, 'pat'), 0)
      add('cash', `Operating cash over ${k} years was at least 80% of profit over ${k} years`, yn(cfo >= 0.8 * sum))
    }
    const cash = at(last, 'cash')
    const debt = at(last, 'total_debt')
    const eq = at(last, 'equity')
    if (cash !== null && debt !== null) add('netcash', 'Cash exceeded debt at the latest year-end', yn(cash > debt))
    if (debt !== null && eq !== null) add('debt_eq', 'Debt was less than equity at the latest year-end', yn(debt < eq))
  }

  const roe = last ? roeAt(study, last) : null
  if (roe) add('roe', 'Return on equity was above 15% in the latest year (a common rule of thumb)', yn(roe.value > 15))

  const eq = lastValues(rows, (r) => at(r, 'equity'), 3)
  if (eq) {
    let grew = true
    for (let i = 1; i < eq.values.length; i++) if (!(eq.values[i] > eq.values[i - 1])) grew = false
    add('equity', `Equity grew every year for the last ${eq.n} years`, yn(grew))
  }

  // Hidden until a share count is filed for 3 or more years.
  const sh = lastValues(rows, (r) => sharesAt(study, r), 3)
  if (sh) {
    const g = (sh.values[sh.values.length - 1] / sh.values[0] - 1) * 100
    add('dilution', `Share count grew less than 5% in ${sh.n} years (little dilution)`, yn(g < 5))
  }

  if (type.promoters) {
    const h = holdingSeries(study, 'promoter_insider').filter((r) => n(r.pct) !== null).slice(-4)
    if (h.length === 4) {
      let held = true
      for (let i = 1; i < 4; i++) if (Math.round(n(h[i].pct) * 100) < Math.round(n(h[i - 1].pct) * 100)) held = false
      add('promoter', 'Promoter holding did not fall over the last 4 shareholding dates', yn(held))
    }
    const hl = holdingSeries(study, 'promoter_insider')
    const q = hl.length ? n(hl[hl.length - 1].pledged_pct) : null
    if (q !== null) add('pledge', 'No promoter shares pledged at the latest date', yn(q === 0))
  } else {
    add('promoter', 'Promoter holding did not fall over the last 4 shareholding dates', NA, NOT_HERE)
    add('pledge', 'No promoter shares pledged at the latest date', NA, NOT_HERE)
  }

  if (!type.lender) {
    if (rows.length >= 3) {
      const a = rows[rows.length - 3]
      const r0 = at(a, 'receivables'), r1 = at(last, 'receivables'), v0 = at(a, 'revenue'), v1 = at(last, 'revenue')
      if (r0 !== null && r1 !== null && v0 > 0 && r0 > 0 && v1 !== null) add('receivables', 'Receivables grew no faster than revenue over the last 2 years', yn(r1 / r0 <= v1 / v0))
    }
    const e = at(last, 'ebitda')
    const f = at(last, 'finance_cost')
    if (e !== null && f !== null) add('interest', `Interest cover above 3x in the latest year: EBITDA ÷ finance cost ${CALC}`, yn(f === 0 ? e > 0 : e / f > 3))
  }
  return lines
}

// ── The card ────────────────────────────────────────────────────────────

/**
 * → null when the study has nothing to show, else
 *   { type, upTo, what, view: [rows], changed: [notes], long, facts: [lines] }
 */
export function fileCard(study) {
  const s = study || {}
  const c = s.company || {}
  const type = companyType(s)
  const rows = fyRows(s)
  const last = rows[rows.length - 1]
  const card = {
    type,
    upTo: last ? fiscalLabel(last) : null,
    what: whatItDoes(c),
    view: thirtySecondView(s, type, rows),
    changed: whatChanged(s),
    long: longView(s, type, rows),
    facts: rows.length ? factCheck(s, type, rows) : [],
  }
  if (!card.what && !card.view.length && !card.changed.length && !card.long) return null
  return card
}

/** Words the File Card and its glossary must never contain (scripts/test_study_render.mjs). */
export const FILE_CARD_BANNED = [
  'buy', 'sell', 'valuation', 'target', 'cheap', 'expensive', 'undervalued', 'overvalued',
  'upside', 'downside', 'fair value', 'P/E', 'worth', 'strong', 'weak', 'good', 'bad',
  'healthy', 'comfortable', 'positive', 'negative',
]

// ── Depth selector (FileCard.jsx) ─────────────────────────────────────────

export const DEPTHS = [
  ['2', '2 min'],
  ['10', '10 min'],
  ['full', 'Full study'],
]
export const DEPTH_KEY = 'cf_depth'

/**
 * Sets the reading depth on <html> before the page paints, so hidden parts
 * never flash; the prerender puts it in the <head> of study pages. The page
 * script (terminal.js) does the rest.
 */
export const DEPTH_EARLY_JS = `(function(){var v;try{v=localStorage.getItem('${DEPTH_KEY}')}catch(e){}if(v!=='2'&&v!=='10'&&v!=='full')v=window.matchMedia&&matchMedia('(min-width: 768px)').matches?'10':'2';document.documentElement.setAttribute('data-cf-depth',v)})()`
