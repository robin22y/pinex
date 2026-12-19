/**
 * Data access for the Studies admin (Phase 4a).
 *
 * Every call returns { data, error } where error is a plain-English string
 * (or null). Nothing here swallows a Supabase error: callers show it.
 *
 * Tables: scripts/sql/studies_v3_standalone.sql + studies_v4_site_content.sql.
 */
import { supabase } from '../../../lib/supabase'
import { withMediaBase } from '../../study/media.js'
import { BREADTH_QUERY, latestBreadth } from '../../study/breadth.js'

export const BUCKET = 'study-media'
export const MEDIA_BASE = `${String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')}/storage/v1/object/public/${BUCKET}/`

// study key → table. "content" tables are copied by Duplicate; "period"
// tables are append-only history (edited in Phase 4b) and are not.
export const CONTENT_TABLES = {
  sources: 'study_sources',
  founders: 'study_founders',
  timeline: 'study_timeline',
  products: 'study_products',
  tam: 'study_tam',
  developments: 'study_developments',
  risks: 'study_risks',
  watch_items: 'study_watch_items',
}
export const PERIOD_TABLES = {
  financial_periods: 'study_financial_periods',
  segment_periods: 'study_segment_periods',
  shareholding: 'study_shareholding',
  ownership_changes: 'study_ownership_changes',
  period_notes: 'study_period_notes',
  kpi_periods: 'study_kpi_periods',
}
// Period tables added by a later migration: when missing, load as empty and
// set study.<key>_missing instead of reporting an error.
const OPTIONAL_PERIOD_TABLES = { kpi_periods: 'studies_v7_kpis.sql', chart_settings: 'studies_v8_charts.sql', dials: 'studies_v9_dials.sql' }
// Per-study chart titles / deks / hidden flags (studies_v8_charts.sql).
// Loaded with the period tables; not copied by Duplicate.
export const CHART_SETTINGS_TABLE = 'study_chart_settings'
// Dials under the study header (studies_v9_dials.sql). Loaded with the
// period tables; not copied by Duplicate.
export const DIALS_TABLE = 'study_dials'

// ── Errors ──────────────────────────────────────────────────────────────

const CONSTRAINT_TEXT = {
  study_companies_slug_key: 'That slug is already used by another study.',
  study_companies_exchange_ticker_key: 'Another study already uses this exchange and ticker.',
  study_companies_country_check: 'Country must be a 2-letter ISO code, e.g. IN or US.',
  study_companies_isin_check: 'ISIN must be 12 characters, e.g. INE123A01016.',
  study_companies_reporting_currency_check: 'Reporting currency must be a 3-letter ISO code, e.g. INR or USD.',
  study_companies_reporting_unit_check: 'Reporting unit must be thousand, million, billion, lakh or crore.',
  study_companies_fiscal_year_end_month_check: 'Fiscal year-end month must be 1–12.',
  study_companies_read_time_check: 'Read time must be between 1 and 600 minutes.',
  study_companies_status_check: 'That status is not allowed.',
  study_media_alt_text_check: 'Alt text is required.',
  study_media_credit_check: 'Credit is required.',
  study_media_storage_path_key: 'An image with this storage path already exists.',
  study_media_focal_x_check: 'Focal point must be inside the image.',
  study_media_focal_y_check: 'Focal point must be inside the image.',
  study_tam_result_currency_check: 'Result currency must be a 3-letter ISO code, e.g. INR.',
  study_tam_as_of_year_check: 'As-of year must be between 1900 and 2200.',
  study_timeline_event_year_check: 'Year must be between 1600 and 2200.',
  study_series_slug_key: 'That series slug is already used.',
  study_financial_periods_key: 'That revision of this period already exists — reload and try again.',
  study_segment_periods_key: 'That revision of this segment already exists — reload and try again.',
  study_kpi_periods_key: 'That revision of this key metric already exists — reload and try again.',
  study_kpi_periods_metric_key_check: 'Metric key must be lower-case letters, digits and underscores (e.g. gnpa, cost_of_borrowing).',
  study_kpi_periods_label_check: 'Each key metric needs a label.',
  study_kpi_periods_unit_check: 'Unit must be 32 characters or fewer.',
  study_shareholding_key: 'That revision of this shareholding row already exists — reload and try again.',
  study_ownership_changes_period_check: '"To" date must be after the "from" date.',
  study_shareholding_pct_check: 'Shareholding % must be between 0 and 100.',
  study_shareholding_pledged_pct_check: 'Pledged % must be between 0 and 100.',
  study_translations_key: 'This text already has a translation — reload and try again.',
  study_translations_published_check: 'A published translation needs a publish date.',
  study_translations_reviewed_check: 'Mark the translation reviewed before publishing it.',
  study_translations_text_value_check: 'The translation is empty.',
  study_glossary_key: 'That English term is already in the glossary for this language.',
  study_glossary_term_check: 'Give the local term, or tick "Keep in English".',
}

