/**
 * data.js — pure selectors and "has data" predicates shared by the study
 * components, StudyToc and StudyPage. One predicate per section, so a
 * section that renders nothing never gets a TOC entry.
 *
 * Expected `study` shape (keys mirror the v3 tables, minus the study_ prefix):
 *   {
 *     company,              // study_companies row
 *     sources, founders, timeline, products, tam, developments, risks,
 *     watch_items, financial_periods, segment_periods, shareholding,
 *     ownership_changes, period_notes, kpi_periods
 *   }
 * Period arrays may contain several revisions per key; only the highest
 * revision is used (same rule as the *_latest views).
 */
import { toNum } from './format.js'

export {
  arr,
  hasText,
  bySortOrder,
  sortedRows,
  byPeriodAsc,
  latestRevisions,
  finKey,
  segKey,
  shKey,
  kpiKey,
  pickBasis,
  monthIndex,
  FIN_METRICS,
  rowHasNumbers,
  financialSeries,
  kpiRows,
} from './series.js'
import { arr, bySortOrder, financialSeries, hasText, kpiRows, latestRevisions, segKey, shKey, sortedRows } from './series.js'

// ── Per-section selectors ───────────────────────────────────────────────

export const founderRows = (s) => sortedRows(s?.founders).filter((f) => hasText(f?.name))
export const timelineRows = (s) => sortedRows(s?.timeline).filter((t) => hasText(t?.title))
export const productRows = (s) => sortedRows(s?.products).filter((p) => hasText(p?.name))
export const tamRows = (s) => sortedRows(s?.tam).filter((t) => hasText(t?.market))
export const developmentRows = (s) => sortedRows(s?.developments).filter((d) => hasText(d?.title))
export const riskRows = (s) => sortedRows(s?.risks).filter((r) => hasText(r?.title))
export const watchRows = (s) =>
  sortedRows(s?.watch_items).filter((w) => w?.is_active !== false && hasText(w?.label))
/**
 * Same rule as the generated study_ownership_changes.direction column, so a
 * draft row that has not been saved yet (no generated value) still groups
 * correctly. NULL = unchanged.
 */
export function ownershipDirection(o) {
  if (o?.direction) return o.direction
  const from = toNum(o?.pct_from) ?? 0
  const to = toNum(o?.pct_to) ?? 0
  if (from === 0 && to > 0) return 'new'
  if (from > 0 && to === 0) return 'exit'
  if (to > from) return 'increase'
  if (to < from) return 'decrease'
  return null
}

/** Rows with a holder and an actual change (unchanged rows are not shown). */
export const ownershipRows = (s) =>
  sortedRows(s?.ownership_changes).filter((o) => hasText(o?.holder_name) && ownershipDirection(o) !== null)
export const sourceRows = (s) => sortedRows(s?.sources).filter((x) => x?.id && hasText(x?.title))

export const quarterSeries = (s) => financialSeries(s?.financial_periods, 'Q')
export const fySeries = (s) => financialSeries(s?.financial_periods, 'FY')

export function segmentRows(s) {
  return latestRevisions(
    arr(s?.segment_periods).filter((r) => r?.period_end && hasText(r?.segment_name)),
    segKey,
  ).filter((r) => toNum(r.revenue) !== null || toNum(r.ebit) !== null)
}

export function shareholdingRows(s) {
  return latestRevisions(
    arr(s?.shareholding).filter((r) => r?.period_end && r?.category),
    shKey,
  ).filter((r) => toNum(r.pct) !== null)
}

// Key metrics (study_kpi_periods, long format). Annual before half-year
// before quarter when two periods end on the same day.
const TYPE_RANK = { FY: 0, H: 1, Q: 2 }


/**
 * Metrics × periods for the Key metrics table.
 * → { metrics: [{ key, label, unit }], periods: [{ key, period_end, period_type,
 *     fiscal_label, source_id }] (latest first), get(metricKey, periodKey) → row }
 * Metric order: lowest sort_order, then first seen. Label and unit come from
 * the metric's latest period.
 */
