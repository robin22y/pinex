import { arr } from './data.js'
import { studyHref } from './media.js'
import { studyDials } from './charts/dials.js'

export const byNewest = (a, b) => String(b.company?.updated_at || '').localeCompare(String(a.company?.updated_at || ''))

/** home.hero.study_company_id → newest featured → newest published. */
export function featuredStudy(studies, hero) {
  const list = arr(studies).filter((s) => s?.company?.slug).slice().sort(byNewest)
  const id = hero?.study_company_id
  return (id && list.find((s) => s.company.id === id)) || list.find((s) => s.company.featured) || list[0] || null
}

export const ROTATE_MAX = 8
export const ROTATE_SECONDS = { min: 4, max: 30, def: 7 }

/** Seconds per slide: home.hero.rotate_seconds clamped to 4–30 (default 7). */
export function rotateSeconds(hero) {
  const n = Math.round(Number(hero?.rotate_seconds))
  return Number.isFinite(n) && n > 0 ? Math.min(ROTATE_SECONDS.max, Math.max(ROTATE_SECONDS.min, n)) : ROTATE_SECONDS.def
}

/**
 * The studies the homepage feature card rotates through, first one shown
 * without JS. home.hero.rotate:
 *   'featured' (default) — studies ticked Featured; with fewer than two
 *                ticked, the newest published studies instead
 *   'all'      — every published study, newest first
 *   'off'      — just featuredStudy()
 * The pinned study (home.hero.study_company_id) always comes first. At most
 * ROTATE_MAX slides.
 */
export function featuredStudies(studies, hero) {
  const first = featuredStudy(studies, hero)
  if (!first) return []
  const mode = hero?.rotate === 'off' || hero?.rotate === 'all' ? hero.rotate : 'featured'
  if (mode === 'off') return [first]
  const list = arr(studies).filter((s) => s?.company?.slug).slice().sort(byNewest)
  const ticked = list.filter((s) => s.company.featured)
  const pool = mode === 'all' || ticked.length < 2 ? list : ticked
  return [first, ...pool.filter((s) => s !== first)].slice(0, ROTATE_MAX)
}

/**
 * Ticker items: one per study with a page and at least one dial —
 * { slug, href, code: ticker or name, dials: first 2 dials }.
 */
export function homeTapeItems(studies) {
  return arr(studies)
    .filter((s) => s?.company?.slug)
    .map((s) => ({ slug: s.company.slug, href: studyHref(s.company.slug), code: s.company.ticker || s.company.name, dials: studyDials(s).slice(0, 2) }))
    .filter((it) => it.href && it.dials.length)
}
