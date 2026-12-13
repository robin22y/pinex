-- domain_pinex_uk_media.sql — run once in the Supabase SQL editor
-- (pinex.in → pinex.uk, PR #16).
--
-- The build's post-build brand check (scripts/check-brand.mjs --dist)
-- fails while stored copy still spells the old domain. On 13 Dec 2026 the
-- only hits were image alt text "Pinex.in" in study_media (shown on the
-- homepage, /company and the PG Electroplast study, in alt and
-- og:image:alt / twitter:image:alt).
--
-- This swaps the old domain for the {{brand_domain}} placeholder, which
-- scripts/prerender_studies.mjs fills from src/brand.js, so the next
-- rename needs no database edit. Better still, give those images a real
-- description in Admin → Media library afterwards.

-- 1) Preview
SELECT id, alt_text, credit, caption
FROM public.study_media
WHERE alt_text ~* 'pinex\.in' OR credit ~* 'pinex\.in' OR caption ~* 'pinex\.in';

-- 2) Fix
UPDATE public.study_media
SET alt_text = regexp_replace(alt_text, 'pinex\.in', '{{brand_domain}}', 'gi'),
    credit   = regexp_replace(credit,   'pinex\.in', '{{brand_domain}}', 'gi'),
    caption  = regexp_replace(caption,  'pinex\.in', '{{brand_domain}}', 'gi')
WHERE alt_text ~* 'pinex\.in' OR credit ~* 'pinex\.in' OR caption ~* 'pinex\.in';

-- 3) Then run scripts/sql/find_brand_rows.sql to catch any other stored
--    copy that says pinex.in, and retry the Netlify deploy preview.
