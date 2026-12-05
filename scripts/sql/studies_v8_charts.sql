-- ════════════════════════════════════════════════════════════════════════
-- PineX Company Studies — v8: charts (Phase 7, Part A)
--
-- Run AFTER studies_v7_kpis.sql (study_kpi_periods must exist). Additive:
-- nothing is dropped or renamed. One transaction.
--
--   1. study_financial_periods: 11 nullable cost / balance-sheet columns,
--      locked by the append-only trigger, exposed by study_financials_latest.
--   2. study_kpi_periods: + kind ('actual' | 'firm' | 'not_firm'), locked;
--                          + is_headline (editable display flag for the KPI strip).
--   3. study_chart_settings: per-study chart title / dek / hidden / order.
--   4. study_save_period_update(): accepts the new financial fields and
--      kpis[].kind / kpis[].is_headline (everything else as in v7_kpis).
--
-- All amounts are in the row's currency/unit (study reporting unit), the
-- same convention as revenue / pat. Costs are stored as POSITIVE numbers
-- (₹62.5 of materials is 62.5, not −62.5); exceptional_items is signed
-- (a loss is negative).
-- ════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. New financial columns ───────────────────────────────────────────
ALTER TABLE public.study_financial_periods
  ADD COLUMN IF NOT EXISTS materials_cost    numeric,   -- materials consumed incl. change in inventories
  ADD COLUMN IF NOT EXISTS employee_cost     numeric,
  ADD COLUMN IF NOT EXISTS other_expenses    numeric,
  ADD COLUMN IF NOT EXISTS finance_cost      numeric,
  ADD COLUMN IF NOT EXISTS depreciation      numeric,   -- depreciation and amortisation
  ADD COLUMN IF NOT EXISTS tax               numeric,   -- total tax expense (current + deferred)
  ADD COLUMN IF NOT EXISTS exceptional_items numeric,   -- signed: negative = loss
  ADD COLUMN IF NOT EXISTS inventory         numeric,   -- balance-sheet items: at period_end
  ADD COLUMN IF NOT EXISTS receivables       numeric,
  ADD COLUMN IF NOT EXISTS payables          numeric,
  ADD COLUMN IF NOT EXISTS equity            numeric;   -- total equity attributable to owners

-- Append-only guard now also covers the new columns.
-- Still editable: sort_order, fiscal_label, currency, unit, source_id.
DROP TRIGGER IF EXISTS study_financial_periods_append_only_trg ON public.study_financial_periods;
CREATE TRIGGER study_financial_periods_append_only_trg
  BEFORE UPDATE ON public.study_financial_periods
  FOR EACH ROW EXECUTE FUNCTION public.study_block_period_update(
    'study_company_id','period_end','period_type','basis','revision',
    'revenue','ebitda','pat','eps','other_income','total_debt','cash','cfo','capex',
    'materials_cost','employee_cost','other_expenses','finance_cost','depreciation',
    'tax','exceptional_items','inventory','receivables','payables','equity');

-- Re-create the view so its column list picks up the new columns ("*" is
-- expanded when a view is created). Existing columns keep their order.
CREATE OR REPLACE VIEW public.study_financials_latest
WITH (security_invoker = true) AS
SELECT DISTINCT ON (study_company_id, period_end, period_type, basis) *
FROM public.study_financial_periods
ORDER BY study_company_id, period_end, period_type, basis, revision DESC;

-- ── 2. study_kpi_periods: kind + headline flag ─────────────────────────
ALTER TABLE public.study_kpi_periods
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'actual',
  ADD COLUMN IF NOT EXISTS is_headline boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'study_kpi_periods_kind_check'
                   AND conrelid = 'public.study_kpi_periods'::regclass) THEN
    ALTER TABLE public.study_kpi_periods
      ADD CONSTRAINT study_kpi_periods_kind_check CHECK (kind IN ('actual','firm','not_firm'));
  END IF;
END $$;

COMMENT ON COLUMN public.study_kpi_periods.kind IS
  'actual = reported figure; firm = confirmed (e.g. order book); not_firm = bids, frameworks, LOIs. Drives the pipeline chart.';
COMMENT ON COLUMN public.study_kpi_periods.is_headline IS
  'Show this metric in the KPI strip under the header (max 2 used). Display flag: editable, not revisioned.';

-- kind joins the locked columns; is_headline stays editable (like label).
DROP TRIGGER IF EXISTS study_kpi_periods_append_only_trg ON public.study_kpi_periods;
CREATE TRIGGER study_kpi_periods_append_only_trg
  BEFORE UPDATE ON public.study_kpi_periods
  FOR EACH ROW EXECUTE FUNCTION public.study_block_period_update(
    'study_company_id','period_end','period_type','metric_key','revision',
    'value','unit','kind');

CREATE OR REPLACE VIEW public.study_kpis_latest
WITH (security_invoker = true) AS
SELECT DISTINCT ON (study_company_id, period_end, period_type, metric_key) *
FROM public.study_kpi_periods
ORDER BY study_company_id, period_end, period_type, metric_key, revision DESC;

-- ── 3. study_chart_settings ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.study_chart_settings (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  study_company_id uuid        NOT NULL REFERENCES public.study_companies (id) ON DELETE CASCADE,
  chart_key        text        NOT NULL CHECK (chart_key IN (
                     'kpi_strip','revenue_quarters','margins','where_100','profit_vs_cash',
                     'balance','interest_share','kpi_trend','pipeline','ownership','timeline')),
  title            text,       -- NULL = component default ("Quarterly revenue", …)
  dek              text,       -- one line under the title; NULL = default
  is_hidden        boolean     NOT NULL DEFAULT false,
  sort_order       integer     NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT study_chart_settings_key UNIQUE (study_company_id, chart_key)
);
COMMENT ON TABLE public.study_chart_settings IS
  'Editorial settings per chart on a study page. A missing row = defaults, shown. Adding a chart type = extend chart_key_check.';

CREATE INDEX IF NOT EXISTS study_chart_settings_study_company_id_idx
  ON public.study_chart_settings (study_company_id, sort_order);

DROP TRIGGER IF EXISTS study_chart_settings_updated_at_trg ON public.study_chart_settings;
CREATE TRIGGER study_chart_settings_updated_at_trg
  BEFORE UPDATE ON public.study_chart_settings
  FOR EACH ROW EXECUTE FUNCTION public.study_set_updated_at();

ALTER TABLE public.study_chart_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS study_chart_settings_public_read ON public.study_chart_settings;
CREATE POLICY study_chart_settings_public_read
  ON public.study_chart_settings FOR SELECT TO anon, authenticated
  USING (public.study_is_public(study_company_id));
DROP POLICY IF EXISTS study_chart_settings_admin_all ON public.study_chart_settings;
CREATE POLICY study_chart_settings_admin_all
  ON public.study_chart_settings FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ── 4. study_save_period_update: + new financial fields, + kpi kind ────
