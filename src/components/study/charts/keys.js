/**
 * charts/keys.js — the chart registry, shared by model.js and dials.js
 * (kept apart so neither has to import the other).
 *
 * region: 'tape' = the key-figures strip under the headline (chart_key
 * kpi_strip); 'panels' = the DATA grid. Order here = default panel order.
 * code = the amber label on the panel; a story link may name a panel by
 * its chart_key or this code, or a dial by its code. table = which
 * "See the numbers" table the first rendered panel of a group carries
 * ('annual' lives in the fixed FIN panel). Keys must match the CHECK lists
 * in scripts/sql/studies_v9_dials.sql.
 */
export const CHART_DEFS = [
  { key: 'kpi_strip', region: 'tape', code: 'TAPE', title: 'Key figures' },
  { key: 'revenue_quarters', region: 'panels', code: 'REV', table: 'quarter', title: 'Quarterly revenue' },
  { key: 'margins', region: 'panels', code: 'MRGN', table: 'quarter', title: 'Margins by quarter' },
  { key: 'where_100', region: 'panels', code: 'P&L', title: 'Where each ₹100 of revenue went' },
  { key: 'profit_vs_cash', region: 'panels', code: 'CASH', title: 'Profit and operating cash flow' },
  { key: 'balance', region: 'panels', code: 'BS', title: 'Balance sheet items' },
  { key: 'interest_share', region: 'panels', code: 'INT', title: 'Interest as a share of EBITDA' },
  { key: 'pipeline', region: 'panels', code: 'ORD', table: 'kpi', title: 'Orders and pipeline' },
  { key: 'kpi_trend', region: 'panels', code: 'KPI', table: 'kpi', title: 'Key metrics over time' },
  { key: 'target_progress', region: 'panels', code: 'TGT', table: 'kpi', title: 'Progress against stated targets' },
  { key: 'segment_mix', region: 'panels', code: 'SEG', table: 'segments', title: 'Revenue by segment' },
  { key: 'ownership', region: 'panels', code: 'HDS', table: 'shareholding', title: 'Who owns the company' },
  { key: 'timeline', region: 'panels', code: 'HIST', table: 'timeline', wide: true, closed: true, title: 'Key moments' },
]
export const CHART_KEYS = CHART_DEFS.map((d) => d.key)
export const chartDef = (key) => CHART_DEFS.find((d) => d.key === key)
