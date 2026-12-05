/**
 * charts/text.js — neutral default title and dek per chart, used when the
 * study has no study_chart_settings text (and as placeholders in the admin
 * Charts tab). Descriptive only: they say what is drawn, never what it means.
 */
import { currencySymbol, kpiUnit, unitLabel } from '../format.js'

function amounts(model) {
  return unitLabel(model?.currency, model?.unit) || 'reported figures'
}

const DEFAULTS = {
  kpi_strip: () => ({ title: 'Key figures', dek: 'The latest reported figures, each with its change from a year earlier.' }),
  revenue_quarters: (m) => ({
    title: 'Quarterly revenue',
    dek: `Revenue by quarter, ${amounts(m)}. The latest quarter is in full colour.`,
  }),
  margins: (m) => ({
    title: 'Margins by quarter',
    dek: m?.second
      ? `EBITDA margin and ${m.second} margin, % of revenue. The shaded band is the gap between the two.`
      : 'EBITDA margin, % of revenue.',
  }),
  where_100: (m) => {
    const sym = currencySymbol(m?.currency).trim() || ''
    return {
      title: `Where each ${sym}100 of revenue went${m?.fy ? `, ${m.fy}` : ''}`,
      dek: `Costs, other items and tax for every ${sym}100 of revenue, down to what was left as profit.`,
    }
  },
  profit_vs_cash: (m) => ({
    title: 'Profit and cash from operations',
    dek: `Profit after tax next to cash from operations, by fiscal year, ${amounts(m)}.`,
  }),
  balance: (m) => ({
    title: 'Balance sheet items',
    dek: m?.prevLabel
      ? `Year-end figures for ${m.prevLabel} and ${m.latestLabel}, ${amounts(m)}.`
      : `Year-end figures for ${m?.latestLabel || 'the latest year'}, ${amounts(m)}.`,
  }),
  interest_share: () => ({
    title: 'Interest as a share of EBITDA',
    dek: 'Finance cost divided by EBITDA. A longer bar means more of operating profit went to lenders.',
  }),
  kpi_trend: () => ({ title: 'Key metrics over time', dek: 'Each metric on its own scale, as the company reports it.' }),
  pipeline: (m) => {
    const u = kpiUnit(m?.unit).label
    return {
      title: 'Orders and pipeline',
      dek: `Firm orders (solid) and orders not yet firm (hatched)${u ? `, ${u}` : ''}${m?.withRevenue ? '. Last fiscal year’s revenue is shown for scale.' : '.'}`,
    }
  },
  ownership: () => ({ title: 'Who owns the company', dek: 'Latest disclosed shareholding, % of total shares.' }),
  timeline: () => ({ title: 'Key moments', dek: 'The company’s history in brief.' }),
  segment_mix: () => ({ title: 'Revenue by segment', dek: 'Each segment’s share of reported revenue, % of the total for the period.' }),
  target_progress: () => ({ title: 'Progress against stated targets', dek: 'Latest reported figure as a share of the target the company has stated.' }),
}

/** → { title, dek } defaults for a chart key and its model. */
export function defaultChartText(key, model) {
  const fn = DEFAULTS[key]
  return fn ? fn(model) : { title: key, dek: '' }
}
