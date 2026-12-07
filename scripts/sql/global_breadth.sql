-- ─────────────────────────────────────────────────────────────────
-- global_breadth — daily advances / declines for US and UK stocks
-- ─────────────────────────────────────────────────────────────────
-- One row per market per trading day. Written nightly (22:15 UTC) by
-- scripts/fetch_global_breadth.py (.github/workflows/global_breadth.yml)
-- with the service key; read by the static homepage's Market Overview
-- (scripts/prerender_studies.mjs) and the admin homepage preview.
--
--   market        US_SP500   — S&P 500 members
--                 US_NYSE    — NYSE-listed common stocks
--                 US_NASDAQ  — Nasdaq-listed common stocks
--                 UK_FTSE350 — FTSE 100 + FTSE 250 members
--   universe      stocks with a close on trade_date and the day before
--   advances      close > previous close
--   declines      close < previous close
--   unchanged     close = previous close
--   net_advances  advances − declines (generated)
--   ad_ratio      advances / declines, 2 dp; NULL when declines = 0
--   new_52w_highs stocks whose intraday high is above the highest high of
--                 the previous 252 sessions; NULL when too few stocks have
--                 that much history (early days of a long backfill)
--   new_52w_lows  the same for lows below the lowest low
--
-- Read: anyone (anon + authenticated). No INSERT / UPDATE / DELETE
-- policy: only the service key writes.
--
-- Idempotent: safe to re-run. Re-run it after adding a market: the
-- allowed-markets check below is dropped and re-created each time.
-- ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.global_breadth (
  market        text        NOT NULL,
  trade_date    date        NOT NULL,
  universe      int         NOT NULL CHECK (universe >= 0),
  advances      int         NOT NULL CHECK (advances >= 0),
  declines      int         NOT NULL CHECK (declines >= 0),
  unchanged     int         NOT NULL CHECK (unchanged >= 0),
  net_advances  int         GENERATED ALWAYS AS (advances - declines) STORED,
  ad_ratio      numeric(8,2),
  new_52w_highs int         CHECK (new_52w_highs >= 0),
  new_52w_lows  int         CHECK (new_52w_lows >= 0),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (market, trade_date)
);

-- For a table created by an earlier version of this file.
ALTER TABLE public.global_breadth ADD COLUMN IF NOT EXISTS new_52w_highs int CHECK (new_52w_highs >= 0);
ALTER TABLE public.global_breadth ADD COLUMN IF NOT EXISTS new_52w_lows  int CHECK (new_52w_lows >= 0);

CREATE INDEX IF NOT EXISTS global_breadth_date_idx ON public.global_breadth (trade_date DESC);

-- Allowed markets. global_breadth_market_check is also the name Postgres
-- gave the first version's inline check, so this replaces it.
ALTER TABLE public.global_breadth DROP CONSTRAINT IF EXISTS global_breadth_market_check;
ALTER TABLE public.global_breadth ADD CONSTRAINT global_breadth_market_check
  CHECK (market IN ('US_SP500', 'US_NYSE', 'US_NASDAQ', 'UK_FTSE350'));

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
-- 1. Policy exists, and the market check allows all four markets.
SELECT pg_get_constraintdef(oid) FROM pg_constraint
WHERE conrelid = 'public.global_breadth'::regclass AND conname = 'global_breadth_market_check';

SELECT policyname, cmd, roles FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'global_breadth';

-- 2. After the first nightly run, the newest row per market.
SELECT DISTINCT ON (market) market, trade_date, universe, advances, declines, unchanged, net_advances, ad_ratio,
       new_52w_highs, new_52w_lows
FROM public.global_breadth
ORDER BY market, trade_date DESC;
