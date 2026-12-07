#!/usr/bin/env node
/**
 * Unit tests for src/components/study/i18n.js.
 *
 *   node scripts/test_i18n.mjs            (reads live published stories with the anon key)
 *   node scripts/test_i18n.mjs --offline  (fixtures only)
 *
 * 1. splitStory / joinStory round trip on every published study's story_md
 *    (and the page's chapters are unchanged by the round trip).
 * 2. textHash equals SELECT public.study_text_hash(…) for 3 strings
 *    (via the anon RPC; if it can't be reached, prints the SQL to run).
 * 3. validateTranslation: missing number → error; moved {{data}} line →
 *    error; വിൽപ്പന passes; വാങ്ങുക fails.
 * Exit code 1 on any failure.
 */
import { readFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { splitStory, joinStory, textHash, validateTranslation, englishUnits, classify, applyTranslations, wordDiff } from '../src/components/study/i18n.js'
import { storyChapters } from '../src/components/study/charts/story.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OFFLINE = process.argv.includes('--offline')
let failures = 0
const ok = (cond, label, detail = '') => {
  console.log(`${cond ? '  ✓' : '  ✗'} ${label}${!cond && detail ? `\n      ${detail}` : ''}`)
  if (!cond) failures++
}

function env() {
  const out = { ...process.env }
  for (const f of ['.env', '.env.local']) {
    const p = resolve(ROOT, f)
    if (!existsSync(p)) continue
    for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line)
      if (m && !(m[1] in out)) out[m[1]] = m[2].replace(/^["']|["']$/g, '')
    }
  }
  return out
}
const E = env()
const URL_ = String(E.VITE_SUPABASE_URL || E.SUPABASE_URL || '').replace(/\/$/, '')
const ANON = E.VITE_SUPABASE_ANON_KEY || E.SUPABASE_ANON_KEY || ''
const rest = async (path, init = {}) => {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, 'Content-Type': 'application/json', ...(init.headers || {}) } })
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status} ${(await r.text()).slice(0, 160)}`)
  return r.json()
}

// ── 1. splitStory / joinStory ──────────────────────────────────────────
console.log('\n1. splitStory / joinStory round trip')
const sample = 'Intro line.\n\n### One\nText **1** with 6,591.\n{{data: REV}}\n\n### Two\n- a\n- b\n'
const s1 = splitStory(sample)
ok(s1.length === 3 && s1[0].n === 0 && s1[1].text.startsWith('### One') && s1[2].n === 2, 'sample: lead + 2 chapters, each chapter starts with its heading')
ok(splitStory('### Only\nx').map((c) => c.n).join(',') === '1', 'empty chunk 0 is skipped; chapters keep their numbers')

let stories = []
if (!OFFLINE && URL_ && ANON) {
  try {
    stories = await rest('study_companies?status=eq.published&select=slug,story_md&order=slug')
  } catch (e) {
    console.log(`  ! could not read live stories (${e.message}); fixtures only`)
  }
}
const fx = await import('../src/components/study/__fixtures__/sample-study.js')
stories.push({ slug: 'fixture:inr', story_md: fx.sampleStudyInr.company.story_md })
for (const s of stories) {
  const a = splitStory(s.story_md)
  const joined = joinStory(a)
  const b = splitStory(joined)
  const same = JSON.stringify(a) === JSON.stringify(b)
  const chA = storyChapters(s.story_md)
  const chB = storyChapters(joined)
  const pageSame = JSON.stringify(chA.chapters.map((c) => [c.title, c.body, c.links])) === JSON.stringify(chB.chapters.map((c) => [c.title, c.body, c.links]))
  ok(same && pageSame, `${s.slug}: ${a.length} chunk(s), ${chA.chapters.length} page chapter(s); split(join(split)) = split, page chapters unchanged`, !same ? 'chunks differ' : 'page chapters differ')
}

// ── 2. textHash vs study_text_hash() ───────────────────────────────────
console.log('\n2. textHash vs public.study_text_hash()')
const HASH_CASES = ['abc', 'വരുമാനം ₹6,591 crore', 'EBITDA margin 5.3% — Q2 FY27 ₹']
const local = await Promise.all(HASH_CASES.map((s) => textHash(s)))
ok(local[0] === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', "textHash('abc') is the SQL file's documented value")
let sqlChecked = false
if (!OFFLINE && URL_ && ANON) {
  try {
    const remote = await Promise.all(HASH_CASES.map((p) => rest('rpc/study_text_hash', { method: 'POST', body: JSON.stringify({ p }) })))
    HASH_CASES.forEach((s, i) => ok(remote[i] === local[i], `${JSON.stringify(s)} → ${local[i].slice(0, 16)}… = SQL ${String(remote[i]).slice(0, 16)}…`))
    sqlChecked = true
  } catch (e) {
    console.log(`  ! could not call study_text_hash over the API (${e.message.slice(0, 120)})`)
  }
}
if (!sqlChecked) {
  console.log('  Run in the Supabase SQL editor and compare:')
  HASH_CASES.forEach((s, i) => console.log(`    SELECT public.study_text_hash('${s.replace(/'/g, "''")}') = '${local[i]}';`))
}

