-- Model for the Study "AI draft" translations
-- (netlify/functions/admin-translate-study-background.js reads ai_config
-- 'study_translate'; without it, and without TRANSLATE_MODEL on Netlify,
-- every AI draft job fails with "No model set").
--
-- Gemini by default (uses GEMINI_API_KEY on Netlify). For Claude instead, set
-- config_value to a Claude model id, e.g. 'claude-sonnet-5-5', and category to
-- 'claude' (uses CLAUDE_API_KEY). Editable afterwards in Admin › Pipeline.
-- Safe to run again.

INSERT INTO ai_config (config_key, config_value, display_name, description, category)
VALUES (
  'study_translate',
  'gemini-2.5-flash',
  'Study translation model',
  'AI draft of Company Study translations (Malayalam etc.) in the admin Translations tab.',
  'gemini'
)
ON CONFLICT (config_key) DO NOTHING;

UPDATE ai_config SET is_active = true WHERE config_key = 'study_translate';

-- Check:
-- SELECT config_key, config_value, category, is_active FROM ai_config WHERE config_key = 'study_translate';
