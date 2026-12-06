/**
 * charts/text.js — neutral default title and dek per chart, used when the
 * study has no study_chart_settings text (and as placeholders in the admin
 * Charts tab). Descriptive only: they say what is drawn, never what it means.
 *
 * Each default is a label (uiText.t): chart_<key>_title / chart_<key>_dek,
 * with {placeholders} filled from the chart model. The English below is
 * the default; a language's site labels can replace it.
 */
import { currencySymbol, kpiUnit, unitLabel } from '../format.js'
import { t } from '../uiText.js'

function amounts(model) {
  return unitLabel(model?.currency, model?.unit) || t('chart_reported_figures')
}

export const CHART_TEXT_DEFAULTS = {
  chart_reported_figures: 'reported figures',
  chart_kpi_strip_title: 'Key figures',
  chart_kpi_strip_dek: 'The latest reported figures, each with its change from a year earlier.',
  chart_revenue_quarters_title: 'Quarterly revenue',
  chart_revenue_quarters_dek: 'Revenue by quarter, {amounts}. The latest quarter is in full colour.',
  chart_margins_title: 'Margins by quarter',
  chart_margins_dek: 'EBITDA margin, % of revenue.',
  chart_margins_dek_second: 'EBITDA margin and {second} margin, % of revenue. The shaded band is the gap between the two.',
  chart_where_100_title: 'Where each {sym}100 of revenue went{fy}',
  chart_where_100_dek: 'Costs, other items and tax for every {sym}100 of revenue, down to what was left as profit.',
  chart_profit_vs_cash_title: 'Profit and cash from operations',
  chart_profit_vs_cash_dek: 'Profit after tax next to cash from operations, by fiscal year, {amounts}.',
  chart_balance_title: 'Balance sheet items',
  chart_balance_dek: 'Year-end figures for {latest}, {amounts}.',
  chart_balance_dek_two: 'Year-end figures for {prev} and {latest}, {amounts}.',
  chart_balance_latest_year: 'the latest year',
  chart_interest_share_title: 'Interest as a share of EBITDA',
  chart_interest_share_dek: 'Finance cost divided by EBITDA. A longer bar means more of operating profit went to lenders.',
  chart_kpi_trend_title: 'Key metrics over time',
  chart_kpi_trend_dek: 'Each metric on its own scale, as the company reports it.',
  chart_pipeline_title: 'Orders and pipeline',
  chart_pipeline_dek: 'Firm orders (solid) and orders not yet firm (hatched){unit}.',
  chart_pipeline_dek_revenue: 'Firm orders (solid) and orders not yet firm (hatched){unit}. Last fiscal year’s revenue is shown for scale.',
  chart_ownership_title: 'Who owns the company',
  chart_ownership_dek: 'Latest disclosed shareholding, % of total shares.',
  chart_timeline_title: 'Key moments',
  chart_timeline_dek: 'The company’s history in brief.',
  chart_segment_mix_title: 'Revenue by segment',
  chart_segment_mix_dek: 'Each segment’s share of reported revenue, % of the total for the period.',
  chart_target_progress_title: 'Progress against stated targets',
  chart_target_progress_dek: 'Latest reported figure as a share of the target the company has stated.',
}

const td = (key, vars) => t(key, vars, CHART_TEXT_DEFAULTS[key])
const simple = (k) => () => ({ title: td(`chart_${k}_title`), dek: td(`chart_${k}_dek`) })

const DEFAULTS = {
  kpi_strip: simple('kpi_strip'),
  revenue_quarters: (m) => ({ title: td('chart_revenue_quarters_title'), dek: td('chart_revenue_quarters_dek', { amounts: amounts(m) }) }),
  margins: (m) => ({
    title: td('chart_margins_title'),
    dek: m?.second ? td('chart_margins_dek_second', { second: m.second }) : td('chart_margins_dek'),
  }),
  where_100: (m) => {
    const sym = currencySymbol(m?.currency).trim() || ''
    return {
      title: td('chart_where_100_title', { sym, fy: m?.fy ? `, ${m.fy}` : '' }),
      dek: td('chart_where_100_dek', { sym }),
    }
  },
  profit_vs_cash: (m) => ({ title: td('chart_profit_vs_cash_title'), dek: td('chart_profit_vs_cash_dek', { amounts: amounts(m) }) }),
  balance: (m) => ({
    title: td('chart_balance_title'),
    dek: m?.prevLabel
      ? td('chart_balance_dek_two', { prev: m.prevLabel, latest: m.latestLabel, amounts: amounts(m) })
      : td('chart_balance_dek', { latest: m?.latestLabel || td('chart_balance_latest_year'), amounts: amounts(m) }),
  }),
  interest_share: simple('interest_share'),
  kpi_trend: simple('kpi_trend'),
  pipeline: (m) => {
    const u = kpiUnit(m?.unit).label
    return {
      title: td('chart_pipeline_title'),
      dek: td(m?.withRevenue ? 'chart_pipeline_dek_revenue' : 'chart_pipeline_dek', { unit: u ? `, ${u}` : '' }),
    }
  },
  ownership: simple('ownership'),
  timeline: simple('timeline'),
  segment_mix: simple('segment_mix'),
  target_progress: simple('target_progress'),
}

/** → { title, dek } defaults for a chart key and its model. */
export function defaultChartText(key, model) {
  const fn = DEFAULTS[key]
  return fn ? fn(model) : { title: key, dek: '' }
}
