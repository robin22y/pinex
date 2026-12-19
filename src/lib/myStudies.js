// myStudies — the reader's followed / saved studies, shared with the
// static study pages (scripts/static/my-studies.js uses the same
// localStorage key and format) and, when signed in, the account
// (Netlify function my-studies, table reader_studies).
//
// localStorage[KEY] = { items: { <slug>: { n: name, f: followed ms | 0, s: saved ms | 0, c: changed ms } } }
import { storageKey } from '../brand.js'
import { supabase } from './supabase'

export const MY_STUDIES_KEY = storageKey('mystudies', '-')
const FN = '/.netlify/functions/my-studies'

export function readMyStudies() {
  try {
    const j = JSON.parse(localStorage.getItem(MY_STUDIES_KEY) || '{}')
    return j && j.items && typeof j.items === 'object' ? j : { items: {} }
  } catch {
    return { items: {} }
  }
}

function writeMyStudies(j) {
  try {
    localStorage.setItem(MY_STUDIES_KEY, JSON.stringify(j))
  } catch {
    /* storage blocked */
  }
}

/** Turn one study's follow ('f') or save ('s') on or off. */
export function setMyStudy(slug, name, k, on) {
  const j = readMyStudies()
  const now = Date.now()
  const it = j.items[slug] || { n: name || slug, f: 0, s: 0, c: 0 }
  it[k] = on ? now : 0
  it.c = now
  j.items[slug] = it
  writeMyStudies(j)
  return j
}

const ms = (v) => (v ? new Date(v).getTime() || 0 : 0)

/** Merge the account's rows into the browser list: the newer change wins. */
export function mergeRows(j, rows) {
  const out = { items: { ...j.items } }
  for (const r of rows || []) {
    const c = ms(r.changed_at)
    const cur = out.items[r.slug]
    if (!cur || cur.c <= c) out.items[r.slug] = { n: r.name || cur?.n || r.slug, f: ms(r.follow_at), s: ms(r.save_at), c }
  }
  return out
}

/**
 * Send the browser list to the account and take the merged list back.
 * Resolves the new list, or null when signed out or the sync failed
 * (the browser list is kept either way).
 */
export async function syncMyStudies() {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  if (!token || data.session.user?.is_anonymous) return null
  const j = readMyStudies()
  const items = Object.entries(j.items).map(([slug, x]) => ({ slug, name: x.n, follow_at: x.f || null, save_at: x.s || null, changed_at: x.c }))
  try {
    const r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ items }) })
    if (!r.ok) return null
    const a = await r.json()
    const merged = mergeRows(readMyStudies(), a.items)
    writeMyStudies(merged)
    return merged
  } catch {
    return null
  }
}

export const READING_KEY = storageKey('reading', '-')

/** Studies left part-way (5–89% read, last 30 days), newest first. Kept in this browser only. */
export function readInProgress() {
  try {
    const r = JSON.parse(localStorage.getItem(READING_KEY) || '{}') || {}
    const month = 30 * 24 * 60 * 60 * 1000
    return Object.entries(r)
      .map(([slug, x]) => ({ slug, ...x }))
      .filter((x) => x.p >= 5 && x.p < 90 && Date.now() - x.at < month && typeof x.u === 'string' && x.u.startsWith('/') && !x.u.startsWith('//'))
      .sort((a, b) => b.at - a.at)
  } catch {
    return []
  }
}