/** Turn a Supabase / PostgREST / Storage / JS error into plain words. */
export function errorText(err, action) {
  if (!err) return null
  const msg = String(err.message || err.error_description || err.error || err)
  const code = err.code || ''
  const constraint = /constraint "([^"]+)"/.exec(msg)?.[1]
  const column = /column "([^"]+)"/.exec(msg)?.[1] || /'([^']+)' column/.exec(msg)?.[1]
  let plain
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(msg)) {
    plain = "Couldn't reach Supabase. Check your connection and try again."
  } else if (/JWT expired|invalid JWT|not authenticated/i.test(msg)) {
    plain = 'Your session has expired. Sign in again, then retry.'
  } else if (code === 'PGRST202' || /Could not find the function/i.test(msg)) {
    plain = 'The save function is missing. Run scripts/sql/studies_v5_quarterly_rpc.sql in Supabase first. Nothing was saved.'
  } else if (code === '42501' || /row-level security|permission denied|Unauthorized/i.test(msg)) {
    plain = "Permission denied. Your account needs role 'admin' or 'superadmin' in profiles for this."
  } else if (constraint && CONSTRAINT_TEXT[constraint]) {
    plain = CONSTRAINT_TEXT[constraint]
  } else if (code === '23505') {
    plain = 'That value is already used by another row and must be unique.'
  } else if (code === '23514') {
    plain = /append-only/.test(msg) ? msg : `A value is not allowed${constraint ? ` (${constraint})` : ''}.`
  } else if (code === '23502') {
    plain = `A required field is empty${column ? `: ${column}` : ''}.`
  } else if (code === '23503') {
    plain = 'This refers to a row that no longer exists.'
  } else if (code === '22P02' || code === '22007' || code === '22008') {
    plain = 'A value has the wrong format (for example text in a number or date field).'
  } else if (code === '22003') {
    plain = 'A number is too large.'
  } else if (code === '42P01' || code === 'PGRST205' || /relation .* does not exist|Could not find the table/i.test(msg)) {
    plain = 'A table is missing. Have studies_v3_standalone.sql and studies_v4_site_content.sql been run?'
  } else if (code === '42703' || code === 'PGRST204' || /Could not find the .* column/i.test(msg)) {
    plain = `A column is missing${column ? ` (${column})` : ''}. Has studies_v4_site_content.sql been run?`
  } else if (/Bucket not found/i.test(msg)) {
    plain = "The 'study-media' storage bucket doesn't exist. Has studies_v4_site_content.sql been run?"
  } else if (/maximum allowed size|Payload too large|413/i.test(msg)) {
    plain = 'The file is larger than the 5 MB bucket limit.'
  } else if (/mime type|invalid_mime_type/i.test(msg)) {
    plain = 'This file type is not allowed in the bucket (WebP, AVIF, JPEG or PNG only).'
  } else if (/already exists|Duplicate/i.test(msg) && err.statusCode) {
    plain = 'A file already exists at that path.'
  } else {
    plain = msg || 'Something went wrong.'
  }
  const detail = plain === msg ? '' : ` — ${msg}`
  return `${action ? `${action}: ` : ''}${plain}${detail}`
}

const wrap = async (action, promise) => {
  try {
    const { data, error } = await promise
    return { data: data ?? null, error: errorText(error, action) }
  } catch (e) {
    return { data: null, error: errorText(e, action) }
  }
}

// ── Helpers ─────────────────────────────────────────────────────────────

/** Mirror of public.study_slugify(). */
export function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/&/g, '-and-')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** '' → null, trims strings. Leaves numbers/booleans/objects. */
export function clean(v) {
  if (typeof v !== 'string') return v ?? null
  const t = v.trim()
  return t === '' ? null : t
}

// ── Studies ─────────────────────────────────────────────────────────────

export const STUDY_LIST_COLS = 'id, slug, name, exchange, ticker, sector, status, featured, updated_at'

export function listStudies() {
  return wrap('Loading studies', supabase.from('study_companies').select(STUDY_LIST_COLS).order('updated_at', { ascending: false }))
}

export function listFreshness() {
  return wrap('Loading freshness flags', supabase.from('study_freshness').select('*'))
}

export async function freshnessFor(id) {
  const r = await wrap('Loading freshness flags', supabase.from('study_freshness').select('*').eq('study_company_id', id).maybeSingle())
  return r
}

export async function slugTaken(slug, exceptId) {
  let q = supabase.from('study_companies').select('id').eq('slug', slug).limit(1)
  if (exceptId) q = q.neq('id', exceptId)
  const r = await wrap('Checking slug', q)
  return { taken: Boolean(r.data?.length), error: r.error }
}

async function freeSlug(base, exceptId) {
  let slug = base || 'study'
  for (let i = 2; i < 50; i++) {
    const { taken, error } = await slugTaken(slug, exceptId)
    if (error) return { slug: null, error }
    if (!taken) return { slug, error: null }
    slug = `${base}-${i}`
  }
  return { slug: null, error: 'Could not find a free slug.' }
}

export async function createStudy({ name, exchange, ticker }) {
  const { slug, error } = await freeSlug(slugify(name))
  if (error) return { data: null, error }
  return wrap(
    'Creating study',
    supabase
      .from('study_companies')
      .insert({ name: clean(name), slug, exchange: clean(exchange)?.toUpperCase() ?? null, ticker: clean(ticker)?.toUpperCase() ?? null, status: 'draft' })
      .select('id')
      .single(),
  )
}

export function updateStudy(id, patch) {
  return wrap('Saving study', supabase.from('study_companies').update(patch).eq('id', id).select('*').single())
}

export function archiveStudy(id) {
  return updateStudy(id, { status: 'archived' })
}

/**
 * Duplicate: copies the study_companies row and the content child tables
 * (sources first, so source_id links are remapped), plus series links.
 * Period data (financials, segments, shareholding, ownership, notes) is
 * NOT copied. The copy is a draft with slug "<slug>-copy" and no ticker
 * (exchange + ticker must be unique).
 */