// ── 3. validateTranslation ─────────────────────────────────────────────
console.log('\n3. validateTranslation')
const banned = ['വാങ്ങുക', 'വാങ്ങൂ', 'വിൽക്കുക', 'വിൽക്കൂ', 'നിക്ഷേപിക്കുക', 'ടാർഗറ്റ് വില', 'ലക്ഷ്യവില']
const glossary = [{ term_en: 'revenue', keep_english: true }, { term_en: 'EBITDA margin', keep_english: true }]
const en = '### Growth\nRevenue rose to ₹6,591 crore in FY26 and EBITDA margin was 5.3%.\n{{data: REV}}\n{{data: cash, balance}}'
const good = '### വളർച്ച\nFY26-ൽ revenue ₹6591 crore ആയി ഉയർന്നു, EBITDA margin 5.3% ആയിരുന്നു. വിൽപ്പന കൂടി.\n{{data: REV}}\n{{data: cash, balance}}'
const v0 = validateTranslation(en, good, { banned, glossary })
ok(v0.errors.length === 0, 'a correct translation has no errors (6,591 matches 6591; വിൽപ്പന passes)', v0.errors.join(' | '))
const v1 = validateTranslation(en, good.replace('5.3%', ''), { banned, glossary })
ok(v1.errors.some((e) => /Number.*5\.3%/.test(e)), 'a missing number is an error', v1.errors.join(' | '))
const moved = '### വളർച്ച\n{{data: cash, balance}}\nFY26-ൽ revenue ₹6591 crore ആയി ഉയർന്നു, EBITDA margin 5.3% ആയിരുന്നു.\n{{data: REV}}'
const v2 = validateTranslation(en, moved, { banned, glossary })
ok(v2.errors.some((e) => /data/.test(e)), 'a moved {{data}} line is an error', v2.errors.join(' | '))
const v3 = validateTranslation(en, `${good} ഇപ്പോൾ വാങ്ങുക.`, { banned, glossary })
ok(v3.errors.some((e) => /വാങ്ങുക/.test(e)), 'വാങ്ങുക is an error', v3.errors.join(' | '))
const v4 = validateTranslation(en, good.replace('revenue', 'വരുമാനം'), { banned, glossary })
ok(v4.warnings.some((w) => /revenue/.test(w)), 'a translated keep-English term is a warning', v4.warnings.join(' | '))
const v5 = validateTranslation(en, en, { banned, glossary })
ok(v5.warnings.some((w) => /untranslated/.test(w)), 'English pasted as the translation warns "looks untranslated"', v5.warnings.join(' | '))
const v6 = validateTranslation(en, good.replace('### വളർച്ച\n', ''), { banned, glossary })
ok(v6.errors.some((e) => /heading/.test(e)), 'a dropped ### heading is an error')
const enS = en.replace('### Growth\n', '### Growth\n>> Revenue grew in FY26.\n')
const goodS = good.replace('### വളർച്ച\n', '### വളർച്ച\n>> FY26-ൽ revenue വളർന്നു.\n')
const v7 = validateTranslation(enS, goodS, { banned, glossary })
ok(v7.errors.length === 0, 'a kept ">> " summary line passes', v7.errors.join(' | '))
const v8 = validateTranslation(enS, goodS.replace('>> ', ''), { banned, glossary })
ok(v8.errors.some((e) => /">> " summary/.test(e)), 'a dropped ">> " marker is an error', v8.errors.join(' | '))

// ">>" chapter summaries in the story parser
const sc = storyChapters('### One\n>> The short version.\n\nBody text. More.\n\n### Two\n\nFirst sentence here. Second one.')
ok(sc.chapters[0].summary === 'The short version.' && sc.chapters[0].summarySource === 'line' && !sc.chapters[0].body.includes('>>'), '">> " line is the summary and leaves the body')
ok(sc.chapters[1].summary === 'First sentence here.' && sc.chapters[1].summarySource === 'fallback', 'no ">> " line: first sentence is the summary')
const long = storyChapters(`### L\n\n${'word '.repeat(60)}end.`).chapters[0].summary
ok(long.length <= 140 && long.endsWith('…'), `fallback summary cut at 140 characters (${long.length})`)

// ── 4. units, classify, merge ──────────────────────────────────────────
console.log('\n4. englishUnits / classify / applyTranslations')
const study = fx.sampleStudyInr
const units = englishUnits(study)
ok(units.length > 10 && units.every((u) => /^[a-z0-9_]+(:[0-9]+)?$/.test(u.field)), `${units.length} units; every field passes the column CHECK`)
const story1 = units.find((u) => u.field === 'story_md:1')
const rows = [
  { lang: 'ml', ref_table: story1.ref_table, ref_id: story1.ref_id, field: story1.field, text_value: '### ML', source_hash: await textHash(story1.text), status: 'published' },
  { lang: 'ml', ref_table: 'study_companies', ref_id: study.company.id, field: 'headline', text_value: 'ML headline', source_hash: await textHash('old English'), status: 'published' },
]
const st = await classify(units, rows, 'ml')
ok(st.find((s) => s.unit.field === 'story_md:1').state === 'published' && st.find((s) => s.unit.field === 'headline').state === 'stale', 'published row → published; changed English → stale')
const merged = await applyTranslations(study, rows, { lang: 'ml' })
ok(merged.study.company.story_md.includes('### ML') && merged.study.company.headline === study.company.headline, 'merge uses the fresh row and keeps English for the stale one')
ok(merged.missingRequired.length > 0, `missing required units reported (${merged.missingRequired.length})`)
ok(wordDiff('a b c', 'a x c').map((d) => d.op).join(',') === 'same,del,add,same', 'word diff')

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll i18n checks passed.')
process.exit(failures ? 1 : 0)
