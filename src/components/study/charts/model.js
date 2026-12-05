/**
 * charts/model.js — pure data models for the study charts (Phase 7).
 *
 * One builder per chart_key. Each takes the `study` object (same shape as
 * StudyPage's prop) and returns the numbers the component draws, or null
 * when the data for that chart is missing — a null chart renders nothing,
 * so there is never an empty box.
 *
 * Imports only series.js / format.js (never data.js or labels.js), so
 * data.js can use these models for section predicates without a cycle.
 *
 * Conventions (studies_v8_charts.sql): amounts are in the row's reporting
 * unit; costs are positive numbers; exceptional_items is signed (loss < 0).
 */
import { arr, financialSeries, hasText, kpiRows, latestRevisions, monthIndex, shKey, sortedRows } from '../series.js'
import { fiscalLabel, formatMonthYear, kpiUnit, toNum } from '../format.js'

// ── Registry ────────────────────────────────────────────────────────────
// region = where StudyPage places the chart. Order here = default order.
export const CHART_DEFS = [
  { key: 'kpi_strip', region: 'strip', title: 'At a glance' },
  { key: 'revenue_quarters', region: 'latest', title: 'Quarterly revenue' },
  { key: 'margins', region: 'latest', title: 'Margins by quarter' },
  { key: 'where_100', region: 'history', title: 'Where each ₹100 of revenue went' },
  { key: 'profit_vs_cash', region: 'cash', title: 'Profit and operating cash flow' },
  { key: 'balance', region: 'cash', title: 'Balance sheet items' },
  { key: 'interest_share', region: 'cash', title: 'Interest as a share of EBITDA' },
  { key: 'kpi_trend', region: 'kpis', title: 'Key metrics over time' },
  { key: 'pipeline', region: 'kpis', title: 'Orders and pipeline' },
  { key: 'ownership', region: 'ownership', title: 'Who owns the company' },
  { key: 'timeline', region: 'timeline', title: 'Key moments' },
]
export const CHART_KEYS = CHART_DEFS.map((d) => d.key)
export const chartDef = (key) => CHART_DEFS.find((d) => d.key === key)

const n = toNum
const uniq = (xs) => [...new Set(xs.filter(Boolean))]
const lastN = (xs, k) => xs.slice(Math.max(0, xs.length - k))

/** Currency / unit for a series: the latest row's, else the study's. */
function units(study, row) {
  const c = study?.company || {}
  return { currency: row?.currency || c.reporting_currency || null, unit: row?.unit || c.reporting_unit || null }
}

function backBy(series, row, months) {
  const target = monthIndex(row.period_end) - months
  return series.find((r) => monthIndex(r.period_end) === target) || null
}

// ── 1. KPI strip ────────────────────────────────────────────────────────

/**
 * Latest value of each headline KPI (its latest row is marked is_headline),
 * with the previous period of the same type.
 */
function headlineKpis(study) {
  const rows = kpiRows(study).filter((r) => !r.kind || r.kind === 'actual')
  const byMetric = new Map()
  for (const r of rows.slice().sort((a, b) => String(a.period_end).localeCompare(String(b.period_end)))) {
    if (!byMetric.has(r.metric_key)) byMetric.set(r.metric_key, [])
    byMetric.get(r.metric_key).push(r)
  }
  return [...byMetric.values()]
    .filter((list) => list[list.length - 1].is_headline)
    .map((list) => {
      const latest = list[list.length - 1]
      const prev = list.filter((r) => r.period_type === latest.period_type).slice(-2, -1)[0] || null
      return { latest, prev, order: Math.min(...list.map((r) => n(r.sort_order) ?? 0)) }
    })
    .sort((a, b) => a.order - b.order)
}