export function kpiTable(rows, maxPeriods = Infinity) {
  const pk = (r) => `${r.period_end}|${r.period_type}`
  const byPeriod = new Map()
  for (const r of rows) if (!byPeriod.has(pk(r))) byPeriod.set(pk(r), r)
  const periods = [...byPeriod.values()]
    .sort((a, b) => String(b.period_end).localeCompare(String(a.period_end)) || (TYPE_RANK[a.period_type] ?? 9) - (TYPE_RANK[b.period_type] ?? 9))
    .slice(0, maxPeriods)
    .map((r) => ({
      key: pk(r),
      period_end: r.period_end,
      period_type: r.period_type,
      fiscal_label: rows.find((x) => pk(x) === pk(r) && hasText(x.fiscal_label))?.fiscal_label ?? null,
      source_id: rows.find((x) => pk(x) === pk(r) && x.source_id)?.source_id ?? null,
    }))
  const shown = new Set(periods.map((p) => p.key))
  const cells = new Map()
  const metrics = new Map()
  const rank = new Map(periods.map((p, i) => [p.key, i]))
  rows.forEach((r, i) => {
    if (!shown.has(pk(r))) return
    cells.set(`${r.metric_key}|${pk(r)}`, r)
    const m = metrics.get(r.metric_key)
    const order = toNum(r.sort_order) ?? 0
    if (!m) metrics.set(r.metric_key, { key: r.metric_key, label: r.label || r.metric_key, unit: r.unit ?? null, order, seen: i, at: rank.get(pk(r)) })
    else {
      m.order = Math.min(m.order, order)
      if (rank.get(pk(r)) < m.at) Object.assign(m, { label: r.label || m.label, unit: r.unit ?? m.unit, at: rank.get(pk(r)) })
    }
  })
  return {
    metrics: [...metrics.values()].sort((a, b) => a.order - b.order || a.seen - b.seen).map(({ key, label, unit }) => ({ key, label, unit })),
    periods,
    get: (metricKey, periodKey) => cells.get(`${metricKey}|${periodKey}`) || null,
  }
}

// ── Section registry (order = page order) ───────────────────────────────

export const SECTIONS = [
  { id: 'story',             label: 'The story',           has: (s) => hasText(s?.company?.story_md) },
  { id: 'founders',          label: 'The people',          has: (s) => founderRows(s).length > 0 },
  { id: 'timeline',          label: 'Timeline',            has: (s) => timelineRows(s).length > 0 },
  { id: 'products',          label: 'Products',            has: (s) => productRows(s).length > 0 },
  { id: 'market',            label: 'Market',              has: (s) => tamRows(s).length > 0 },
  { id: 'key-metrics',       label: 'Key metrics',         has: (s) => kpiRows(s).length > 0 },
  { id: 'latest-quarter',    label: 'Latest quarter',      has: (s) => quarterSeries(s).length > 0 },
  { id: 'financial-history', label: 'Financial history',   has: (s) => fySeries(s).length > 0 },
  { id: 'segments',          label: 'Segments',            has: (s) => segmentRows(s).length > 0 },
  { id: 'shareholding',      label: 'Shareholding',        has: (s) => shareholdingRows(s).length > 0 },
  { id: 'ownership-changes', label: 'Ownership changes',   has: (s) => ownershipRows(s).length > 0 },
  { id: 'developments',      label: 'Developments',        has: (s) => developmentRows(s).length > 0 },
  {
    id: 'then-now-next',
    label: 'Then, now, next',
    has: (s) => hasText(s?.company?.then_text) || hasText(s?.company?.now_text) || hasText(s?.company?.next_text),
  },
  { id: 'risks',             label: 'Risks',               has: (s) => riskRows(s).length > 0 },
  { id: 'watching',          label: "What we're watching", has: (s) => watchRows(s).length > 0 },
  { id: 'central-question',  label: 'The central question', has: (s) => hasText(s?.company?.central_question) },
  { id: 'sources',           label: 'Sources',             has: (s) => sourceRows(s).length > 0 },
]

/** Amber code label per section (terminal theme). */
export const SECTION_CODES = {
  'then-now-next': 'TNN',
  founders: 'PPL',
  products: 'PRD',
  market: 'MKT',
  developments: 'DEV',
  risks: 'RSK',
  watching: 'WCH',
  'central-question': 'Q',
  sources: 'SRC',
}

export const sectionLabel = (id) => SECTIONS.find((x) => x.id === id)?.label ?? id

/**
 * Fallback section titles (same text as the 'study.sections' seed in
 * studies_v4_site_content.sql). The published site passes the
 * site_content value; these only cover a preview with nothing loaded.
 */
export const DEFAULT_SECTION_TITLES = {
  contents: 'Contents',
  ...Object.fromEntries(SECTIONS.map((x) => [x.id, x.label])),
}

// ── Sources numbering ───────────────────────────────────────────────────

