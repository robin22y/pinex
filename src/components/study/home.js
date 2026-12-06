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
