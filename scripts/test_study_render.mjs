// scripts/test_study_render.mjs
//
// Renders <StudyPage> for the fictional fixtures with react-dom/server and
// writes standalone previews (study.css inlined):
//
//   scratch/study-preview-inr.html
//   scratch/study-preview-usd.html
//   scratch/study-preview-empty.html
//
// JSX is compiled by Vite's SSR loader (vite + @vitejs/plugin-react are
// already devDependencies) with configFile:false, so the app's vite.config.js
// and PWA setup are not involved. No new dependencies.
//
// Fails (exit 1) when:
//   - any render throws, or produces empty output
//   - visible text or attributes contain the whole words "buy", "sell",
//     "target price" or "price_data" (case-insensitive)
//   - any heading is empty, or heading levels skip (h1 → h3)
//   - a section has an <h2> but no content
//   - the empty fixture renders any optional section or the TOC
//   - a SourceRef points at an id missing from the Sources list
//
// Usage: node scripts/test_study_render.mjs

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { createServer } from 'vite'
import react from '@vitejs/plugin-react'
import { minifyCss } from './css-min.mjs'
import { bannedWordRe } from '../src/lib/bannedWords.js'
import { BRAND } from '../src/brand.js'
import * as breadthLib from '../src/components/study/breadth.js'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const OUT_DIR = resolve(ROOT, 'scratch')

const failures = []
const fail = (name, msg) => failures.push(`[${name}] ${msg}`)

const BANNED = [/\bbuy\b/i, /\bsell\b/i, /\btarget\s+price\b/i, /\bprice_data\b/i]
const FONTS =
  '<link rel="preconnect" href="https://fonts.googleapis.com">' +
  '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
  '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">'

function checkMarkup(name, html, opts = {}) {
  const { expectEmpty = false } = opts
  if (!opts.allowTiny && (!html || html.length < 200)) fail(name, `output is empty or tiny (${html?.length ?? 0} bytes)`)

  for (const re of BANNED) {
    const m = re.exec(html)
    if (m) fail(name, `banned term "${m[0]}" near: …${html.slice(Math.max(0, m.index - 60), m.index + 40)}…`)
  }

  // Empty headings
  for (const m of html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)) {
    if (!m[2].replace(/<[^>]+>/g, '').trim()) fail(name, `empty <h${m[1]}>`)
  }

  // Heading order: never skip a level going down.
  let prev = 0
  for (const m of html.matchAll(/<h([1-6])\b/g)) {
    const lvl = Number(m[1])
    if (prev && lvl > prev + 1) fail(name, `heading jumps from h${prev} to h${lvl}`)
    prev = lvl
  }
  const h1 = (html.match(/<h1\b/g) || []).length
  if (h1 !== (opts.h1 ?? 1)) fail(name, `expected ${opts.h1 ?? 1} <h1>, got ${h1}`)

  // Images: alt + width + height on every <img>, one credit per image,
  // lazy unless it is the single high-priority hero or the (above-the-fold) logo.
  const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0])
  for (const img of imgs) {
    if (!/\balt="[^"]*\S[^"]*"/.test(img)) fail(name, `<img> without alt text: ${img.slice(0, 90)}`)
    if (!/\bwidth="\d+"/.test(img) || !/\bheight="\d+"/.test(img)) fail(name, `<img> without width/height: ${img.slice(0, 90)}`)
    const priority = /fetchpriority="high"/i.test(img)
    if (!priority && !/class="st-logo"/.test(img) && !/loading="lazy"/.test(img)) fail(name, `non-hero <img> not lazy: ${img.slice(0, 90)}`)
    if (!/object-position:/.test(img)) fail(name, `<img> without object-position: ${img.slice(0, 90)}`)
  }
  const credits = (html.match(/class="st-credit"/g) || []).length
  if (credits !== imgs.length) fail(name, `${imgs.length} images but ${credits} credit lines`)
  if ((html.match(/fetchpriority="high"/gi) || []).length > 1) fail(name, 'more than one fetchpriority="high" image')
  if (opts.images !== undefined && imgs.length !== opts.images) fail(name, `expected ${opts.images} images, got ${imgs.length}`)

  // A section whose only child is its h2.
  for (const m of html.matchAll(/<section\b[^>]*>\s*<h2\b[^>]*>[\s\S]*?<\/h2>\s*<\/section>/g)) {
    fail(name, `section with heading but no content: ${m[0].slice(0, 80)}`)
  }

  // Every SourceRef target exists.
  const anchors = new Set([...html.matchAll(/id="(src-[^"]+)"/g)].map((m) => m[1]))
  for (const m of html.matchAll(/href="#(src-[^"]+)"/g)) {
    if (!anchors.has(m[1])) fail(name, `SourceRef to missing #${m[1]}`)
  }

  // TOC entries all resolve to a section id.
  const ids = new Set([...html.matchAll(/<section\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]))
  const toc = html.match(/<nav class="st-toc"[\s\S]*?<\/nav>/)
  if (toc) {
    for (const m of toc[0].matchAll(/href="#([^"]+)"/g)) {
      if (!ids.has(m[1])) fail(name, `TOC links to #${m[1]} which did not render`)
    }
  }

  if (expectEmpty) {
    const h2 = (html.match(/<h2\b/g) || []).length
    if (h2 !== 0) fail(name, `empty fixture rendered ${h2} <h2> (expected 0)`)
    if (/<section\b/.test(html)) fail(name, 'empty fixture rendered a <section>')
    if (/st-toc/.test(html)) fail(name, 'empty fixture rendered the TOC')
    if (/st-headline/.test(html)) fail(name, 'whitespace-only headline rendered')
    if (/<img\b/.test(html)) fail(name, 'empty fixture rendered an image')
  }
}

function page(title, body, css, script) {
  return (
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    `<title>${title}</title><meta name="robots" content="noindex">${FONTS}` +
    `<style>html,body{margin:0}body{background:#0a0c0d}${css}</style></head><body>${body}${script ? `<script>${script}</script>` : ''}</body></html>`
  )
}

const server = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  plugins: [react()],
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
})

