-- ════════════════════════════════════════════════════════════════════════
-- PineX Company Studies — v9: dials (Phase 7 revised, Part A2)
--
-- Run AFTER studies_v8_charts.sql (study_chart_settings must exist).
-- Additive: nothing is dropped or renamed except the chart_key CHECK on
-- study_chart_settings, which is replaced by a wider one. One transaction.
--
--   1. study_chart_settings.chart_key: + 'segment_mix', + 'target_progress'.
--   2. study_dials: the editor's dial row under the study header.
--      A study with no rows gets default dials generated from its data
--      (in the page code, not in the database).
--
-- Ring rules (drawn by the page):
--   ring_kind 'share'    → an arc of ring_value (0–1) in the colour slot
--   ring_kind 'negative' → a full ring in the "down" colour (e.g. negative
--                          cash flow); ring_value is ignored
--   ring_kind 'none'     → no ring
-- The note must say what the ring shows ("Ring: debt as a share of debt +
-- equity"); the admin Dials tab reminds the editor.
--
-- The allowed chart keys appear twice below (study_chart_settings and
-- study_dials). Keep the two lists in step when a chart type is added.
-- ════════════════════════════════════════════════════════════════════════

BEGIN;

-- ── 1. study_chart_settings: wider chart_key list ──────────────────────
-- v8 declared the CHECK inline, so its name is generated. Drop every CHECK
-- on the table that mentions chart_key, then add one with a fixed name.
DO $$
DECLARE
  c text;
BEGIN
  FOR c IN
    SELECT con.conname
      FROM pg_constraint con
     WHERE con.conrelid = 'public.study_chart_settings'::regclass
       AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%chart_key%'
  LOOP
    EXECUTE format('ALTER TABLE public.study_chart_settings DROP CONSTRAINT %I', c);
  END LOOP;
END $$;

ALTER TABLE public.study_chart_settings
  ADD CONSTRAINT study_chart_settings_chart_key_check CHECK (chart_key IN (
    'kpi_strip','revenue_quarters','margins','where_100','profit_vs_cash',
    'balance','interest_share','kpi_trend','pipeline','ownership','timeline',
    'segment_mix','target_progress'));

-- ── 2. study_dials ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.study_dials (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  study_company_id uuid        NOT NULL REFERENCES public.study_companies (id) ON DELETE CASCADE,
  sort_order       integer     NOT NULL DEFAULT 0,
  -- Short code shown in the dial and used by story links ({{data: CFO}}).
  code             text        NOT NULL CHECK (code ~ '^[A-Z0-9]{2,5}$'),
  label            text        NOT NULL CHECK (btrim(label) <> ''),
  value_text       text        NOT NULL CHECK (btrim(value_text) <> ''),  -- as printed: '₹372 cr', '16.5%'
  sub_text         text,                                                  -- small line: '+12.6% YoY'
  ring_value       numeric     CHECK (ring_value IS NULL OR (ring_value >= 0 AND ring_value <= 1)),
  ring_kind        text        NOT NULL DEFAULT 'share'
                               CHECK (ring_kind IN ('share','negative','none')),
  color_slot       integer     NOT NULL DEFAULT 1 CHECK (color_slot BETWEEN 1 AND 5),
  chart_key        text        CHECK (chart_key IS NULL OR chart_key IN (
                     'kpi_strip','revenue_quarters','margins','where_100','profit_vs_cash',
                     'balance','interest_share','kpi_trend','pipeline','ownership','timeline',
                     'segment_mix','target_progress')),
  note             text,       -- shown in the drawer; must say what the ring shows
  source_id        uuid        REFERENCES public.study_sources (id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  -- A story link names a dial by code, so a code is unique within a study.
  CONSTRAINT study_dials_code_key UNIQUE (study_company_id, code),
  -- A 'share' ring needs a value; the other kinds ignore it.
  CONSTRAINT study_dials_ring_check CHECK (ring_kind <> 'share' OR ring_value IS NOT NULL)
);
COMMENT ON TABLE public.study_dials IS
  'Dials under a study header. No rows = defaults generated from the study data by the page.';
COMMENT ON COLUMN public.study_dials.ring_kind IS
  'share: arc of ring_value in color_slot · negative: full ring in the down colour · none: no ring.';
COMMENT ON COLUMN public.study_dials.note IS
  'Drawer text. Must say what the ring shows.';

CREATE INDEX IF NOT EXISTS study_dials_study_company_id_idx
  ON public.study_dials (study_company_id, sort_order);
CREATE INDEX IF NOT EXISTS study_dials_source_id_idx
  ON public.study_dials (source_id);

DROP TRIGGER IF EXISTS study_dials_updated_at_trg ON public.study_dials;
CREATE TRIGGER study_dials_updated_at_trg
  BEFORE UPDATE ON public.study_dials
  FOR EACH ROW EXECUTE FUNCTION public.study_set_updated_at();

-- Same RLS pattern as the other child tables: public read of published
-- studies, admin read/write of everything.
ALTER TABLE public.study_dials ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS study_dials_public_read ON public.study_dials;
CREATE POLICY study_dials_public_read
  ON public.study_dials FOR SELECT TO anon, authenticated
  USING (public.study_is_public(study_company_id));
DROP POLICY IF EXISTS study_dials_admin_all ON public.study_dials;
CREATE POLICY study_dials_admin_all
  ON public.study_dials FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

COMMIT;

-- ── Checks (run after; read-only) ──────────────────────────────────────
-- SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
--  WHERE conrelid = 'public.study_chart_settings'::regclass AND contype = 'c';
-- SELECT count(*) FROM public.study_dials;   -- 0
