/**
 * charts/page.js — the terminal page model: which dials, panels and story
 * chips a study renders, computed once (pure; used by StudyPage and the
 * admin preview's link warnings).
 */
import { SECTIONS, hasText } from '../data.js'
import { studyCharts } from './model.js'
import { studyDials } from './dials.js'
import { resolveDataLinks, storyChapters } from './story.js'

const has = (id, s) => Boolean(SECTIONS.find((x) => x.id === id)?.has(s))

// ── Model: everything the page renders, computed once ───────────────────

/**
 * Fixed panels that are not charts, and the table-only fallbacks used when
 * a group has data but none of its charts rendered. anchor = the chart_key
 * the panel follows in the grid.
 */
const EXTRA_PANELS = [
  { id: 'fin', code: 'FIN', title: 'Financial history', anchor: 'where_100', has: (s) => has('financial-history', s) },
  { id: 'qtr', code: 'QTR', title: 'Latest quarter', anchor: 'revenue_quarters', group: 'quarter', has: (s) => has('latest-quarter', s) },
  { id: 'met', code: 'MET', title: 'Key metrics', anchor: 'pipeline', group: 'kpi', has: (s) => has('key-metrics', s) },
  { id: 'seg', code: 'SEG', title: 'Segments', anchor: 'segment_mix', group: 'segments', has: (s) => has('segments', s) },
  { id: 'shp', code: 'SHP', title: 'Shareholding', anchor: 'ownership', group: 'shareholding', has: (s) => has('shareholding', s) },
  { id: 'chg', code: 'CHG', title: 'Ownership changes', anchor: 'ownership', has: (s) => has('ownership-changes', s) },
  { id: 'hist', code: 'HIST', title: 'Timeline', anchor: 'timeline', group: 'timeline', wide: true, closed: true, has: (s) => has('timeline', s) },
]
const DEF_INDEX = (key) => {
  const order = ['kpi_strip', 'revenue_quarters', 'margins', 'where_100', 'profit_vs_cash', 'balance', 'interest_share', 'pipeline', 'kpi_trend', 'target_progress', 'segment_mix', 'ownership', 'timeline']
  return order.indexOf(key)
}

/**
 * → { dials, tape, items: [{ type: 'chart', chart } | { type: 'extra', panel }],
 *     story: { lead, chapters: [{ …, chips }] } | null, unknownLinks: [value] }
 * items carry `group` and `first` (the first item of its table group gets the table).
 */
export function terminalModel(study) {
  const s = study || {}
  const charts = studyCharts(s)
  const dials = studyDials(s)
  const panelKeys = new Set(charts.panels.map((c) => c.key))
  // Dials whose chart is not on the page link nowhere.
  const dialsShown = dials.map((d) => ({ ...d, chart_key: panelKeys.has(d.chart_key) ? d.chart_key : null }))

  const groupsWithChart = new Set(charts.panels.map((c) => c.table).filter(Boolean))
  const items = charts.panels.map((chart) => ({ type: 'chart', id: `p-${chart.key}`, key: chart.key, code: chart.code, group: chart.table, chart }))
  for (const p of EXTRA_PANELS) {
    if (!p.has(s)) continue
    if (p.group && groupsWithChart.has(p.group)) continue
    const at = DEF_INDEX(p.anchor)
    let pos = 0
    items.forEach((it, i) => {
      const idx = it.type === 'chart' ? DEF_INDEX(it.key) : DEF_INDEX(it.panel.anchor)
      if (idx <= at) pos = i + 1
    })
    items.splice(pos, 0, { type: 'extra', id: `p-${p.id}`, key: p.id, code: p.code, group: p.group || null, panel: p })
  }
  const seen = new Set()
  for (const it of items) {
    it.first = Boolean(it.group) && !seen.has(it.group)
    if (it.group) seen.add(it.group)
  }

  let story = null
  const unknownLinks = []
  if (hasText(s.company?.story_md)) {
    const { lead, chapters } = storyChapters(s.company.story_md)
    const linkTargets = items.map((it) => ({ key: it.key, code: it.code, id: it.id }))
    const withChips = (block) => {
      if (!block) return null
      const r = resolveDataLinks(block.links, dialsShown, linkTargets)
      unknownLinks.push(...r.unknown)
      // href: where the chip goes — a panel, a dial's chart panel, or the dial's tile.
      const chips = r.chips.map((c) => {
        if (c.kind === 'panel') {
          const id = linkTargets.find((t) => t.key === c.target).id
          return { ...c, id, href: `#${id}` }
        }
        const d = dialsShown.find((x) => x.code === c.target)
        return { ...c, href: d?.chart_key ? `#p-${d.chart_key}` : `#tile-${c.target}` }
      })
      return { ...block, chips }
    }
    story = { lead: withChips(lead), chapters: chapters.map(withChips) }
  }
  return { dials: dialsShown, tape: charts.tape, items, story, unknownLinks }
}

/** Story link values that match no dial or panel (admin preview warning). */
export const unknownStoryLinks = (study) => terminalModel(study).unknownLinks
