/**
 * i18n.js — translations of Company Studies (scripts/sql/studies_v10_i18n.sql).
 *
 * Pure: no DOM, no Node-only imports at load time. Shared by the admin
 * (Translations tab, preview), the Netlify function
 * admin-translate-study-background and the prerender, so all three cut the
 * story, name the units and hash the English byte for byte the same way.
 *
 * A "unit" is one translatable English text:
 *   { ref_table, ref_id, field, text, group, title }
 * stored in study_translations under (study_company_id, lang, ref_table,
 * ref_id, field). Numbers are never translated: they always come from the
 * English rows; only words are.
 *
 * Freshness: a row is STALE when row.source_hash ≠ textHash(current English).
 */

export const I18N_LANGS = ['ml', 'hi', 'ta']
const LANG_SCRIPT_NAMES = { ml: 'Malayalam', hi: 'Devanagari', ta: 'Tamil' }

/** Letters of each language's script (for the "looks untranslated" check). */
export const SCRIPT_RANGES = { ml: [0x0d00, 0x0d7f], hi: [0x0900, 0x097f], ta: [0x0b80, 0x0bff] }

/**
 * Translatable columns per ref_table. study_companies also has the story
 * chapters ('story_md:<n>'). kpi_label / segment_name are pseudo-tables:
 * one unit per distinct metric_key / segment name, ref_id = the study id.
 * Names of products and people stay English and are not listed.
 */
export const I18N_FIELDS = {
  study_companies: ['label', 'headline', 'story_hook', 'summary', 'card_title', 'card_summary', 'central_question', 'then_text', 'now_text', 'next_text'],
  study_dials: ['label', 'sub_text', 'note'],
  study_risks: ['title', 'body'],
  study_watch_items: ['label', 'note'],
  study_timeline: ['title', 'body'],
  study_products: ['category', 'description', 'applications', 'end_markets', 'interesting_fact'],
  study_founders: ['education', 'previous_career', 'founding_story', 'current_role'],
  study_developments: ['title', 'body'],
  study_period_notes: ['what_changed_md'],
  study_tam: ['market', 'notes'],
  study_ownership_changes: ['profile'],
  kpi_label: [],
  segment_name: [],
}

/** Study object key per child table (as loaded by the admin / prerender). */
const CHILD_KEY = {
  study_dials: 'dials',
  study_risks: 'risks',
  study_watch_items: 'watch_items',
  study_timeline: 'timeline',
  study_products: 'products',
  study_founders: 'founders',
  study_developments: 'developments',
  study_period_notes: 'period_notes',
  study_tam: 'tam',
  study_ownership_changes: 'ownership_changes',
}

/** UI groups, in the order of the English page. */
export const I18N_GROUPS = [
  ['company', 'Company text'],
  ['story', 'Story chapters'],
  ['dials', 'Dials'],
  ['risks', 'Risks'],
  ['watch_items', 'Watch items'],
  ['timeline', 'Timeline'],
  ['products', 'Products'],
  ['founders', 'People'],
  ['developments', 'Developments'],
  ['period_notes', 'Period notes'],
  ['tam', 'Market size'],
  ['ownership_changes', 'Ownership notes'],
  ['chart_labels', 'Chart labels (KPIs, segments)'],
]

/**
 * Required for a language's page to go live: every non-empty
 * study_companies text field (label, headline, summary, card text …).
 * Everything else, story chapters included, falls back to English one
 * field / one chapter at a time when it is missing or stale.
 */
export const REQUIRED_FOR_PAGE = { study_companies: 'every non-empty text field (not the story chapters)' }
export const isRequiredUnit = (u) => u?.ref_table === 'study_companies' && storyIndex(u.field) === null

export const STATES = ['missing', 'ai_draft', 'draft', 'reviewed', 'published', 'stale']
export const STATE_LABELS = { missing: 'Missing', ai_draft: 'AI draft', draft: 'Draft', reviewed: 'Reviewed', published: 'Published', stale: 'Stale' }

const hasText = (v) => typeof v === 'string' && v.trim() !== ''

// ── Story ───────────────────────────────────────────────────────────────

const STORY_RE = /^story_md:(\d+)$/
export const storyField = (n) => `story_md:${n}`
export const storyIndex = (field) => {
  const m = STORY_RE.exec(String(field || ''))
  return m ? Number(m[1]) : null
}

