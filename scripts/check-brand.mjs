#!/usr/bin/env node
// ─────────────────────────────────────────────────────────────────
// check-brand.mjs — keep the brand in ONE place (src/brand.js).
//
//   node scripts/check-brand.mjs --source   before the build (prebuild)
//   node scripts/check-brand.mjs --dist     after the build (postbuild)
//   node scripts/check-brand.mjs            both
//
// --source  Parses the code that ships (src/, netlify/functions,
//           netlify/edge-functions, scripts/prerender_studies.mjs) and
//           index.html. Fails on any user-visible string (string
//           literal, template text, JSX text) that spells the brand
//           name or domain, current or former, outside src/brand.js.
//           Comments, import paths, object keys and lowercase internal
//           identifiers (pinex_lang, pinex:points-awarded, pinex-dot,
//           calc_by_pinex …) are allowed: they are never shown.
//
// --dist    Greps the built site for FORMER names / domains (the list
//           below) that differ from the current BRAND values. With the
//           current name still PineX this finds nothing by design; after
//           a rename it catches every leftover (stale generated files,
//           missed copy). The current name in dist is expected: that is
//           brand.js being rendered.
//
// See docs/RENAME.md.
// ─────────────────────────────────────────────────────────────────
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BRAND } from '../src/brand.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(path.join(ROOT, 'package.json'))
const { parse } = require('@babel/parser')
const traverse = require('@babel/traverse').default

// Every name / domain the product has shipped under. On a rename, leave
// the old values here: they are what --dist looks for.
const FORMER_NAMES = ['PineX']
const FORMER_DOMAINS = ['pinex.in']

const mode = process.argv.includes('--source') ? 'source' : process.argv.includes('--dist') ? 'dist' : 'both'
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Name variants that would show on screen: as written, UPPERCASE and
// Capitalised (PineX / PINEX / Pinex). All-lowercase is left out on
// purpose — that is the storage / CSS / event identifier space.
function nameVariants(names) {
  const out = new Set()
  for (const n of names) {
    if (!n) continue
    out.add(n)
    out.add(n.toUpperCase())
    out.add(n.charAt(0).toUpperCase() + n.slice(1).toLowerCase())
  }
  return [...out].filter((v) => v !== v.toLowerCase())
}
function buildRe(names, domains) {
  const parts = [
    // Not preceded by a letter, digit or _ (so ACCENT_PINEX, an
    // identifier, is not a hit); not followed by a lowercase letter.
    ...nameVariants(names).map((n) => `(?<![A-Za-z0-9_])${escRe(n)}(?![a-z])`),
    ...domains.filter(Boolean).map((d) => `(?<![a-z0-9-])${escRe(d)}`),
  ]
  return parts.length ? new RegExp(parts.join('|'), 'g') : null
}
const domainCI = (re) => re && new RegExp(re.source, 'gi')

const findings = []
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/')

// ── --source ───────────────────────────────────────────────────────
function walk(dir, exts, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, exts, out)
    else if (exts.some((x) => e.name.endsWith(x))) out.push(p)
  }
  return out
}

