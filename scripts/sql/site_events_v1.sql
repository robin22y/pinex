-- ─────────────────────────────────────────────────────────────────
-- site_events — named reader actions (redesign brief §7: instrument
-- first), written ONLY by netlify/functions/track-visit (service key)
-- with the same rules as page_visits: no IP address, user only from a
-- verified sign-in, no visitor / session id under Do Not Track or GPC.
-- Event names are an allowlist in that function.
--
-- Two admin views to read the numbers in the SQL editor:
--   reader_funnel_daily   events per day (and distinct visitors)
--   reader_return_rates   of visitors first seen N days ago, how many
--                         came back on day 7+ and day 30+ (page_visits)
-- Idempotent: safe to re-run.
-- ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.site_events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at          timestamptz NOT NULL DEFAULT now(),
  event       text        NOT NULL CHECK (event ~ '^[a-z_]{2,40}$'),
  detail      text        CHECK (length(detail) <= 80),
  path        text        NOT NULL,
  user_id     uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  visitor_id  text,
  session_id  text,
  device      text,
  surface     text
);

CREATE INDEX IF NOT EXISTS site_events_at_idx    ON public.site_events (at DESC);
CREATE INDEX IF NOT EXISTS site_events_event_idx ON public.site_events (event, at DESC);

ALTER TABLE public.site_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS site_events_admin_read ON public.site_events;
CREATE POLICY site_events_admin_read ON public.site_events
  FOR SELECT TO authenticated USING (public.is_admin());

REVOKE ALL ON public.site_events FROM anon, authenticated;
GRANT SELECT ON public.site_events TO authenticated;

-- Events per day, last 90 days.
CREATE OR REPLACE VIEW public.reader_funnel_daily
WITH (security_invoker = true) AS
SELECT date_trunc('day', at)::date AS day,
       event,
       count(*)                    AS events,
       count(DISTINCT visitor_id)  AS visitors
FROM public.site_events
WHERE at > now() - interval '90 days'
GROUP BY 1, 2
ORDER BY 1 DESC, 3 DESC;

-- Return rates by the week a visitor was first seen (only visitors whose
-- first visit is at least 7 / 30 days ago count towards that rate).
CREATE OR REPLACE VIEW public.reader_return_rates
WITH (security_invoker = true) AS
WITH firsts AS (
  SELECT visitor_id, min(visited_at) AS first_at
  FROM public.page_visits
  WHERE visitor_id IS NOT NULL
  GROUP BY visitor_id
),
back AS (
  SELECT f.visitor_id, f.first_at,
         bool_or(v.visited_at >= f.first_at + interval '7 days')  AS back_d7,
         bool_or(v.visited_at >= f.first_at + interval '30 days') AS back_d30
  FROM firsts f
  JOIN public.page_visits v ON v.visitor_id = f.visitor_id
  GROUP BY f.visitor_id, f.first_at
)
SELECT date_trunc('week', first_at)::date AS first_week,
       count(*) AS new_visitors,
       round(100.0 * count(*) FILTER (WHERE back_d7)  / nullif(count(*) FILTER (WHERE first_at <= now() - interval '7 days'), 0), 1)  AS return_d7_pct,
       round(100.0 * count(*) FILTER (WHERE back_d30) / nullif(count(*) FILTER (WHERE first_at <= now() - interval '30 days'), 0), 1) AS return_d30_pct
FROM back
GROUP BY 1
ORDER BY 1 DESC;

REVOKE ALL ON public.reader_funnel_daily, public.reader_return_rates FROM anon;
GRANT SELECT ON public.reader_funnel_daily, public.reader_return_rates TO authenticated;
