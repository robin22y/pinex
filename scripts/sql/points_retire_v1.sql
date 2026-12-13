-- points_retire_v1.sql — retire the points / streaks / rewards system.
--
-- The app no longer reads or writes any of these objects (see the
-- "Remove the points, streaks and rewards system" commit). Run in the
-- Supabase SQL editor in two steps.
--
-- STEP 1 (safe, reversible): stop anyone calling the old points RPCs
-- and writing the old tables. No data is touched. Undo by re-running
-- the original GRANTs from the scripts/sql files that created them.
--
-- STEP 2 (destructive, commented out): drop the functions and tables.
-- Only run after STEP 1 has been live for a while, and after taking a
-- backup (Dashboard > Database > Backups, or the COPY lines below).

-- ── STEP 1 ───────────────────────────────────────────────────────────
DO $$
DECLARE
  fn record;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'award_user_bonus', 'update_user_streak', 'record_visit_and_claim_referral',
        'redeem_pro_month', 'admin_award_points', 'admin_deduct_points',
        'admin_grant_bonus', 'admin_leaderboard', 'admin_recent_point_admin_ops',
        'admin_search_users', 'admin_active_user_count', 'admin_all_active_user_ids',
        'admin_resolve_condition', 'rewards_weekly_leaderboard', 'rewards_user_weekly_rank'
      )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon, authenticated, PUBLIC', fn.sig);
  END LOOP;
END $$;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'user_points', 'points_transactions', 'points_config', 'points_offers',
    'feature_unlock_costs', 'redemption_config'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON public.%I FROM anon, authenticated', t);
    END IF;
  END LOOP;
END $$;

-- Check: should list no rows granted to anon/authenticated for writes.
-- SELECT table_name, grantee, privilege_type FROM information_schema.role_table_grants
-- WHERE table_schema = 'public'
--   AND table_name IN ('user_points','points_transactions','points_config','points_offers','feature_unlock_costs','redemption_config')
--   AND grantee IN ('anon','authenticated');

-- ── STEP 2 (destructive — do not run until you've decided) ───────────
-- Optional backup first (run each in the SQL editor, save the output):
--   SELECT * FROM public.user_points;
--   SELECT * FROM public.points_transactions;
--
-- DROP FUNCTION IF EXISTS ... for each name in STEP 1's list (use the
-- signatures STEP 1's query returns), then:
--
-- DROP TABLE IF EXISTS public.points_transactions;
-- DROP TABLE IF EXISTS public.user_points;
-- DROP TABLE IF EXISTS public.points_offers;
-- DROP TABLE IF EXISTS public.points_config;
-- DROP TABLE IF EXISTS public.feature_unlock_costs;
-- DROP TABLE IF EXISTS public.redemption_config;
--
-- Not dropped here on purpose: profiles.advanced_unlocked / visit_count
-- / referral_code (still read by the app), daily_questions.points_value
-- (harmless column; the admin question editor still writes it).
