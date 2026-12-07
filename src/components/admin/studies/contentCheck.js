/**
 * Non-blocking content check: whole-word scan for advice-like language.
 * Longer phrases are listed first so "strong buy" is reported once, not
 * also as "buy".
 */
import { HOMEPAGE_BANNED_WORDS } from '../../../lib/bannedWords.js'
export const FLAGGED_TERMS = ['strong buy', 'target price', 'multibagger', 'undervalued', 'buy', 'sell']

const RE = new RegExp(`\\b(${FLAGGED_TERMS.map((t) => t.replace(/ /g, '\\s+')).join('|')})\\b`, 'gi')

/**
 * scanText('Story', text) → [{ where, term, excerpt }]
 */
export function scanText(where, text) {
  if (typeof text !== 'string' || !text) return []
  const hits = []
  for (const m of text.matchAll(RE)) {
    const start = Math.max(0, m.index - 30)
    const end = Math.min(text.length, m.index + m[0].length + 30)
    hits.push({
      where,
      term: m[0].toLowerCase().replace(/\s+/g, ' '),
      excerpt: `${start > 0 ? '…' : ''}${text.slice(start, end).replace(/\s+/g, ' ')}${end < text.length ? '…' : ''}`,
    })
  }
  return hits
}

/** Scan several fields: fields = { key: label }. */
export function scanFields(obj, fields, prefix = '') {
  return Object.entries(fields).flatMap(([key, label]) => scanText(prefix ? `${prefix} · ${label}` : label, obj?.[key]))
}

/**
 * Blocking check for the homepage (Publish homepage refuses while any hit
 * remains): words the homepage must never use, plus the site owner's
 * personal names. Names come from VITE_OWNER_NAMES (comma-separated, set in
 * .env / Netlify) so no name is written into the code.
 */
// The spec's homepage list (src/lib/bannedWords.js, also checked in the
// build) plus the older price / valuation terms.
export const HOME_BLOCKED_TERMS = [
  'target prices', 'target price', 'share prices', 'share price', 'market caps', 'market cap',
  'valuations', 'valuation', 'buying', 'selling', 'buys', 'sells',
  ...HOMEPAGE_BANNED_WORDS,
  'signals', 'targets', 'ratings', 'recommendations', 'entries', 'holds',
]

export const OWNER_NAMES = String(import.meta.env.VITE_OWNER_NAMES || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')

function blockedRe(names) {
  const terms = [...HOME_BLOCKED_TERMS, ...names].sort((a, b) => b.length - a.length)
  return new RegExp(`\\b(${terms.map(esc).join('|')})\\b`, 'gi')
}

/**
 * blockedHits([[where, text], …], names?) → [{ where, term, excerpt }]
 * names defaults to OWNER_NAMES.
 */
export function blockedHits(fields, names = OWNER_NAMES) {
  const re = blockedRe(names)
  const hits = []
  for (const [where, text] of fields) {
    if (typeof text !== 'string' || !text) continue
    for (const m of text.matchAll(re)) {
      const start = Math.max(0, m.index - 30)
      const end = Math.min(text.length, m.index + m[0].length + 30)
      hits.push({
        where,
        term: m[0].toLowerCase().replace(/\s+/g, ' '),
        excerpt: `${start > 0 ? '…' : ''}${text.slice(start, end).replace(/\s+/g, ' ')}${end < text.length ? '…' : ''}`,
      })
    }
  }
  return hits
}

/**
 * Local-language check for translations (Malayalam etc.): the words listed
 * in site_content 'i18n.<lang>.banned_words'. Substring match — \b word
 * boundaries do not work for Indic scripts — so list whole verb forms
 * (വാങ്ങുക), never a stem that also starts neutral words (വിൽപ്പന, "sales",
 * must stay allowed). The English checks above are unchanged.
 *
 * localBannedHits([[where, text], …], words) → [{ where, term, excerpt }]
 */
export function localBannedHits(fields, words) {
  const list = [...new Set((words || []).map((w) => String(w).trim()).filter(Boolean))].sort((a, b) => b.length - a.length)
  const hits = []
  if (!list.length) return hits
  for (const [where, text] of fields) {
    if (typeof text !== 'string' || !text) continue
    const seen = []
    for (const w of list) {
      let i = text.indexOf(w)
      while (i >= 0) {
        // A shorter word inside a longer hit is reported once (as the longer one).
        if (!seen.some(([a, b]) => i >= a && i < b)) {
          seen.push([i, i + w.length])
          const start = Math.max(0, i - 30)
          const end = Math.min(text.length, i + w.length + 30)
          hits.push({ where, term: w, excerpt: `${start > 0 ? '…' : ''}${text.slice(start, end).replace(/\s+/g, ' ')}${end < text.length ? '…' : ''}` })
        }
        i = text.indexOf(w, i + w.length)
      }
    }
  }
  return hits
}