/**
 * Split story_md on lines starting with "### ". Chunk 0 is the text before
 * the first heading (skipped when empty); every later chunk starts with its
 * heading line. Chunks are trimmed. → [{ n, text }], n = chunk index.
 */
export function splitStory(md) {
  const lines = String(md ?? '').replace(/\r\n?/g, '\n').split('\n')
  const chunks = [[]]
  for (const line of lines) {
    if (line.startsWith('### ')) chunks.push([line])
    else chunks[chunks.length - 1].push(line)
  }
  return chunks.map((c, n) => ({ n, text: c.join('\n').trim() })).filter((c) => c.n > 0 || c.text !== '')
}

/** Join chunks (strings or { text }) with a blank line. */
export function joinStory(chunks) {
  return (chunks || [])
    .map((c) => (typeof c === 'string' ? c : c?.text))
    .filter((t) => hasText(t))
    .map((t) => t.trim())
    .join('\n\n')
}

// ── Hash ────────────────────────────────────────────────────────────────

/**
 * sha256 hex of the UTF-8 string, no normalisation — the same value as
 * SELECT public.study_text_hash(text) (null → ''). Web Crypto where
 * available (browsers, Node ≥ 18), node:crypto otherwise.
 */
export async function textHash(str) {
  const bytes = new TextEncoder().encode(str == null ? '' : String(str))
  const subtle = globalThis.crypto?.subtle
  let hex
  if (subtle) {
    const buf = new Uint8Array(await subtle.digest('SHA-256', bytes))
    hex = Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('')
  } else {
    const mod = 'node:crypto'
    const { createHash } = await import(/* @vite-ignore */ mod)
    hex = createHash('sha256').update(bytes).digest('hex')
  }
  return hex
}

// ── Units ───────────────────────────────────────────────────────────────