export function kpiStripModel(study) {
  const q = financialSeries(study?.financial_periods, 'Q')
  const fy = financialSeries(study?.financial_periods, 'FY')
  const tiles = []

  const rq = q.filter((r) => n(r.revenue) !== null)
  if (rq.length) {
    const r = rq[rq.length - 1]
    const ago = backBy(q, r, 12)
    const g = ago && n(ago.revenue) > 0 ? ((n(r.revenue) - n(ago.revenue)) / n(ago.revenue)) * 100 : null
    tiles.push({ kind: 'amount', label: `Revenue, ${fiscalLabel(r)}`, value: n(r.revenue), ...units(study, r), delta: g === null ? null : { pct: g, text: 'YoY' }, source_id: r.source_id })
  }
  const mq = q.filter((r) => n(r.ebitda) !== null && n(r.revenue) > 0)
  if (mq.length) {
    const r = mq[mq.length - 1]
    const m = (n(r.ebitda) / n(r.revenue)) * 100
    const ago = backBy(q, r, 12)
    const pm = ago && n(ago.ebitda) !== null && n(ago.revenue) > 0 ? (n(ago.ebitda) / n(ago.revenue)) * 100 : null
    tiles.push({ kind: 'pct', label: `EBITDA margin, ${fiscalLabel(r)}`, value: m, delta: pm === null ? null : { from: pm, fromLabel: fiscalLabel(ago), up: m > pm }, source_id: r.source_id })
  }
  const heads = headlineKpis(study).slice(0, 2)
  for (const { latest, prev } of heads) {
    tiles.push({
      kind: 'kpi',
      label: `${latest.label}, ${fiscalLabel(latest)}`,
      value: n(latest.value),
      unit: latest.unit,
      delta: prev && n(prev.value) !== null ? { from: n(prev.value), fromLabel: fiscalLabel(prev), up: n(latest.value) > n(prev.value), unit: prev.unit } : null,
      source_id: latest.source_id,
    })
  }
  if (heads.length < 2) {
    const cf = fy.filter((r) => n(r.cfo) !== null)
    if (cf.length) {
      const r = cf[cf.length - 1]
      const p = cf.length > 1 ? cf[cf.length - 2] : null
      tiles.push({ kind: 'amount', label: `Operating cash flow, ${fiscalLabel(r)}`, value: n(r.cfo), ...units(study, r), delta: p ? { from: n(p.cfo), fromLabel: fiscalLabel(p), up: n(r.cfo) > n(p.cfo), amount: true } : null, source_id: r.source_id })
    }
  }
  const shown = tiles.slice(0, 4)
  if (shown.length < 2) return null
  return { tiles: shown, sourceIds: uniq(shown.map((t) => t.source_id)) }
}

// ── 2. Quarterly revenue ────────────────────────────────────────────────

export function revenueQuartersModel(study) {
  const q = financialSeries(study?.financial_periods, 'Q').filter((r) => n(r.revenue) !== null)
  const rows = lastN(q, 8)
  if (rows.length < 2) return null
  return {
    points: rows.map((r) => ({ label: fiscalLabel(r), value: n(r.revenue), ebitda: n(r.ebitda) })),
    ...units(study, rows[rows.length - 1]),
    sourceIds: uniq(rows.map((r) => r.source_id)),
  }
}

// ── 3. Margins ──────────────────────────────────────────────────────────

export function marginsModel(study) {
  const q = financialSeries(study?.financial_periods, 'Q').filter((r) => n(r.revenue) > 0 && n(r.ebitda) !== null)
  const rows = lastN(q, 8)
  if (rows.length < 3) return null
  const pbt = rows.every((r) => n(r.pat) !== null && n(r.tax) !== null)
  const pat = !pbt && rows.every((r) => n(r.pat) !== null)
  const second = pbt ? 'PBT' : pat ? 'PAT' : null
  return {
    second,
    points: rows.map((r) => ({
      label: fiscalLabel(r),
      a: (n(r.ebitda) / n(r.revenue)) * 100,
      b: second === 'PBT' ? ((n(r.pat) + n(r.tax)) / n(r.revenue)) * 100 : second === 'PAT' ? (n(r.pat) / n(r.revenue)) * 100 : null,
    })),
    sourceIds: uniq(rows.map((r) => r.source_id)),
  }
}

// ── 4. Where each ₹100 went ─────────────────────────────────────────────

