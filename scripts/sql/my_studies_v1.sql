-- ─────────────────────────────────────────────────────────────────
-- reader_studies — "My studies": the studies a signed-in reader
-- follows or saved (redesign brief: micro-commitments, §3.8).
-- ─────────────────────────────────────────────────────────────────
-- One row per (user, study slug). Guests keep the same list in their
-- browser (localStorage 'pinex-mystudies'); after sign-in the app and
-- the study pages send it to the Netlify function my-studies, which
-- checks the sign-in and merges by changed_at (newest wins, so an
-- unfollow on one device is not undone by another).
--   follow_at / save_at  when followed / saved; NULL = not (any more)
--   changed_at           the reader's last change to this row
--
-- Written ONLY by the function (service key). Readers can read their
-- own rows; admins can read all (for counts). No browser writes.
-- Idempotent: safe to re-run.
-- ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.reader_studies (
  user_id    uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  slug       text        NOT NULL CHECK (slug ~ '^[a-z0-9-]{1,120}$'),
  name       text        CHECK (length(name) <= 200),
  follow_at  timestamptz,
  save_at    timestamptz,
  changed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, slug)
);

ALTER TABLE public.reader_studies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS reader_studies_own_read ON public.reader_studies;
CREATE POLICY reader_studies_own_read ON public.reader_studies
  FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin());

REVOKE ALL ON public.reader_studies FROM anon, authenticated;
GRANT SELECT ON public.reader_studies TO authenticated;
