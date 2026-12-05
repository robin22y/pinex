-- ════════════════════════════════════════════════════════════════════════
-- PineX Company Studies — v7: key metrics per period (sector KPIs)
--
-- Run AFTER v3, v4, v5 and v6. Additive: one new table, one new view, and
-- study_save_period_update() replaced with a version that also accepts
-- "kpis" (every other section behaves exactly as in v5).
--
-- Why: the financials tables carry revenue / EBITDA / debt. A lender's key
-- numbers (AUM, NIM, GNPA, ROE, capital adequacy …) do not fit those
-- columns, so they live here in long format: one row per
-- (study, period, metric), append-only with a revision number, the same
-- rules as study_financial_periods.
--
--   study_kpi_periods   the rows (revision 1, 2, … per key; never UPDATEd)
--   study_kpis_latest   highest revision per (study, period_end, period_type, metric_key)
--
-- unit is free text as the company presents it: '%', 'x', 'INR million',
-- 'count', 'million' … The public table shows '%' and 'x' after the value
-- and any other unit once, next to the metric name.
-- ════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. Table ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.study_kpi_periods (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  study_company_id uuid        NOT NULL REFERENCES public.study_companies (id) ON DELETE CASCADE,
  sort_order       integer     NOT NULL DEFAULT 0,
  period_end       date        NOT NULL,
  period_type      text        NOT NULL CHECK (period_type IN ('Q','H','FY')),
  fiscal_label     text,                                     -- e.g. 'Q2 FY27'
  metric_key       text        NOT NULL CHECK (metric_key ~ '^[a-z0-9_]{1,64}$'),  -- e.g. 'gnpa'
  label            text        NOT NULL CHECK (btrim(label) <> ''),                -- e.g. 'GNPA'
  value            numeric,
  unit             text        CHECK (unit IS NULL OR length(unit) <= 32),
  source_id        uuid        REFERENCES public.study_sources (id) ON DELETE SET NULL,
  revision         integer     NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT study_kpi_periods_key
    UNIQUE (study_company_id, period_end, period_type, metric_key, revision)
);

COMMENT ON TABLE public.study_kpi_periods IS
  'Sector key metrics per period (AUM, NIM, GNPA …), long format. Append-only: a correction is a new row with revision + 1.';

-- ── 2. Indexes (same pattern as the other period tables) ───────────────
CREATE INDEX IF NOT EXISTS study_kpi_periods_period_idx
  ON public.study_kpi_periods (study_company_id, period_end DESC);
CREATE INDEX IF NOT EXISTS study_kpi_periods_source_id_idx
  ON public.study_kpi_periods (source_id);

-- ── 3. Triggers ─────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS study_kpi_periods_updated_at_trg ON public.study_kpi_periods;
CREATE TRIGGER study_kpi_periods_updated_at_trg
  BEFORE UPDATE ON public.study_kpi_periods
  FOR EACH ROW EXECUTE FUNCTION public.study_set_updated_at();

-- Append-only: key, value and unit cannot be UPDATEd.
-- Still editable: sort_order, fiscal_label, label, source_id.
DROP TRIGGER IF EXISTS study_kpi_periods_append_only_trg ON public.study_kpi_periods;
CREATE TRIGGER study_kpi_periods_append_only_trg
  BEFORE UPDATE ON public.study_kpi_periods
  FOR EACH ROW EXECUTE FUNCTION public.study_block_period_update(
    'study_company_id','period_end','period_type','metric_key','revision',
    'value','unit');

-- ── 4. RLS: public read via a published parent; admin all ──────────────
ALTER TABLE public.study_kpi_periods ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS study_kpi_periods_public_read ON public.study_kpi_periods;
CREATE POLICY study_kpi_periods_public_read
  ON public.study_kpi_periods FOR SELECT TO anon, authenticated
  USING (public.study_is_public(study_company_id));

DROP POLICY IF EXISTS study_kpi_periods_admin_all ON public.study_kpi_periods;
CREATE POLICY study_kpi_periods_admin_all
  ON public.study_kpi_periods FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ── 5. Latest-revision view (security_invoker: caller's RLS applies) ───
CREATE OR REPLACE VIEW public.study_kpis_latest
WITH (security_invoker = true) AS
SELECT DISTINCT ON (study_company_id, period_end, period_type, metric_key) *
FROM public.study_kpi_periods
ORDER BY study_company_id, period_end, period_type, metric_key, revision DESC;

GRANT SELECT ON public.study_kpis_latest TO anon, authenticated;

-- ── 6. study_save_period_update: v5 + "kpis" ────────────────────────────
-- New payload key (optional):
--   "kpis": [ { "metric_key", "label", "value", "unit", "sort_order" } ]
-- Rows use the payload's period_end / period_type / fiscal_label / source.
-- A row with no metric_key or no value is skipped. An existing key gets
-- revision = max + 1. The result gains "kpis" (count) and revisions.kpis.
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
       currency, unit, source_id, revision)
    VALUES
      (p_study_company_id, v_end, v_type, v_label, v_basis,
       (v_fin ->> 'revenue')::numeric, (v_fin ->> 'ebitda')::numeric, (v_fin ->> 'pat')::numeric,
       (v_fin ->> 'eps')::numeric, (v_fin ->> 'other_income')::numeric, (v_fin ->> 'total_debt')::numeric,
       (v_fin ->> 'cash')::numeric, (v_fin ->> 'cfo')::numeric, (v_fin ->> 'capex')::numeric,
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
       metric_key, label, value, unit, source_id, revision)
    VALUES
      (p_study_company_id,
       coalesce(nullif(r ->> 'sort_order', '')::integer, n_kpi + 1),
       v_end, v_type, v_label,
       v_key,
       coalesce(nullif(btrim(r ->> 'label'), ''), v_key),
       (r ->> 'value')::numeric,
       nullif(btrim(r ->> 'unit'), ''),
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
  'Admin: write one period (financials, key metrics, segments, shareholding, ownership changes, note, developments) in a single transaction. Append-only: existing keys get revision+1.';

REVOKE EXECUTE ON FUNCTION public.study_save_period_update(uuid, jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.study_save_period_update(uuid, jsonb) FROM anon;
GRANT  EXECUTE ON FUNCTION public.study_save_period_update(uuid, jsonb) TO authenticated;

COMMIT;

-- Check after running:
--   SELECT count(*) FROM public.study_kpi_periods;          -- 0
--   SELECT * FROM public.study_kpis_latest LIMIT 1;         -- no error
--
-- ROLLBACK (drops key metrics; re-run studies_v5_quarterly_rpc.sql afterwards
-- to restore the v5 save function):
--   DROP VIEW  IF EXISTS public.study_kpis_latest;
--   DROP TABLE IF EXISTS public.study_kpi_periods CASCADE;
