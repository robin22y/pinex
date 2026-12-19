/**
 * homeConfig.js — defaults and data helpers for the static homepage
 * (HomePage.jsx), shared with the admin Homepage tab and the prerender.
 *
 * Every piece of copy here is a DEFAULT: site_content values win, and
 * these only fill keys that are missing or empty.
 */
import { BRAND } from '../../brand.js'
import { NAV_CARDS } from '../../config/nav.js'
import { arr, hasText } from './data.js'
import { byNewest } from './home.js'

// home.hero — the intro copy (headline / supporting). The featured-study
// fields (study_company_id, eyebrow, headline_override, …) live in the
// same key and drive the desktop feature card.
// Redesign (Dec 2026): the hero makes one promise and asks for one step.
// {minutes} in the headline is the typical read time of the published
// studies (median of read_time_minutes, heroHeadline() below); with no read
// times the sentence is dropped rather than guessed.
export const HERO_DEFAULTS = {
  kicker: 'Company studies from primary filings',
  headline: 'Understand a company in {minutes} minutes. From its filings, not headlines.',
  supporting: `${BRAND.name} reads annual reports, quarterly results and investor presentations, then writes the study, with every figure sourced. No tips.`,
  cta_primary: 'Read a free study',
  cta_secondary: 'Create free account',
  trust_line: 'Free account · No card · Every figure sourced',
  search_placeholder: 'Search company…',
  eyebrow: 'Featured study',
  cta_label: 'Read the study',
}

// home.nav_cards — the section cards under the search box. Which cards,
// their titles, links and order come from src/config/nav.js (items with
// card: true: Companies, Sectors, Insights). Only the subtitles are
// editable: a stored card whose href (or key) matches supplies its
// subtitle; otherwise these defaults apply.
export const NAV_CARD_SUBTITLES = {
  companies: 'Company studies, financials & developments',
  sectors: 'Sector trends & key companies',
  insights: 'Articles, studies & learning resources',
}
export const NAV_CARD_DEFAULTS = NAV_CARDS.map((n) => ({ key: n.key, title: n.label, subtitle: NAV_CARD_SUBTITLES[n.key] || '', href: n.path }))
export const NAV_CARD_ICONS = NAV_CARDS.map((n) => n.key)

// home.library — the Company Research Library card.
export const LIBRARY_DEFAULTS = {
  title: 'Company Research Library',
  text: 'Explore our growing library of in-depth company studies, financial analysis and business updates.',
  button_label: 'Browse Companies',
  href: '/company',
  image_id: null,
}