export async function duplicateStudy(id) {
  const src = await wrap('Reading study', supabase.from('study_companies').select('*').eq('id', id).single())
  if (src.error) return src
  const c = src.data
  const { slug, error: slugErr } = await freeSlug(`${c.slug || slugify(c.name)}-copy`)
  if (slugErr) return { data: null, error: slugErr }
  const row = { ...c }
  for (const k of ['id', 'created_at', 'updated_at', 'published_at', 'reviewed_at', 'version']) delete row[k]
  Object.assign(row, { slug, name: `${c.name} (copy)`, status: 'draft', ticker: null, featured: false })
  const ins = await wrap('Creating copy', supabase.from('study_companies').insert(row).select('id').single())
  if (ins.error) return ins
  const newId = ins.data.id

  const fail = (error) => ({ data: { id: newId }, error: `${error} The copy was created but is incomplete — open it to check, or archive it.` })
  const sourceMap = new Map()
  for (const [key, table] of Object.entries(CONTENT_TABLES)) {
    const rows = await wrap(`Reading ${key}`, supabase.from(table).select('*').eq('study_company_id', id).order('sort_order'))
    if (rows.error) return fail(rows.error)
    if (!rows.data.length) continue
    const copies = rows.data.map((r) => {
      const x = { ...r, study_company_id: newId }
      for (const k of ['created_at', 'updated_at']) delete x[k]
      if (key === 'sources') {
        const nid = crypto.randomUUID()
        sourceMap.set(r.id, nid)
        x.id = nid
      } else {
        delete x.id
        if ('source_id' in x) x.source_id = x.source_id ? (sourceMap.get(x.source_id) ?? null) : null
        if (key === 'tam' && Array.isArray(x.inputs)) {
          x.inputs = x.inputs.map((inp) => ({ ...inp, source_id: inp?.source_id ? (sourceMap.get(inp.source_id) ?? null) : null }))
        }
      }
      return x
    })
    const w = await wrap(`Copying ${key}`, supabase.from(table).insert(copies))
    if (w.error) return fail(w.error)
  }
  const ser = await wrap('Reading series', supabase.from('study_company_series').select('series_id, sort_order').eq('study_company_id', id))
  if (ser.error) return fail(ser.error)
  if (ser.data.length) {
    const w = await wrap('Copying series', supabase.from('study_company_series').insert(ser.data.map((s) => ({ ...s, study_company_id: newId }))))
    if (w.error) return fail(w.error)
  }
  return { data: { id: newId }, error: null }
}

// ── Load one study (editor + preview) ───────────────────────────────────

export async function loadStudy(id, { withPeriods = false } = {}) {
  const errors = []
  const company = await wrap('Loading study', supabase.from('study_companies').select('*').eq('id', id).maybeSingle())
  if (company.error) return { data: null, error: company.error }
  if (!company.data) return { data: null, error: 'Study not found. It may have been deleted.' }
  const tables = { ...CONTENT_TABLES, ...(withPeriods ? { ...PERIOD_TABLES, chart_settings: CHART_SETTINGS_TABLE, dials: DIALS_TABLE } : {}) }
  const missing = {}
  const entries = await Promise.all(
    Object.entries(tables).map(async ([key, table]) => {
      const order = key in PERIOD_TABLES && key !== 'ownership_changes' ? 'period_end' : 'sort_order'
      const r = await wrap(`Loading ${key.replace('_', ' ')}`, supabase.from(table).select('*').eq('study_company_id', id).order(order))
      if (r.error && OPTIONAL_PERIOD_TABLES[key] && /A table is missing/.test(r.error)) {
        missing[`${key}_missing`] = OPTIONAL_PERIOD_TABLES[key]
        return [key, []]
      }
      if (r.error) errors.push(r.error)
      return [key, r.data || []]
    }),
  )
  return { data: { company: company.data, ...Object.fromEntries(entries), ...missing }, error: errors.length ? errors.join('\n') : null }
}

/** Attach study_media objects (with public URLs) to a loaded study, for StudyPage. */
export async function resolveStudyMedia(study) {
  const c = study.company
  const ids = new Set([c.hero_image_id, c.card_image_id, c.logo_image_id])
  for (const k of ['founders', 'products', 'timeline']) for (const r of study[k] || []) ids.add(r.image_id)
  ids.delete(null)
  ids.delete(undefined)
  const { data: media, error } = await getMediaByIds([...ids])
  const m = (id) => (id ? media.get(id) || null : null)
  const withImg = (rows) => (rows || []).map((r) => ({ ...r, image: m(r.image_id) }))
  return {
    data: {
      ...study,
      company: { ...c, hero_image: m(c.hero_image_id), card_image: m(c.card_image_id), logo_image: m(c.logo_image_id) },
      founders: withImg(study.founders),
      products: withImg(study.products),
      timeline: withImg(study.timeline),
    },
    error,
  }
}

// ── Child rows ──────────────────────────────────────────────────────────

export function insertRow(table, row) {
  return wrap('Adding row', supabase.from(table).insert(row).select('*').single())
}
export function updateRow(table, id, patch) {
  return wrap('Saving row', supabase.from(table).update(patch).eq('id', id).select('*').single())
}
export function deleteRow(table, id) {
  return wrap('Deleting row', supabase.from(table).delete().eq('id', id))
}
/** Persist sort_order for rows whose position changed. */
export async function saveOrder(table, rows) {
  for (let i = 0; i < rows.length; i++) {
    const want = i + 1
    if (rows[i].sort_order === want) continue
    const r = await wrap('Saving order', supabase.from(table).update({ sort_order: want }).eq('id', rows[i].id))
    if (r.error) return r
  }
  return { data: true, error: null }
}

// ── Series ──────────────────────────────────────────────────────────────