export function where100Model(study) {
  const fy = financialSeries(study?.financial_periods, 'FY').filter(
    (r) => n(r.revenue) > 0 && n(r.pat) !== null && ['materials_cost', 'employee_cost', 'other_expenses'].every((k) => n(r[k]) !== null),
  )
  if (!fy.length) return null
  const r = fy[fy.length - 1]
  const rev = n(r.revenue)
  const per = (v) => (v / rev) * 100
  const steps = [{ label: 'Revenue', value: 100, type: 'total' }]
  const cost = (label, k) => n(r[k]) !== null && n(r[k]) !== 0 && steps.push({ label, value: -per(Math.abs(n(r[k]))), type: 'cost' })
  cost('Materials', 'materials_cost')
  cost('Employees', 'employee_cost')
  cost('Other expenses', 'other_expenses')
  if (n(r.other_income)) steps.push({ label: 'Other income', value: per(n(r.other_income)), type: n(r.other_income) > 0 ? 'add' : 'cost' })
  cost('Interest', 'finance_cost')
  cost('Depreciation', 'depreciation')
  if (n(r.exceptional_items)) steps.push({ label: 'One-off items', value: per(n(r.exceptional_items)), type: n(r.exceptional_items) > 0 ? 'add' : 'cost' })
  cost('Tax', 'tax')
  const profit = per(n(r.pat))
  const sum = steps.slice(1).reduce((a, s) => a + s.value, 100)
  const residual = profit - sum
  if (Math.abs(residual) >= 0.05) steps.push({ label: 'Other', value: residual, type: residual > 0 ? 'add' : 'cost' })
  steps.push({ label: profit < 0 ? 'Loss' : 'Profit', value: profit, type: 'total' })
  // running positions
  let run = 0
  let lo = 0
  let hi = 100
  const bars = steps.map((s) => {
    let a
    let b
    if (s.type === 'total') {
      a = Math.min(0, s.value)
      b = Math.max(0, s.value)
      run = s.value
    } else {
      a = Math.min(run, run + s.value)
      b = Math.max(run, run + s.value)
      run += s.value
    }
    lo = Math.min(lo, a)
    hi = Math.max(hi, b)
    return { ...s, a, b }
  })
  return { fy: fiscalLabel(r), currency: units(study, r).currency, bars, lo, hi, sourceIds: uniq([r.source_id]) }
}

// ── 5. Profit vs cash ───────────────────────────────────────────────────

export function profitVsCashModel(study) {
  const fy = financialSeries(study?.financial_periods, 'FY').filter((r) => n(r.pat) !== null && n(r.cfo) !== null)
  const rows = lastN(fy, 5)
  if (!rows.length) return null
  return {
    points: rows.map((r) => ({ label: fiscalLabel(r), pat: n(r.pat), cfo: n(r.cfo) })),
    ...units(study, rows[rows.length - 1]),
    sourceIds: uniq(rows.map((r) => r.source_id)),
  }
}

// ── 6. Balance sheet ────────────────────────────────────────────────────

export const BALANCE_ITEMS = [
  ['inventory', 'Inventory'],
  ['receivables', 'Trade receivables'],
  ['total_debt', 'Borrowings'],
  ['equity', 'Equity'],
]

export function balanceModel(study) {
  const fy = financialSeries(study?.financial_periods, 'FY').filter((r) => BALANCE_ITEMS.some(([k]) => n(r[k]) !== null))
  if (!fy.length) return null
  const b = fy[fy.length - 1]
  const a = fy.length > 1 ? fy[fy.length - 2] : null
  const items = BALANCE_ITEMS.filter(([k]) => n(b[k]) !== null).map(([k, label]) => ({ key: k, label, prev: a ? n(a[k]) : null, latest: n(b[k]) }))
  if (!items.length) return null
  const max = Math.max(...items.flatMap((i) => [i.prev ?? 0, i.latest ?? 0]).map((v) => Math.abs(v)), 1)
  return {
    prevLabel: a ? formatMonthYear(a.period_end) : null,
    latestLabel: formatMonthYear(b.period_end),
    items,
    max,
    ...units(study, b),
    sourceIds: uniq([a?.source_id, b.source_id]),
  }
}

// ── 7. Interest share ───────────────────────────────────────────────────

export function interestShareModel(study) {
  const ok = (r) => n(r.finance_cost) !== null && n(r.ebitda) > 0
  const fy = financialSeries(study?.financial_periods, 'FY').filter(ok)
  const q = financialSeries(study?.financial_periods, 'Q').filter(ok)
  const rows = [...(fy.length ? [fy[fy.length - 1]] : []), ...lastN(q, 2)]
  if (!rows.length) return null
  return {
    rows: rows.map((r) => ({ label: fiscalLabel(r), finance: n(r.finance_cost), ebitda: n(r.ebitda), pct: (n(r.finance_cost) / n(r.ebitda)) * 100 })),
    ...units(study, rows[rows.length - 1]),
    sourceIds: uniq(rows.map((r) => r.source_id)),
  }
}

// ── 8. KPI trend (small multiples) ──────────────────────────────────────

const TYPE_PREF = { FY: 0, Q: 1, H: 2 }