// home.sections — one entry per section: { visible, title, … }, plus
// `order`, the sections below the hero in page order. A key not in
// `order` is not shown. Older keys (ticker, value_props, popular_series,
// method) still render if an admin adds them back to the order.
export const SECTION_KEYS = ['popular', 'proof', 'nav_cards', 'latest_studies', 'how', 'market', 'library', 'sectors', 'whats_new', 'faq', 'cta', 'popular_series', 'method', 'value_props', 'ticker']
export const SECTION_NAMES = {
  popular: 'Popular',
  proof: 'Proof strip',
  how: 'How it works',
  faq: 'Questions',
  cta: 'Final call to action',
  nav_cards: 'Section cards',
  latest_studies: 'Latest company studies',
  market: 'Market overview',
  library: 'Research library',
  sectors: 'Explore by sector',
  whats_new: 'Updates',
  popular_series: 'Series',
  method: 'Method',
  value_props: 'Value strip',
  ticker: 'Ticker',
}
// Redesign (Dec 2026): proof right under the hero, studies before market
// data, then how it works, questions and one last invitation. Section
// cards and the library banner repeat the header and "View all", so they
// are out of the default order (an admin can add them back).
export const DEFAULT_ORDER = ['popular', 'proof', 'latest_studies', 'how', 'sectors', 'market', 'whats_new', 'faq', 'cta']
export const SECTION_DEFAULTS = {
  popular: { title: 'Popular' },
  proof: {},
  how: {
    title: `How ${BRAND.name} works`,
    steps: [
      { title: 'We read the filings', text: 'Annual reports, quarterly results and investor presentations, from the company itself.' },
      { title: 'We source every figure', text: 'Each number in a study links to the filing it came from, in the Sources list.' },
      { title: 'We update after results', text: 'When new results land, the study is updated and the date at the top changes.' },
    ],
  },
  faq: {
    title: 'Questions',
    items: [
      { q: `Is ${BRAND.name} free?`, a: 'Yes. Every study is free to read, with or without an account. A free account adds Market Tools and a watchlist. There is no paid plan.' },
      { q: 'Is this investment advice?', a: `No. ${BRAND.name} is research and education. It never tells you what to do with any share, and it is not registered with SEBI or the FCA.` },
      { q: 'Where do the figures come from?', a: 'From the company\u2019s own filings: annual reports, quarterly results and investor presentations. Each study lists its sources.' },
      { q: 'How current are the studies?', a: 'Each study shows the date it was last updated and the latest filing it covers.' },
      { q: `Who runs ${BRAND.name}?`, a: 'Robin Abraham. The About page says more.' },
    ],
  },
  cta: {
    title: 'Start with a study.',
    text: 'Pick a company and read it now. No account needed.',
    trust_line: 'Free account · No card · Delete anytime',
  },
  nav_cards: {},
  latest_studies: { title: 'Latest Company Studies', more_label: 'View all', limit: 6 },
  market: { title: 'Market Overview', more_label: 'More market data', more_href: '/home' },
  library: {},
  sectors: { title: 'Explore by Sector', more_label: 'More' },
  whats_new: { title: 'Updates', more_label: 'View all', more_href: '/company' },
  popular_series: { title: 'Series' },
  method: {},
  value_props: {},
  ticker: {},
}

// Type labels for Updates rows (site.labels kind_* win).
export const UPDATE_KIND_DEFAULTS = {
  kind_update: 'Study update',
  kind_period_note: 'Quarterly update',
  kind_development: 'Business development',
  kind_published: 'Study published',
}

export const POPULAR_MAX = 6
export const LATEST_MOBILE = 5

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
const fill = (stored, defaults) => {
  const out = { ...defaults, ...obj(stored) }
  for (const [k, v] of Object.entries(defaults)) if (!hasText(String(out[k] ?? '')) && v != null) out[k] = v
  return out
}

/** home.hero with the intro defaults filled in. */
export const heroCopy = (hero) => fill(hero, HERO_DEFAULTS)

/** Median read time (whole minutes) of the published studies, or null. */
export function typicalMinutes(studies) {
  const m = published(studies)
    .map((s) => Number(s.company.read_time_minutes))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b)
  if (!m.length) return null
  const mid = Math.floor(m.length / 2)
  return Math.round(m.length % 2 ? m[mid] : (m[mid - 1] + m[mid]) / 2)
}

/**
 * The hero headline with {minutes} filled in. Without read times, the
 * sentence holding {minutes} is dropped (never a made-up number); if that
 * leaves nothing, the plain default promise is used.
 */
export function heroHeadline(headline, minutes) {
  const h = String(headline || '')
  if (!h.includes('{minutes}')) return h
  if (minutes) return h.replace(/\{minutes\}/g, String(minutes))
  const rest = h.split(/(?<=[.!?])\s+/).filter((x) => !x.includes('{minutes}')).join(' ').trim()
  return rest || 'Understand a company from its filings, not headlines.'
}

/** Distinct markets of the published studies, by country code, most first. */
export function studyMarkets(studies) {
  const m = new Map()
  for (const s of published(studies)) {
    const c = String(s.company.country || '').trim().toUpperCase()
    if (c) m.set(c, (m.get(c) || 0) + 1)
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([code]) => code)
}

