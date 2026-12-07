/**
 * breadth.js — the homepage Market Overview's US / UK panels
 * (public.global_breadth, scripts/sql/global_breadth.sql).
 *
 * Plain JS (no JSX): imported by scripts/prerender_studies.mjs in Node and
 * by the admin homepage preview (src/components/admin/studies/api.js).
 */

/** The markets global_breadth holds, in panel order. */
export const BREADTH_MARKETS = ['US_SP500', 'US_NYSE', 'US_NASDAQ', 'UK_FTSE350']

/** PostgREST params for the newest rows (a few days, so every market has its newest). */
export const BREADTH_QUERY = { select: '*', order: 'trade_date.desc', limit: '20' }

/** rows (any order) → { US_SP500, US_NYSE, US_NASDAQ, UK_FTSE350 }: each the newest row, or null. */
export function latestBreadth(rows) {
  const out = Object.fromEntries(BREADTH_MARKETS.map((m) => [m, null]))
  for (const r of rows || []) {
    if (!r || !(r.market in out)) continue
    const cur = out[r.market]
    if (!cur || String(r.trade_date) > String(cur.trade_date)) out[r.market] = r
  }
  return out
}
