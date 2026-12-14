-- ════════════════════════════════════════════════════════════════════════
-- study_data_gaps.sql — READ-ONLY data gap report for Company Studies
--
-- One row per study_companies row, thinnest studies (fewest FY rows) first.
-- Paste into the Supabase SQL editor. It is a single SELECT: it writes nothing.
--
-- Schema notes (from studies_v3_standalone.sql, v7_kpis, v8_charts):
--   * Period tables link by study_company_id (not company_id).
--   * Debt is the column total_debt (there is no column named "debt").
--   * equity was added in v8; cash, pat, revenue, cfo date from v3.
--   * Rows are append-only with a revision number, and a period can exist on
--     both a consolidated and a standalone basis. To count periods (not
--     revisions) this reads the study_financials_latest view (highest
--     revision per period and basis) and, like the site (pickBasis in
--     src/components/study/series.js), uses consolidated rows when the
--     company has any for that period type, else standalone.
--   * has_roce looks at every revision and period type in study_kpi_periods.
-- ════════════════════════════════════════════════════════════════════════

WITH fin AS (
  -- latest revision of each period, on the basis the site would show
  SELECT f.*
  FROM public.study_financials_latest f
  WHERE f.basis = CASE
          WHEN EXISTS (SELECT 1 FROM public.study_financials_latest c
                       WHERE c.study_company_id = f.study_company_id
                         AND c.period_type      = f.period_type
                         AND c.basis            = 'consolidated')
          THEN 'consolidated' ELSE 'standalone' END
),
fy AS (
  SELECT fin.*,
         row_number() OVER (PARTITION BY study_company_id ORDER BY period_end DESC) AS rn
  FROM fin
  WHERE period_type = 'FY'
),
counts AS (
  SELECT study_company_id,
         count(*) FILTER (WHERE period_type = 'FY') AS fy_rows,
         count(*) FILTER (WHERE period_type = 'Q')  AS q_rows
  FROM fin
  GROUP BY study_company_id
)
SELECT
  sc.slug,
  sc.status,
  sc.reporting_currency,
  sc.reporting_unit,
  coalesce(ct.fy_rows, 0)                         AS fy_rows,
  coalesce(ct.q_rows, 0)                          AS q_rows,
  latest.period_end                               AS latest_fy,
  latest.basis                                    AS latest_fy_basis,
  CASE WHEN latest.study_company_id IS NULL THEN NULL   -- no FY row at all
       ELSE array_remove(ARRAY[
              CASE WHEN latest.revenue    IS NULL THEN 'revenue'    END,
              CASE WHEN latest.pat        IS NULL THEN 'pat'        END,
              CASE WHEN latest.cfo        IS NULL THEN 'cfo'        END,
              CASE WHEN latest.cash       IS NULL THEN 'cash'       END,
              CASE WHEN latest.total_debt IS NULL THEN 'total_debt' END,
              CASE WHEN latest.equity     IS NULL THEN 'equity'     END
            ], NULL)
  END                                             AS latest_fy_missing,
  EXISTS (SELECT 1 FROM public.study_kpi_periods k
          WHERE k.study_company_id = sc.id
            AND k.metric_key = 'roce')            AS has_roce,
  coalesce(prior.equity IS NOT NULL, false)       AS has_prior_fy_equity
FROM public.study_companies sc
LEFT JOIN counts ct   ON ct.study_company_id    = sc.id
LEFT JOIN fy latest   ON latest.study_company_id = sc.id AND latest.rn = 1
LEFT JOIN fy prior    ON prior.study_company_id  = sc.id AND prior.rn  = 2
ORDER BY fy_rows ASC, q_rows ASC, sc.slug;
