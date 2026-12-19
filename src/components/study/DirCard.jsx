/**
 * DirCard — one study as an image-led card, the whole card one link to
 * /company/<slug>. Used by the /company directory (StudyDirectory) and the
 * studies strip on the app's /home. Pure, props-only (SSR-safe).
 *
 * company  study_companies row with card_image / hero_image media objects
 * dial     the study's first dial (studyDials row) or null
 * labels   site_content 'site.labels' ({ min_read, updated })
 * lead     the full-width first study: h2 = card_title → headline → name,
 *          16:9 image, fetchpriority high
 * sizes    <img sizes> for the image
 *
 * Image: card_image → hero_image when hasCardMedia passes (a URL and a
 * size; no credit needed, alt falls back to the name), else a DataTile at
 * the same ratio — never an empty box.
 *
 * Layout: image 16:9 with the title on a soft gradient (a DataTile, and
 * the title below it, when there is no image) · sector chip + ticker ·
 * one-line hook (lead: the summary) · one figure · updated date + read
 * time. fresh: newResults() — a "New results" tag. The whole card lifts 2px on hover (study.css).
 */
import { hasText } from './data.js'
import { formatDate, isoDate } from './format.js'
import { fillTemplate, hasCardMedia, mediaSources, objectPosition, studyHref } from './media.js'
import DataTile from './DataTile.jsx'
import { enAttr, t, uiPrefix } from './uiText.js'

const pick = (...vals) => vals.find((v) => hasText(v)) ?? null

export function CardImage({ media, alt, sizes, priority }) {
  const { fallback, sources } = mediaSources(media)
  const img = (
    <img
      src={fallback.src}
      srcSet={fallback.srcSet}
      sizes={fallback.srcSet ? sizes : undefined}
      alt={alt}
      width={media.width}
      height={media.height}
      loading={priority ? undefined : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      style={{ objectPosition: objectPosition(media) }}
    />
  )
  return (
    <div className="dc-img">
      {sources.length ? (
        <picture>
          {sources.map((s) => (
            <source key={s.type} type={s.type} srcSet={s.srcSet} sizes={sizes} />
          ))}
          {img}
        </picture>
      ) : (
        img
      )}
    </div>
  )
}

/** The card's image: the media object it will show, or null (→ DataTile). */
function cardImage(company) {
  const c = company || {}
  return [c.card_image, c.hero_image].find((m) => hasCardMedia(m, c.name)) || null
}

export default function DirCard({ company, dial, labels, lead = false, sizes, headingLevel, fresh }) {
  const c = company || {}
  const href = c.slug ? `${uiPrefix()}${studyHref(c.slug)}` : null
  if (!href || !hasText(c.name)) return null
  const image = cardImage(c)
  const sector = pick(c.sector, c.industry)
  const code = [c.ticker, c.exchange].filter((x) => hasText(x)).join(' · ')
  // Lead: the headline is the title, the summary sits below it.
  // Others: the name is the title, the headline is a one-line hook.
  const title = lead ? pick(c.card_title, c.headline, c.name) : c.name
  const hook = lead ? null : pick(c.card_title, c.headline, c.card_summary, c.story_hook)
  const summary = lead ? pick(c.card_summary, c.story_hook) : null
  const readTime = fillTemplate(labels?.min_read, c.read_time_minutes)
  const updated = c.updated_at || c.reviewed_at || c.published_at
  const showUpdated = updated && hasText(labels?.updated)
  const H = headingLevel ? `h${headingLevel}` : lead ? 'h2' : 'h3'
  const imgSizes = sizes || (lead ? '(min-width: 1040px) 60vw, 100vw' : '(min-width: 1040px) 33vw, (min-width: 640px) 50vw, 100vw')
  const heading = <H className="dc-t">{title}</H>

  return (
    <a className={`dc${lead ? ' is-lead' : ''}${image ? ' has-img' : ''}`} href={href}>
      <div className="dc-media">
        {image ? (
          <CardImage media={image} alt={pick(image.alt_text, c.name)} sizes={imgSizes} priority={lead} />
        ) : (
          <DataTile code={pick(c.ticker, c.name)} dial={dial} wide className="dc-tile" />
        )}
        {image && <div className="dc-over">{heading}</div>}
      </div>
      <div className="dc-body">
        {(sector || code || fresh) && (
          <p className="dc-sm">
            {fresh && <span className="dc-new">{typeof fresh === 'string' ? `${t('new_results')}: ${fresh}` : t('new_results')}</span>}
            {sector && <span className="dc-chip">{sector}</span>}
            {code && <span className="k">{code}</span>}
          </p>
        )}
        {!image && heading}
        {hook && <p className="dc-hl">{hook}</p>}
        {summary && <p className="dc-sum">{summary}</p>}
        {dial && hasText(dial.value_text) && (
          <p className="dc-fig">
            <b>{dial.value_text}</b> <span {...enAttr(dial, 'label')}>{dial.label}</span>
          </p>
        )}
        {(readTime || showUpdated) && (
          <p className="dc-meta">
            {showUpdated && (
              <>
                {`${labels.updated} `}
                <time dateTime={isoDate(updated)}>{formatDate(updated)}</time>
              </>
            )}
            {readTime && showUpdated ? ' · ' : null}
            {readTime}
          </p>
        )}
      </div>
    </a>
  )
}