let exitCode = 0
try {
  const { renderToStaticMarkup } = await import('react-dom/server')
  const { createElement } = await import('react')
  const { default: StudyPage } = await server.ssrLoadModule('/src/components/study/StudyPage.jsx')
  const fx = await server.ssrLoadModule('/src/components/study/__fixtures__/sample-study.js')
  const fmt = await server.ssrLoadModule('/src/components/study/format.js')
  const css = minifyCss(readFileSync(resolve(ROOT, 'src/styles/study.css'), 'utf8'))
  const homeCss = minifyCss(readFileSync(resolve(ROOT, 'src/styles/home.css'), 'utf8'))

  // ── format.js unit checks ──────────────────────────────────────────
  const eq = (label, got, want) => {
    if (got !== want) fail('format', `${label}: got "${got}", want "${want}"`)
  }
  eq('indian grouping', fmt.formatFigure(1234567, 'INR', 'crore'), '12,34,567')
  eq('intl grouping', fmt.formatFigure(1234567, 'USD', 'million'), '1,234,567')
  eq('amount INR', fmt.formatAmount(1342.7, 'INR', 'crore'), '₹1,343 crore')
  eq('amount USD', fmt.formatAmount(48.25, 'USD', 'million'), 'US$48.3 million')
  eq('amount negative', fmt.formatAmount(-12.5, 'INR', 'crore'), '−₹12.5 crore')
  eq('unit label INR', fmt.unitLabel('INR', 'crore'), '₹ crore')
  eq('unit label USD', fmt.unitLabel('USD', 'million'), 'US$ million')
  eq('missing amount', fmt.formatAmount(null, 'INR', 'crore'), '—')
  eq('missing is not zero', fmt.formatFigure('', 'INR', 'crore'), '—')
  eq('zero stays zero', fmt.formatFigure(0, 'INR', 'crore'), '0.00')
  eq('pct', fmt.formatPct(12.345), '12.3%')
  eq('date', fmt.formatDate('2026-11-08'), '8 Nov 2026')
  eq('timestamp date', fmt.formatDate('2026-11-08T23:30:00Z'), '8 Nov 2026')
  eq('fiscal label passthrough', fmt.fiscalLabel({ fiscal_label: 'Q2 FY27', period_end: '2026-09-30' }), 'Q2 FY27')
  eq('fiscal label fallback', fmt.fiscalLabel({ period_end: '2026-09-30' }), 'Sep 2026')
  eq('unsafe href', String(fmt.safeHref('javascript:alert(1)')), 'null')

  // ── renders ────────────────────────────────────────────────────────
  mkdirSync(OUT_DIR, { recursive: true })
  const home = await server.ssrLoadModule('/src/components/study/index.js')
  const studyProps = (study) => ({
    study,
    labels: fx.sampleLabels,
    sectionTitles: fx.sampleSectionTitles,
  })
  const H = fx.sampleHome
  const homeTree = (data) =>
    createElement(
      home.StudyLayout,
      { width: 'wide' },
      createElement(home.HomeHero, { hero: data.hero, study: data.heroStudy }),
      createElement(home.ValuePropStrip, { items: data.valueProps }),
      data.sections?.latest_studies?.visible &&
        createElement(home.LatestStudies, { title: data.sections.latest_studies.title, studies: data.studies, labels: data.labels }),
      data.sections?.whats_new?.visible &&
        createElement(home.WhatsNewList, { title: data.sections.whats_new.title, items: data.whatsNew, labels: data.labels }),
      data.sections?.popular_series?.visible &&
        createElement(home.SeriesList, { title: data.sections.popular_series.title, series: data.series, labels: data.labels }),
    )
  const homeEmpty = { hero: {}, heroStudy: null, valueProps: [], sections: H.sections, studies: [], whatsNew: [], series: [] }

  // [name, element factory, checkMarkup opts]
  // INR images: founder, product, timeline = 3 (the terminal page has no hero
  // or logo; the no-credit and no-alt media are refused).
  // Home images: hero (study fallback), one card (the no-credit card image is refused), one series = 3.
  const cases = [
    ['inr', () => createElement(StudyPage, studyProps(fx.sampleStudyInr)), { images: 3 }],
    ['usd', () => createElement(StudyPage, studyProps(fx.sampleStudyUsd)), { images: 0 }],
    ['minimal', () => createElement(StudyPage, studyProps(fx.sampleStudyMinimal)), { images: 0 }],
    ['empty', () => createElement(StudyPage, studyProps(fx.sampleStudyEmpty)), { expectEmpty: true, images: 0 }],
    ['home', () => homeTree({ ...H, labels: fx.sampleLabels }), { images: 3 }],
    ['home-empty', () => homeTree({ ...homeEmpty, labels: fx.sampleLabels }), { h1: 0, images: 0, allowTiny: true }],
  ]
  const sizes = []
  const out = {}
  for (const [name, make, opts] of cases) {
    let html = ''
    try {
      html = renderToStaticMarkup(make())
    } catch (e) {
      fail(name, `render threw: ${e?.stack || e}`)
      continue
    }
    // Deterministic: a second render must be byte-identical.
    if (renderToStaticMarkup(make()) !== html) fail(name, 'render is not deterministic')
    checkMarkup(name, html, opts)
    out[name] = html

    const doc = page(`${name} — study preview`, html, css, `${home.TERMINAL_JS};${home.FILE_CARD_JS}`)
    if (Buffer.byteLength(doc) > 150 * 1024) fail(name, `page is ${(Buffer.byteLength(doc) / 1024).toFixed(1)} KB (limit 150 KB)`)
    // No empty panels.
    if (/<div class="bd">\s*<\/div>/.test(html)) fail(name, 'an empty DATA panel')
    // Every in-page link (tiles, chips, "Read this part", source refs) has a live target.
    for (const m of html.matchAll(/href="#([^"]+)"/g)) {
      if (!html.includes(`id="${m[1]}"`)) fail(name, `link to a missing id: #${m[1]}`)
    }
    // A ">>" summary line never reaches the page as text or a quote.
    if (/&gt;&gt;|<blockquote>\s*<p>\s*&gt;/.test(html)) fail(name, 'a ">>" line reached the page')
    if (/\{\{\s*data/i.test(html)) fail(name, 'a {{data: …}} token reached the page')
    const file = resolve(OUT_DIR, `study-preview-${name}.html`)
    writeFileSync(file, doc, 'utf8')
    sizes.push({
      name,
      file,
      markup: Buffer.byteLength(html),
      total: Buffer.byteLength(doc),
      gzip: gzipSync(doc).length,
    })
  }
  if (out['home-empty'] && /<(section|h2|li)\b/.test(out['home-empty'])) {
    fail('home-empty', 'empty homepage data rendered sections or list items')
  }

  // Fixture-specific expectations.
  const inr = out.inr || ''
  const expect = (label, cond) => {
    if (!cond) fail('inr', label)
  }
  expect('raw <script> must be escaped', !inr.includes('<script>') && inr.includes('&lt;script&gt;'))
  expect('javascript: link must not render as a link', !/href="javascript:/i.test(inr))
  expect('restated FY26 PAT (rev 2) is used', inr.includes('21.72') && !inr.includes('20.20'))
  expect('FY21 is outside the 5-year window', !inr.replace(/<section class="fc"[\s\S]*?<\/section>/, '').includes('FY21'))
  expect('inactive watch item hidden', !inr.includes('Old item no longer tracked'))
  expect('unchanged holder hidden', !inr.includes('Steady Example Trust'))
  expect('ownership changes panel present', inr.includes('id="p-chg"') && inr.includes('>Ownership changes</h3>'))
  expect('neutral ownership wording', inr.includes('changed its disclosed holding from 2.10% to 2.90%'))
  expect('byline', inr.includes('PineX Research'))
  expect('pull quote rendered', /<blockquote>/.test(inr))
  expect('indian grouping in tables', inr.includes('1,342.7') === false && inr.includes('1,343'))
  expect('full study heading with read time', /<h2 id="story-h">Read the full study \(\d+ min\)<\/h2>/.test(inr))
  expect('header bar: ticker code chip, exchange, basis, last filing', inr.includes('<span class="code">EXMAT</span>') && inr.includes('>NSE</span>') && inr.includes('Consolidated · ₹ crore') && inr.includes('Q2 FY27 · 6 Nov 2026'))
  expect('headline is the h1', /<h1>A small coatings supplier/.test(inr))
  expect('no hero image: nothing high priority, every image lazy', !/fetchpriority="high"/i.test(inr) && !inr.includes('exmat-plant'))
  expect('srcset from variants', inr.includes('heatbind-sample-640.avif 640w, https://example.com/media/heatbind-sample-1280.avif 1280w'))
  expect('avif + webp sources, jpeg fallback', /<source type="image\/avif"/.test(inr) && /<source type="image\/webp"/.test(inr) && /heatbind-sample-640\.jpg 640w/.test(inr))
  expect('focal point applied', inr.includes('object-position:50% 30%'))
  expect('caption rendered', inr.includes('A HeatBind sample panel after a heat test.'))
  expect('media without credit refused', !inr.includes('no-credit'))
  expect('media without alt refused', !inr.includes('no-alt'))
  expect('pledged sub-row under promoters', inr.includes('Pledged (% of promoter holding)'))
  // Key metrics table: under "See the numbers" in the first KPI-group panel (ORD).
  const km = inr.slice(inr.indexOf('id="p-pipeline"'), inr.indexOf('id="p-kpi_trend"'))
  expect('key metrics table in the ORD panel', km.includes('<summary>See the numbers</summary>') && km.includes('Capacity utilisation'))
  expect('key metrics table only once', inr.indexOf('Bids where lowest bidder</th>') === inr.lastIndexOf('Bids where lowest bidder</th>'))
  const kmt = km.slice(km.indexOf('<table'))
  expect('key metrics latest period first', kmt.indexOf('Q2 FY27') > -1 && kmt.indexOf('Q2 FY27') < kmt.indexOf('Q1 FY27') && kmt.indexOf('Q1 FY27') < kmt.indexOf('FY26'))
  expect('key metrics: chart above the table', km.indexOf('ch-body') > -1 && km.indexOf('ch-body') < km.indexOf('<table'))
  expect('key metrics uses highest revision', km.includes('71.50%') && !km.includes('70.00%'))
  expect('key metrics % keeps the row precision', km.includes('69.25%') && km.includes('68.40%'))
  expect('key metrics x suffix', km.includes('0.85x') && km.includes('1.00x'))
  expect('key metrics unit by the name, INR symbol', km.includes('(₹ crore)') && km.includes('(tonnes)'))
  expect('key metrics indian grouping', km.includes('1,25,400'))
  expect('key metrics missing value is a dash', /<td>—<\/td>/.test(km))
  // File Card (FileCard.jsx): five fixtures shaped like live studies.
  {
    const ffx = await server.ssrLoadModule('/src/components/study/__fixtures__/file-card.js')
    const fcm = await server.ssrLoadModule('/src/components/study/fileCard.js')
    const { FILE_CARD_GLOSSARY, FILE_CARD_DRAWER } = await server.ssrLoadModule('/src/lib/fileCardGlossary.js')
    const { default: FileCard, ReaderChecklist, DepthBar } = await server.ssrLoadModule('/src/components/study/FileCard.jsx')
    const { CHECKLIST } = await server.ssrLoadModule('/src/lib/fileCardGlossary.js')
    const fc = (label, cond) => {
      if (!cond) fail('file-card', label)
    }
    const banned = new RegExp(`\\b(${fcm.FILE_CARD_BANNED.map((w) => w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|')})\\b`, 'i')
    const glossText = Object.values(FILE_CARD_GLOSSARY).flatMap((g) => Object.values(g)).concat(Object.values(FILE_CARD_DRAWER), CHECKLIST).join(' ')
    fc(`glossary: banned word "${banned.exec(glossText)?.[0]}"`, !banned.test(glossText))
    for (const k of ['revenue', 'profit_margin', 'operating_cash', 'cash_conversion', 'net_debt', 'debt_to_equity', 'roce', 'roe', 'promoter', 'pledge', 'insiders', 'gnpa', 'crar', 'aum', 'receivables', 'interest_cover', 'dilution']) {
      fc(`glossary entry ${k}`, FILE_CARD_GLOSSARY[k]?.what && FILE_CARD_GLOSSARY[k]?.how && FILE_CARD_GLOSSARY[k]?.check)
    }
    const report = []
    const view = (study) => Object.fromEntries(fcm.fileCard(study).view.map((r) => [r.key, r]))
    const facts = (study) => Object.fromEntries(fcm.fileCard(study).facts.map((f) => [f.key, `${f.answer}${f.note ? ` ${f.note}` : ''}`]))
    for (const [slug, study] of [['paisalo-digital', ffx.paisaloDigital], ['honasa-consumer', ffx.honasaConsumer], ['rossell-techsys', ffx.rossellTechsys], ['currys', ffx.currys], ['ibm', ffx.ibm]]) {
      const html = renderToStaticMarkup(createElement(FileCard, { study, titles: new Map(study.sources.map((x) => [x.id, x.title])) }))
      const text = html.replace(/<template[\s\S]*?<\/template>/g, ' ').replace(/<[^>]+>/g, ' ')
      const m = banned.exec(text)
      fc(`${slug}: banned word "${m?.[0]}"`, !m)
      fc(`${slug}: footer`, html.includes(fcm.FILE_CARD_FOOTER))
      fc(`${slug}: figures up to`, html.includes('Figures up to'))
      fc(`${slug}: no brand name`, !html.includes(BRAND.name))
      fc(`${slug}: no rounded corners, gradients or glow`, !/border-radius|gradient|box-shadow|text-shadow/.test(html))
      fc(`${slug}: no ticks or emojis`, !/[✓✔✗✘❌✅]|\p{Extended_Pictographic}/u.test(text.replace(/[↑↓→]/g, '')))
      const card = fcm.fileCard(study)
      for (const r of card.view) fc(`${slug}: label "${r.label}" is 5 words or more`, r.label.split(/\s+/).length < 5)
      for (const r of card.long?.rows || []) fc(`${slug}: long-view label "${r.label}" is 5 words or more`, r.label.split(/\s+/).length < 5)
      for (const r of card.view) for (const x of [r.figure, r.sub, r.line]) fc(`${slug}: ROCE/ROE without "(our calculation)" in "${x}"`, !x || !/\bRO[CE]E\b/.test(x) || card.view.find((v) => v.key === 'returns').sub === fcm.CALC)
      report.push(`  ${slug} (${card.type.market}${card.type.lender ? ', lender' : ''}) · figures up to ${card.upTo}`)
      for (const r of card.view) report.push(`    ${r.label}: ${r.figure}${r.dir ? ` · ${r.dir.arrow} ${r.dir.text}` : ''}${r.sub ? ` · ${r.sub}` : ''}${r.line ? ` · "${r.line}"` : ''}`)
      report.push(`    Fact check: ${card.facts.map((f, i) => `${i + 1} ${f.answer}`).join(' · ')}`)
      report.push(`    What changed: ${card.changed[0] ? `${card.changed[0].label} — ${card.changed[0].line}` : '(none)'}`)
    }
    const h = view(ffx.honasaConsumer)
    fc('honasa: latest revision of FY26, consolidated', h.size.figure === '₹2,392 cr' && h.size.dir.text === 'up from ₹2,067 cr (FY25)')
    fc('honasa: growth over 5 years', h.size.sub === 'Grew 39.1% a year over 5 years (our calculation)')
    fc('honasa: profit line', h.profit.line === 'Out of every ₹100 of sales, ₹7.3 was left as profit after all costs and tax.')
    fc('honasa: net cash line', h.debt.label === 'Net cash' && h.debt.line === 'It holds more cash than it owes lenders.')
    fc('honasa: ROCE/ROE calculated', h.returns.figure === 'ROCE 15.6% · ROE 10.9%' && h.returns.sub === '(our calculation)')
    fc('honasa: owners IN, no pledge sentence', h.owners.line === 'Promoters own 34.90%.')
    const hf = facts(ffx.honasaConsumer)
    fc('honasa: fact check', hf.revenue === 'YES' && hf.netcash === 'YES' && hf.debt_eq === 'YES' && hf.promoter === 'NO' && hf.pledge === 'YES' && hf.interest === 'YES')
    const hc = fcm.fileCard(ffx.honasaConsumer).changed
    fc('honasa: what changed, newest 3, first sentence', hc.length === 3 && hc[0].label === 'Q2 FY27' && hc[0].line === 'Revenue rose 17% on the year.')
    const r = view(ffx.rossellTechsys)
    fc('rossell: standalone, net debt', r.debt.label === 'Net debt' && r.debt.line === 'It owes lenders ₹129 cr more than it holds in cash.')
    fc('rossell: pledge sentence', r.owners.line === 'Promoters own 74.80%. They have pledged 3.10% of their shares as loan security.')
    fc('rossell: not enough years → line hidden', !('revenue' in facts(ffx.rossellTechsys)) && !r.cash)
    const hl = Object.fromEntries(fcm.fileCard(ffx.honasaConsumer).facts.map((f) => [f.key, f.text]))
    fc('honasa: real counts in the lines', hl.revenue === 'Revenue rose in at least 4 of the last 5 years' && hl.equity === 'Equity grew every year for the last 3 years' && hl.cash === 'Operating cash over 5 years was at least 80% of profit over 5 years')
    const ibmL = Object.fromEntries(fcm.fileCard(ffx.ibm).facts.map((f) => [f.key, `${f.text} ${f.answer}`]))
    fc('ibm: 3 years → "rose in 2 of the last 2 years"', ibmL.revenue === 'Revenue rose in 2 of the last 2 years YES' && ibmL.cash === 'Operating cash over 3 years was at least 80% of profit over 3 years YES')
    fc('no data → no N/A lines (only the India-only lines elsewhere)', fcm.fileCard(ffx.ibm).facts.filter((f) => f.answer === 'N/A').every((f) => f.note === '(not used in this market)'))
    fc('share count hidden without 3 years of shares_outstanding', !('dilution' in facts(ffx.ibm)))
    const oo = { ...ffx.currys, financial_periods: ffx.currys.financial_periods.map((x) => (x.fiscal_label === 'FY25' ? { ...x, exceptional_items: -138 } : x.fiscal_label === 'FY23' ? { ...x, pat: null, exceptional_items: -500 } : x)) }
    fc('one-off note under Profit', view(oo).profit.note === 'Includes one-off items of −£138m — see story')
    const ooL = fcm.fileCard(oo).long.rows.find((x) => x.key === 'profit').cells
    fc('one-off note in the long-view cells', ooL[0].note === 'Includes one-off items of −£500m — see story' && ooL[2].note && !ooL[1].note)
    fc('small one-off (≤ 20% of PAT) is not noted', !fcm.oneOffNote({ pat: 312, exceptional_items: 50 }, 'GBP', 'million'))
    const p = view(ffx.paisaloDigital)
    fc('paisalo: lender rows', Object.keys(p).join('|') === 'size|profit|gnpa|debt|returns|owners')
    fc('paisalo: GNPA latest date', p.gnpa.figure === '0.66%' && p.gnpa.line === 'Out of every ₹100 lent, ₹0.66 is in loans where payments have stopped.')
    fc('paisalo: D/E from the KPI when equity is missing', p.debt.figure === '2.46x' && p.debt.line === 'For every ₹100 of its own money, it has borrowed ₹246 to lend on.')
    fc('paisalo: ROE only, from KPI', p.returns.figure === 'ROE 13.2%' && p.returns.sub === '(our calculation)')
    const pf = facts(ffx.paisaloDigital)
    fc('paisalo: lender fact check', pf.gnpa === 'YES' && pf.crar === 'YES' && pf.de4 === 'YES' && !('cash' in pf) && !('interest' in pf))
    fc('paisalo: AUM in the long view', fcm.fileCard(ffx.paisaloDigital).long.rows.some((x) => x.key === 'aum' && x.cells[1].value === '61,009'))
    const c = view(ffx.currys)
    fc('currys: GBP, insiders', c.size.figure === '£8,737m' && c.owners.line === 'Directors and insiders own 0.40%.')
    fc('currys: no promoter checks', facts(ffx.currys).promoter === 'N/A (not used in this market)')
    const i = view(ffx.ibm)
    fc('ibm: US$ billions', i.size.figure === 'US$67.5bn' && fcm.money(4.2, 'USD', 'billion') === 'US$4.2bn' && fcm.money(48.25, 'USD', 'million') === 'US$48.3m')
    fc('lender by sector text', fcm.companyType({ company: { sector: 'Financial Services' } }).lender && fcm.companyType({ company: { industry: 'Private Bank' } }).lender && fcm.companyType({ company: { slug: 'klarna-group-plc' } }).lender && !fcm.companyType({ company: { sector: 'Consumer Goods' } }).lender)
    fc('no data → no card', renderToStaticMarkup(createElement(FileCard, { study: fx.sampleStudyEmpty })) === '')
    fc('checklist: 8 labels, built in the browser, no score', CHECKLIST.length === 8 && renderToStaticMarkup(createElement(ReaderChecklist, { slug: 'x' })).includes('data-slug="x"'))
    fc('depth bar: three buttons', (renderToStaticMarkup(createElement(DepthBar)).match(/data-depth=/g) || []).length === 3)
    fc('file card sits under the title, above the dials', inr.indexOf('id="file-card"') > inr.indexOf('<h1') && inr.indexOf('id="file-card"') < inr.indexOf('id="glance"'))
    fc('checklist at the end of the study', inr.indexOf('id="your-checklist"') > inr.indexOf('id="sources"'))
    console.log('\nFile Card (fixtures)\n' + report.join('\n'))
  }

  // Charts (Phase 7)
  const chartsIn = (html) => [...html.matchAll(/data-chart="([a-z_0-9]+)"/g)].map((m) => m[1])
  const inrCharts = chartsIn(inr)
  for (const k of ['revenue_quarters', 'margins', 'where_100', 'profit_vs_cash', 'balance', 'interest_share', 'kpi_trend', 'pipeline', 'target_progress', 'segment_mix', 'ownership', 'timeline']) {
    expect(`chart ${k} rendered`, inrCharts.includes(k))
  }
  const tape = /<div class="tape"[\s\S]*?<\/div>/.exec(inr)?.[0] || ''
  expect('tape right under the headline, before the 30-second card', inr.indexOf('class="tape"') > inr.indexOf('<h1') && inr.indexOf('class="tape"') < inr.indexOf('id="glance"'))
  expect('tape: revenue with YoY, EBITDA, PAT, FY revenue, OCF, debt, headline KPI', tape.includes('<b>REV Q2</b>') && tape.includes('+12.6%') && tape.includes('<b>EBITDA Q2</b>') && tape.includes('<b>OCF FY26</b>') && tape.includes('<b>DEBT MAR26</b>') && tape.includes('<b>CAPACITY</b>'))
  expect('tape: no share-price data', !/price|market cap|valuation/i.test(tape))
  expect('PBT margin from PAT + tax', inr.includes('PBT margin'))
  expect('where each 100 ends at PAT', /Profit<\/span>[\s\S]{0,300}>8\.1</.test(inr))
  expect('one-off items signed', inr.includes('One-off items'))
  expect('pipeline: firm, not firm, revenue for scale', inr.includes('is-firm') && inr.includes('is-not_firm') && inr.includes('FY26 revenue (actual)'))
  expect('promoter detail from ownership changes', inr.includes('R. Example (Managing Director)') && inr.includes('31.20%'))
  expect('tables kept under "See the numbers"', (inr.match(/<summary>See the numbers<\/summary>/g) || []).length >= 4)
  expect('full timeline (pull quote, image) in the closed HIST panel', /<details class="pnl wide" id="p-timeline" data-chart="timeline">/.test(inr) && /id="p-timeline"[\s\S]*?<blockquote>/.test(inr))
  expect('chart source captions resolve', /class="ch-src">Sources?: <a href="#src-/.test(inr))
  // In 30 seconds: generated default dials as tiles that link to their charts.
  const tileCodes = [...inr.matchAll(/class="tile" id="tile-([A-Z0-9]+)"/g)].map((m) => m[1])
  expect(`default tiles REV MRGN CFO DEBT INT HDS CU (got ${tileCodes.join(' ')})`, tileCodes.join(' ') === 'REV MRGN CFO DEBT INT HDS CU')
  expect('tile links to its chart panel', inr.includes('<a class="tile" id="tile-REV" href="#p-revenue_quarters"'))
  expect('tiles are a list', /<ul class="tiles n4" role="list">/.test(inr))
  expect('no dial drawers or dial buttons left', !inr.includes('class="drawer"') && !inr.includes('class="dial"'))
  // Story cards: role=list strip, "n / N" on every card, summary, "Read this part".
  const cardStrip = /<ol class="cs" role="list"[\s\S]*?<\/ol>/.exec(inr)?.[0] || ''
  expect('story cards cardStrip with 2 cards', /<h2 id="cards-h">The story in 2 cards<\/h2>/.test(inr) && (cardStrip.match(/<li class="sc">/g) || []).length === 2)
  expect('cardStrip is keyboard-scrollable', /<ol class="cs" role="list" aria-label="Story cards" tabindex="0">/.test(cardStrip))
  expect('each card shows its "n / N"', cardStrip.includes('>1 / 2<') && cardStrip.includes('>2 / 2<'))
  expect('card 1: ">>" summary, dial visual (REV)', /A two-room workshop learned to make binders that survive <strong>400 °C<\/strong>/.test(cardStrip) && /class="sc-v dial-v"/.test(cardStrip))
  expect('card 2: fallback summary (first sentence of the first paragraph)', cardStrip.includes('The company describes its process in three steps:'))
  expect('"Read this part" goes to the chapter, with its heading for screen readers', cardStrip.includes('<a class="sc-go" href="#where-it-started">Read this part<span class="sr-only">: Where it started</span>'))
  expect('counter and arrows hidden without JS', /<div class="cs-nav" hidden="">/.test(inr))
  // Full study: chapters as closed <details> with heading + summary, chips as links.
  expect('chapters are closed details with slug ids', /<details class="chap" id="where-it-started" data-n="1"><summary>/.test(inr) && /<details class="chap" id="what-it-makes-today" data-n="2">/.test(inr) && !/<details class="chap"[^>]*open/.test(inr))
  expect('chapter summary row: number, heading, ">>" line', /<span class="cn m" aria-hidden="true">01<\/span><span class="chap-t"><h3>Where it started<\/h3><span class="chap-s">A two-room/.test(inr))
  expect('">>" line not repeated in the body', (inr.match(/A two-room workshop learned/g) || []).length === 2)
  expect('Open all is progressive enhancement', /<button type="button" class="fs-all" hidden=""/.test(inr))
  const chips = [...inr.matchAll(/<a class="chip" href="#([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => m[2])
  expect(`story chips REV CASH SEG HDS (got ${chips.join(' ')})`, chips.join(' ') === 'REV CASH SEG HDS')
  expect('dial chip goes to its chart, panel chip to its panel', inr.includes('<a class="chip" href="#p-revenue_quarters" data-kind="dial">REV</a>') && inr.includes('href="#p-profit_vs_cash" data-kind="panel"'))
  // Remaining sections: collapsed cards with count and top item; severity has an icon and a word.
  expect('sections are collapsed details cards', /<details id="risks" class="st-section scard">/.test(inr) && /<details id="then-now-next" class="st-section scard">/.test(inr) && /<details id="sources" class="st-section scard st-sources">/.test(inr))
  expect('risk card summary: count and top item', /id="risks"[\s\S]*?<span class="sc-count">\d+ risks?/.test(inr) && /id="risks"[\s\S]*?<span class="sc-top">/.test(inr))
  expect('severity label: icon + word', /<span class="sev sev-(high|medium|low)"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">[\s\S]*?<\/svg>Severity: (High|Medium|Low)<\/span>/.test(inr))
  expect('unknown link value not on the page', !inr.includes('nope_chart'))
  const warn = home.unknownStoryLinks(fx.sampleStudyInr)
  expect(`unknown link reported to the admin (got ${warn.join()})`, warn.join() === 'nope_chart')
  // Order: 30 seconds → cards → DATA → full study → sections → sources → disclaimer.
  const at = (s) => inr.indexOf(s)
  expect('page order', at('id="glance"') < at('id="cards"') && at('id="cards"') < at('id="data"') && at('id="data"') < at('id="story"') && at('id="story"') < at('id="then-now-next"') && at('id="central-question"') < at('id="sources"') && at('id="sources"') < at('st-disclaimer'))
  expect('chart source captions resolve', /class="ch-src">Sources?: <a href="#src-/.test(inr))
  // A hidden chart and a custom title (study_chart_settings).
  const tuned = renderToStaticMarkup(
    createElement(StudyPage, studyProps({
      ...fx.sampleStudyInr,
      chart_settings: [
        { chart_key: 'margins', is_hidden: true },
        { chart_key: 'revenue_quarters', title: 'Revenue grew in five of the last six quarters', dek: 'Custom dek.' },
      ],
    })),
  )
  expect('hidden chart not rendered', !tuned.includes('data-chart="margins"'))
  expect('custom chart title and dek', tuned.includes('>Revenue grew in five of the last six quarters</h3>') && tuned.includes('Custom dek.'))

  const minimal = out.minimal || ''
  const minCharts = chartsIn(minimal)
  if (minCharts.join() !== 'revenue_quarters') fail('minimal', `expected only revenue_quarters, got [${minCharts.join(', ')}]`)
  if (/id="(at-a-glance|cash-and-balance)"/.test(minimal)) fail('minimal', 'rendered a chart section with no data')
  if (/<details class="ch-numbers">\s*<summary>[^<]*<\/summary>\s*<\/details>/.test(minimal)) fail('minimal', 'empty "See the numbers"')
  for (const m of minimal.matchAll(/<figure class="ch [^"]*"[^>]*>([\s\S]*?)<\/figure>/g)) {
    if (!/data-t="/.test(m[1])) fail('minimal', 'a chart figure with no data points')
  }

  const usd = out.usd || ''
  const usdCharts = chartsIn(usd)
  for (const k of ['where_100', 'profit_vs_cash', 'balance', 'interest_share', 'kpi_trend', 'pipeline']) {
    if (!usdCharts.includes(k)) fail('usd', `chart ${k} missing`)
  }
  if (!/<div class="tape"/.test(usd)) fail('usd', 'key-figures tape missing')
  // Editor dials replace the defaults, in sort_order; rings follow ring_kind.
  const usdDials = [...usd.matchAll(/class="tile" id="tile-([A-Z0-9]+)"/g)].map((m) => m[1])
  if (usdDials.join(' ') !== 'SVC DEBT BKLG') fail('usd', `editor dials expected SVC DEBT BKLG, got ${usdDials.join(' ')}`)
  const dialSvg = (code) => new RegExp(`id="tile-${code}"[\\s\\S]*?</li>`).exec(usd)?.[0] || ''
  if (!/class="rg s1"/.test(dialSvg('SVC'))) fail('usd', 'SVC share ring not in slot 1')
  if (!/class="rg s2"/.test(dialSvg('DEBT'))) fail('usd', 'DEBT share ring not in slot 2')
  if (/class="rg/.test(dialSvg('BKLG'))) fail('usd', 'ring_kind none drew a ring')
  if (!usd.includes('Ring: debt as a share of debt plus equity')) fail('usd', 'dial note missing from its tile')
  const negCfo = renderToStaticMarkup(
    createElement(StudyPage, studyProps({ ...fx.sampleStudyUsd, dials: [{ code: 'CFO', label: 'Cash from operations', value_text: '−12', ring_kind: 'negative', chart_key: 'profit_vs_cash', note: 'A red ring marks a negative figure.' }] })),
  )
  if (!/id="tile-CFO"[\s\S]*?class="rg dn"/.test(negCfo)) fail('usd', 'negative ring not drawn in the down colour')
  if (!/href="#p-balance" data-kind="panel"/.test(usd) || !/href="#p-kpi_trend" data-kind="dial">SVC</.test(usd)) fail('usd', 'story chips SVC (dial) and balance (panel) missing')
  if (usdCharts.includes('revenue_quarters') || usdCharts.includes('margins')) fail('usd', 'quarterly charts rendered without quarters')
  if (!usd.includes('1,234,568')) fail('usd', 'international grouping not applied (expected 1,234,568)')
  if (!usd.includes('US$ million')) fail('usd', 'unit label "US$ million" missing')
  if (!usd.includes('−12,501') && !usd.includes('−12,500')) fail('usd', 'negative PAT not formatted with minus sign')

  const hm = out.home || ''
  const hx = (label, cond) => {
    if (!cond) fail('home', label)
  }
  hx('hero headline falls back to study headline', hm.includes(fx.sampleStudyInr.company.headline))
  hx('hero CTA from site_content', hm.includes('>Read the study</a>') && hm.includes('href="/company/example-materials"'))
  hx('section titles from site_content', hm.includes('>Latest studies</h2>') && hm.includes('>Popular series</h2>'))
  hx('card title uses card_title', hm.includes('How a binder maker found three markets'))
  hx('read time template', hm.includes('9 min read') && hm.includes('4 min read'))
  hx('series count template', hm.includes('3 studies'))
  hx('inactive series hidden', !hm.includes('Retired series'))
  // value props 3 known keys (1 unknown) + whats-new 2 icon keys + series 2 icon keys
  hx('unknown icon key renders nothing', (hm.match(/class="st-icon/g) || []).length === 3 + 2 + 2)
  hx('unsafe whats-new link not linked', !/href="javascript:/i.test(hm) && hm.includes('Unsafe link must not be linked'))
  hx('kind labels from site_content', hm.includes('Results note') && hm.includes('Development'))

  // ── HomePage (the static studies homepage at "/") ──────────────────
  const homeSite = {
    'site.brand': H.brand,
    'site.nav': H.nav,
    'home.hero': H.hero,
    'home.popular': H.popular,
    'home.value_props': H.valueProps,
    'home.sections': H.sections,
    'site.footer': H.footer,
  }
  const allStudies = [fx.sampleStudyInr, fx.sampleStudyUsd, fx.sampleStudyMinimal].map((s) => ({ ...s, company: { ...s.company, status: 'published' } }))
  const homeProps = (studies, site = homeSite, market = H.market) => ({ site, studies, series: H.series, whatsNew: H.whatsNew, labels: fx.sampleLabels, market })
  const hp = renderToStaticMarkup(createElement(home.HomePage, homeProps(allStudies)))
  if (renderToStaticMarkup(createElement(home.HomePage, homeProps(allStudies))) !== hp) fail('homepage', 'render is not deterministic')
  checkMarkup('homepage', hp)
  writeFileSync(resolve(OUT_DIR, 'study-preview-homepage.html'), page('homepage — preview', hp, css + homeCss), 'utf8')
  const hpx = (label, cond) => {
    if (!cond) fail('homepage', label)
  }
  const sect = (html, re) => re.exec(html)?.[0] || ''
  const textOf = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
  hpx('exactly one <h1>', (hp.match(/<h1[ >]/g) || []).length === 1)
  hpx('no <script>', !/<script/i.test(hp))
  const banned = textOf(hp).match(bannedWordRe())
  hpx(`no banned words (${banned?.join(', ')})`, !banned)
  hpx('no price, market cap or valuation words', !/share price|target price|market cap|valuation/i.test(hp))
  // Hero: intro copy (defaults fill missing keys) and the brand tagline.
  hpx('hero: default headline + supporting line', hp.includes('>Explore companies. Understand businesses. Follow the data.</h1>') && hp.includes('Company research, financial analysis'))
  hpx('hero: brand tagline line', hp.includes(BRAND.tagline.replace(/&/g, '&amp;')))
  // Search: a real GET form to /search, so it works with no JS.
  const search = sect(hp, /<form[^>]*id="search"[\s\S]*?<\/form>/)
  hpx('search: GET form to /search with q', /action="\/search"/.test(search) && /method="get"/i.test(search) && /name="q"/.test(search))
  hpx('search: combobox + listbox for the script', /role="combobox"/.test(search) && /aria-controls="hp-sr"/.test(search) && hp.includes('id="hp-sr"'))
  // Popular: home.popular first, then featured / newest, ≤ 6.
  const pop = sect(hp, /<div class="hp-popular"[\s\S]*?<\/ul>/)
  const popLinks = [...pop.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
  hpx('popular: home.popular first, ≤ 6, studies only', popLinks[0] === '/company/example-materials' && popLinks.length <= 6 && popLinks.every((h) => h.startsWith('/company/')))
  // Nav cards: the five defaults.
  const cards = sect(hp, /<ul class="hp-cards"[\s\S]*?<\/ul>/)
  hpx('nav cards: five default links', ['/company', '/company#sectors', '/quickscanner', '/pulse', '/learn'].every((h) => cards.includes(`href="${h}"`)) && (cards.match(/<li/g) || []).length === 5)
  // Latest: rows of real studies, no financial figures.
  const latest = sect(hp, /<section class="hp-sec hp-latest-sec"[\s\S]*?<\/section>/)
  hpx('latest: one row per study, linked', (latest.match(/<li/g) || []).length === 3 && latest.includes('href="/company/example-instruments"'))
  hpx('latest: no financial numbers', !/%|₹|\$\s?\d|\bcr\b/i.test(textOf(latest)))
  hpx('latest: more link to /company', latest.includes('href="/company"'))
  // Market overview from market_internals; hidden with no data.
  const mk = sect(hp, /<section[^>]*aria-labelledby="hp-market-h"[\s\S]*?<\/section>/)
  hpx('market: Nifty 50 close and change', mk.includes('Nifty 50') && mk.includes('25,648.50') && mk.includes('hp-chg is-up'))
  hpx('market: breadth + as-of date', mk.includes('843') && mk.includes('1,254') && /<time dateTime="2026-12-04"|datetime="2026-12-04"/i.test(mk))
  hpx('market: India panel unchanged when there is no global_breadth table', mk.includes('India (NSE)') && !mk.includes('hp-mk-us') && !mk.includes('hp-mk-uk'))
  const noMarket = renderToStaticMarkup(createElement(home.HomePage, homeProps(allStudies, homeSite, null)))
  hpx('market: hidden without data', !noMarket.includes('hp-market-h'))
  // US / UK panels from global_breadth (newest row per market, own dates).
  const mkOf = (market, rows) => sect(renderToStaticMarkup(createElement(home.HomePage, { ...homeProps(allStudies, homeSite, market), breadth: breadthLib.latestBreadth(rows) })), /<section[^>]*aria-labelledby="hp-market-h"[\s\S]*?<\/section>/)
  const panelOf = (html, id) => (new RegExp(`<div class="hp-panel" role="group" aria-labelledby="hp-mk-${id}">[\\s\\S]*?(?:</dl>|</table>)(<p class="st-note hp-market-note">[^<]*</p>)?</div>`).exec(html) || [''])[0]
  const rowOf = (html, label) => (new RegExp(`<tr[^>]*><th scope="row">${label}[\\s\\S]*?</tr>`).exec(html) || [''])[0]
  const both = mkOf(H.market, H.breadth)
  const us = panelOf(both, 'us')
  const uk = panelOf(both, 'uk')
  hpx('market: three panels, India first', /hp-markets n3/.test(both) && both.indexOf('hp-mk-in') < both.indexOf('hp-mk-us') && both.indexOf('hp-mk-us') < both.indexOf('hp-mk-uk'))
  hpx('market: US heading and one shared date in the heading', us.includes('>United States</span>') && /<\/span><time dateTime="2026-12-05"/i.test(us) && !us.includes('2026-12-03') && !us.includes('hp-mtable-date'))
  hpx('market: US rows in order', us.indexOf('S&amp;P 500 members') < us.indexOf('NYSE common stocks') && us.indexOf('NYSE common stocks') < us.indexOf('Nasdaq common stocks'))
  hpx('market: US rows show advances / declines and ratio', rowOf(us, 'S&amp;P 500 members').includes('279 / 223') && rowOf(us, 'S&amp;P 500 members').includes('>1.25<') && rowOf(us, 'NYSE common stocks').includes('1,001 / 1,036') && rowOf(us, 'Nasdaq common stocks').includes('>0.61<'))
  hpx('market: US unchanged only in the row tooltip', rowOf(us, 'NYSE common stocks').startsWith('<tr title="Unchanged: 78">') && !us.includes('>Unchanged<'))
  hpx('market: US table has column headers in order', us.indexOf('<th scope="col">Advances / declines</th>') > 0 && us.indexOf('<th scope="col">Advances / declines</th>') < us.indexOf('<th scope="col">52-week highs / lows</th>') && us.indexOf('<th scope="col">52-week highs / lows</th>') < us.indexOf('<th scope="col">Ratio</th>'))
  hpx('market: US rows show 52-week highs / lows', rowOf(us, 'NYSE common stocks').includes('>41 / 57<') && rowOf(us, 'Nasdaq common stocks').includes('>66 / 212<'))
  hpx('market: UK shows 52-week highs / lows', uk.includes('<dt>52-week highs / lows</dt>') && uk.includes('>12 / 7<'))
  const noHl = mkOf(H.market, H.breadth.map((r) => ({ ...r, new_52w_highs: null })))
  hpx('market: 52-week null everywhere → US column and UK item left out', !panelOf(noHl, 'us').includes('52-week') && !panelOf(noHl, 'uk').includes('52-week') && panelOf(noHl, 'us').includes('279 / 223'))
  const oneHl = panelOf(mkOf(H.market, H.breadth.map((r) => (r.market === 'US_NYSE' ? { ...r, new_52w_lows: null } : r))), 'us')
  hpx('market: 52-week null on one US row → that cell empty, column kept', oneHl.includes('52-week highs / lows') && /<td><span class="hp-num">1,001 \/ 1,036<\/span><\/td><td><\/td>/.test(rowOf(oneHl, 'NYSE common stocks')))
  hpx('market: UK heading and its own date', uk.includes('United Kingdom · FTSE 350 members') && uk.includes('163 / 169') && /dateTime="2026-12-04"/i.test(uk))
  hpx('market: UK unchanged and ratio to 2 decimals', uk.includes('>Unchanged<') && uk.includes('>18<') && uk.includes('Advance/decline ratio') && uk.includes('>0.96<'))
  hpx('market: no up/down colours on US/UK', !/is-up|hp-chg|class="u"|class="d"/.test(us + uk))
  hpx('market: footnote under US and UK only', us.includes('NYSE and Nasdaq figures count common stocks only') && uk.includes('A stock advances when it closes above') && !panelOf(both, 'in').includes('A stock advances'))
  const spOnly = mkOf(H.market, H.breadth.filter((r) => r.market === 'US_SP500'))
  hpx('market: S&P 500 row only → India + US with one row, no UK', /hp-markets n2/.test(spOnly) && spOnly.includes('S&amp;P 500 members') && !spOnly.includes('NYSE common stocks') && !spOnly.includes('Nasdaq common stocks') && !spOnly.includes('hp-mk-uk'))
  const mixed = panelOf(mkOf(H.market, H.breadth.map((r) => (r.market === 'US_NYSE' ? { ...r, trade_date: '2026-12-04' } : r))), 'us')
  hpx('market: US dates differ → each row has its own date, none in the heading', !/<\/span><time/.test(mixed) && /hp-mtable-date" dateTime="2026-12-04"/i.test(rowOf(mixed, 'NYSE common stocks')) && /hp-mtable-date" dateTime="2026-12-05"/i.test(rowOf(mixed, 'S&amp;P 500 members')))
  const nullRatio = mkOf(H.market, [
    { market: 'UK_FTSE350', trade_date: '2026-12-04', universe: 350, advances: 300, declines: 0, unchanged: 50, ad_ratio: null },
    { market: 'US_NASDAQ', trade_date: '2026-12-05', universe: 3400, advances: 3400, declines: 0, unchanged: 0, ad_ratio: null },
  ])
  hpx('market: ad_ratio null → UK ratio item left out', panelOf(nullRatio, 'uk').includes('300 / 0') && !panelOf(nullRatio, 'uk').includes('Advance/decline ratio'))
  hpx('market: ad_ratio null → US ratio cell empty', rowOf(nullRatio, 'Nasdaq common stocks').endsWith('<td></td></tr>') && rowOf(nullRatio, 'Nasdaq common stocks').includes('3,400 / 0'))
  const noNse = mkOf(null, H.breadth)
  hpx('market: no NSE row, US/UK present → section still shows', noNse.includes('hp-market-h') && !noNse.includes('India (NSE)') && noNse.includes('hp-mk-us') && noNse.includes('hp-mk-uk'))
  const big = panelOf(mkOf(null, [{ market: 'US_NYSE', trade_date: '2026-12-05', universe: 250000, advances: 123456, declines: 100000, unchanged: 0, ad_ratio: 1.23 }]), 'us')
  hpx('market: US/UK use western digit grouping', big.includes('123,456 / 100,000'))
  hpx('market: latestBreadth keys every market', JSON.stringify(Object.keys(breadthLib.latestBreadth([]))) === JSON.stringify(['US_SP500', 'US_NYSE', 'US_NASDAQ', 'UK_FTSE350']))
  hpx('market: India keeps Indian grouping', mkOf({ ...H.market, advances: 123456 }, []).includes('1,23,456'))
  // Library with the live count; sectors link to ?sector=.
  hpx('library: live study count', /hp-lib[\s\S]*?3 studies/.test(hp))
  const secs = sect(hp, /<ul class="hp-sectors[\s\S]*?<\/ul>/)
  hpx('sectors: ?sector= links + More', /href="\/company\?sector=[a-z0-9-]+"/.test(secs) && secs.includes('href="/company#sectors"'))
  // Updates: site_content title, safe links only.
  const up = sect(hp, /<section[^>]*aria-labelledby="updates"[\s\S]*?<\/section>/)
  hpx('updates: rows with study names', up.includes('Board approves second plant') && up.includes('Example Materials Ltd'))
  hpx('updates: unsafe link not linked', !/href="javascript:/i.test(hp))
  hpx('footer text and links', hp.includes('PineX Research publishes company studies') && hp.includes('href="/disclaimer">Disclaimer<'))
  // Section order + visibility from home.sections.
  const hidden = renderToStaticMarkup(
    createElement(home.HomePage, homeProps(allStudies, { ...homeSite, 'home.sections': { ...H.sections, order: ['market', 'nav_cards'], latest_studies: { visible: false } } })),
  )
  hpx('order: only listed sections, in order', !hidden.includes('hp-latest-sec') && !hidden.includes('hp-sectors') && hidden.indexOf('hp-market-h') < hidden.indexOf('hp-cards'))
  const strip = (s) => ({ ...s, company: { ...s.company, hero_image: null, card_image: null, logo_image: null } })
  const noImg = renderToStaticMarkup(createElement(home.HomePage, homeProps(allStudies.map(strip), { ...homeSite, 'home.hero': { ...H.hero, image: null } })))
  writeFileSync(resolve(OUT_DIR, 'study-preview-homepage-noimages.html'), page('homepage, no images — preview', noImg, css + homeCss), 'utf8')
  checkMarkup('homepage-noimg', noImg)
  hpx('no images: no <img>, rows still render', !/<img\b/.test(noImg) && (noImg.match(/class="hp-row"/g) || []).length === 3)

  console.log('\nStudy render test')
  for (const s of sizes) {
    console.log(
      `  ${s.name.padEnd(10)} markup ${(s.markup / 1024).toFixed(1).padStart(6)} KB · page ${(s.total / 1024)
        .toFixed(1)
        .padStart(6)} KB · gzip ${(s.gzip / 1024).toFixed(1).padStart(5)} KB  → ${s.file}`,
    )
  }
} catch (e) {
  fail('harness', e?.stack || String(e))
} finally {
  await server.close()
}

if (failures.length) {
  console.error(`\nFAILED (${failures.length}):`)
  for (const f of failures) console.error(`  ✗ ${f}`)
  exitCode = 1
} else {
  console.log('\nAll checks passed.')
}
process.exit(exitCode)