-- New payload keys (all optional):
--   "financials": { …, "materials_cost", "employee_cost", "other_expenses",
--                   "finance_cost", "depreciation", "tax", "exceptional_items",
--                   "inventory", "receivables", "payables", "equity" }
--   "kpis": [ { …, "kind": "actual|firm|not_firm", "is_headline": bool } ]
CREATE OR REPLACE FUNCTION public.study_save_period_update(p_study_company_id uuid, p jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_company   public.study_companies%ROWTYPE;
  v_end       date    := nullif(p ->> 'period_end', '')::date;
  v_type      text    := coalesce(nullif(p ->> 'period_type', ''), 'Q');
  v_basis     text    := coalesce(nullif(p ->> 'basis', ''), 'consolidated');
  v_label     text    := nullif(btrim(p ->> 'fiscal_label'), '');
  v_source    uuid    := nullif(p ->> 'source_id', '')::uuid;
  v_sh_end    date;
  v_currency  text;
  v_unit      text;
  v_fin       jsonb   := p -> 'financials';
  v_ns        jsonb   := p -> 'new_source';
  v_rev       integer;
  v_sort      integer;
  v_key       text;
  r           jsonb;
  n_fin int := 0; n_seg int := 0; n_sh int := 0; n_own int := 0; n_dev int := 0; n_note int := 0; n_kpi int := 0;
  rev_fin int; rev_seg int := 0; rev_sh int := 0; rev_kpi int := 0;
  v_reviewed  boolean := false;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Permission denied: admin role required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_company FROM public.study_companies WHERE id = p_study_company_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Study % not found', p_study_company_id USING ERRCODE = 'P0002';
  END IF;
  IF v_end IS NULL THEN
    RAISE EXCEPTION 'period_end is required' USING ERRCODE = '23502';
  END IF;

  v_sh_end   := coalesce(nullif(p ->> 'shareholding_period_end', '')::date, v_end);
  v_currency := coalesce(nullif(p ->> 'currency', ''), v_company.reporting_currency);
  v_unit     := coalesce(nullif(p ->> 'unit', ''), v_company.reporting_unit);

  -- ── Source: new filing, or an existing source of THIS study ──
  IF jsonb_typeof(v_ns) = 'object' AND nullif(btrim(v_ns ->> 'title'), '') IS NOT NULL THEN
    SELECT coalesce(max(sort_order), 0) + 1 INTO v_sort
      FROM public.study_sources WHERE study_company_id = p_study_company_id;
    INSERT INTO public.study_sources
      (study_company_id, sort_order, kind, title, publisher, url, document_date, page)
    VALUES
      (p_study_company_id, v_sort,
       coalesce(nullif(v_ns ->> 'kind', ''), 'quarterly_result'),
       btrim(v_ns ->> 'title'),
       nullif(btrim(v_ns ->> 'publisher'), ''),
       nullif(btrim(v_ns ->> 'url'), ''),
       nullif(v_ns ->> 'document_date', '')::date,
       nullif(btrim(v_ns ->> 'page'), ''))
    RETURNING id INTO v_source;
  ELSIF v_source IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM public.study_sources
          WHERE id = v_source AND study_company_id = p_study_company_id) THEN
    RAISE EXCEPTION 'The chosen source does not belong to this study' USING ERRCODE = '23503';
  END IF;
  IF coalesce((p ->> 'require_source')::boolean, false) AND v_source IS NULL THEN
    RAISE EXCEPTION 'A source (the results filing) is required' USING ERRCODE = '23502';
  END IF;

  -- ── Financials: one row, next revision for its key ──
  IF jsonb_typeof(v_fin) = 'object' THEN
    SELECT coalesce(max(revision), 0) + 1 INTO rev_fin
      FROM public.study_financial_periods
     WHERE study_company_id = p_study_company_id AND period_end = v_end
       AND period_type = v_type AND basis = v_basis;
    INSERT INTO public.study_financial_periods
      (study_company_id, period_end, period_type, fiscal_label, basis,
       revenue, ebitda, pat, eps, other_income, total_debt, cash, cfo, capex,
       materials_cost, employee_cost, other_expenses, finance_cost, depreciation,
       tax, exceptional_items, inventory, receivables, payables, equity,
       currency, unit, source_id, revision)
    VALUES
      (p_study_company_id, v_end, v_type, v_label, v_basis,
       (v_fin ->> 'revenue')::numeric, (v_fin ->> 'ebitda')::numeric, (v_fin ->> 'pat')::numeric,
       (v_fin ->> 'eps')::numeric, (v_fin ->> 'other_income')::numeric, (v_fin ->> 'total_debt')::numeric,
       (v_fin ->> 'cash')::numeric, (v_fin ->> 'cfo')::numeric, (v_fin ->> 'capex')::numeric,
       (v_fin ->> 'materials_cost')::numeric, (v_fin ->> 'employee_cost')::numeric,
       (v_fin ->> 'other_expenses')::numeric, (v_fin ->> 'finance_cost')::numeric,
       (v_fin ->> 'depreciation')::numeric, (v_fin ->> 'tax')::numeric,
       (v_fin ->> 'exceptional_items')::numeric, (v_fin ->> 'inventory')::numeric,
       (v_fin ->> 'receivables')::numeric, (v_fin ->> 'payables')::numeric,
       (v_fin ->> 'equity')::numeric,
       v_currency, v_unit, v_source, rev_fin);
    n_fin := 1;
  END IF;

  -- ── Key metrics (long format, one row per metric) ──
  FOR r IN SELECT * FROM jsonb_array_elements(coalesce(p -> 'kpis', '[]'::jsonb)) LOOP
    v_key := lower(btrim(r ->> 'metric_key'));
    CONTINUE WHEN nullif(v_key, '') IS NULL;
    CONTINUE WHEN nullif(r ->> 'value', '') IS NULL;
    SELECT coalesce(max(revision), 0) + 1 INTO v_rev
      FROM public.study_kpi_periods
     WHERE study_company_id = p_study_company_id AND period_end = v_end
       AND period_type = v_type AND metric_key = v_key;
    INSERT INTO public.study_kpi_periods
      (study_company_id, sort_order, period_end, period_type, fiscal_label,
       metric_key, label, value, unit, kind, is_headline, source_id, revision)
    VALUES
      (p_study_company_id,
       coalesce(nullif(r ->> 'sort_order', '')::integer, n_kpi + 1),
       v_end, v_type, v_label,
       v_key,
       coalesce(nullif(btrim(r ->> 'label'), ''), v_key),
       (r ->> 'value')::numeric,
       nullif(btrim(r ->> 'unit'), ''),
       coalesce(nullif(r ->> 'kind', ''), 'actual'),
       coalesce((r ->> 'is_headline')::boolean, false),
       coalesce(nullif(r ->> 'source_id', '')::uuid, v_source),
       v_rev);
    n_kpi := n_kpi + 1;
    rev_kpi := greatest(rev_kpi, v_rev);
  END LOOP;

  -- ── Segments ──
  FOR r IN SELECT * FROM jsonb_array_elements(coalesce(p -> 'segments', '[]'::jsonb)) LOOP
    CONTINUE WHEN nullif(btrim(r ->> 'segment_name'), '') IS NULL;
    CONTINUE WHEN nullif(r ->> 'revenue', '') IS NULL AND nullif(r ->> 'ebit', '') IS NULL;
    SELECT coalesce(max(revision), 0) + 1 INTO v_rev
      FROM public.study_segment_periods
     WHERE study_company_id = p_study_company_id AND period_end = v_end AND period_type = v_type
       AND basis = v_basis AND segment_name = btrim(r ->> 'segment_name');
    INSERT INTO public.study_segment_periods
      (study_company_id, sort_order, period_end, period_type, basis, segment_name,
       revenue, ebit, currency, unit, source_id, revision)
    VALUES
      (p_study_company_id, n_seg + 1, v_end, v_type, v_basis, btrim(r ->> 'segment_name'),
       (r ->> 'revenue')::numeric, (r ->> 'ebit')::numeric, v_currency, v_unit, v_source, v_rev);
    n_seg := n_seg + 1;
    rev_seg := greatest(rev_seg, v_rev);
  END LOOP;

  -- ── Shareholding (long format, one row per category) ──
  FOR r IN SELECT * FROM jsonb_array_elements(coalesce(p -> 'shareholding', '[]'::jsonb)) LOOP
    CONTINUE WHEN nullif(r ->> 'category', '') IS NULL;
    CONTINUE WHEN nullif(r ->> 'pct', '') IS NULL AND nullif(r ->> 'pledged_pct', '') IS NULL;
    SELECT coalesce(max(revision), 0) + 1 INTO v_rev
      FROM public.study_shareholding
     WHERE study_company_id = p_study_company_id AND period_end = v_sh_end AND category = r ->> 'category';
    INSERT INTO public.study_shareholding
      (study_company_id, sort_order, period_end, category, pct, pledged_pct, source_id, revision)
    VALUES
      (p_study_company_id, n_sh + 1, v_sh_end, r ->> 'category',
       (r ->> 'pct')::numeric, (r ->> 'pledged_pct')::numeric, v_source, v_rev);
    n_sh := n_sh + 1;
    rev_sh := greatest(rev_sh, v_rev);
  END LOOP;

  -- ── Ownership changes (not revisioned; plain rows) ──
  SELECT coalesce(max(sort_order), 0) INTO v_sort
    FROM public.study_ownership_changes WHERE study_company_id = p_study_company_id;
  FOR r IN SELECT * FROM jsonb_array_elements(coalesce(p -> 'ownership', '[]'::jsonb)) LOOP
    CONTINUE WHEN nullif(btrim(r ->> 'holder_name'), '') IS NULL;
    v_sort := v_sort + 1;
    INSERT INTO public.study_ownership_changes
      (study_company_id, sort_order, period_from, period_to, holder_name, holder_type,
       pct_from, pct_to, profile, source_id)
    VALUES
      (p_study_company_id, v_sort,
       (r ->> 'period_from')::date,
       coalesce(nullif(r ->> 'period_to', '')::date, v_sh_end),
       btrim(r ->> 'holder_name'),
       nullif(r ->> 'holder_type', ''),
       (r ->> 'pct_from')::numeric, (r ->> 'pct_to')::numeric,
       nullif(btrim(r ->> 'profile'), ''),
       coalesce(nullif(r ->> 'source_id', '')::uuid, v_source));
    n_own := n_own + 1;
  END LOOP;

  -- ── What changed (one note per period; upsert) ──
  IF nullif(btrim(p ->> 'note_md'), '') IS NOT NULL THEN
    INSERT INTO public.study_period_notes (study_company_id, period_end, fiscal_label, what_changed_md)
    VALUES (p_study_company_id, v_end, v_label, p ->> 'note_md')
    ON CONFLICT ON CONSTRAINT study_period_notes_key DO UPDATE
      SET what_changed_md = EXCLUDED.what_changed_md,
          fiscal_label    = coalesce(EXCLUDED.fiscal_label, public.study_period_notes.fiscal_label);
    n_note := 1;
  END IF;

  -- ── Developments ──
  SELECT coalesce(max(sort_order), 0) INTO v_sort
    FROM public.study_developments WHERE study_company_id = p_study_company_id;
  FOR r IN SELECT * FROM jsonb_array_elements(coalesce(p -> 'developments', '[]'::jsonb)) LOOP
    CONTINUE WHEN nullif(btrim(r ->> 'title'), '') IS NULL;
    v_sort := v_sort + 1;
    INSERT INTO public.study_developments
      (study_company_id, sort_order, event_date, title, body, category, source_id)
    VALUES
      (p_study_company_id, v_sort,
       nullif(r ->> 'event_date', '')::date,
       btrim(r ->> 'title'),
       nullif(btrim(r ->> 'body'), ''),
       coalesce(nullif(r ->> 'category', ''), 'other'),
       coalesce(nullif(r ->> 'source_id', '')::uuid, v_source));
    n_dev := n_dev + 1;
  END LOOP;

  -- ── Mark reviewed ──
  IF coalesce((p ->> 'mark_reviewed')::boolean, false) THEN
    UPDATE public.study_companies SET reviewed_at = now() WHERE id = p_study_company_id;
    v_reviewed := true;
  END IF;

  RETURN jsonb_build_object(
    'source_id',    v_source,
    'financials',   n_fin,
    'kpis',         n_kpi,
    'segments',     n_seg,
    'shareholding', n_sh,
    'ownership',    n_own,
    'note',         n_note,
    'developments', n_dev,
    'reviewed',     v_reviewed,
    'revisions',    jsonb_build_object('financials', rev_fin, 'kpis', nullif(rev_kpi, 0),
                                       'segments', nullif(rev_seg, 0),
                                       'shareholding', nullif(rev_sh, 0))
  );
