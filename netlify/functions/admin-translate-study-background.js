/**
 * admin-translate-study-background — AI draft translations of a Company
 * Study (scripts/sql/studies_v10_i18n.sql). A Netlify BACKGROUND function:
 * Netlify answers 202 at once and this runs for up to 15 minutes.
 *
 * POST { study_company_id, lang, scope }
 *   Authorization: Bearer <the admin's Supabase access token>
 *   scope: 'missing' | 'stale' | 'all' | { units: ['ref_table|ref_id|field', …] }
 *
 * 1. Same admin check as admin-publish-study (auth/v1/user, then
 *    profiles.role admin/superadmin with the service key). A refused call
 *    writes nothing (the admin sees "the job did not start").
 * 2. Loads the study with the service key, builds the English units with
 *    src/components/study/i18n.js (the same module the admin and the build
 *    use), and picks the units in scope.
 * 3. Translates in batches — one story chapter per call, short fields ~30
 *    per call — as JSON { key: English } → { key: translation }.
 *    Provider: ai_config 'study_translate' (config_value = model; Claude
 *    when its category or model says claude, else Gemini); without that
 *    row, Claude when CLAUDE_API_KEY is set, else Gemini. The model comes
 *    from ai_config or env TRANSLATE_MODEL — never hard-coded. One retry.
 * 4. Upserts study_translations: status 'ai_draft', translated_by 'ai',
 *    ai_model, source_hash = sha256(English), source_text = English.
 *    NEVER overwrites a 'draft' / 'reviewed' / 'published' row, except with
 *    scope 'all' when that row is stale.
 * 5. Progress in site_content 'i18n.jobs.<study id without dashes>'
 *    { state, done, total, errors[], skipped, lang, scope, started_at,
 *    finished_at } with status 'draft' (never public). The admin polls it.
 *
 * Env: SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_SERVICE_KEY,
 *      CLAUDE_API_KEY and/or GEMINI_API_KEY, TRANSLATE_MODEL (when there is
 *      no ai_config row)
 */
import { I18N_LANGS, classify, companyShortName, englishUnits, foreignScripts, storyIndex, unitKey } from '../../src/components/study/i18n.js'
import { BRAND } from '../../src/brand.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const BATCH = 30
const LANG_NAMES = { ml: 'Malayalam', hi: 'Hindi', ta: 'Tamil' }

// ── Prompts (edit freely) ─────────────────────────────────────────────
const SYSTEM_PROMPTS = {
  ml: `You translate company research studies from English into Malayalam.

Translate into clear, modern Malayalam for readers in Kerala, the Gulf and the UK.
Write the way Malayala Manorama writes its business and news pages: natural, flowing, everyday newspaper Malayalam that a general reader follows easily. Not literary or Sanskrit-heavy, not stiff officialese.
Do NOT translate word by word. Read each sentence or paragraph, understand the whole idea, then write it the way a Malayalam journalist would say it: natural Malayalam word order and sentence structure, splitting or joining sentences where that reads better. Keep every fact, number and name; add nothing and drop nothing.
Use a plain, neutral, factual tone, the same as the English. Never add advice, opinions or recommendations.
Write ONLY in Malayalam script (plus English letters for the terms below). Never mix in Tamil, Kannada, Telugu, Hindi or any other Indian script letters, even for a single letter or sign; check every word before you answer.

Keep exactly as written:
- all numbers
- ₹ and %
- FY/Q labels (FY26, Q2 FY27)
- company, brand, product and people names
- tickers and exchange names
- every {{data: ...}} line
- markdown symbols (###, **, *, -, links) — keep the symbols, but DO translate the words after them, including every ### heading
- a line that starts with ">> " (a chapter's one-line summary, right under its ### heading): keep ">> " at the very start of that line and keep it on its own line; translate the words after it

Keep ALL financial and accounting terms in English, written in Latin script inside the Malayalam sentence, the way Kerala readers use them: revenue, profit, EBITDA, margin, cash flow, working capital, receivables, inventory, debt, order book, promoter, subsidiary, related party, crore, lakh and so on. The glossary below lists them; treat any similar financial term the same way even if it is not listed.
Keep the labels "(${BRAND.calcLabel})" and "(company expectation)" in English.
Translate only the explanation around those terms.

Input: a JSON object { key: English text }.
Return only JSON: an object with exactly the same keys, each value the translation. No other text.`,
}
const genericPrompt = (name) =>
  SYSTEM_PROMPTS.ml.replace('from English into Malayalam', `from English into ${name}`).replace('Translate into clear, modern Malayalam for readers in Kerala, the Gulf and the UK.', `Translate into clear, modern ${name}.`).replace('the way Kerala readers use them', 'the way local readers use them')
    .replace(/Write the way Malayala Manorama writes[^\n]*\n/, 'Write natural, flowing, everyday newspaper language that a general reader follows easily.\n')
    .replace('the way a Malayalam journalist would say it: natural Malayalam word order', `the way a ${name} journalist would say it: natural ${name} word order`)
    .replace(/Write ONLY in Malayalam script[^\n]*\n/, `Write ONLY in ${name} script (plus English letters for the terms below). Never mix in letters of any other Indian script; check every word before you answer.\n`)