/** Segment-name key: lower case, [a-z0-9_] only (the field column's CHECK). */
export function unitSlug(s) {
  return (
    String(s ?? '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'x'
  )
}

export const unitKey = (u) => `${u.ref_table}|${u.ref_id}|${u.field}`

const GROUP_OF = {
  study_dials: 'dials',
  study_risks: 'risks',
  study_watch_items: 'watch_items',
  study_timeline: 'timeline',
  study_products: 'products',
  study_founders: 'founders',
  study_developments: 'developments',
  study_period_notes: 'period_notes',
  study_tam: 'tam',
  study_ownership_changes: 'ownership_changes',
}

/** A short name for the row a unit belongs to (admin list headings). */
function rowTitle(table, r) {
  switch (table) {
    case 'study_dials':
      return r.code || r.label
    case 'study_products':
    case 'study_founders':
      return r.name
    case 'study_timeline':
      return [r.event_year, r.title].filter(Boolean).join(' · ')
    case 'study_period_notes':
      return r.fiscal_label || r.period_end
    case 'study_tam':
      return r.market
    case 'study_ownership_changes':
      return r.holder_name || r.holder || r.profile
    default:
      return r.title || r.label || null
  }
}

/**
 * The current English as a flat list of units, in page order:
 * company fields, story chapters, then each child table, then KPI labels
 * and segment names. Empty texts are skipped.
 */
export function englishUnits(study) {
  const c = study?.company || {}
  const id = c.id
  const out = []
  if (!id) return out
  for (const field of I18N_FIELDS.study_companies) {
    if (hasText(c[field])) out.push({ ref_table: 'study_companies', ref_id: id, field, text: c[field], group: 'company', title: field })
  }
  for (const ch of splitStory(c.story_md)) {
    const heading = ch.text.startsWith('### ') ? ch.text.split('\n')[0].slice(4).trim() : 'Opening (before the first chapter)'
    out.push({ ref_table: 'study_companies', ref_id: id, field: storyField(ch.n), text: ch.text, group: 'story', title: heading })
  }
  for (const [table, key] of Object.entries(CHILD_KEY)) {
    const rows = Array.isArray(study?.[key]) ? study[key] : []
    for (const r of rows) {
      if (!r?.id) continue
      for (const field of I18N_FIELDS[table]) {
        if (hasText(r[field])) out.push({ ref_table: table, ref_id: r.id, field, text: r[field], group: GROUP_OF[table], title: rowTitle(table, r) })
      }
    }
  }
  // KPI labels: one per metric_key, the newest row's label.
  const kpi = new Map()
  for (const r of Array.isArray(study?.kpi_periods) ? study.kpi_periods : []) {
    if (!r?.metric_key || !hasText(r.label)) continue
    const prev = kpi.get(r.metric_key)
    if (!prev || String(r.period_end || '') >= String(prev.period_end || '')) kpi.set(r.metric_key, r)
  }
  for (const [key, r] of kpi) out.push({ ref_table: 'kpi_label', ref_id: id, field: key, text: r.label, group: 'chart_labels', title: `KPI · ${key}` })
  // Segment names: one per distinct name.
  const seg = new Map()
  for (const r of Array.isArray(study?.segment_periods) ? study.segment_periods : []) {
    if (hasText(r?.segment_name) && !seg.has(unitSlug(r.segment_name))) seg.set(unitSlug(r.segment_name), r.segment_name)
  }
  for (const [key, name] of seg) out.push({ ref_table: 'segment_name', ref_id: id, field: key, text: name, group: 'chart_labels', title: 'Segment' })
  return out
}

/** Units with their English hash: [{ ...unit, hash }]. */
export async function withHashes(units) {
  return Promise.all((units || []).map(async (u) => ({ ...u, hash: u.hash || (await textHash(u.text)) })))
}

/**
 * State of each unit for one language:
 *   missing · ai_draft · draft · reviewed · published · stale
 * stale when the row's source_hash ≠ textHash(current English).
 * → [{ unit, row, state }] (async: it hashes the English).
 */
export async function classify(units, rows, lang) {
  const byKey = new Map((rows || []).filter((r) => !lang || r.lang === lang).map((r) => [unitKey(r), r]))
  const hashed = await withHashes(units)
  return hashed.map((unit) => {
    const row = byKey.get(unitKey(unit)) || null
    const state = !row ? 'missing' : row.source_hash !== unit.hash ? 'stale' : row.status
    return { unit, row, state }
  })
}

// ── Validation ──────────────────────────────────────────────────────────

const DATA_RE = /\{\{\s*data\s*:[^}]*\}\}/gi
const NUM_RE = /\d[\d,]*(\.\d+)?%?/g
const LINK_RE = /\]\(\s*([^)\s]+)[^)]*\)|(https?:\/\/[^\s)<>"']+)/g

const dataLines = (s) => (String(s ?? '').match(DATA_RE) || []).map((t) => t.replace(/\s+/g, ' ').trim())
const headingCount = (s) => String(s ?? '').split(/\r?\n/).filter((l) => l.startsWith('### ')).length
const summaryCount = (s) => String(s ?? '').split(/\r?\n/).filter((l) => /^\s{0,3}>>/.test(l)).length
const numbers = (s) => (String(s ?? '').match(NUM_RE) || []).map((n) => n.replace(/,/g, '').replace(/[.,]+$/, ''))
const links = (s) => [...String(s ?? '').matchAll(LINK_RE)].map((m) => (m[1] || m[2]).replace(/[.,;:]+$/, ''))
const count = (s, ch) => String(s ?? '').split(ch).length - 1
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Share of letters in the language's script (0–1), or null when there are no letters. */
/** Unicode blocks of the Indian scripts, to catch letters from the wrong one. */
const INDIC_SCRIPTS = [
  ['Devanagari', 0x0900, 0x097f],
  ['Bengali', 0x0980, 0x09ff],
  ['Gurmukhi', 0x0a00, 0x0a7f],
  ['Gujarati', 0x0a80, 0x0aff],
  ['Odia', 0x0b00, 0x0b7f],
  ['Tamil', 0x0b80, 0x0bff],
  ['Telugu', 0x0c00, 0x0c7f],
  ['Kannada', 0x0c80, 0x0cff],
  ['Malayalam', 0x0d00, 0x0d7f],
  ['Sinhala', 0x0d80, 0x0dff],
]

/**
 * Letters from an Indian script other than the target language's
 * (e.g. Tamil or Kannada letters inside Malayalam) → { Tamil: 'கு', … }.
 */
export function foreignScripts(text, lang = 'ml') {
  const [lo, hi] = SCRIPT_RANGES[lang] || SCRIPT_RANGES.ml
  const found = {}
  for (const ch of String(text ?? '')) {
    const cp = ch.codePointAt(0)
    if (cp < 0x0900 || cp > 0x0dff || (cp >= lo && cp <= hi)) continue
    // Devanagari danda / double danda are shared punctuation.
    if (cp === 0x0964 || cp === 0x0965) continue
    const script = INDIC_SCRIPTS.find(([, a, b]) => cp >= a && cp <= b)?.[0] || 'other'
    if ((found[script] || '').length < 12 && !(found[script] || '').includes(ch)) found[script] = (found[script] || '') + ch
  }
  return found
}

export function scriptShare(text, lang = 'ml') {
  const [lo, hi] = SCRIPT_RANGES[lang] || SCRIPT_RANGES.ml
  let letters = 0
  let local = 0
  for (const ch of String(text ?? '')) {
    if (!/\p{L}/u.test(ch)) continue
    letters++
    const cp = ch.codePointAt(0)
    if (cp >= lo && cp <= hi) local++
  }
  return letters ? local / letters : null
}

/**
 * Check a translation against its English.
 *   opts.banned    words that must not appear (substring match)
 *   opts.glossary  study_glossary rows ({ term_en, keep_english })
 *   opts.lang      target language (script check), default 'ml'
 * → { errors: [string], warnings: [string] }
 */
/**
 * The company name as it is written in the studies, without the legal suffix
 * ("Tata Elxsi Ltd" → "Tata Elxsi"). Translations keep it in English letters.
 */
export function companyShortName(name) {
  let n = String(name ?? '').trim()
  for (let i = 0; i < 2; i++) n = n.replace(/[\s,]+(ltd\.?|limited|pvt\.?|private|inc\.?|incorporated|corp\.?|corporation|plc|llp|co\.?|company)$/i, '').trim()
  return n || String(name ?? '').trim()
}

export function validateTranslation(en, local, { banned = [], glossary = [], lang = 'ml', companyName = '' } = {}) {
  const errors = []
  const warnings = []
  const E = String(en ?? '')
  const L = String(local ?? '')
  if (!L.trim()) return { errors: ['The translation is empty.'], warnings }

  const dE = dataLines(E)
  const dL = dataLines(L)
  if (dE.length !== dL.length || dE.some((d, i) => d !== dL[i])) {
    errors.push(`The {{data: …}} lines must be the same and in the same order (English: ${dE.join(' ') || 'none'}; translation: ${dL.join(' ') || 'none'}).`)
  }
  const hE = headingCount(E)
  const hL = headingCount(L)
  if (hE !== hL) errors.push(`The English has ${hE} "### " heading${hE === 1 ? '' : 's'}; the translation has ${hL}.`)
  const sE = summaryCount(E)
  const sL = summaryCount(L)
  if (sE !== sL) errors.push(`The English has ${sE} ">> " summary line${sE === 1 ? '' : 's'}; the translation has ${sL}. Keep ">> " at the start of each chapter's summary line.`)

  const lL = links(L)
  const lostLinks = [...new Set(links(E))].filter((u) => !lL.includes(u))
  if (lostLinks.length) errors.push(`Link${lostLinks.length === 1 ? '' : 's'} missing: ${lostLinks.join(', ')}`)

  const nE = numbers(E)
  const nL = numbers(L)
  const setL = new Set(nL)
  const setE = new Set(nE)
  const lostNums = [...new Set(nE)].filter((n) => !setL.has(n))
  if (lostNums.length) errors.push(`Number${lostNums.length === 1 ? '' : 's'} missing: ${lostNums.join(', ')}`)

  const wrong = foreignScripts(L, lang)
  if (Object.keys(wrong).length) {
    errors.push(`Letters from another script: ${Object.entries(wrong).map(([k, v]) => `${k} (${v})`).join(', ')}. Use only ${LANG_SCRIPT_NAMES[lang] || 'the target'} letters.`)
  }

  // The company name stays in English letters (never transliterated).
  const short = companyShortName(companyName)
  if (short && new RegExp(`(^|[^\\p{L}])${esc(short)}`, 'iu').test(E) && !L.toLowerCase().includes(short.toLowerCase())) {
    errors.push(`Keep the company name in English: write “${short}”, not a ${LANG_SCRIPT_NAMES[lang] || 'local'}-script spelling.`)
  }

  const bannedHits = (banned || []).filter((w) => hasText(w) && L.includes(w.trim()))
  if (bannedHits.length) errors.push(`Not allowed: ${bannedHits.join(', ')}`)

  const extra = [...new Set(nL)].filter((n) => !setE.has(n))
  if (extra.length) warnings.push(`Number${extra.length === 1 ? '' : 's'} not in the English: ${extra.join(', ')}`)
  if (count(E, '₹') !== count(L, '₹')) warnings.push(`₹ appears ${count(E, '₹')}× in the English and ${count(L, '₹')}× in the translation.`)

  const kept = (glossary || [])
    .filter((g) => g?.keep_english && hasText(g.term_en))
    .map((g) => g.term_en.trim())
    .filter((t) => new RegExp(`(^|[^\\p{L}])${esc(t)}($|[^\\p{L}])`, 'iu').test(E) && !L.toLowerCase().includes(t.toLowerCase()))
  if (kept.length) warnings.push(`Keep in English (probably translated): ${kept.join(', ')}`)

  const share = scriptShare(L, lang)
  if (share !== null && share < 0.4) warnings.push(`Looks untranslated: only ${Math.round(share * 100)}% of the letters are in the target script.`)
  return { errors, warnings }
}

// ── Diff (stale rows: what changed in the English) ──────────────────────

/** Word diff a → b: [{ op: 'same' | 'del' | 'add', text }]. */
export function wordDiff(a, b) {
  const A = String(a ?? '').split(/(\s+)/)
  const B = String(b ?? '').split(/(\s+)/)
  const n = A.length
  const m = B.length
  if (n * m > 4_000_000) return [{ op: 'del', text: a }, { op: 'add', text: b }]
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const out = []
  const push = (op, text) => (out.length && out[out.length - 1].op === op ? (out[out.length - 1].text += text) : out.push({ op, text }))
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (A[i] === B[j]) {
      push('same', A[i])
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) push('del', A[i++])
    else push('add', B[j++])
  }
  while (i < n) push('del', A[i++])
  while (j < m) push('add', B[j++])
  return out
}

