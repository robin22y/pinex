#!/usr/bin/env node
// check-homepage-words.mjs — postbuild: fail if the built homepage
// (dist/studies-home.html) shows any word in src/lib/bannedWords.js.
// Scans visible text, alt / title / aria-label / placeholder attributes
// and JSON-LD; skips other <script> and <style> blocks (code, not copy).
//
//   node scripts/check-homepage-words.mjs [file …]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { bannedWordRe } from '../src/lib/bannedWords.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const files = process.argv.slice(2).length ? process.argv.slice(2) : [path.join(ROOT, 'dist/studies-home.html')]

const decode = (s) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;|&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')

export function visibleText(html) {
  const ld = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1])
  const attrs = [...html.matchAll(/\s(?:alt|title|aria-label|placeholder|content)="([^"]*)"/gi)].map((m) => m[1])
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
  return decode([body, ...attrs, ...ld].join('\n'))
}

let bad = 0
for (const f of files) {
  if (!fs.existsSync(f)) {
    console.error(`check-homepage-words: ${path.relative(ROOT, f)} not found — run the build first.`)
    process.exit(1)
  }
  const text = visibleText(fs.readFileSync(f, 'utf8'))
  for (const m of text.matchAll(bannedWordRe())) {
    bad++
    const at = m.index
    console.error(`  ${path.relative(ROOT, f)}: "${m[0]}" … ${text.slice(Math.max(0, at - 50), at + 50).replace(/\s+/g, ' ').trim()}`)
  }
}
if (bad) {
  console.error(`check-homepage-words: ${bad} banned word(s) on the homepage (list: src/lib/bannedWords.js).`)
  process.exit(1)
}
console.log(`check-homepage-words: ok (${files.length} file${files.length > 1 ? 's' : ''})`)