/** home.library with defaults filled in (image stays as resolved). */
export const libraryCopy = (lib) => ({ ...fill(lib, LIBRARY_DEFAULTS), image: obj(lib).image || null })

/** home.nav_cards → the config cards, with a stored subtitle where one matches. */
export function navCards(stored) {
  const list = arr(stored).filter((c) => c && c.visible !== false)
  return NAV_CARD_DEFAULTS.map((d) => {
    const hit = list.find((c) => c.key === d.key || c.href === d.href)
    return { ...d, subtitle: hit && hasText(hit.subtitle) ? hit.subtitle : d.subtitle, icon: d.key }
  })
}

/** home.sections → { order: [...visible keys], sec: key → filled settings }. */
export function homeSections(stored) {
  const s = obj(stored)
  const sec = Object.fromEntries(SECTION_KEYS.map((k) => [k, fill(s[k], SECTION_DEFAULTS[k] || {})]))
  const order = (Array.isArray(s.order) && s.order.length ? s.order : DEFAULT_ORDER).filter(
    (k) => SECTION_KEYS.includes(k) && sec[k].visible !== false,
  )
  return { order: [...new Set(order)], sec }
}

const published = (studies) => arr(studies).filter((s) => s?.company?.slug && hasText(s.company.name))

/** Popular chips: home.popular slugs (≤ 6) → featured → newest. Only real studies. */
export function popularStudies(studies, slugs) {
  const list = published(studies).slice().sort(byNewest)
  const bySlug = new Map(list.map((s) => [s.company.slug, s]))
  const picked = arr(slugs).map((x) => bySlug.get(typeof x === 'string' ? x : x?.slug)).filter(Boolean)
  const rest = [...list.filter((s) => s.company.featured), ...list]
  for (const s of rest) {
    if (picked.length >= POPULAR_MAX) break
    if (!picked.includes(s)) picked.push(s)
  }
  return picked.slice(0, POPULAR_MAX).map((s) => s.company)
}

export const sectorOf = (c) => (hasText(c?.sector) ? c.sector.trim() : hasText(c?.industry) ? c.industry.trim() : null)
export const sectorKey = (name) =>
  String(name)
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'x'

/** Sectors of published studies with counts, most studies first. */
export function studySectors(studies) {
  const m = new Map()
  for (const s of published(studies)) {
    const name = sectorOf(s.company)
    if (!name) continue
    const key = sectorKey(name)
    const e = m.get(key) || { key, name, count: 0, studies: [] }
    e.count += 1
    e.studies.push(s.company)
    m.set(key, e)
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

/**
 * Up to `max` other studies to read next: same sector first (newest
 * first), then the newest of the rest. Plain company rows.
 */
export function relatedStudies(studies, company, max = 3) {
  const others = published(studies).filter((s) => s.company.slug !== company?.slug).sort(byNewest)
  const sec = sectorOf(company || {})
  const key = sec ? sectorKey(sec) : null
  const same = key ? others.filter((s) => sectorOf(s.company) && sectorKey(sectorOf(s.company)) === key) : []
  const rest = others.filter((s) => !same.includes(s))
  return [...same, ...rest].slice(0, max).map((s) => s.company)
}

/** The search index the prerender writes to /studies-index.json. */
export function searchIndex(studies) {
  return published(studies).map((s) => {
    const c = s.company
    return {
      n: c.name,
      t: c.ticker || '',
      x: c.exchange || '',
      s: sectorOf(c) || '',
      u: `/company/${encodeURIComponent(c.slug)}`,
      d: String(c.card_summary || c.card_title || c.story_hook || '').slice(0, 160),
      up: String(c.updated_at || c.reviewed_at || c.published_at || '').slice(0, 10),
    }
  })
}

/** The brand line under the logo: BRAND.tagline. */
export const brandLine = () => BRAND.tagline