export function listSeries() {
  return wrap('Loading series', supabase.from('study_series').select('id, slug, name, description, is_active, sort_order').order('sort_order'))
}
export function studySeries(id) {
  return wrap('Loading series links', supabase.from('study_company_series').select('series_id, sort_order').eq('study_company_id', id))
}
export function linkSeries(studyId, seriesId) {
  return wrap('Adding to series', supabase.from('study_company_series').insert({ study_company_id: studyId, series_id: seriesId }))
}
export function unlinkSeries(studyId, seriesId) {
  return wrap('Removing from series', supabase.from('study_company_series').delete().eq('study_company_id', studyId).eq('series_id', seriesId))
}

// ── Site content (labels for preview) ───────────────────────────────────

export async function previewSiteContent() {
  const r = await wrap('Loading site labels', supabase.from('site_content').select('key, value').in('key', ['site.labels', 'study.sections', 'site.disclaimer']))
  const map = Object.fromEntries((r.data || []).map((x) => [x.key, x.value]))
  const disc = map['site.disclaimer']
  return {
    data: {
      labels: map['site.labels'] || undefined,
      sectionTitles: map['study.sections'] || undefined,
      disclaimer: typeof disc === 'string' ? disc : disc?.text,
    },
    error: r.error,
  }
}

// ── Media ───────────────────────────────────────────────────────────────

export const mediaUrl = (path) => (path ? (/^https?:\/\//.test(path) ? path : MEDIA_BASE + String(path).replace(/^\/+/, '')) : null)

/** Smallest variant URL, for admin thumbnails. */
export function thumbUrl(media, preferWidth = 480) {
  const vs = (media?.variants || []).slice().sort((a, b) => (a.width || 0) - (b.width || 0))
  const pick = vs.find((v) => (v.width || 0) >= preferWidth && v.format === 'webp') || vs.find((v) => v.format === 'webp') || vs[0]
  return mediaUrl(pick?.path || media?.storage_path)
}

export function listMedia() {
  return wrap('Loading media', supabase.from('study_media').select('*').order('created_at', { ascending: false }).limit(1000))
}

export async function getMediaByIds(ids) {
  const out = new Map()
  if (!ids.length) return { data: out, error: null }
  const r = await wrap('Loading images', supabase.from('study_media').select('*').in('id', ids))
  for (const m of r.data || []) out.set(m.id, withMediaBase(m, MEDIA_BASE))
  return { data: out, error: r.error }
}

export function insertMedia(row) {
  return wrap('Saving image details', supabase.from('study_media').insert(row).select('*').single())
}
export function updateMedia(id, patch) {
  return wrap('Saving image details', supabase.from('study_media').update(patch).eq('id', id).select('*').single())
}

export async function uploadFile(path, blob, contentType) {
  return wrap(
    'Uploading',
    supabase.storage.from(BUCKET).upload(path, blob, { contentType, cacheControl: '31536000', upsert: false }),
  )
}
export function removeFiles(paths) {
  return wrap('Removing files', supabase.storage.from(BUCKET).remove(paths))
}

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi

/**
 * Where each media id is used: Map(id → [{ label, href }]).
 * Covers study images (hero/card/logo, founders, products, timeline),
 * series images and any site_content value or draft_value.
 */
/**
 * The image slots of one study, for "Use in a study" in the Media library:
 * [{ key, label, table, id, column, current }] (current = media id or null).
 */
export async function studyImageSlots(studyId) {
  const [c, f, p, t] = await Promise.all([
    wrap('Loading the study', supabase.from('study_companies').select('id, name, status, hero_image_id, card_image_id, logo_image_id').eq('id', studyId).single()),
    wrap('Loading founders', supabase.from('study_founders').select('id, name, image_id').eq('study_company_id', studyId).order('sort_order', { ascending: true })),
    wrap('Loading products', supabase.from('study_products').select('id, name, image_id').eq('study_company_id', studyId).order('sort_order', { ascending: true })),
    wrap('Loading timeline', supabase.from('study_timeline').select('id, title, image_id').eq('study_company_id', studyId).order('sort_order', { ascending: true })),
  ])
  const error = [c.error, f.error, p.error, t.error].filter(Boolean).join('\n') || null
  if (!c.data) return { data: null, error }
  const s = c.data
  const slots = [
    { key: 'hero', label: 'Hero image (top of the study page)', table: 'study_companies', id: s.id, column: 'hero_image_id', current: s.hero_image_id },
    { key: 'card', label: 'Card image (homepage and directory cards)', table: 'study_companies', id: s.id, column: 'card_image_id', current: s.card_image_id },
    { key: 'logo', label: 'Logo', table: 'study_companies', id: s.id, column: 'logo_image_id', current: s.logo_image_id },
    ...(f.data || []).map((r) => ({ key: `f-${r.id}`, label: `Founder / person: ${r.name}`, table: 'study_founders', id: r.id, column: 'image_id', current: r.image_id })),
    ...(p.data || []).map((r) => ({ key: `p-${r.id}`, label: `Product: ${r.name}`, table: 'study_products', id: r.id, column: 'image_id', current: r.image_id })),
    ...(t.data || []).map((r) => ({ key: `t-${r.id}`, label: `Timeline: ${r.title}`, table: 'study_timeline', id: r.id, column: 'image_id', current: r.image_id })),
  ]
  return { data: { study: s, slots }, error }
}

const SLOT_TABLES = { study_companies: ['hero_image_id', 'card_image_id', 'logo_image_id'], study_founders: ['image_id'], study_products: ['image_id'], study_timeline: ['image_id'] }

/** Put a library image into one slot from studyImageSlots(). */
export function attachMedia(slot, mediaId) {
  if (!SLOT_TABLES[slot?.table]?.includes(slot.column)) return Promise.resolve({ data: null, error: 'Unknown image slot.' })
  return wrap('Attaching the image', supabase.from(slot.table).update({ [slot.column]: mediaId }).eq('id', slot.id).select('id').single())
}

export async function mediaUsage() {
  const usage = new Map()
  const add = (id, label, href) => {
    if (!id) return
    if (!usage.has(id)) usage.set(id, [])
    usage.get(id).push({ label, href })
  }
  const [studies, founders, products, timeline, series, content] = await Promise.all([
    wrap('Checking study images', supabase.from('study_companies').select('id, name, hero_image_id, card_image_id, logo_image_id')),
    wrap('Checking founder images', supabase.from('study_founders').select('study_company_id, name, image_id').not('image_id', 'is', null)),
    wrap('Checking product images', supabase.from('study_products').select('study_company_id, name, image_id').not('image_id', 'is', null)),
    wrap('Checking timeline images', supabase.from('study_timeline').select('study_company_id, title, image_id').not('image_id', 'is', null)),
    wrap('Checking series images', supabase.from('study_series').select('id, name, image_id').not('image_id', 'is', null)),
    wrap('Checking site content', supabase.from('site_content').select('key, value, draft_value')),
  ])
  const names = new Map((studies.data || []).map((s) => [s.id, s.name]))
  for (const s of studies.data || []) {
    const href = `/admin/studies/${s.id}`
    add(s.hero_image_id, `${s.name} · hero`, href)
    add(s.card_image_id, `${s.name} · card`, href)
    add(s.logo_image_id, `${s.name} · logo`, href)
  }
  for (const [rows, tab, what] of [
    [founders.data, 'founders', 'founder'],
    [products.data, 'products', 'product'],
    [timeline.data, 'timeline', 'timeline'],
  ]) {
    for (const r of rows || []) add(r.image_id, `${names.get(r.study_company_id) || 'Study'} · ${what}: ${r.name || r.title}`, `/admin/studies/${r.study_company_id}?tab=${tab}`)
  }
  for (const s of series.data || []) add(s.image_id, `Series · ${s.name}`, null)
  for (const row of content.data || []) {
    const ids = new Set(JSON.stringify([row.value, row.draft_value]).match(UUID_RE) || [])
    for (const id of ids) add(id.toLowerCase(), `Site content · ${row.key}`, null)
  }
  const error = [studies, founders, products, timeline, series, content].map((r) => r.error).filter(Boolean).join('\n') || null
  return { data: usage, error }
}

// ── Period data (Phase 4b) ──────────────────────────────────────────────

/**
 * One-transaction period write (financials, segments, shareholding,
 * ownership, note, developments, reviewed) via the v5 RPC. If any part
 * fails, the database rolls all of it back.
 */
export function savePeriodUpdate(studyId, payload) {
  return wrap('Saving period', supabase.rpc('study_save_period_update', { p_study_company_id: studyId, p: payload }))
}

/** Append one revision row (append-only tables: never UPDATE). */
/**
 * Upsert study_chart_settings rows (one per chart_key) for a study.
 * rows: [{ chart_key, title, dek, is_hidden, sort_order }] → saved rows.
 */
export function saveChartSettings(studyId, rows) {
  const payload = rows.map((r) => ({
    study_company_id: studyId,
    chart_key: r.chart_key,
    title: clean(r.title),
    dek: clean(r.dek),
    is_hidden: Boolean(r.is_hidden),
    sort_order: Number(r.sort_order) || 0,
  }))
  return wrap('Saving chart settings', supabase.from(CHART_SETTINGS_TABLE).upsert(payload, { onConflict: 'study_company_id,chart_key' }).select('*'))
}

/**
 * Replace a study's dials with `rows` (in order). Upserts by code (a code is
 * unique within a study), then deletes rows whose code is no longer listed.
 * rows: [{ code, label, value_text, sub_text, ring_value, ring_kind,
 *          color_slot, chart_key, note, source_id }] → saved rows, in order.
 */
export async function saveDials(studyId, rows) {
  const num = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v))
  const payload = rows.map((r, i) => ({
    study_company_id: studyId,
    sort_order: i + 1,
    code: String(r.code || '').trim().toUpperCase(),
    label: String(r.label || '').trim(),
    value_text: String(r.value_text || '').trim(),
    sub_text: clean(r.sub_text),
    ring_kind: r.ring_kind || 'share',
    ring_value: r.ring_kind === 'share' ? num(r.ring_value) : null,
    color_slot: Number(r.color_slot) || 1,
    chart_key: r.chart_key || null,
    note: clean(r.note),
    source_id: r.source_id || null,
  }))
  if (payload.length) {
    const up = await wrap('Saving dials', supabase.from(DIALS_TABLE).upsert(payload, { onConflict: 'study_company_id,code' }))
    if (up.error) return up
  }
  let del = supabase.from(DIALS_TABLE).delete().eq('study_company_id', studyId)
  if (payload.length) del = del.not('code', 'in', `(${payload.map((p) => p.code).join(',')})`)
  const d = await wrap('Removing old dials', del)
  if (d.error) return d
  return wrap('Loading dials', supabase.from(DIALS_TABLE).select('*').eq('study_company_id', studyId).order('sort_order'))
}

/** Mark (or unmark) key-metric rows as headline figures (is_headline is editable in place). */
export function setKpiHeadline(ids, on) {
  return wrap('Saving headline flag', supabase.from('study_kpi_periods').update({ is_headline: Boolean(on) }).in('id', ids).select('*'))
}

export function insertRevision(table, row) {
  return wrap('Saving correction', supabase.from(table).insert(row).select('*').single())
}

export function loadPeriodTable(table, studyId) {
  return wrap('Reloading', supabase.from(table).select('*').eq('study_company_id', studyId).order('period_end'))
}

// ── Publishing (Phase 5) ────────────────────────────────────────────────

/**
 * Publish / unpublish / archive / rebuild through the Netlify function
 * (it holds the service key and the build hook). → { data, error }
 * data: { study, queued, reason, built_at, page_url, warnings }
 */
export async function publishAction(action, studyId = null) {
  let token
  try {
    token = (await supabase.auth.getSession()).data.session?.access_token
  } catch {
    token = null
  }
  if (!token) return { data: null, error: 'You are not signed in to Supabase. Sign in again, then retry.' }
  try {
    const res = await fetch('/.netlify/functions/admin-publish-study', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, study_company_id: studyId }),
    })
    const text = await res.text()
    let json = null
    try {
      json = JSON.parse(text)
    } catch {
      json = null
    }
    if (!json) {
      return {
        data: null,
        error:
          res.status === 404
            ? "The publish function isn't available here (it runs on Netlify; locally use `netlify dev`). Nothing was changed."
            : `The publish function answered with HTTP ${res.status}. Nothing was changed.`,
      }
    }
    if (!json.ok) return { data: null, error: json.error || 'Publishing failed.' }
    return { data: json, error: null }
  } catch (e) {
    return { data: null, error: errorText(e, 'Publishing') }
  }
}

/**
 * The rebuild queue (site_content 'system.rebuild_pending', see
 * netlify/lib/site-rebuild.cjs) → { data: { count, since, last_change_at, changes } | null }.
 */
export async function pendingRebuildInfo() {
  const r = await wrap('Loading queued changes', supabase.from('site_content').select('value').eq('key', 'system.rebuild_pending').maybeSingle())
  const v = r.data?.value
  return { data: v?.count ? v : null, error: r.error }
}

/** The automatic build time of a queue (mirrors autoBuildAt in site-rebuild.cjs). */
export function autoBuildAt(p) {
  if (!p?.last_change_at) return null
  if (p.auto_at) return new Date(p.auto_at)
  const quiet = Date.parse(p.last_change_at) + 5 * 60 * 1000
  const cap = Date.parse(p.since || p.last_change_at) + 30 * 60 * 1000
  return new Date(Math.min(quiet, cap))
}

/** "goes live in the next site build (about 14:35, or click Rebuild now on the Studies page)" */
export function liveWhenText(p, what = 'It goes live') {
  const at = autoBuildAt(p)
  // The scheduled check runs every 5 minutes, so up to 5 minutes later; the build takes ~2.
  const t = at ? new Date(at.getTime() + 7 * 60 * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : null
  return `${what} with the next site build${t ? `, by about ${t}` : ''}. Keep publishing: all queued changes go out in one build, 5 minutes after your last publish, or use “Rebuild now” on the Studies page.`
}

/** Last build-hook time from site_content 'system.last_build_hook' (or null). */
export async function lastBuildInfo() {
  const r = await wrap('Loading last build time', supabase.from('site_content').select('value, updated_at').eq('key', 'system.last_build_hook').maybeSingle())
  return { data: r.data?.value || null, error: r.error }
}

// ── Homepage content (site_content home.* / site.*) ─────────────────────

/** Keys the Homepage tab edits. Each row: value (live), draft_value (unpublished edits). */
export const HOME_KEYS = ['site.brand', 'site.nav', 'home.hero', 'home.popular', 'home.nav_cards', 'home.library', 'home.value_props', 'home.sections', 'site.footer', 'site.disclaimer']

/**
 * → { data: { rows: { key: { value, status, draft_value, updated_at } }, labels }, error }
 * A key with no row is simply absent from rows.
 */
export async function loadHomeContent() {
  const r = await wrap(
    'Loading homepage content',
    supabase.from('site_content').select('key, value, status, draft_value, updated_at').in('key', [...HOME_KEYS, 'site.labels']),
  )
  if (r.error) return { data: null, error: r.error }
  const rows = {}
  let labels
  for (const row of r.data || []) {
    if (row.key === 'site.labels') labels = row.status === 'published' ? row.value : undefined
    else rows[row.key] = row
  }
  return { data: { rows, labels }, error: null }
}

/**
 * Save unpublished edits. drafts = { key: value | null }: a value is stored
 * in draft_value (the live value is not touched); null clears draft_value.
 * A key with no row yet is created with status 'draft', so the public site
 * (which reads published rows only) does not see it until it is published.
 */
export async function saveHomeDraft(drafts, rows) {
  const errors = []
  for (const [key, draft] of Object.entries(drafts)) {
    const r = rows?.[key]
      ? await wrap(`Saving draft of ${key}`, supabase.from('site_content').update({ draft_value: draft }).eq('key', key))
      : draft === null
        ? { error: null }
        : await wrap(`Saving draft of ${key}`, supabase.from('site_content').insert({ key, value: draft, status: 'draft', draft_value: draft }))
    if (r.error) errors.push(r.error)
  }
  return { data: errors.length ? null : true, error: errors.length ? errors.join('\n') : null }
}

/**
 * Publish: for each key, value = the given value, status = 'published',
 * draft_value = null. Keys are written one by one; on an error the keys
 * before it are already live and the rest keep their drafts.
 */
export async function publishHomeContent(values) {
  const done = []
  for (const [key, value] of Object.entries(values)) {
    const r = await wrap(
      `Publishing ${key}`,
      supabase.from('site_content').upsert({ key, value, status: 'published', draft_value: null }, { onConflict: 'key' }),
    )
    if (r.error) {
      const note = done.length ? `\n${done.join(', ')} ${done.length === 1 ? 'was' : 'were'} already published; the rest still have their drafts.` : ''
      return { data: { published: done }, error: r.error + note }
    }
    done.push(key)
  }
  return { data: { published: done }, error: null }
}

/** Throw away drafts: clears draft_value; a key that was never published (status 'draft') is removed. */
export async function discardHomeDraft(keys, rows) {
  const errors = []
  for (const key of keys) {
    const row = rows?.[key]
    if (!row) continue
    const r =
      row.status === 'draft'
        ? await wrap(`Discarding ${key}`, supabase.from('site_content').delete().eq('key', key))
        : await wrap(`Discarding ${key}`, supabase.from('site_content').update({ draft_value: null }).eq('key', key))
    if (r.error) errors.push(r.error)
  }
  return { data: errors.length ? null : true, error: errors.length ? errors.join('\n') : null }
}

/**
 * Everything the homepage preview needs besides site_content: published
 * studies (full, with periods, dials and media), active series that have a
 * published study, and the latest home_whats_new rows.
 */
export async function loadHomePreviewData() {
  const errors = []
  const list = await listStudies()
  if (list.error) return { data: null, error: list.error }
  const published = (list.data || []).filter((s) => s.status === 'published')
  const studies = (
    await Promise.all(
      published.map(async (s) => {
        const st = await loadStudy(s.id, { withPeriods: true })
        if (st.error) errors.push(st.error)
        if (!st.data) return null
        const m = await resolveStudyMedia(st.data)
        if (m.error) errors.push(m.error)
        return m.data
      }),
    )
  ).filter(Boolean)
  const ids = new Set(published.map((s) => s.id))
  const [ser, links, wn, mk, gb] = await Promise.all([
    wrap('Loading series', supabase.from('study_series').select('*').eq('is_active', true).order('sort_order')),
    wrap('Loading series links', supabase.from('study_company_series').select('series_id, study_company_id')),
    wrap("Loading what's new", supabase.from('home_whats_new').select('*').order('date', { ascending: false, nullsFirst: false }).limit(8)),
    // Market Overview preview: the same latest row the prerender reads.
    // Optional: an error just hides the section in the preview.
    wrap(
      'Loading market overview',
      supabase
        .from('market_internals')
        .select('date,nifty_close,nifty_change_1d,advances,declines,new_52w_highs,new_52w_lows,above_ma30w_pct')
        .order('date', { ascending: false })
        .limit(1),
    ),
    // US / UK panels: the newest global_breadth row per market. Optional
    // like the market read: an error just hides those panels.
    wrap('Loading global breadth', supabase.from('global_breadth').select('*').order('trade_date', { ascending: false }).limit(Number(BREADTH_QUERY.limit))),
  ])
  for (const r of [ser, links]) if (r.error) errors.push(r.error)
  // home_whats_new is optional: a missing view shows as an empty list.
  if (wn.error && !/A table is missing/.test(wn.error)) errors.push(wn.error)
  const counts = new Map()
  for (const l of links.data || []) if (ids.has(l.study_company_id)) counts.set(l.series_id, (counts.get(l.series_id) || 0) + 1)
  const seriesRows = ser.data || []
  const { data: media } = await getMediaByIds(seriesRows.map((s) => s.image_id).filter(Boolean))
  const series = seriesRows
    .map((s) => ({ ...s, image: (s.image_id && media.get(s.image_id)) || null, study_count: counts.get(s.id) || 0 }))
    .filter((s) => s.study_count > 0)
  return { data: { studies, series, whatsNew: wn.data || [], market: mk.data?.[0] || null, breadth: latestBreadth(gb.data) }, error: errors.length ? errors.join('\n') : null }
}

// ── Translations (scripts/sql/studies_v10_i18n.sql) ────────────────────

const I18N_SQL = 'Has studies_v10_i18n.sql been run?'
const i18nWrap = async (action, promise) => {
  const r = await wrap(action, promise)
  if (r.error && /A table is missing/.test(r.error)) r.error = `${action}: the translation tables are missing. ${I18N_SQL}`
  return r
}

/** Enabled languages from 'i18n.languages' (published value), or []. */
export async function loadI18nLanguages() {
  const r = await wrap('Loading languages', supabase.from('site_content').select('value').eq('key', 'i18n.languages').maybeSingle())
  const list = Array.isArray(r.data?.value) ? r.data.value : []
  return { data: list.filter((l) => l && l.enabled && l.code), all: list, error: r.error }
}

/** Banned local words for a language ('i18n.<lang>.banned_words', published value). */
export async function loadBannedWords(lang) {
  const r = await wrap('Loading banned words', supabase.from('site_content').select('value').eq('key', `i18n.${lang}.banned_words`).maybeSingle())
  return { data: Array.isArray(r.data?.value) ? r.data.value.filter((w) => typeof w === 'string' && w.trim()) : [], error: r.error }
}

export function saveBannedWords(lang, words) {
  const value = [...new Set((words || []).map((w) => String(w).trim()).filter(Boolean))]
  return wrap('Saving banned words', supabase.from('site_content').upsert({ key: `i18n.${lang}.banned_words`, value, status: 'published', draft_value: null }, { onConflict: 'key' }).select('value').single())
}

export function loadTranslations(studyId, lang) {
  return i18nWrap('Loading translations', supabase.from('study_translations').select('*').eq('study_company_id', studyId).eq('lang', lang))
}

const userId = async () => {
  try {
    return (await supabase.auth.getUser()).data.user?.id || null
  } catch {
    return null
  }
}

/**
 * Save one translation (upsert on the row key).
 * row: { study_company_id, lang, ref_table, ref_id, field, text_value,
 *        source_hash, source_text, status, translated_by, ai_model?,
 *        reviewed_at?, published_at? } → { data: saved row, error }
 */
export async function upsertTranslation(row) {
  const by = await userId()
  return i18nWrap(
    'Saving translation',
    supabase
      .from('study_translations')
      .upsert({ ...row, updated_by: by }, { onConflict: 'study_company_id,lang,ref_table,ref_id,field' })
      .select('*')
      .single(),
  )
}

export function updateTranslation(id, patch) {
  return i18nWrap('Saving translation', supabase.from('study_translations').update(patch).eq('id', id).select('*').single())
}

/** Mark rows reviewed by id (each must be a fresh draft — the caller checks). */
export async function reviewTranslations(ids) {
  if (!ids.length) return { data: [], error: null }
  const by = await userId()
  return i18nWrap('Marking translations reviewed', supabase.from('study_translations').update({ status: 'reviewed', reviewed_at: new Date().toISOString(), updated_by: by }).in('id', ids).select('*'))
}

/** Publish rows by id (each must be reviewed and fresh — the caller checks). */
export function publishTranslations(ids) {
  if (!ids.length) return Promise.resolve({ data: [], error: null })
  return i18nWrap('Publishing translations', supabase.from('study_translations').update({ status: 'published', published_at: new Date().toISOString() }).in('id', ids).select('*'))
}

/**
 * Start the AI draft job (admin-translate-study-background). The function
 * answers 202 at once; progress is polled with loadTranslateJob().
 */
export async function startTranslateJob(studyId, lang, scope) {
  let token
  try {
    token = (await supabase.auth.getSession()).data.session?.access_token
  } catch {
    token = null
  }
  if (!token) return { data: null, error: 'You are not signed in to Supabase. Sign in again, then retry.' }
  try {
    const res = await fetch('/.netlify/functions/admin-translate-study-background', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ study_company_id: studyId, lang, scope }),
    })
    if (res.status === 202 || res.ok) return { data: true, error: null }
    return {
      data: null,
      error:
        res.status === 404
          ? "The translate function isn't available here (it runs on Netlify; locally use `netlify dev`). Nothing was changed."
          : `The translate function answered with HTTP ${res.status}. Nothing was changed.`,
    }
  } catch (e) {
    return { data: null, error: errorText(e, 'Starting the AI draft') }
  }
}

export const translateJobKey = (studyId) => `i18n.jobs.${String(studyId).replace(/-/g, '').toLowerCase()}`

/** The job record { state, done, total, errors[], … } or null. */
export async function loadTranslateJob(studyId) {
  const r = await wrap('Loading AI draft progress', supabase.from('site_content').select('value, updated_at').eq('key', translateJobKey(studyId)).maybeSingle())
  return { data: r.data ? { ...r.data.value, updated_at: r.data.updated_at } : null, error: r.error }
}

// ── Glossary ──

export function listGlossary(lang) {
  return i18nWrap('Loading glossary', supabase.from('study_glossary').select('*').eq('lang', lang).order('term_en'))
}

export function saveGlossaryTerm(row) {
  const clean_ = {
    lang: row.lang,
    term_en: String(row.term_en || '').trim(),
    keep_english: Boolean(row.keep_english),
    term_local: row.keep_english ? null : String(row.term_local || '').trim() || null,
    note: String(row.note || '').trim() || null,
  }
  return row.id
    ? i18nWrap('Saving term', supabase.from('study_glossary').update(clean_).eq('id', row.id).select('*').single())
    : i18nWrap('Adding term', supabase.from('study_glossary').insert(clean_).select('*').single())
}

export function deleteGlossaryTerm(id) {
  return i18nWrap('Deleting term', supabase.from('study_glossary').delete().eq('id', id))
}

// ── Site text per language (site_content 'i18n.<lang>.site.labels') ─────

/** { value: { key: text }, sections: study.sections value } for a language. */
export async function loadSiteLabels(lang) {
  const r = await wrap('Loading site text', supabase.from('site_content').select('key, value').in('key', [`i18n.${lang}.site.labels`, 'study.sections']))
  const map = Object.fromEntries((r.data || []).map((x) => [x.key, x.value]))
  return { data: { value: map[`i18n.${lang}.site.labels`] || {}, sections: map['study.sections'] || {} }, error: r.error }
}

/** Save (published: used at the next build). Empty values are dropped, so the English default shows. */
export function saveSiteLabels(lang, value) {
  const clean_ = Object.fromEntries(Object.entries(value || {}).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v))
  return wrap('Saving site text', supabase.from('site_content').upsert({ key: `i18n.${lang}.site.labels`, value: clean_, status: 'published', draft_value: null }, { onConflict: 'key' }).select('value').single())
}

// ── Reader glossary (site_content 'study.glossary') ─────────────────────

/** The stored { terms: [...] } value, or {} when nothing is saved yet. */
export async function loadReaderGlossary() {
  const r = await wrap('Loading glossary', supabase.from('site_content').select('value').eq('key', 'study.glossary').maybeSingle())
  return { data: r.data?.value || {}, error: r.error }
}

/** Save (published: used at the next build). */
export function saveReaderGlossary(value) {
  return wrap('Saving glossary', supabase.from('site_content').upsert({ key: 'study.glossary', value, status: 'published', draft_value: null }, { onConflict: 'key' }).select('value').single())
}