export const SOURCE_KINDS = [
  ['annual_report', 'Annual reports'],
  ['quarterly_result', 'Quarterly results'],
  ['investor_presentation', 'Investor presentations'],
  ['concall', 'Earnings calls'],
  ['regulatory_filing', 'Regulatory filings'],
  ['shareholding_filing', 'Shareholding filings'],
  ['fund_disclosure', 'Fund disclosures'],
  ['government', 'Government and official data'],
  ['other', 'Other sources'],
]

/**
 * Sources grouped in display order, each with its footnote number.
 * Returns { groups: [{ kind, label, items: [{ source, n }] }], numbers: Map(id -> n) }.
 */
export function numberSources(sources) {
  const rows = arr(sources).filter((x) => x?.id && hasText(x?.title)).slice().sort(bySortOrder)
  const known = new Set(SOURCE_KINDS.map(([k]) => k))
  const groups = []
  const numbers = new Map()
  let n = 0
  for (const [kind, label] of SOURCE_KINDS) {
    const items = rows.filter((r) => (known.has(r.kind) ? r.kind : 'other') === kind)
    if (!items.length) continue
    groups.push({ kind, label, items: items.map((source) => ({ source, n: ++n })) })
    for (const it of groups[groups.length - 1].items) numbers.set(it.source.id, it.n)
  }
  return { groups, numbers }
}

// ── Reading time ────────────────────────────────────────────────────────

function words(text) {
  return hasText(text) ? text.trim().split(/\s+/).length : 0
}

/** Minutes at 230 wpm over the long-form text fields; minimum 1. */
export function readingMinutes(s) {
  const c = s?.company || {}
  let total =
    words(c.story_md) + words(c.then_text) + words(c.now_text) + words(c.next_text) +
    words(c.central_question) + words(c.story_hook)
  for (const f of founderRows(s)) total += words(f.founding_story) + words(f.previous_career)
  for (const t of timelineRows(s)) total += words(t.body)
  for (const p of productRows(s)) total += words(p.description) + words(p.applications)
  for (const d of developmentRows(s)) total += words(d.body)
  for (const r of riskRows(s)) total += words(r.body)
  for (const o of ownershipRows(s)) total += words(o.profile)
  return Math.max(1, Math.round(total / 230))
}

/** The source with the newest document_date, or null. */
export function newestFiling(sources) {
  let best = null
  for (const s of Array.isArray(sources) ? sources : []) {
    if (!s?.document_date || !hasText(s.title)) continue
    if (!best || String(s.document_date) > String(best.document_date)) best = s
  }
  return best
}

const RESULT_KINDS = new Set(['quarterly_result', 'annual_report'])
const DAY = 86400000
const tms = (v) => (v ? new Date(v).getTime() || 0 : 0)

/**
 * The study's change history, newest first, from data it already has:
 * results notes added (study_period_notes.created_at), the last update
 * and first publication. Entries: { kind: 'results'|'updated'|'published', date, label }.
 */
export function updateLog(study) {
  const s = study || {}
  const c = s.company || {}
  const out = []
  for (const n of arr(s.period_notes)) {
    if (!n?.created_at) continue
    out.push({ kind: 'results', date: n.created_at, label: hasText(n.fiscal_label) ? n.fiscal_label : null })
  }
  const pub = tms(c.published_at)
  const upd = tms(c.updated_at)
  // An update on the same day as a results note or the first publication says nothing new.
  if (upd && upd - pub > DAY && !out.some((e) => Math.abs(tms(e.date) - upd) < DAY)) out.push({ kind: 'updated', date: c.updated_at, label: null })
  if (pub) out.push({ kind: 'published', date: c.published_at, label: null })
  return out.sort((a, b) => tms(b.date) - tms(a.date))
}

/**
 * "New results" for a card: the fiscal label (or true) when, within `days`
 * of `now`, a results note was added, or a results filing dated in that
 * window is in the sources and the study was updated after it. Else null.
 */
export function newResults(study, now = Date.now(), days = 30) {
  const s = study || {}
  const since = now - days * DAY
  const notes = arr(s.period_notes).filter((n) => tms(n?.created_at) >= since).sort((a, b) => tms(b.created_at) - tms(a.created_at))
  if (notes.length) return hasText(notes[0].fiscal_label) ? notes[0].fiscal_label : true
  const upd = tms(s.company?.updated_at)
  const filed = arr(s.sources).some((x) => RESULT_KINDS.has(x?.kind) && tms(x.document_date) >= since && tms(x.document_date) <= upd)
  return filed ? true : null
}