function glossaryText(glossary) {
  const keep = glossary.filter((g) => g.keep_english).map((g) => g.term_en)
  const local = glossary.filter((g) => !g.keep_english && g.term_local).map((g) => `${g.term_en} → ${g.term_local}`)
  return [
    keep.length ? `Glossary — keep in English: ${keep.join(', ')}.` : '',
    local.length ? `Glossary — use these translations: ${local.join('; ')}.` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

// ── Helpers ───────────────────────────────────────────────────────────
const jobKey = (studyId) => `i18n.jobs.${studyId.replace(/-/g, '').toLowerCase()}`
const errText = (e) => String(e?.message || e).slice(0, 300)

function parseJson(text) {
  const t = String(text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  try {
    return JSON.parse(t)
  } catch {
    const a = t.indexOf('{')
    const b = t.lastIndexOf('}')
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1))
    throw new Error('The model did not return JSON.')
  }
}

async function callClaude(model, system, user) {
  const key = process.env.CLAUDE_API_KEY
  if (!key) throw new Error('CLAUDE_API_KEY is not set.')
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 16000, system, messages: [{ role: 'user', content: user }] }),
  })
  const j = await r.json().catch(() => null)
  if (!r.ok) throw new Error(`Claude: ${j?.error?.message || `HTTP ${r.status}`}`)
  const text = (j?.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('')
  if (!text) throw new Error('Claude returned no text.')
  return text
}

async function callGemini(model, system, user) {
  const key = process.env.GEMINI_API_KEY
  if (!key) throw new Error('GEMINI_API_KEY is not set.')
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${key}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { temperature: 0.2, responseMimeType: 'application/json', maxOutputTokens: 16000 },
    }),
  })
  const j = await r.json().catch(() => null)
  if (!r.ok) throw new Error(`Gemini: ${j?.error?.message || `HTTP ${r.status}`}`)
  const text = j?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('')
  if (!text) throw new Error('Gemini returned no text.')
  return text
}

/** { provider: 'claude' | 'gemini', model } from ai_config, else env. */
async function pickProvider(db) {
  let row = null
  try {
    const r = await db('ai_config?config_key=eq.study_translate&is_active=eq.true&select=config_value,category&limit=1')
    if (r.ok) row = (await r.json())[0] || null
  } catch {
    row = null
  }
  if (row?.config_value) {
    const claude = /claude|anthropic/i.test(`${row.category || ''} ${row.config_value}`)
    return { provider: claude ? 'claude' : 'gemini', model: row.config_value }
  }
  const model = process.env.TRANSLATE_MODEL || ''
  if (!model) throw new Error('No model set: add an ai_config row "study_translate" or set TRANSLATE_MODEL on Netlify.')
  if (process.env.CLAUDE_API_KEY) return { provider: 'claude', model }
  if (process.env.GEMINI_API_KEY) return { provider: 'gemini', model }
  throw new Error('Neither CLAUDE_API_KEY nor GEMINI_API_KEY is set.')
}

/**
 * The translation core, also used by scripts/translate_dry_run.mjs.
 * units: [{ key, text }] → { [key]: translation }. Retries once.
 */
