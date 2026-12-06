import { arr } from './data.js'

export const byNewest = (a, b) => String(b.company?.updated_at || '').localeCompare(String(a.company?.updated_at || ''))

/** home.hero.study_company_id → newest featured → newest published. */
export function featuredStudy(studies, hero) {
  const list = arr(studies).filter((s) => s?.company?.slug).slice().sort(byNewest)
  const id = hero?.study_company_id
  return (id && list.find((s) => s.company.id === id)) || list.find((s) => s.company.featured) || list[0] || null
}