export function kpiTrendModel(study) {
  const rows = kpiRows(study).filter((r) => !r.kind || r.kind === 'actual')
  const byMetric = new Map()
  rows.forEach((r, i) => {
    if (!byMetric.has(r.metric_key)) byMetric.set(r.metric_key, { rows: [], order: n(r.sort_order) ?? 0, seen: i })
    const m = byMetric.get(r.metric_key)
    m.rows.push(r)
    m.order = Math.min(m.order, n(r.sort_order) ?? 0)
  })
  const metrics = []
  for (const [key, m] of byMetric) {
    // One period type per chart (FY and Q values do not belong on one line).
    const counts = {}
    for (const r of m.rows) counts[r.period_type] = (counts[r.period_type] || 0) + 1
    const type = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || (TYPE_PREF[a] ?? 9) - (TYPE_PREF[b] ?? 9))[0]
    const series = lastN(m.rows.filter((r) => r.period_type === type).sort((a, b) => String(a.period_end).localeCompare(String(b.period_end))), 8)
    if (series.length < 3) continue
    const last = series[series.length - 1]
    const u = kpiUnit(last.unit)
    metrics.push({
      key,
      label: last.label || key,
      unit: last.unit,
      line: Boolean(u.suffix),
      points: series.map((r) => ({ label: fiscalLabel(r), value: n(r.value) })),
      order: m.order,
      seen: m.seen,
      source_id: last.source_id,
    })
  }
  metrics.sort((a, b) => a.order - b.order || a.seen - b.seen)
  const shown = metrics.slice(0, 6)
  if (!shown.length) return null
  return { metrics: shown, currency: study?.company?.reporting_currency || null, sourceIds: uniq(shown.map((m) => m.source_id)) }
}

// ── 9. Pipeline ─────────────────────────────────────────────────────────

const normUnit = (u) => String(u || '').trim().toLowerCase().replace(/\s+/g, ' ')

export function pipelineModel(study) {
  const rows = kpiRows(study).filter((r) => r.kind === 'firm' || r.kind === 'not_firm')
  if (!rows.length) return null
  // One unit per chart: the most common one.
  const counts = new Map()
  for (const r of rows) counts.set(normUnit(r.unit), (counts.get(normUnit(r.unit)) || 0) + 1)
  const unit = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0]
  const same = rows.filter((r) => normUnit(r.unit) === unit)
  const items = [
    ...same.filter((r) => r.kind === 'firm').sort((a, b) => String(a.period_end).localeCompare(String(b.period_end))),
    ...same.filter((r) => r.kind === 'not_firm').sort((a, b) => n(a.value) - n(b.value)),
  ].map((r) => ({ label: `${r.label}, ${formatMonthYear(r.period_end)}`, value: n(r.value), kind: r.kind === 'firm' ? 'firm' : 'not_firm', source_id: r.source_id }))
  const c = study?.company || {}
  const fy = financialSeries(study?.financial_periods, 'FY').filter((r) => n(r.revenue) !== null)
  const rev = fy[fy.length - 1]
  const studyUnits = [normUnit(c.reporting_unit), normUnit(`${c.reporting_currency || ''} ${c.reporting_unit || ''}`)]
  const withRevenue = rev && unit && studyUnits.includes(unit)
  if (withRevenue) items.unshift({ label: `${fiscalLabel(rev)} revenue (actual)`, value: n(rev.revenue), kind: 'actual', source_id: rev.source_id })
  const max = Math.max(...items.map((i) => Math.abs(i.value)), 1)
  const rawUnit = same[0].unit
  return { items, max, unit: rawUnit, withRevenue: Boolean(withRevenue), currency: c.reporting_currency || null, sourceIds: uniq(items.map((i) => i.source_id)) }
}

// ── 10. Ownership ───────────────────────────────────────────────────────

// Non-overlapping categories only (mutual funds and insurance are part of
// domestic institutions in most filings), in stacking order.
const OWN_SEGMENTS = [
  ['promoter_insider', 'Promoters', 's1'],
  ['institutional_foreign', 'Foreign institutions', 's2'],
  ['institutional_domestic', 'Domestic institutions', 's2b'],
  ['public_retail', 'Public', 'neg'],
  ['government', 'Government', 'negb'],
  ['other', 'Other', 'negb'],
]

