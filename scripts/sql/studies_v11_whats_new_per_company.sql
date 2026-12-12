-- ════════════════════════════════════════════════════════════════════════
-- studies_v11_whats_new_per_company.sql
--
-- Homepage "What's new" showed the 10 newest rows overall, so one company
-- that published several period notes at once (e.g. five "Results note"
-- rows for Morepen Laboratories) filled the whole list.
--
--   1. home_whats_new_all   view: every published item, no limit
--                           (feeds the full list at /company/updates)
--   2. home_whats_new       view: newest item PER COMPANY, max 5, newest
--                           first. Site-wide updates (no company) share
--                           one slot. Fewer than 5 companies → fewer rows.
--
-- Columns of home_whats_new are unchanged, so CREATE OR REPLACE works and
-- no caller changes shape.
--
-- Depends on: studies_v4_site_content.sql.
-- Idempotent. Apply: run once in the Supabase SQL editor.
-- ════════════════════════════════════════════════════════════════════════

BEGIN;

-- ────────────────────────────────────────────────────────────────────────
-- 1. home_whats_new_all — same sources and filters as the v4 view, no limit
-- ────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW public.home_whats_new_all
WITH (security_invoker = true) AS
SELECT 'update'::text           AS kind,
       u.id,
       u.title,
       u.published_at::date     AS date,
       c.slug                   AS study_slug,
       c.name                   AS study_name,
       u.icon_key,
       u.link_href,
       u.published_at           AS sort_ts
FROM public.site_updates u
LEFT JOIN public.study_companies c ON c.id = u.study_company_id
WHERE u.is_active
  AND u.published_at IS NOT NULL
  AND u.published_at <= now()
  AND (u.study_company_id IS NULL OR c.status = 'published')

UNION ALL

-- Title is the period label (e.g. 'Q2 FY27'); the UI adds wording via site_content.
SELECT 'period_note',
       n.id,
       coalesce(nullif(btrim(n.fiscal_label), ''), to_char(n.period_end, 'Mon YYYY')),
       n.created_at::date,
       c.slug,
       c.name,
       NULL::text,
       NULL::text,
       n.created_at
FROM public.study_period_notes n
JOIN public.study_companies c ON c.id = n.study_company_id
WHERE c.status = 'published'

UNION ALL

SELECT 'development',
       d.id,
       d.title,
       coalesce(d.event_date, d.created_at::date),
       c.slug,
       c.name,
       NULL::text,
       NULL::text,
       coalesce(d.event_date::timestamptz, d.created_at)
FROM public.study_developments d
JOIN public.study_companies c ON c.id = d.study_company_id
WHERE c.status = 'published';

GRANT SELECT ON public.home_whats_new_all TO anon, authenticated;

-- ────────────────────────────────────────────────────────────────────────
-- 2. home_whats_new — latest item per company, max 5, newest first
-- ────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE VIEW public.home_whats_new
WITH (security_invoker = true) AS
SELECT kind, id, title, date, study_slug, study_name, icon_key, link_href
FROM (
  SELECT DISTINCT ON (coalesce(a.study_slug, '')) a.*
  FROM public.home_whats_new_all a
  ORDER BY coalesce(a.study_slug, ''), a.sort_ts DESC NULLS LAST, a.id
) latest
ORDER BY sort_ts DESC NULLS LAST, id
LIMIT 5;

GRANT SELECT ON public.home_whats_new TO anon, authenticated;

COMMIT;

-- ════════════════════════════════════════════════════════════════════════
-- Smoke test (run separately; read-only)
-- ════════════════════════════════════════════════════════════════════════
-- SELECT study_name, kind, title, date FROM public.home_whats_new;   -- ≤ 5 rows, distinct companies
-- SELECT count(*) FROM public.home_whats_new_all;

-- ════════════════════════════════════════════════════════════════════════
-- ROLLBACK (commented out): restore the v4 view, drop the full-list view.
-- Re-run section 7 of studies_v4_site_content.sql, then:
-- ════════════════════════════════════════════════════════════════════════
-- DROP VIEW IF EXISTS public.home_whats_new_all;
