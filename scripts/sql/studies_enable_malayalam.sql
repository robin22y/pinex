-- Enable Malayalam for Company Study translations.
--
-- The admin Translations tab, Glossary, Site text and Preview list only the
-- languages in site_content 'i18n.languages' (published value) that have
-- enabled = true. studies_v10_i18n.sql seeds it with ON CONFLICT DO NOTHING,
-- so a missing or older row leaves Malayalam out. This upserts the ml entry,
-- keeps any other languages already listed, and publishes the row.
--
-- Needs the translation tables from studies_v10_i18n.sql (run that first if
-- the Translations tab says the tables are missing). Safe to run again.

BEGIN;

INSERT INTO public.site_content (key, value, status, draft_value)
VALUES ('i18n.languages', '[]'::jsonb, 'published', NULL)
ON CONFLICT (key) DO NOTHING;

UPDATE public.site_content
SET value = (
      SELECT COALESCE(jsonb_agg(l), '[]'::jsonb)
      FROM jsonb_array_elements(
             CASE WHEN jsonb_typeof(value) = 'array' THEN value ELSE '[]'::jsonb END
           ) AS l
      WHERE l->>'code' IS DISTINCT FROM 'ml'
    ) || jsonb_build_array(
      jsonb_build_object('code', 'ml', 'name', 'മലയാളം', 'name_en', 'Malayalam',
                         'enabled', true, 'path_prefix', '/ml', 'font', 'Noto Sans Malayalam')
    ),
    status = 'published',
    draft_value = NULL
WHERE key = 'i18n.languages';

COMMIT;

-- Check: should list ml with enabled = true.
-- SELECT value FROM public.site_content WHERE key = 'i18n.languages';