export function ownershipModel(study) {
  const rows = latestRevisions(arr(study?.shareholding).filter((r) => r?.period_end && r?.category), shKey).filter((r) => n(r.pct) !== null)
  if (!rows.length) return null
  const end = rows.map((r) => r.period_end).sort().pop()
  const at = rows.filter((r) => r.period_end === end)
  const get = (k) => at.find((r) => r.category === k)
  const segments = OWN_SEGMENTS.filter(([k]) => n(get(k)?.pct) > 0).map(([k, label, tone]) => ({ key: k, label, tone, pct: n(get(k).pct) }))
  if (!segments.length) return null
  const ofWhich = [
    ['mutual_funds', 'of which mutual funds'],
    ['insurance', 'of which insurance'],
  ]
    .filter(([k]) => n(get(k)?.pct) > 0)
    .map(([k, label]) => ({ key: k, label, pct: n(get(k).pct) }))
  // Promoter detail: each promoter holder's latest disclosed stake.
  const latestByHolder = new Map()
  for (const o of arr(study?.ownership_changes).slice().sort((a, b) => String(a.period_to).localeCompare(String(b.period_to)))) {
    if (o?.holder_type === 'promoter' && hasText(o.holder_name)) latestByHolder.set(o.holder_name.trim().toLowerCase(), o)
  }
  const promoters = [...latestByHolder.values()]
    .filter((o) => n(o.pct_to) > 0)
    .sort((a, b) => n(b.pct_to) - n(a.pct_to))
    .map((o) => ({ name: o.holder_name.trim(), pct: n(o.pct_to), asOf: o.period_to }))
  const pledged = n(get('promoter_insider')?.pledged_pct)
  return {
    asOf: end,
    segments,
    ofWhich,
    promoters,
    pledged: pledged > 0 ? pledged : null,
    sourceIds: uniq([...at.map((r) => r.source_id), ...promoters.length ? arr(study?.ownership_changes).filter((o) => o?.holder_type === 'promoter').map((o) => o.source_id) : []]),
  }
}

// ── 11. Timeline (dots) ─────────────────────────────────────────────────

export function timelineModel(study) {
  const rows = sortedRows(study?.timeline).filter((t) => hasText(t?.title) && !t.is_pull_quote)
  if (rows.length < 2) return null
  return {
    events: rows.map((t) => ({
      when: n(t.event_year) !== null ? String(t.event_year) : t.event_date ? formatMonthYear(t.event_date) : '',
      title: t.title.trim(),
    })),
    sourceIds: uniq(rows.map((t) => t.source_id)),
  }
}

// ── Settings + assembly ─────────────────────────────────────────────────

const BUILDERS = {
  kpi_strip: kpiStripModel,
  revenue_quarters: revenueQuartersModel,
  margins: marginsModel,
  where_100: where100Model,
  profit_vs_cash: profitVsCashModel,
  balance: balanceModel,
  interest_share: interestShareModel,
  kpi_trend: kpiTrendModel,
  pipeline: pipelineModel,
  ownership: ownershipModel,
  timeline: timelineModel,
}

export function buildChart(key, study) {
  const fn = BUILDERS[key]
  return fn ? fn(study) : null
}

/** True when the chart has data and is not hidden in study_chart_settings. */
export function chartVisible(study, key) {
  if (chartSettings(study).get(key)?.is_hidden) return false
  return buildChart(key, study) !== null
}

/** study.chart_settings → Map(chart_key → row). */
export function chartSettings(study) {
  return new Map(arr(study?.chart_settings).filter((r) => r?.chart_key).map((r) => [r.chart_key, r]))
}

/**
 * Every visible chart with data, grouped by region and ordered:
 * { strip: [chart], latest: [...], history, cash, kpis, ownership, timeline }
 * chart = { key, title, dek (string|null), model, setting }
 */
export function studyCharts(study) {
  const settings = chartSettings(study)
  const out = { strip: [], latest: [], history: [], cash: [], kpis: [], ownership: [], timeline: [] }
  CHART_DEFS.forEach((def, i) => {
    const st = settings.get(def.key)
    if (st?.is_hidden) return
    const model = buildChart(def.key, study)
    if (!model) return
    out[def.region].push({
      key: def.key,
      title: hasText(st?.title) ? st.title.trim() : null,
      dek: hasText(st?.dek) ? st.dek.trim() : null,
      model,
      order: n(st?.sort_order) || 0,
      index: i,
    })
  })
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.order - b.order || a.index - b.index)
  return out
}