export async function translateBatch({ provider, model }, lang, glossary, units, { companyName = '' } = {}) {
  const short = companyShortName(companyName)
  const nameRule = short
    ? `The company is "${companyName}". Always write its name exactly as "${short}" in English (Latin) letters, every time it appears, including in headings and titles. Never translate it or spell it in ${LANG_NAMES[lang] || 'local'} script.`
    : ''
  const system = [SYSTEM_PROMPTS[lang] || genericPrompt(LANG_NAMES[lang] || lang), nameRule, glossaryText(glossary)].filter(Boolean).join('\n\n')
  const user = JSON.stringify(Object.fromEntries(units.map((u) => [u.key, u.text])), null, 1)
  const call = provider === 'claude' ? callClaude : callGemini
  let last
  let out = null
  for (let attempt = 0; attempt < 2 && !out; attempt++) {
    try {
      const o = parseJson(await call(model, system, user))
      const missing = units.filter((u) => typeof o?.[u.key] !== 'string' || !o[u.key].trim())
      if (missing.length === units.length) throw new Error('The reply had none of the requested keys.')
      out = o
    } catch (e) {
      last = e
    }
  }
  if (!out) throw last

  // Letters from another Indian script (e.g. Tamil or Kannada in Malayalam):
  // ask once more for just those fields, naming the stray letters.
  const bad = units.filter((u) => typeof out[u.key] === 'string' && Object.keys(foreignScripts(out[u.key], lang)).length)
  if (bad.length) {
    const stray = [...new Set(bad.flatMap((u) => Object.entries(foreignScripts(out[u.key], lang)).map(([k, v]) => `${k} (${v})`)))].join(', ')
    const fix = `${system}\n\nYour previous answer for these texts contained letters from another script: ${stray}. Translate them again using only ${LANG_NAMES[lang] || lang} script letters (and English letters where the rules above say so).`
    try {
      const again = parseJson(await call(model, fix, JSON.stringify(Object.fromEntries(bad.map((u) => [u.key, u.text])), null, 1)))
      for (const u of bad) {
        const t = again?.[u.key]
        if (typeof t === 'string' && t.trim() && !Object.keys(foreignScripts(t, lang)).length) out[u.key] = t
      }
    } catch {
      /* keep the first answer: the Translations tab flags it as an error */
    }
  }
  return out
}

/** Units in scope, never touching a human row unless scope 'all' and stale. */
export function pickUnits(states, scope) {
  const human = (s) => s.row && ['draft', 'reviewed', 'published'].includes(s.row.status)
  const wanted =
    scope && typeof scope === 'object' && Array.isArray(scope.units)
      ? (s) => scope.units.includes(unitKey(s.unit))
      : scope === 'missing'
        ? (s) => s.state === 'missing'
        : scope === 'stale'
          ? (s) => s.state === 'stale'
          : scope === 'all'
            ? () => true
            : () => false
  const picked = []
  let skipped = 0
  for (const s of states) {
    if (!wanted(s)) continue
    if (human(s) && !(scope === 'all' && s.state === 'stale')) {
      skipped++
      continue
    }
    picked.push(s)
  }
  return { picked, skipped }
}

/** Batches: one story chapter per call; other units up to BATCH per call. */
export function batches(picked) {
  const story = picked.filter((s) => storyIndex(s.unit.field) !== null).map((s) => [s])
  const short = picked.filter((s) => storyIndex(s.unit.field) === null)
  const out = [...story]
  for (let i = 0; i < short.length; i += BATCH) out.push(short.slice(i, i + BATCH))
  return out
}

