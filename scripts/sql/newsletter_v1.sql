-- ─────────────────────────────────────────────────────────────────
-- newsletter_subscribers — the weekly email sign-up (redesign brief §5.2)
-- ─────────────────────────────────────────────────────────────────
-- One row per email address. Written ONLY by the Netlify function
-- newsletter (service key): it lowercases and checks the address,
-- drops honeypot hits, and never tells a visitor whether an address
-- was already on the list.
--   • signing up again after unsubscribing clears unsubscribed_at
--   • unsubscribe_token goes on every email's "Unsubscribe" link:
--     https://pinex.uk/unsubscribe?list=weekly&token=<token>
--
-- Read: admins only (is_admin()). No INSERT / UPDATE / DELETE policy:
-- browsers cannot write directly.
--
-- Send only to rows WHERE unsubscribed_at IS NULL.
-- Idempotent: safe to re-run.
-- ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email             text        NOT NULL UNIQUE CHECK (email = lower(email) AND length(email) <= 254),
  source            text,                       -- page path the form was on
  consented_at      timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  unsubscribed_at   timestamptz,
  unsubscribe_token uuid        NOT NULL UNIQUE DEFAULT gen_random_uuid()
);

ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS newsletter_admin_read ON public.newsletter_subscribers;
CREATE POLICY newsletter_admin_read ON public.newsletter_subscribers
  FOR SELECT TO authenticated USING (public.is_admin());

REVOKE ALL ON public.newsletter_subscribers FROM anon, authenticated;
GRANT SELECT ON public.newsletter_subscribers TO authenticated;