// ── Merge ───────────────────────────────────────────────────────────────

/**
 * A copy of the study with translated text swapped in, field by field.
 *   rows    study_translations rows for this study
 *   lang    language code
 *   accept  (row) => boolean, which rows to use (default: published only)
 * A row is used only when it is not stale. Anything not translated stays
 * English. → { study, missingRequired: [unit] } (async: hashes the English)
 */
export async function applyTranslations(study, rows, { lang, accept = (r) => r.status === 'published' } = {}) {
  const units = englishUnits(study)
  const states = await classify(units, (rows || []).filter((r) => r.lang === lang && accept(r)), lang)
  const use = new Map(states.filter((s) => s.row && s.state !== 'stale').map((s) => [unitKey(s.unit), s.row.text_value]))
  const t = (ref_table, ref_id, field, fallback) => use.get(`${ref_table}|${ref_id}|${field}`) ?? fallback

  const c = study.company || {}
  const company = { ...c }
  // __en: fields that kept their English (the renderer marks them lang="en").
  const keep = (obj, list) => (list.length ? Object.assign(obj, { __en: list }) : obj)
  const enCo = []
  for (const f of I18N_FIELDS.study_companies) {
    if (!hasText(c[f])) continue
    company[f] = t('study_companies', c.id, f, c[f])
    if (!use.has(`study_companies|${c.id}|${f}`)) enCo.push(f)
  }
  keep(company, enCo)
  const chunks = splitStory(c.story_md)
  if (chunks.length) company.story_md = joinStory(chunks.map((ch) => t('study_companies', c.id, storyField(ch.n), ch.text)))

  const next = { ...study, company, __lang: lang }
  for (const [table, key] of Object.entries(CHILD_KEY)) {
    if (!Array.isArray(study[key])) continue
    next[key] = study[key].map((r) => {
      if (!r?.id) return r
      const copy = { ...r }
      const en = []
      for (const f of I18N_FIELDS[table]) {
        if (!hasText(r[f])) continue
        copy[f] = t(table, r.id, f, r[f])
        if (!use.has(`${table}|${r.id}|${f}`)) en.push(f)
      }
      return keep(copy, en)
    })
  }
  // KPI labels and segment names: mapped where translated; numbers untouched.
  if (Array.isArray(study.kpi_periods)) next.kpi_periods = study.kpi_periods.map((r) => (r?.metric_key && hasText(r.label) ? { ...r, label: t('kpi_label', c.id, r.metric_key, r.label) } : r))
  if (Array.isArray(study.segment_periods)) {
    next.segment_periods = study.segment_periods.map((r) => (hasText(r?.segment_name) ? { ...r, segment_name: t('segment_name', c.id, unitSlug(r.segment_name), r.segment_name) } : r))
  }
  const missingRequired = states.filter((s) => isRequiredUnit(s.unit) && (!s.row || s.state === 'stale')).map((s) => s.unit)
  return { study: next, missingRequired }
}
