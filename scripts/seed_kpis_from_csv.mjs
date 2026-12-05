#!/usr/bin/env node
// scripts/seed_kpis_from_csv.mjs
//
// Turns a key-metrics CSV into INSERT SQL for public.study_kpi_periods
// (scripts/sql/studies_v7_kpis.sql). It does NOT touch the database: it
// writes a .sql file for you to run in the Supabase SQL editor.
//
// CSV columns (header row required, any order):
//   period_end, period_type, fiscal_label, metric_key, label, value, unit, source_title
//
//   period_end    YYYY-MM-DD
//   period_type   Q | H | FY
//   metric_key    lower-case letters, digits, _ (e.g. gnpa)
//   value         a number; blank = row skipped
//   source_title  must equal (trimmed, case-insensitive) the title of one of
//                 the study's study_sources rows; blank = no source
//
// The generated SQL, in one transaction:
//   - finds the study by slug (error if missing)
//   - resolves every source_title against THAT study's sources and stops,
//     naming the titles, if any does not match
//   - per (period_end, period_type, metric_key): inserts revision 1 when new,
//     revision max+1 when the latest revision has a different value or unit,
//     and skips the row when the latest revision is identical, so running it
//     twice changes nothing
//   - sort_order = order of first appearance of each metric_key in the CSV
//
// Usage:
//   node scripts/seed_kpis_from_csv.mjs <file.csv> <study-slug> [--out <file.sql>]
//   default out: scripts/sql/study_kpis_<slug>.sql

import { readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const COLUMNS = ['period_end', 'period_type', 'fiscal_label', 'metric_key', 'label', 'value', 'unit', 'source_title']

function die(msg) {
  console.error(`seed_kpis_from_csv: ${msg}`)
  process.exit(1)
}

// ── args ────────────────────────────────────────────────────────────────
const args = process.argv.slice(2)
const outIdx = args.indexOf('--out')
let out = null
if (outIdx >= 0) {
  out = args[outIdx + 1]
  if (!out) die('--out needs a file name')
  args.splice(outIdx, 2)
}
const [csvPath, slug] = args
if (!csvPath || !slug) die('usage: node scripts/seed_kpis_from_csv.mjs <file.csv> <study-slug> [--out <file.sql>]')
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) die(`"${slug}" is not a valid study slug`)
out = resolve(out || resolve(ROOT, 'scripts/sql', `study_kpis_${slug}.sql`))

// ── CSV (RFC 4180: quoted fields, "" escapes, CRLF) ─────────────────────
function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  const s = text.replace(/^﻿/, '')
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        field += '"'
        i++
      } else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"' && field === '') quoted = true
    else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else field += ch
  }
  if (quoted) throw new Error('unterminated quoted field')
  if (field !== '' || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

let table
try {
  table = parseCsv(readFileSync(csvPath, 'utf8'))
} catch (e) {
  die(`cannot read ${csvPath}: ${e.message}`)
}
if (table.length < 2) die('the CSV has no data rows')

const header = table[0].map((h) => h.trim().toLowerCase())
const missingCols = COLUMNS.filter((c) => !header.includes(c))
if (missingCols.length) die(`missing column(s): ${missingCols.join(', ')}`)
const col = Object.fromEntries(COLUMNS.map((c) => [c, header.indexOf(c)]))

// ── validate ────────────────────────────────────────────────────────────
const errors = []
const rows = []
const seenKey = new Map()
const metricOrder = new Map()
const metricMeta = new Map()
let skipped = 0

table.slice(1).forEach((cells, i) => {
  const line = i + 2
  const get = (c) => (cells[col[c]] ?? '').trim()
  const r = Object.fromEntries(COLUMNS.map((c) => [c, get(c)]))
  const err = (m) => errors.push(`line ${line}: ${m}`)

  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.period_end) || Number.isNaN(Date.parse(`${r.period_end}T00:00:00Z`))) return err(`period_end "${r.period_end}" is not YYYY-MM-DD`)
  if (new Date(`${r.period_end}T00:00:00Z`).toISOString().slice(0, 10) !== r.period_end) return err(`period_end "${r.period_end}" is not a real date`)
  if (!['Q', 'H', 'FY'].includes(r.period_type)) return err(`period_type "${r.period_type}" must be Q, H or FY`)
  if (!/^[a-z0-9_]{1,64}$/.test(r.metric_key)) return err(`metric_key "${r.metric_key}" must be lower-case letters, digits and _`)
  if (!r.label) return err('label is empty')
  if (r.unit.length > 32) return err('unit is longer than 32 characters')
  if (r.value === '') {
    skipped++
    return
  }
  const v = r.value.replace(/,/g, '')
  if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(v)) return err(`value "${r.value}" is not a number`)

  const key = `${r.period_end}|${r.period_type}|${r.metric_key}`
  if (seenKey.has(key)) return err(`duplicate of line ${seenKey.get(key)} (${r.fiscal_label || r.period_end} ${r.metric_key})`)
  seenKey.set(key, line)

  if (!metricOrder.has(r.metric_key)) metricOrder.set(r.metric_key, metricOrder.size + 1)
  const meta = metricMeta.get(r.metric_key)
  if (meta && meta.unit !== r.unit) console.warn(`  note: ${r.metric_key} uses unit "${meta.unit}" and "${r.unit}" (line ${line}) — check this is intended`)
  if (!meta) metricMeta.set(r.metric_key, { unit: r.unit, line })

  rows.push({ ...r, value: v, line })
})
if (errors.length) die(`${errors.length} problem(s) in ${basename(csvPath)}:\n  ${errors.join('\n  ')}`)
if (!rows.length) die('no rows with a value')

