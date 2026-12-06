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
 * Grid order: image · ticker/exchange/sector · h3 name · headline (2 lines)
 * · summary (3 lines) · one figure (value in amber, label muted) · meta.
 */
import { hasText } from './data.js'
import { formatDate, isoDate } from './format.js'
import { fillTemplate, hasCardMedia, mediaSources, objectPosition, studyHref } from './media.js'
import DataTile from './DataTile.jsx'
import { enAttr, uiPrefix } from './uiText.js'

const pick = (...vals) => vals.find((v) => hasText(v)) ?? null

function CardImage({ media, alt, sizes, priority }) {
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

export default function DirCard({ company, dial, labels, lead = false, sizes, headingLevel }) {
  const c = company || {}
  const href = c.slug ? `${uiPrefix()}${studyHref(c.slug)}` : null
  if (!href || !hasText(c.name)) return null
  const image = cardImage(c)
  const line = [c.exchange, c.sector || c.industry].filter((x) => hasText(x)).join(' · ')
  const headline = lead ? pick(c.card_title, c.headline, c.name) : pick(c.card_title, c.headline)
  const summary = pick(c.card_summary, c.story_hook)
  const readTime = fillTemplate(labels?.min_read, c.read_time_minutes)
  const updated = c.updated_at || c.reviewed_at || c.published_at
  const showUpdated = updated && hasText(labels?.updated)
  const H = headingLevel ? `h${headingLevel}` : lead ? 'h2' : 'h3'
  const imgSizes = sizes || (lead ? '(min-width: 1040px) 60vw, 100vw' : '(min-width: 1040px) 33vw, (min-width: 640px) 50vw, 100vw')

  return (
    <a className={`dc${lead ? ' is-lead' : ''}`} href={href}>
      {image ? (
        <CardImage media={image} alt={pick(image.alt_text, c.name)} sizes={imgSizes} priority={lead} />
      ) : (
        <DataTile code={pick(c.ticker, c.name)} dial={dial} wide className="dc-tile" />
      )}
      <div className="dc-body">
        <p className="dc-sm">
          {hasText(c.ticker) && <span className="k">{c.ticker}</span>}
          {line && <span className="f">{line}</span>}
        </p>
        {lead ? (
          <H className="dc-t">{headline}</H>
        ) : (
          <>
            <H className="dc-t">{c.name}</H>
            {headline && <p className="dc-hl">{headline}</p>}
          </>
        )}
        {summary && <p className="dc-sum">{summary}</p>}
        {dial && hasText(dial.value_text) && (
          <p className="dc-fig">
            <b>{dial.value_text}</b> <span {...enAttr(dial, 'label')}>{dial.label}</span>
          </p>
        )}
        {(readTime || showUpdated) && (
          <p className="dc-meta">
            {readTime}
            {readTime && showUpdated ? ' · ' : null}
            {showUpdated && (
              <>
                {`${labels.updated} `}
                <time dateTime={isoDate(updated)}>{formatDate(updated)}</time>
              </>
            )}
          </p>
        )}
      </div>
    </a>
  )
}
