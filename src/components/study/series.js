/**
 * series.js — pure period helpers shared by data.js and the chart models
 * (charts/model.js). No imports from data.js, so data.js can import the
 * chart models without a cycle. data.js re-exports everything here.
 */
import { toNum } from './format.js'

export const arr = (v) => (Array.isArray(v) ? v : [])
export const hasText = (v) => typeof v === 'string' && v.trim() !== ''

export const bySortOrder = (a, b) => (toNum(a?.sort_order) ?? 0) - (toNum(b?.sort_order) ?? 0)
export const sortedRows = (rows) => arr(rows).slice().sort(bySortOrder)
export const byPeriodAsc = (a, b) => String(a.period_end).localeCompare(String(b.period_end))

// ── Revisions ───────────────────────────────────────────────────────────

export function latestRevisions(rows, keyFn) {
  const best = new Map()
  for (const r of arr(rows)) {
    if (!r) continue
    const k = keyFn(r)
    const prev = best.get(k)
    if (!prev || (toNum(r.revision) ?? 1) > (toNum(prev.revision) ?? 1)) best.set(k, r)
  }
  return [...best.values()]
}

export const finKey = (r) => [r.period_end, r.period_type, r.basis].join('|')
export const segKey = (r) => [r.period_end, r.period_type, r.basis, r.segment_name].join('|')
export const shKey = (r) => [r.period_end, r.category].join('|')
export const kpiKey = (r) => [r.period_end, r.period_type, r.metric_key].join('|')

/** Consolidated when available, else standalone. */
export function pickBasis(rows) {
  if (rows.some((r) => r.basis === 'consolidated')) return 'consolidated'
  if (rows.some((r) => r.basis === 'standalone')) return 'standalone'
  return null
}

/** Months since year 0 for a 'YYYY-MM-DD' — used to find QoQ / YoY comparables. */
export function monthIndex(iso) {
  const m = /^(\d{4})-(\d{2})/.exec(String(iso || ''))
  return m ? Number(m[1]) * 12 + Number(m[2]) : null
}

export const FIN_METRICS = [
  'revenue', 'ebitda', 'pat', 'eps', 'other_income', 'total_debt', 'cash', 'cfo', 'capex',
  'materials_cost', 'employee_cost', 'other_expenses', 'finance_cost', 'depreciation',
  'tax', 'exceptional_items', 'inventory', 'receivables', 'payables', 'equity',
]
export const rowHasNumbers = (r) => FIN_METRICS.some((k) => toNum(r?.[k]) !== null)

/** Latest-revision rows of one period_type, one basis, oldest first. */
export function financialSeries(rows, periodType) {
  const latest = latestRevisions(
    arr(rows).filter((r) => r?.period_type === periodType && r.period_end),
    finKey,
  ).filter(rowHasNumbers)
  const basis = pickBasis(latest)
  return latest.filter((r) => r.basis === basis).sort(byPeriodAsc)
}

export function kpiRows(s) {
  return latestRevisions(
    arr(s?.kpi_periods).filter((r) => r?.period_end && hasText(r?.metric_key)),
    kpiKey,
  ).filter((r) => toNum(r.value) !== null)
}