// ── SQL ─────────────────────────────────────────────────────────────────
const q = (s) => (s === null || s === undefined || s === '' ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`)
const titles = [...new Set(rows.map((r) => r.source_title).filter(Boolean))]
const values = rows
  .map(
    (r) =>
      `    (${q(r.period_end)}::date, ${q(r.period_type)}, ${q(r.fiscal_label)}, ${q(r.metric_key)}, ${q(r.label)}, ${r.value}::numeric, ${q(r.unit)}, ${q(r.source_title)}, ${metricOrder.get(r.metric_key)})`,
  )
  .join(',\n')

const periods = [...new Set(rows.map((r) => r.fiscal_label || r.period_end))]
const sql = `-- Key metrics for study '${slug}', generated by scripts/seed_kpis_from_csv.mjs
-- from ${basename(csvPath)}: ${rows.length} values, ${metricOrder.size} metrics, ${periods.length} periods
-- (${periods.join(', ')}).
--
-- Run in the Supabase SQL editor AFTER scripts/sql/studies_v7_kpis.sql.
-- One transaction. Stops with an error if the study or any source title is
-- missing. Safe to re-run: identical values are skipped; a changed value or
-- unit is added as a new revision (the old one stays in history).

DO $seed$
DECLARE
  v_study    uuid;
  v_missing  text;
  v_new      int;
  v_revised  int;
  v_same     int;
BEGIN
  SELECT id INTO v_study FROM public.study_companies WHERE slug = ${q(slug)};
  IF v_study IS NULL THEN
    RAISE EXCEPTION 'Study % not found. Create it first (or check the slug).', ${q(slug)};
  END IF;

  CREATE TEMP TABLE _kpi_csv (
    period_end date, period_type text, fiscal_label text, metric_key text, label text,
    value numeric, unit text, source_title text, sort_order int
  ) ON COMMIT DROP;

  INSERT INTO _kpi_csv (period_end, period_type, fiscal_label, metric_key, label, value, unit, source_title, sort_order) VALUES
${values};

  -- Every source title must match one of THIS study's sources.
  SELECT string_agg(DISTINCT k.source_title, '; ') INTO v_missing
    FROM _kpi_csv k
   WHERE k.source_title IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM public.study_sources s
                      WHERE s.study_company_id = v_study
                        AND lower(btrim(s.title)) = lower(btrim(k.source_title)));
  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Source title(s) not found in study %: %. Add them on the Sources tab or fix the CSV.', ${q(slug)}, v_missing;
  END IF;
${titles.length ? `  -- Titles used: ${titles.join(' | ').replace(/\n/g, ' ')}\n` : ''}
  WITH latest AS (
    SELECT DISTINCT ON (period_end, period_type, metric_key)
           period_end, period_type, metric_key, value, unit, revision
      FROM public.study_kpi_periods
     WHERE study_company_id = v_study
     ORDER BY period_end, period_type, metric_key, revision DESC
  ),
  todo AS (
    SELECT k.*, l.revision AS cur_rev,
           (l.revision IS NOT NULL AND l.value = k.value AND l.unit IS NOT DISTINCT FROM k.unit) AS same
      FROM _kpi_csv k
      LEFT JOIN latest l USING (period_end, period_type, metric_key)
  ),
  ins AS (
    INSERT INTO public.study_kpi_periods
      (study_company_id, sort_order, period_end, period_type, fiscal_label,
       metric_key, label, value, unit, source_id, revision)
    SELECT v_study, t.sort_order, t.period_end, t.period_type, t.fiscal_label,
           t.metric_key, t.label, t.value, t.unit,
           (SELECT s.id FROM public.study_sources s
             WHERE s.study_company_id = v_study
               AND lower(btrim(s.title)) = lower(btrim(t.source_title))
             ORDER BY s.sort_order, s.created_at LIMIT 1),
           coalesce(t.cur_rev, 0) + 1
      FROM todo t
     WHERE NOT t.same
    RETURNING revision
  )
  SELECT count(*) FILTER (WHERE revision = 1),
         count(*) FILTER (WHERE revision > 1),
         (SELECT count(*) FROM todo WHERE same)
    INTO v_new, v_revised, v_same
    FROM ins;

  RAISE NOTICE 'Key metrics for %: % new, % new revisions, % unchanged (skipped).', ${q(slug)}, v_new, v_revised, v_same;
END $seed$;
`

writeFileSync(out, sql, 'utf8')
console.log(`Wrote ${out}`)
console.log(`  ${rows.length} values · ${metricOrder.size} metrics · ${periods.length} periods (${periods.join(', ')})${skipped ? ` · ${skipped} blank values skipped` : ''}`)
console.log(`  source titles to match in '${slug}': ${titles.length ? titles.join(' | ') : '(none)'}`)
