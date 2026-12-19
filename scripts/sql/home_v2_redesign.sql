-- ─────────────────────────────────────────────────────────────────
-- home_v2_redesign.sql — switch the live homepage to the Dec 2026 layout
-- ─────────────────────────────────────────────────────────────────
-- The new hero copy and sections ship as code defaults
-- (src/components/study/homeConfig.js). Stored site_content wins over
-- defaults, so the old headline, supporting line and section order keep
-- showing until they are cleared. This script:
--   1. removes the stored hero headline + supporting line (the new
--      defaults then show; edit them later in Admin > Homepage > Intro)
--   2. sets the section order to:
--      popular, proof, latest studies, how it works, sectors, market,
--      updates, questions, final call to action
--      (section cards and the library banner drop out; add them back in
--      Admin > Homepage > Section order if wanted)
-- Same change on the published value and on any pending draft.
-- The homepage is static: it changes at the next site build.
-- Safe to re-run.
-- ─────────────────────────────────────────────────────────────────

UPDATE public.site_content
SET value       = value - 'headline' - 'supporting',
    draft_value = CASE WHEN draft_value IS NULL THEN NULL ELSE draft_value - 'headline' - 'supporting' END
WHERE key = 'home.hero';

UPDATE public.site_content
SET value       = jsonb_set(value, '{order}', '["popular","proof","latest_studies","how","sectors","market","whats_new","faq","cta"]'::jsonb, true),
    draft_value = CASE WHEN draft_value IS NULL THEN NULL
                       ELSE jsonb_set(draft_value, '{order}', '["popular","proof","latest_studies","how","sectors","market","whats_new","faq","cta"]'::jsonb, true) END
WHERE key = 'home.sections';
