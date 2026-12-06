/**
 * Non-blocking content check: whole-word scan for advice-like language.
 * Longer phrases are listed first so "strong buy" is reported once, not
 * also as "buy".
 */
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
export const HOME_BLOCKED_TERMS = [
  'target prices', 'target price', 'share prices', 'share price', 'market caps', 'market cap',
  'valuations', 'valuation', 'buying', 'selling', 'buys', 'sells', 'buy', 'sell',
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