// ── Handler ───────────────────────────────────────────────────────────
export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405 }
  const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
  const serviceKey = process.env.SUPABASE_SERVICE_KEY || ''
  if (!supabaseUrl || !serviceKey) {
    console.error('[translate] SUPABASE_URL / SUPABASE_SERVICE_KEY missing')
    return { statusCode: 501 }
  }

  let body
  try {
    body = JSON.parse(event.body || '{}')
  } catch {
    return { statusCode: 400 }
  }
  const studyId = String(body.study_company_id || '')
  const lang = String(body.lang || '')
  const scope = body.scope
  const scopeOk = ['missing', 'stale', 'all'].includes(scope) || (scope && typeof scope === 'object' && Array.isArray(scope.units))
  if (!UUID.test(studyId) || !I18N_LANGS.includes(lang) || !scopeOk) {
    console.error('[translate] bad request', { studyId, lang, scope })
    return { statusCode: 400 }
  }

  // ── who is calling? (same check as admin-publish-study) ──
  const jwt = /^Bearer\s+(.+)$/i.exec(event.headers?.authorization || event.headers?.Authorization || '')?.[1]
  if (!jwt) return { statusCode: 401 }
  const svc = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' }
  const db = (path, init = {}) => fetch(`${supabaseUrl}/rest/v1/${path}`, { ...init, headers: { ...svc, ...(init.headers || {}) } })
  try {
    const u = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { apikey: serviceKey, Authorization: `Bearer ${jwt}` } })
    const userId = u.ok ? (await u.json())?.id : null
    if (!userId) return { statusCode: 401 }
    const p = await db(`profiles?id=eq.${userId}&select=role`)
    const role = p.ok ? (await p.json())[0]?.role : null
    if (!['admin', 'superadmin'].includes(role)) return { statusCode: 403 }
  } catch (e) {
    console.error('[translate] auth check failed', errText(e))
    return { statusCode: 502 }
  }

  // ── progress record ──
  const job = { state: 'running', lang, scope: typeof scope === 'string' ? scope : 'units', done: 0, total: 0, skipped: 0, errors: [], started_at: new Date().toISOString(), finished_at: null }
  const save = async () => {
    try {
      await db('site_content?on_conflict=key', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ key: jobKey(studyId), value: job, status: 'draft' }),
      })
    } catch (e) {
      console.error('[translate] progress write failed', errText(e))
    }
  }
  await save()

  try {
    // ── load the English (raw tables, as the admin editor loads them) ──
    const get = async (path) => {
      const r = await db(path)
      if (!r.ok) throw new Error(`Reading ${path.split('?')[0]}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`)
      return r.json()
    }
    const company = (await get(`study_companies?id=eq.${studyId}&select=*`))[0]
    if (!company) throw new Error('Study not found.')
    const child = {
      dials: 'study_dials',
      risks: 'study_risks',
      watch_items: 'study_watch_items',
      timeline: 'study_timeline',
      products: 'study_products',
      founders: 'study_founders',
      developments: 'study_developments',
      period_notes: 'study_period_notes',
      tam: 'study_tam',
      ownership_changes: 'study_ownership_changes',
      kpi_periods: 'study_kpi_periods',
      segment_periods: 'study_segment_periods',
    }
    const study = { company }
    await Promise.all(
      Object.entries(child).map(async ([k, t]) => {
        try {
          study[k] = await get(`${t}?study_company_id=eq.${studyId}&select=*`)
        } catch (e) {
          // Optional tables (e.g. study_dials before v9) load as empty.
          if (/HTTP 404/.test(errText(e))) study[k] = []
          else throw e
        }
      }),
    )
    const [rows, glossary] = await Promise.all([
      get(`study_translations?study_company_id=eq.${studyId}&lang=eq.${lang}&select=*`),
      get(`study_glossary?lang=eq.${lang}&select=term_en,term_local,keep_english`),
    ])

    const states = await classify(englishUnits(study), rows, lang)
    const { picked, skipped } = pickUnits(states, scope)
    job.total = picked.length
    job.skipped = skipped
    await save()
    if (!picked.length) {
      job.state = 'done'
      job.finished_at = new Date().toISOString()
      await save()
      return { statusCode: 200 }
    }

    const ai = await pickProvider(db)
    for (const group of batches(picked)) {
      const units = group.map((s) => ({ key: unitKey(s.unit), text: s.unit.text }))
      try {
        const out = await translateBatch(ai, lang, glossary, units, { companyName: company.name })
        const upserts = group
          .filter((s) => typeof out[unitKey(s.unit)] === 'string' && out[unitKey(s.unit)].trim())
          .map((s) => ({
            study_company_id: studyId,
            lang,
            ref_table: s.unit.ref_table,
            ref_id: s.unit.ref_id,
            field: s.unit.field,
            text_value: out[unitKey(s.unit)].trim(),
            source_hash: s.unit.hash,
            source_text: s.unit.text,
            status: 'ai_draft',
            translated_by: 'ai',
            ai_model: ai.model,
            reviewed_at: null,
            published_at: null,
          }))
        const lost = group.length - upserts.length
        if (lost) job.errors.push(`${lost} field(s) came back empty: ${group.filter((s) => !upserts.some((u) => u.field === s.unit.field && u.ref_id === s.unit.ref_id)).map((s) => s.unit.title || s.unit.field).join(', ')}`)
        if (upserts.length) {
          const w = await db('study_translations?on_conflict=study_company_id,lang,ref_table,ref_id,field', {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
            body: JSON.stringify(upserts),
          })
          if (!w.ok) throw new Error(`Saving: HTTP ${w.status} ${(await w.text()).slice(0, 200)}`)
        }
        job.done += upserts.length
      } catch (e) {
        job.errors.push(`${group.map((s) => s.unit.title || s.unit.field).join(', ').slice(0, 120)}: ${errText(e)}`)
      }
      await save()
    }
    job.state = job.errors.length ? (job.done ? 'done_with_errors' : 'error') : 'done'
  } catch (e) {
    job.state = 'error'
    job.errors.push(errText(e))
  }
  job.finished_at = new Date().toISOString()
  await save()
  return { statusCode: 200 }
}
