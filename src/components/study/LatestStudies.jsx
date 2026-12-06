/**
 * LatestStudies — titled grid of StudyCards.
 * title comes from site_content 'home.sections'.latest_studies.title; the
 * caller checks its `visible` flag. Renders nothing without studies.
 *
 * lead      the first card spans two columns with a taller image (homepage)
 * more      { label, href } link after the grid (e.g. "All studies" → /company)
 */
import { arr, hasText } from './data.js'
import StudyCard from './StudyCard.jsx'

export default function LatestStudies({ title, studies, labels, lead = false, more }) {
  const rows = arr(studies).filter((s) => s?.slug)
  if (!rows.length) return null
  return (
    <section className="st-section st-latest" aria-labelledby={hasText(title) ? 'st-latest-h' : undefined}>
      {hasText(title) && <h2 id="st-latest-h">{title}</h2>}
      <ul className={`st-grid${lead ? ' has-lead' : ''}`}>
        {rows.map((s, i) => (
          <li key={s.id ?? s.slug} className={lead && i === 0 ? 'is-lead' : undefined}>
            <StudyCard study={s} labels={labels} headingLevel={hasText(title) ? 3 : 2} lead={lead && i === 0} />
          </li>
        ))}
      </ul>
      {more && hasText(more.label) && hasText(more.href) && (
        <p className="st-more">
          <a href={more.href}>{more.label} →</a>
        </p>
      )}
    </section>
  )
}
