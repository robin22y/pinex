-- studies_v12_members_only.sql — full studies readable by signed-in users only.
--
-- The site now ships guests a preview page; the rest of each study is served
-- to signed-in users by netlify/functions/member-content.js. Without this
-- file the same text is still readable by anyone straight from the Supabase
-- REST API with the public anon key. This closes that.
--
-- ORDER MATTERS. Run this only AFTER the deploy that includes the members
-- gate is live AND its Netlify build log shows
--   [prerender_studies] reading studies with the service key
-- (SUPABASE_SERVICE_KEY must be available to builds, not only functions).
-- If the build still reads with the anon key, the next build after this
-- file runs will fail (and Netlify keeps the previous deploy live).
--
-- Not destructive: no data changes. Undo with the ROLLBACK block at the end.
--
-- What stays public (anon): study_dials and study_financial_periods (the
-- figures on homepage cards and the preview), study_media, study_series,
-- study_company_series, site_content, and the card columns of
-- study_companies listed below. The narrative and the detailed tables
-- become authenticated-only.

BEGIN;

-- 1. Child tables: same rule as before, but TO authenticated only.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'study_sources','study_founders','study_timeline','study_products','study_tam',
    'study_developments','study_risks','study_watch_items',
    'study_segment_periods','study_shareholding',
    'study_ownership_changes','study_period_notes',
    'study_kpi_periods','study_chart_settings'
  ] LOOP
    IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_public_read', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_member_read', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated
         USING (public.study_is_public(study_company_id))',
      t || '_member_read', t);
  END LOOP;
END $$;

-- 2. Translations: published rows of public studies, signed-in only.
DROP POLICY IF EXISTS study_translations_public_read ON public.study_translations;
DROP POLICY IF EXISTS study_translations_member_read ON public.study_translations;
CREATE POLICY study_translations_member_read
  ON public.study_translations FOR SELECT TO authenticated
  USING (status = 'published' AND public.study_is_public(study_company_id));

-- 3. study_companies: anon keeps the card columns (homepage strip in the
--    app, src/components/home/StudiesStrip.jsx), not the story text.
--    Row policy (published only) is unchanged.
REVOKE SELECT ON public.study_companies FROM anon;
GRANT SELECT (
  id, slug, name, ticker, exchange, sector, industry, status,
  headline, card_title, card_summary, story_hook, read_time_minutes,
  featured, updated_at, reviewed_at, published_at,
  reporting_currency, reporting_unit, card_image_id, hero_image_id
) ON public.study_companies TO anon;

-- 4. The *_latest views are security_invoker, so they follow the table
--    policies above; drop the anon grant on the ones over member tables.
REVOKE SELECT ON public.study_segments_latest     FROM anon;
REVOKE SELECT ON public.study_shareholding_latest FROM anon;
DO $$ BEGIN
  IF to_regclass('public.study_kpis_latest') IS NOT NULL THEN
    EXECUTE 'REVOKE SELECT ON public.study_kpis_latest FROM anon';
  END IF;
END $$;

COMMIT;

-- Check (as anon these should return 0 rows / permission denied):
--   SET ROLE anon; SELECT count(*) FROM public.study_risks; RESET ROLE;
--   SET ROLE anon; SELECT story_md FROM public.study_companies LIMIT 1; RESET ROLE;

-- ── ROLLBACK (restores the v3/v7/v8/v10 public reads) ─────────────────
-- BEGIN;
-- DO $$ DECLARE t text; BEGIN
--   FOREACH t IN ARRAY ARRAY['study_sources','study_founders','study_timeline','study_products','study_tam',
--     'study_developments','study_risks','study_watch_items','study_segment_periods','study_shareholding',
--     'study_ownership_changes','study_period_notes','study_kpi_periods','study_chart_settings'] LOOP
--     IF to_regclass('public.' || t) IS NULL THEN CONTINUE; END IF;
--     EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_member_read', t);
--     EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (public.study_is_public(study_company_id))', t || '_public_read', t);
--   END LOOP; END $$;
-- DROP POLICY IF EXISTS study_translations_member_read ON public.study_translations;
-- CREATE POLICY study_translations_public_read ON public.study_translations FOR SELECT TO anon, authenticated
--   USING (status = 'published' AND public.study_is_public(study_company_id));
-- GRANT SELECT ON public.study_companies TO anon;
-- GRANT SELECT ON public.study_segments_latest, public.study_shareholding_latest TO anon;
-- GRANT SELECT ON public.study_kpis_latest TO anon;
-- COMMIT;
