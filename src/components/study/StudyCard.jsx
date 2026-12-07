/**
 * StudyCard — one study in a grid (homepage, series pages).
 *
 * study   study_companies row with card_image / hero_image media objects,
 *         plus optional first_dial (studyDials row) added by the caller
 * labels  site_content 'site.labels' ({ min_read: '{n} min read' })
 * headingLevel  3 by default (cards sit under an h2)
 * lead    the wide first card of the homepage grid (taller image)
 *
 * Title:   card_title → headline → name
 * Summary: card_summary → summary
 * Image:   card_image → hero_image → DataTile (never an empty box)
 * Order:   image · label · sector · country · title · summary · one headline
 *          figure (first dial) · meta + updated date. With an image, the
 *          title sits on the image over a soft gradient and the whole card
 *          is the link (study.css: grid overlay + stretched link).
 */
import { hasText } from './data.js'
import { formatDate, isoDate } from './format.js'
import { countryName } from './labels.js'
import { fillTemplate, hasMedia, studyHref } from './media.js'
import DataTile from './DataTile.jsx'
import MediaFigure from './MediaFigure.jsx'

const pick = (...vals) => vals.find((v) => hasText(v)) ?? null

export default function StudyCard({ study, labels, headingLevel = 3, lead = false }) {
  const s = study || {}
  const title = pick(s.card_title, s.headline, s.name)
  const href = studyHref(s.slug)
  if (!title || !href) return null
  const summary = pick(s.card_summary, s.summary)
  const readTime = fillTemplate(labels?.min_read, s.read_time_minutes)
  const H = headingLevel === 2 ? 'h2' : 'h3'
  const meta = [s.name !== title ? s.name : null, readTime].filter(Boolean)
  const chips = [s.sector, countryName(s.country)].filter((x) => hasText(x))
  const image = [s.card_image, s.hero_image].find((m) => hasMedia(m))
  const dial = s.first_dial || null
  const updated = s.updated_at || s.reviewed_at || s.published_at
  const showUpdated = updated && hasText(labels?.updated)

  return (
    <article className={`st-study-card${lead ? ' is-lead' : ''}`}>
      {image ? (
        <MediaFigure media={image} sizes={lead ? '(min-width: 1040px) 680px, 100vw' : '(min-width: 1040px) 340px, (min-width: 640px) 50vw, 100vw'} />
      ) : (
        <DataTile code={pick(s.ticker, s.name)} dial={dial} wide={lead} />
      )}
      {hasText(s.label) && <p className="st-label">{s.label}</p>}
      {chips.length > 0 && <p className="st-chips">{chips.join(' · ')}</p>}
      <H>
        <a href={href}>{title}</a>
      </H>
      {summary && <p className="st-small">{summary}</p>}
      {dial && (
        <p className="st-figure">
          <b>{dial.value_text}</b> <span>{dial.label}</span>
        </p>
      )}
      {(meta.length > 0 || showUpdated) && (
        <p className="st-meta">
          {meta.join(' · ')}
          {meta.length > 0 && showUpdated ? ' · ' : null}
          {showUpdated && (
            <>
              {`${labels.updated} `}
              <time dateTime={isoDate(updated)}>{formatDate(updated)}</time>
            </>
          )}
        </p>
      )}
    </article>
  )
}
