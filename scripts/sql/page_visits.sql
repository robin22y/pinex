-- ─────────────────────────────────────────────────────────────────
-- page_visits — who visited which page, when (admin → Visits)
-- ─────────────────────────────────────────────────────────────────
-- One row per page view, on the static pages (homepage, /company,
-- study pages, screener) and in the app. Written ONLY by the Netlify
-- function track-visit (service key), which:
--   • drops bots / crawlers / headless browsers,
--   • verifies the visitor's Supabase session itself (user_id is never
--     taken from the request body),
--   • stores no IP address: country comes from Netlify's geo header,
--     device / browser from the user agent,
--   • leaves visitor_id / session_id empty when the browser sends
--     Do Not Track or Global Privacy Control.
-- visitor_id is a random first-party id kept in localStorage, so
-- "unique visitors" is approximate (cleared storage = new visitor).
--
-- Read: admins only (is_admin(), as in admin_read_daily_views.sql).
-- No INSERT / UPDATE / DELETE policy: browsers cannot write directly.
--
-- Idempotent: safe to re-run.
-- ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.page_visits (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  visited_at    timestamptz NOT NULL DEFAULT now(),
  path          text        NOT NULL,
  referrer_host text,
  user_id       uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  visitor_id    text,
  session_id    text,
  country       text,
  device        text,          -- mobile | tablet | desktop
  browser       text,
  surface       text           -- static | app
);

CREATE INDEX IF NOT EXISTS page_visits_visited_at_idx ON public.page_visits (visited_at DESC);
CREATE INDEX IF NOT EXISTS page_visits_user_idx       ON public.page_visits (user_id, visited_at DESC) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS page_visits_path_idx       ON public.page_visits (path, visited_at DESC);

ALTER TABLE public.page_visits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read page visits" ON public.page_visits;
CREATE POLICY "Admins read page visits"
  ON public.page_visits FOR SELECT
  TO authenticated
  USING (is_admin());

-- Optional housekeeping (not scheduled here): keep 180 days.
--   DELETE FROM public.page_visits WHERE visited_at < now() - interval '180 days';


-- ═════════════════════════════════════════════════════════════════
-- VERIFICATION
-- ═════════════════════════════════════════════════════════════════
-- 1. Table and policy exist.
SELECT policyname, cmd, qual FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'page_visits';

-- 2. After visiting a page on the live site, the newest rows.
SELECT visited_at, path, user_id IS NOT NULL AS signed_in, country, device, surface
FROM public.page_visits ORDER BY visited_at DESC LIMIT 10;
