-- ─────────────────────────────────────────────────────────────────
-- global_breadth — daily advances / declines for US and UK index members
-- ─────────────────────────────────────────────────────────────────
-- One row per market per trading day. Written nightly (22:15 UTC) by
-- scripts/fetch_global_breadth.py (.github/workflows/global_breadth.yml)
-- with the service key; read by the static homepage's Market Overview
-- (scripts/prerender_studies.mjs) and the admin homepage preview.
--
--   market        US_SP500   — S&P 500 members
--                 UK_FTSE350 — FTSE 100 + FTSE 250 members
--   universe      stocks with a close on trade_date and the day before
--   advances      close > previous close
--   declines      close < previous close
--   unchanged     close = previous close
--   net_advances  advances − declines (generated)
--   ad_ratio      advances / declines, 2 dp; NULL when declines = 0
--
-- Read: anyone (anon + authenticated). No INSERT / UPDATE / DELETE
-- policy: only the service key writes.
--
-- Idempotent: safe to re-run.
-- ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.global_breadth (
  market        text        NOT NULL CHECK (market IN ('US_SP500', 'UK_FTSE350')),
  trade_date    date        NOT NULL,
  universe      int         NOT NULL CHECK (universe >= 0),
  advances      int         NOT NULL CHECK (advances >= 0),
  declines      int         NOT NULL CHECK (declines >= 0),
  unchanged     int         NOT NULL CHECK (unchanged >= 0),
  net_advances  int         GENERATED ALWAYS AS (advances - declines) STORED,
  ad_ratio      numeric(8,2),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (market, trade_date)
);

CREATE INDEX IF NOT EXISTS global_breadth_date_idx ON public.global_breadth (trade_date DESC);

ALTER TABLE public.global_breadth ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone reads global breadth" ON public.global_breadth;
CREATE POLICY "Anyone reads global breadth"
  ON public.global_breadth FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON public.global_breadth TO anon, authenticated;


-- ═════════════════════════════════════════════════════════════════
-- VERIFICATION
-- ═════════════════════════════════════════════════════════════════
-- 1. Policy exists.
SELECT policyname, cmd, roles FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'global_breadth';

-- 2. After the first nightly run, the newest row per market.
SELECT DISTINCT ON (market) market, trade_date, universe, advances, declines, unchanged, net_advances, ad_ratio
FROM public.global_breadth
ORDER BY market, trade_date DESC;
