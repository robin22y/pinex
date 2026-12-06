-- ════════════════════════════════════════════════════════════════════════
-- studies_v10_i18n.sql — translations for Company Studies (Malayalam first)
--
-- What this adds
--   1. study_translations  one row per translated text field of a study
--                          (company fields, story chapters, dials, risks,
--                          watch items, timeline, products, founders,
--                          developments, period notes, KPI labels,
--                          segment names). Numbers are NEVER translated:
--                          they always come from the English rows.
--   2. study_glossary      terms that must stay in English inside the
--                          translation (revenue, EBITDA, receivables, crore,
--                          ...). Used by the AI draft and the checker.
--   3. site_content keys   'i18n.languages' (which languages are on) and
--                          'i18n.ml.<key>' overrides for UI text, e.g.
--                          'i18n.ml.site.labels'. No new table: the page
--                          looks for 'i18n.<lang>.<key>' first, then <key>.
--
-- Freshness: every translation stores source_hash = sha256 (hex) of the
-- English text it was made from. If the English changes later, the hashes
-- no longer match, the translation counts as STALE, and the page falls
-- back (see the build rules in the Claude Code prompt).
--
-- Statuses: ai_draft → draft (edited by a person) → reviewed → published.
-- Only 'published' rows are publicly readable.
--
-- Run once in the Supabase SQL editor. One transaction. Safe to re-run.
-- ════════════════════════════════════════════════════════════════════════
BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ── 1. study_translations ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.study_translations (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  study_company_id uuid        NOT NULL REFERENCES public.study_companies (id) ON DELETE CASCADE,
  lang             text        NOT NULL CHECK (lang IN ('ml','hi','ta')),
  -- Which English row the text belongs to. Pseudo-tables:
  --   'kpi_label'     ref_id = study_company_id, field = metric_key
  --   'segment_name'  ref_id = study_company_id, field = slug of the segment name
  ref_table        text        NOT NULL CHECK (ref_table IN (
                     'study_companies','study_dials','study_risks','study_watch_items',
                     'study_timeline','study_products','study_founders','study_developments',
                     'study_period_notes','study_tam','study_ownership_changes',
                     'kpi_label','segment_name')),
  ref_id           uuid        NOT NULL,
  -- Column name, or 'story_md:<n>' for chapter n of the story (0 = text
  -- before the first ### heading).
  field            text        NOT NULL CHECK (field ~ '^[a-z0-9_]+(:[0-9]+)?$'),
  text_value       text        NOT NULL CHECK (btrim(text_value) <> ''),
  source_hash      text        NOT NULL CHECK (source_hash ~ '^[0-9a-f]{64}$'),
  source_text      text,       -- English snapshot at translation time (for the diff view)
  status           text        NOT NULL DEFAULT 'draft'
                               CHECK (status IN ('ai_draft','draft','reviewed','published')),
  translated_by    text        NOT NULL DEFAULT 'human' CHECK (translated_by IN ('ai','human')),
  ai_model         text,
  reviewed_at      timestamptz,
  published_at     timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  updated_by       uuid        DEFAULT auth.uid(),
  CONSTRAINT study_translations_key UNIQUE (study_company_id, lang, ref_table, ref_id, field),
  CONSTRAINT study_translations_published_check CHECK (status <> 'published' OR published_at IS NOT NULL),
  CONSTRAINT study_translations_reviewed_check  CHECK (status NOT IN ('reviewed','published') OR reviewed_at IS NOT NULL)
);
COMMENT ON TABLE public.study_translations IS
  'Translated text of a study, one row per field. Numbers always come from the English rows. Stale when source_hash <> sha256(current English).';

CREATE INDEX IF NOT EXISTS study_translations_study_lang_idx
  ON public.study_translations (study_company_id, lang, status);

DROP TRIGGER IF EXISTS study_translations_updated_at_trg ON public.study_translations;
CREATE TRIGGER study_translations_updated_at_trg
  BEFORE UPDATE ON public.study_translations
  FOR EACH ROW EXECUTE FUNCTION public.study_set_updated_at();

ALTER TABLE public.study_translations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS study_translations_public_read ON public.study_translations;
CREATE POLICY study_translations_public_read
  ON public.study_translations FOR SELECT TO anon, authenticated
  USING (status = 'published' AND public.study_is_public(study_company_id));
DROP POLICY IF EXISTS study_translations_admin_all ON public.study_translations;
CREATE POLICY study_translations_admin_all
  ON public.study_translations FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Helper used by admin and build: the same hash the code computes.
CREATE OR REPLACE FUNCTION public.study_text_hash(p text)
RETURNS text LANGUAGE sql IMMUTABLE AS $f$
  SELECT encode(digest(convert_to(coalesce(p, ''), 'UTF8'), 'sha256'), 'hex')
$f$;
GRANT EXECUTE ON FUNCTION public.study_text_hash(text) TO anon, authenticated;

-- ── 2. study_glossary ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.study_glossary (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  lang          text        NOT NULL CHECK (lang IN ('ml','hi','ta')),
  term_en       text        NOT NULL CHECK (btrim(term_en) <> ''),
  term_local    text,       -- NULL when keep_english
  keep_english  boolean     NOT NULL DEFAULT false,
  note          text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT study_glossary_key UNIQUE (lang, term_en),
  CONSTRAINT study_glossary_term_check CHECK (keep_english OR term_local IS NOT NULL)
);
DROP TRIGGER IF EXISTS study_glossary_updated_at_trg ON public.study_glossary;
CREATE TRIGGER study_glossary_updated_at_trg
  BEFORE UPDATE ON public.study_glossary
  FOR EACH ROW EXECUTE FUNCTION public.study_set_updated_at();

ALTER TABLE public.study_glossary ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS study_glossary_admin_all ON public.study_glossary;
CREATE POLICY study_glossary_admin_all
  ON public.study_glossary FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Financial terms, units and labels stay in ENGLISH inside Malayalam text
-- (as Kerala readers use them): "വരുമാനം" is NOT used for revenue, etc.
-- Add a term_local only for a word you want translated.
INSERT INTO public.study_glossary (lang, term_en, term_local, keep_english, note) VALUES
  ('ml', 'crore', NULL, true, NULL),
  ('ml', 'lakh', NULL, true, NULL),
  ('ml', 'revenue', NULL, true, NULL),
  ('ml', 'profit', NULL, true, NULL),
  ('ml', 'profit after tax', NULL, true, NULL),
  ('ml', 'loss', NULL, true, NULL),
  ('ml', 'EBITDA', NULL, true, NULL),
  ('ml', 'EBITDA margin', NULL, true, NULL),
  ('ml', 'gross margin', NULL, true, NULL),
  ('ml', 'margin', NULL, true, NULL),
  ('ml', 'operating margin', NULL, true, NULL),
  ('ml', 'cash flow', NULL, true, NULL),
  ('ml', 'operating cash flow', NULL, true, NULL),
  ('ml', 'free cash', NULL, true, NULL),
  ('ml', 'working capital', NULL, true, NULL),
  ('ml', 'receivables', NULL, true, NULL),
  ('ml', 'payables', NULL, true, NULL),
  ('ml', 'inventory', NULL, true, NULL),
  ('ml', 'debt', NULL, true, NULL),
  ('ml', 'borrowings', NULL, true, NULL),
  ('ml', 'interest', NULL, true, NULL),
  ('ml', 'finance cost', NULL, true, NULL),
  ('ml', 'depreciation', NULL, true, NULL),
  ('ml', 'tax', NULL, true, NULL),
  ('ml', 'equity', NULL, true, NULL),
  ('ml', 'net worth', NULL, true, NULL),
  ('ml', 'goodwill', NULL, true, NULL),
  ('ml', 'dividend', NULL, true, NULL),
  ('ml', 'capex', NULL, true, NULL),
  ('ml', 'subsidiary', NULL, true, NULL),
  ('ml', 'related party', NULL, true, NULL),
  ('ml', 'shareholding', NULL, true, NULL),
  ('ml', 'promoter', NULL, true, NULL),
  ('ml', 'promoter group', NULL, true, NULL),
  ('ml', 'pledge', NULL, true, NULL),
  ('ml', 'mutual fund', NULL, true, NULL),
  ('ml', 'FPI', NULL, true, NULL),
  ('ml', 'AIF', NULL, true, NULL),
  ('ml', 'QIP', NULL, true, NULL),
  ('ml', 'IPO', NULL, true, NULL),
  ('ml', 'order book', NULL, true, NULL),
  ('ml', 'pipeline', NULL, true, NULL),
  ('ml', 'guidance', NULL, true, NULL),
  ('ml', 'annual report', NULL, true, NULL),
  ('ml', 'balance sheet', NULL, true, NULL),
  ('ml', 'return on equity', NULL, true, NULL),
  ('ml', 'ROE', NULL, true, NULL),
  ('ml', 'ROCE', NULL, true, NULL),
  ('ml', 'AUM', NULL, true, NULL),
  ('ml', 'net interest margin', NULL, true, NULL),
  ('ml', 'NIM', NULL, true, NULL),
  ('ml', 'minority interest', NULL, true, NULL),
  ('ml', 'put option', NULL, true, NULL),
  ('ml', 'call option', NULL, true, NULL),
  ('ml', 'market share', NULL, true, NULL),
  ('ml', 'PineX calculation', NULL, true, NULL),
  ('ml', 'company expectation', NULL, true, NULL),
  ('ml', 'FY', NULL, true, NULL),
  ('ml', 'NSE', NULL, true, NULL),
  ('ml', 'BSE', NULL, true, NULL),
  ('ml', 'GPU', NULL, true, NULL)
ON CONFLICT (lang, term_en) DO UPDATE SET term_local = NULL, keep_english = true;

-- ── 3. site_content: languages + Malayalam UI labels ─────────────────
INSERT INTO public.site_content (key, value, status) VALUES
  ('i18n.languages', jsonb_build_array(
      jsonb_build_object('code', 'ml', 'name', 'മലയാളം', 'name_en', 'Malayalam',
                         'enabled', true, 'path_prefix', '/ml', 'font', 'Noto Sans Malayalam')),
   'published'),
  -- Words recommending an action. Checked on every save/publish of a translation.
  -- Do NOT add വിൽപ്പന (sales): it is a normal word in these studies.
  ('i18n.ml.banned_words', jsonb_build_array('വാങ്ങുക', 'വാങ്ങൂ', 'വിൽക്കുക', 'വിൽക്കൂ', 'നിക്ഷേപിക്കുക', 'ടാർഗറ്റ് വില', 'ലക്ഷ്യവില'),
   'published'),
  ('i18n.ml.switcher', jsonb_build_object('label_en', 'English', 'label_local', 'മലയാളം',
      'notice', 'ഈ പഠനം ഇംഗ്ലീഷിൽ നിന്ന് മലയാളത്തിലേക്ക് മാറ്റിയതാണ്. നമ്പറുകളും financial terms-ഉം ഇംഗ്ലീഷിൽ തന്നെ.'),
   'draft')
ON CONFLICT (key) DO NOTHING;

COMMIT;

-- ── Checks (read-only) ────────────────────────────────────────────────
-- SELECT count(*) FROM public.study_translations;                 -- 0
-- SELECT lang, count(*) FROM public.study_glossary GROUP BY lang;  -- ml | 61
-- SELECT key, status FROM public.site_content WHERE key LIKE 'i18n.%' ORDER BY key;
-- SELECT public.study_text_hash('abc');  -- ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad
