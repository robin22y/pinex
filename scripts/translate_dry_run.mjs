#!/usr/bin/env node
/**
 * Dry run of the AI draft translation — the same core as the Netlify
 * function admin-translate-study-background (translateBatch, batches,
 * pickUnits, the prompt), run locally. WRITES NOTHING: it reads one
 * published study with the anon key and prints the study_translations
 * rows the function would upsert, each with the checker's result.
 *
 *   node scripts/translate_dry_run.mjs --slug entero-healthcare --chapters 2 --model <model> [--lang ml] [--provider claude|gemini]
 *
 * Keys come from .env / .env.local (CLAUDE_API_KEY, GEMINI_API_KEY); the
 * model from --model or TRANSLATE_MODEL (as on Netlify).
 */
import { readFileSync, existsSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { classify, englishUnits, storyIndex, unitKey, validateTranslation } from '../src/components/study/i18n.js'
import { batches, pickUnits, translateBatch } from '../netlify/functions/admin-translate-study-background.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
for (const f of ['.env', '.env.local']) {
  const p = resolve(ROOT, f)
  if (!existsSync(p)) continue
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line)
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
}
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : def
}
const slug = arg('slug', 'entero-healthcare')
const lang = arg('lang', 'ml')
const chapters = Number(arg('chapters', 2))
const model = arg('model', process.env.TRANSLATE_MODEL || '')
const provider = arg('provider', process.env.CLAUDE_API_KEY ? 'claude' : 'gemini')
const out = arg('out', '')
if (!model) {
  console.error('Give --model (or set TRANSLATE_MODEL).')
  process.exit(1)
}

const URL_ = String(process.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')
const ANON = process.env.VITE_SUPABASE_ANON_KEY || ''
const get = async (path) => {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } })
  if (!r.ok) throw new Error(`${path.split('?')[0]}: HTTP ${r.status} ${(await r.text()).slice(0, 160)}`)
  return r.json()
}
const rpc = async (fn, body) => {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return r.ok ? r.json() : null
}

const company = (await get(`study_companies?slug=eq.${slug}&status=eq.published&select=*`))[0]
if (!company) throw new Error(`No published study "${slug}".`)
const study = { company }
const states = await classify(englishUnits(study), [], lang)
// Scope 'missing', limited to the first N story chapters.
const { picked } = pickUnits(states, 'missing')
const chosen = picked.filter((s) => storyIndex(s.unit.field) !== null).slice(0, chapters)
const banned = (await rpc('site_content_published', { p_keys: [`i18n.${lang}.banned_words`] }))?.[0]?.value || []
// study_glossary is admin-only; the dry run uses the seeded keep-English list
// the function would read (only the terms matter for the prompt).
const glossary = (arg('glossary', '') || 'revenue,profit,EBITDA,margin,cash flow,working capital,receivables,inventory,debt,order book,promoter,subsidiary,crore,lakh')
  .split(',')
  .map((t) => ({ term_en: t.trim(), keep_english: true }))

console.log(`Dry run — ${company.name} (${slug}), ${lang}, ${provider} ${model}, ${chosen.length} chapter(s). Nothing is written.\n`)
const rows = []
for (const group of batches(chosen)) {
  const t0 = Date.now()
  const res = await translateBatch({ provider, model }, lang, glossary, group.map((s) => ({ key: unitKey(s.unit), text: s.unit.text })), { companyName: company.name })
  for (const s of group) {
    const text = String(res[unitKey(s.unit)] || '').trim()
    const check = validateTranslation(s.unit.text, text, { banned, glossary, lang, companyName: company.name })
    rows.push({
      study_company_id: company.id,
      lang,
      ref_table: s.unit.ref_table,
      ref_id: s.unit.ref_id,
      field: s.unit.field,
      text_value: text,
      source_hash: s.unit.hash,
      source_text: s.unit.text,
      status: 'ai_draft',
      translated_by: 'ai',
      ai_model: model,
      _check: check,
      _seconds: Math.round((Date.now() - t0) / 100) / 10,
    })
  }
}
for (const r of rows) {
  console.log('─'.repeat(72))
  console.log(`${r.ref_table} | ${r.field} | status ${r.status} | by ${r.translated_by} | ${r.ai_model} | ${r._seconds}s`)
  console.log(`source_hash ${r.source_hash}`)
  console.log(`checker: ${r._check.errors.length} error(s)${r._check.errors.length ? ` — ${r._check.errors.join(' | ')}` : ''}; ${r._check.warnings.length} warning(s)${r._check.warnings.length ? ` — ${r._check.warnings.join(' | ')}` : ''}`)
  console.log(`\nEN:\n${r.source_text}\n\n${lang.toUpperCase()}:\n${r.text_value}\n`)
}
if (out) {
  writeFileSync(out, JSON.stringify(rows, null, 2))
  console.log(`Rows written to ${out}`)
}