END;
$$;

COMMENT ON FUNCTION public.study_save_period_update(uuid, jsonb) IS
  'Admin: write one period (financials incl. cost and balance-sheet lines, key metrics incl. kind, segments, shareholding, ownership changes, note, developments) in a single transaction. Append-only: existing keys get revision+1.';

REVOKE EXECUTE ON FUNCTION public.study_save_period_update(uuid, jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.study_save_period_update(uuid, jsonb) FROM anon;
GRANT  EXECUTE ON FUNCTION public.study_save_period_update(uuid, jsonb) TO authenticated;

COMMIT;

-- Check after running:
--   SELECT materials_cost, equity FROM public.study_financials_latest LIMIT 1;
--   SELECT kind, is_headline FROM public.study_kpis_latest LIMIT 1;
--   SELECT count(*) FROM public.study_chart_settings;   -- 0
--
-- ROLLBACK (data in the new columns is lost):
--   DROP TABLE IF EXISTS public.study_chart_settings;
--   then re-run studies_v7_kpis.sql (save function + kpi trigger/view) and
--   the B5d / B7 parts of studies_v3_standalone.sql for the financials
--   trigger and view, BEFORE dropping the new columns:
--   ALTER TABLE public.study_kpi_periods DROP COLUMN kind, DROP COLUMN is_headline;
--   ALTER TABLE public.study_financial_periods DROP COLUMN materials_cost, …;
