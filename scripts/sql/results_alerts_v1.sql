-- ─────────────────────────────────────────────────────────────────
-- reader_alerts_sent — results alerts already emailed (one row per
-- reader per results note), so a company's new results are emailed to
-- each follower once. Written ONLY by the scheduled Netlify function
-- results-alerts-scheduled (service key). Admins can read it.
-- Needs: my_studies_v1.sql (reader_studies) run first.
-- Idempotent: safe to re-run.
-- ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.reader_alerts_sent (
  user_id        uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  period_note_id uuid        NOT NULL,
  slug           text        NOT NULL,
  sent_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, period_note_id)
);

ALTER TABLE public.reader_alerts_sent ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS reader_alerts_sent_admin_read ON public.reader_alerts_sent;
CREATE POLICY reader_alerts_sent_admin_read ON public.reader_alerts_sent
  FOR SELECT TO authenticated USING (public.is_admin());

REVOKE ALL ON public.reader_alerts_sent FROM anon, authenticated;
GRANT SELECT ON public.reader_alerts_sent TO authenticated;
