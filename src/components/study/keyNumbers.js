/**
 * keyNumbers.js — the Key numbers panel under the study header (pure).
 *
 * Reads only what the page already loads: study.financial_periods (from
 * study_financials_latest, latest revision per period and basis) and
 * study.kpi_periods (from study_kpis_latest). The latest FY row of the
 * series the page uses (consolidated when present, else standalone) feeds
 * every cell.
 *
 * Rules
 *   - A cell whose value is missing is left out (never 0, never a dash).
 *   - Amounts stay in the filing's currency and unit; nothing is converted.
 *   - ROCE / ROE come from the company's own key metric for that year
 *     (metric_key 'roce' / 'roe'); when it is missing they are calculated
 *     and the label says "(our calculation)".
 *   - Lenders (banks, NBFCs, insurers, financial services) get Cash, Debt,
 *     ROE and Debt/equity instead: ROCE, net cash and operating cash flow
 *     do not describe a lender.
 */
import { financialSeries, kpiRows } from './series.js'
import { currencySymbol, fiscalLabel, formatNumber, toNum, usesIndianGrouping } from './format.js'

const n = toNum
const CALC = '(our calculation)'

// Short units, as written in amounts: "₹1,713 cr", "US$48.3m", "£312m".
const UNIT_SHORT = { crore: ' cr', lakh: ' lakh', million: 'm', billion: 'bn', thousand: 'k' }

/** Sector or industry that reads as a lender. */
export const LENDER_RE = /\b(bank|banks|banking|nbfcs?|lenders?|lending|insurers?|insurance|financial services)\b/i
/** Lenders whose sector/industry text does not say so. */
export const LENDER_SLUGS = ['klarna-group-plc', 'paisalo-digital']

export function isLender(company) {
  const c = company || {}
  if (LENDER_SLUGS.includes(c.slug)) return true
  return LENDER_RE.test(String(c.sector || '')) || LENDER_RE.test(String(c.industry || ''))
}

/** "₹1,713 cr", "US$48.3m", "−₹12.0 cr". */
export function shortAmount(value, currency, unit) {
  const v = n(value)
  if (v === null) return null
  // A real zero (no borrowings) reads "₹0 cr", not "₹0.00 cr".
  const body = v === 0 ? '0' : formatNumber(Math.abs(v), { indian: usesIndianGrouping(currency, unit) })
  const suffix = unit ? UNIT_SHORT[unit] ?? ` ${unit}` : ''
  return `${v < 0 ? '−' : ''}${currencySymbol(currency)}${body}${suffix}`
}

const pct = (v) => `${formatNumber(v, { decimals: 1 })}%`

/** The company's own key metric for this FY, or null. */
function kpiFor(study, row, key) {
  const hit = kpiRows(study).find(
    (k) => k.metric_key === key && k.period_type === 'FY' && String(k.period_end).slice(0, 10) === String(row.period_end).slice(0, 10),
  )
  return hit ? n(hit.value) : null
}

/** (EBITDA + other income − depreciation) ÷ (equity + debt) × 100. */
export function calcRoce(row) {
  const ebitda = n(row.ebitda)
  const equity = n(row.equity)
  if (ebitda === null || equity === null) return null
  const den = equity + (n(row.total_debt) ?? 0)
  if (den <= 0) return null
  return ((ebitda + (n(row.other_income) ?? 0) - (n(row.depreciation) ?? 0)) / den) * 100
}

/** PAT ÷ equity × 100. */
export function calcRoe(row) {
  const pat = n(row.pat)
  const equity = n(row.equity)
  if (pat === null || equity === null || equity <= 0) return null
  return (pat / equity) * 100
}

/** Total debt ÷ equity. */
export function calcDebtEquity(row) {
  const debt = n(row.total_debt)
  const equity = n(row.equity)
  if (debt === null || equity === null || equity <= 0) return null
  return debt / equity
}

/**
 * → null when there is no FY row with numbers, else
 *   { fiscal_label, lender, cells: [{ key, label, value }] } (cells never empty)
 */
export function keyNumbers(study) {
  const fy = financialSeries(study?.financial_periods, 'FY')
  const row = fy[fy.length - 1]
  if (!row) return null
  const c = study?.company || {}
  const currency = row.currency || c.reporting_currency || null
  const unit = row.unit || c.reporting_unit || null
  const amt = (v) => shortAmount(v, currency, unit)
  const lender = isLender(c)

  const cash = n(row.cash)
  const debt = n(row.total_debt)
  const cells = []
  const add = (key, label, value) => {
    if (value !== null && value !== undefined) cells.push({ key, label, value })
  }

  add('cash', 'Cash', amt(cash))
  add('debt', 'Debt', amt(debt))

  if (!lender) {
    if (cash !== null && debt !== null) {
      const net = cash - debt
      add('net', net >= 0 ? 'Net cash' : 'Net debt', amt(Math.abs(net)))
    }
    const roce = kpiFor(study, row, 'roce')
    if (roce !== null) add('roce', 'ROCE', pct(roce))
    else {
      const v = calcRoce(row)
      if (v !== null) add('roce', `ROCE ${CALC}`, pct(v))
    }
  }

  const roe = kpiFor(study, row, 'roe')
  if (roe !== null) add('roe', 'ROE', pct(roe))
  else {
    const v = calcRoe(row)
    if (v !== null) add('roe', `ROE ${CALC}`, pct(v))
  }

  if (lender) {
    const de = calcDebtEquity(row)
    if (de !== null) add('de', `Debt/equity ${CALC}`, `${formatNumber(de, { decimals: 2 })}x`)
  } else {
    add('cfo', 'Op. cash flow', amt(n(row.cfo)))
  }

  if (!cells.length) return null
  return { fiscal_label: fiscalLabel(row), lender, cells }
}

/** Words the panel must never contain (checked by scripts/test_study_render.mjs). */
export const KEY_NUMBERS_BANNED = [
  'buy', 'sell', 'valuation', 'target', 'undervalued', 'overvalued',
  'upside', 'downside', 'fair value', 'P/E', 'worth',
]