function checkSource() {
  const names = [...new Set([BRAND.name, BRAND.shortName, BRAND.legalName, ...FORMER_NAMES])]
  const domains = [...new Set([BRAND.domain, ...FORMER_DOMAINS])]
  const caseRe = buildRe(names, [])
  const domRe = domainCI(buildRe([], domains))
  const hits = (text) => {
    const m = []
    for (const re of [caseRe, domRe]) {
      if (!re) continue
      re.lastIndex = 0
      let x
      while ((x = re.exec(text))) m.push(x[0])
    }
    return m
  }

  const brandFile = path.join(ROOT, 'src', 'brand.js')
  const files = [
    ...walk(path.join(ROOT, 'src'), ['.js', '.jsx', '.mjs']),
    ...walk(path.join(ROOT, 'netlify', 'functions'), ['.js', '.mjs']),
    ...walk(path.join(ROOT, 'netlify', 'edge-functions'), ['.js', '.mjs']),
    path.join(ROOT, 'scripts', 'prerender_studies.mjs'),
  ].filter((f) => f !== brandFile)

  for (const file of files) {
    const code = fs.readFileSync(file, 'utf8')
    if (!hits(code).length) continue // fast path: no candidate anywhere
    let ast
    try {
      ast = parse(code, { sourceType: 'module', plugins: ['jsx'], allowReturnOutsideFunction: true })
    } catch (e) {
      findings.push(`${rel(file)}: could not parse (${e.message}) — check by hand`)
      continue
    }
    const report = (node, text) => {
      for (const h of hits(text)) findings.push(`${rel(file)}:${node.loc.start.line}: "${h}" in ${JSON.stringify(text.trim().slice(0, 90))}`)
    }
    traverse(ast, {
      StringLiteral(p) {
        const par = p.parent
        if (par.type === 'ImportDeclaration' || par.type === 'ExportNamedDeclaration' || par.type === 'ExportAllDeclaration') return
        if (par.type === 'ObjectProperty' && par.key === p.node && !par.computed) return
        if (par.type === 'CallExpression' && ((par.callee.type === 'Identifier' && par.callee.name === 'require') || par.callee.type === 'Import')) return
        report(p.node, p.node.value)
      },
      TemplateElement(p) { report(p.node, p.node.value.cooked ?? p.node.value.raw) },
      JSXText(p) { report(p.node, p.node.value) },
    })
  }

  // index.html: everything outside <!-- comments --> is shipped.
  const indexPath = path.join(ROOT, 'index.html')
  // Blank out comments (keeping line breaks so line numbers stay right).
  const blank = (m) => m.replace(/[^\n]/g, ' ')
  const html = fs.readFileSync(indexPath, 'utf8')
    .replace(/<!--[\s\S]*?-->/g, blank)
    .replace(/^\s*\/\/.*$/gm, blank)
  html.split('\n').forEach((line, i) => {
    for (const h of hits(line)) findings.push(`index.html:${i + 1}: "${h}"`)
  })

  // Static files copied verbatim into dist that name the site origin.
  for (const f of ['public/robots.txt', 'public/sitemap.xml']) {
    const p = path.join(ROOT, f)
    if (!fs.existsSync(p)) continue
    fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
      for (const h of hits(line)) findings.push(`${f}:${i + 1}: "${h}" — use {{brand_url}}`)
    })
  }
}

// ── --dist ─────────────────────────────────────────────────────────
function checkDist() {
  const dist = path.join(ROOT, 'dist')
  if (!fs.existsSync(dist)) {
    if (mode === 'dist') findings.push('dist/ not found — run the build first')
    return
  }
  const currentNames = new Set(nameVariants([BRAND.name, BRAND.shortName, BRAND.legalName]))
  const formerNames = nameVariants(FORMER_NAMES).filter((n) => !currentNames.has(n))
  const formerDomains = FORMER_DOMAINS.filter((d) => d.toLowerCase() !== BRAND.domain.toLowerCase())
  const caseRe = buildRe(formerNames, [])
  const domRe = domainCI(buildRe([], formerDomains))
  if (!caseRe && !domRe) return // still on the original name: nothing to look for

  for (const file of walk(dist, ['.html', '.js', '.mjs', '.json', '.webmanifest', '.xml', '.txt', '.css', '.svg'])) {
    if (file.endsWith('.map')) continue
    const text = fs.readFileSync(file, 'utf8')
    for (const re of [caseRe, domRe]) {
      if (!re) continue
      re.lastIndex = 0
      let x
      let n = 0
      while ((x = re.exec(text)) && n < 20) {
        n++
        const ctx = text.slice(Math.max(0, x.index - 50), x.index + x[0].length + 40).replace(/\s+/g, ' ')
        findings.push(`${rel(file)}: "${x[0]}" … ${ctx}`)
      }
    }
  }
}

if (mode !== 'dist') checkSource()
if (mode !== 'source') checkDist()

if (findings.length) {
  console.error(`\n[check-brand] ${findings.length} hard-coded brand reference(s) found. Use BRAND from src/brand.js (or {{brand}} in stored copy). See docs/RENAME.md.\n`)
  for (const f of findings.slice(0, 200)) console.error('  ' + f)
  if (findings.length > 200) console.error(`  … and ${findings.length - 200} more`)
  process.exit(1)
}
console.log(`[check-brand] ok (${mode}) — brand: ${BRAND.name} / ${BRAND.domain}`)
