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
import { arr, financialSeries, hasText, kpiRows, latestRevisions, shKey, sortedRows } from '../series.js'
import { fiscalLabel, formatMonthYearEn, kpiUnit, toNum } from '../format.js'

// ── Registry (keys.js) ──────────────────────────────────────────────────
export { CHART_DEFS, CHART_KEYS, chartDef } from './keys.js'
import { CHART_DEFS } from './keys.js'
import { tapeItems } from './dials.js'

const n = toNum
const uniq = (xs) => [...new Set(xs.filter(Boolean))]
const lastN = (xs, k) => xs.slice(Math.max(0, xs.length - k))

/** Currency / unit for a series: the latest row's, else the study's. */
function units(study, row) {
  const c = study?.company || {}
  return { currency: row?.currency || c.reporting_currency || null, unit: row?.unit || c.reporting_unit || null }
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
    prevLabel: a ? formatMonthYearEn(a.period_end) : null,
    latestLabel: formatMonthYearEn(b.period_end),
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
  const rows = kpiRows(study).filter((r) => (!r.kind || r.kind === 'actual') && !/_target$/.test(r.metric_key))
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
  ].map((r) => ({ label: `${r.label}, ${formatMonthYearEn(r.period_end)}`, value: n(r.value), kind: r.kind === 'firm' ? 'firm' : 'not_firm', source_id: r.source_id }))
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
      when: n(t.event_year) !== null ? String(t.event_year) : t.event_date ? formatMonthYearEn(t.event_date) : '',
      title: t.title.trim(),
    })),
    sourceIds: uniq(rows.map((t) => t.source_id)),
  }
}

// ── 12. Segment mix (100% bars) ─────────────────────────────────────────

/** Share of revenue by segment for the last periods of one type (parts of 100%). */
export function segmentMixModel(study) {
  const rows = latestRevisions(arr(study?.segment_periods).filter((r) => r?.period_end && hasText(r?.segment_name)), (r) =>
    [r.period_end, r.period_type, r.basis, r.segment_name].join('|'),
  ).filter((r) => n(r.revenue) !== null && n(r.revenue) >= 0)
  if (!rows.length) return null
  const counts = {}
  for (const r of rows) counts[r.period_type] = (counts[r.period_type] || 0) + 1
  const type = Object.keys(counts).sort((a, b) => (TYPE_PREF[a] ?? 9) - (TYPE_PREF[b] ?? 9) || counts[b] - counts[a])[0]
  const ofType = rows.filter((r) => r.period_type === type)
  const basis = ofType.some((r) => r.basis === 'consolidated') ? 'consolidated' : ofType[0].basis
  const use = ofType.filter((r) => r.basis === basis)
  const ends = [...new Set(use.map((r) => r.period_end))].sort().slice(-4)
  // Segment order and colours fixed by size in the latest period; at most 4
  // named segments + "Other" (5 colours, never cycled).
  const latest = use.filter((r) => r.period_end === ends[ends.length - 1]).sort((a, b) => n(b.revenue) - n(a.revenue))
  const all = [...new Set(use.map((r) => r.segment_name.trim()))]
  const named = all.length <= 5 ? latest.map((r) => r.segment_name.trim()).concat(all.filter((x) => !latest.some((r) => r.segment_name.trim() === x))) : latest.slice(0, 4).map((r) => r.segment_name.trim())
  const segments = named.slice(0, 5)
  const hasOther = all.some((x) => !segments.includes(x))
  const periods = ends
    .map((end) => {
      const at = use.filter((r) => r.period_end === end)
      const total = at.reduce((a, r) => a + n(r.revenue), 0)
      if (!(total > 0)) return null
      const parts = segments.map((name) => {
        const v = at.filter((r) => r.segment_name.trim() === name).reduce((a, r) => a + n(r.revenue), 0)
        return { name, value: v, pct: (v / total) * 100 }
      })
      if (hasOther) {
        const v = at.filter((r) => !segments.includes(r.segment_name.trim())).reduce((a, r) => a + n(r.revenue), 0)
        parts.push({ name: 'Other', value: v, pct: (v / total) * 100 })
      }
      const row = at[0]
      return { label: fiscalLabel(row), total, parts, source_id: at.find((r) => r.source_id)?.source_id || null }
    })
    .filter(Boolean)
  if (!periods.length) return null
  return {
    names: hasOther ? [...segments, 'Other'] : segments,
    periods,
    ...units(study, use[use.length - 1]),
    sourceIds: uniq(periods.map((p) => p.source_id)),
  }
}

// ── 13. Target progress ─────────────────────────────────────────────────

/**
 * A stated target is a key metric whose metric_key ends in "_target"; its
 * actual is the metric with the same key without the suffix (same unit).
 * Progress = latest actual ÷ latest target.
 */
export function targetProgressModel(study) {
  const rows = kpiRows(study)
  const latestOf = (key) =>
    rows.filter((r) => r.metric_key === key).sort((a, b) => String(a.period_end).localeCompare(String(b.period_end))).pop() || null
  const items = []
  for (const key of uniq(rows.map((r) => r.metric_key)).filter((k) => /_target$/.test(k))) {
    const target = latestOf(key)
    const actual = latestOf(key.replace(/_target$/, ''))
    if (!target || !actual || !(n(target.value) > 0) || n(actual.value) === null) continue
    if (normUnit(target.unit) !== normUnit(actual.unit)) continue
    items.push({
      key: actual.metric_key,
      label: actual.label || actual.metric_key,
      actual: n(actual.value),
      actualLabel: fiscalLabel(actual),
      target: n(target.value),
      targetLabel: target.label || key,
      unit: actual.unit,
      pct: (n(actual.value) / n(target.value)) * 100,
      sourceIds: [actual.source_id, target.source_id],
    })
  }
  if (!items.length) return null
  return { items, currency: study?.company?.reporting_currency || null, sourceIds: uniq(items.flatMap((i) => i.sourceIds)) }
}

// ── Settings + assembly ─────────────────────────────────────────────────

/** The key-figures tape (chart_key kpi_strip): null when fewer than 2 figures. */
export function tapeModel(study) {
  const items = tapeItems(study)
  return items.length ? { items, sourceIds: [] } : null
}

const BUILDERS = {
  kpi_strip: tapeModel,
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
  segment_mix: segmentMixModel,
  target_progress: targetProgressModel,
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
 * Every visible chart with data, in page order:
 * { tape: chart | null, panels: [chart] }
 * chart = { key, code, title (string|null), dek (string|null), model, wide, closed }
 */
export function studyCharts(study) {
  const settings = chartSettings(study)
  const out = { tape: null, panels: [] }
  CHART_DEFS.forEach((def, i) => {
    const st = settings.get(def.key)
    if (st?.is_hidden) return
    const model = buildChart(def.key, study)
    if (!model) return
    const chart = {
      key: def.key,
      code: def.code,
      table: def.table || null,
      wide: Boolean(def.wide),
      closed: Boolean(def.closed),
      title: hasText(st?.title) ? st.title.trim() : null,
      dek: hasText(st?.dek) ? st.dek.trim() : null,
      model,
      order: n(st?.sort_order) || 0,
      index: i,
    }
    if (def.region === 'tape') out.tape = chart
    else out.panels.push(chart)
  })
  out.panels.sort((a, b) => a.order - b.order || a.index - b.index)
  return out
}
