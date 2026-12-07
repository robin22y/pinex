-- find_brand_rows.sql — READ-ONLY. Lists stored copy that spells the
-- brand name or domain, so it can be switched to the {{brand}}
-- placeholder before a rename (see docs/RENAME.md).
--
-- Nothing here writes. Run it in the Supabase SQL editor.
--
-- Placeholders the site fills in from src/brand.js:
--   {{brand}}  {{brand_domain}}  {{brand_url}}  {{brand_research}}
-- Filled in for: study pages + homepage (scripts/prerender_studies.mjs,
-- every Supabase row it reads), academy modules / lessons / questions
-- (useAcademy, ModuleLesson), and admin emails (admin-send-email,
-- send-bulk-email-background). Anything else that shows stored copy
-- needs applyBrand() from src/brand.js added where it is read.

-- 1) Every text / json column in the public schema, with a count of rows
--    that mention the name or domain. Skips empty results.
WITH cols AS (
  SELECT c.table_schema, c.table_name, c.column_name
  FROM information_schema.columns c
  JOIN information_schema.tables t
    ON t.table_schema = c.table_schema AND t.table_name = c.table_name
  WHERE c.table_schema = 'public'
    AND t.table_type = 'BASE TABLE'
    AND c.data_type IN ('text', 'character varying', 'json', 'jsonb', 'ARRAY')
),
counts AS (
  SELECT table_name, column_name,
    (xpath('/row/n/text()',
      query_to_xml(format(
        'SELECT count(*) AS n FROM %I.%I WHERE %I::text ~ %L',
        table_schema, table_name, column_name, '(PineX|PINEX|Pinex|pinex\.in)'
      ), false, true, '')))[1]::text::int AS rows_with_brand
  FROM cols
)
SELECT table_name, column_name, rows_with_brand
FROM counts
WHERE rows_with_brand > 0
ORDER BY rows_with_brand DESC, table_name, column_name;

-- 2) site_content keys (homepage, nav, footer, labels, translations).
SELECT key, status,
       (value::text ~ '(PineX|PINEX|Pinex|pinex\.in)')        AS in_value,
       (draft_value::text ~ '(PineX|PINEX|Pinex|pinex\.in)')  AS in_draft
FROM public.site_content
WHERE value::text ~ '(PineX|PINEX|Pinex|pinex\.in)'
   OR draft_value::text ~ '(PineX|PINEX|Pinex|pinex\.in)'
ORDER BY key;
