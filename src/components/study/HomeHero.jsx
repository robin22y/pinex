/**
 * HomeHero — the featured study at the top of the homepage.
 *
 * Props (no hard-coded text):
 *   hero   site_content 'home.hero' value:
 *          { eyebrow, headline_override, intro_override, cta_label,
 *            image }   ← image is the study_media object resolved from image_id
 *   study  the featured study_companies row (card fields + hero_image / card_image)
 *   dials  the study's dials (studyDials rows); up to 4 show as static ring
 *          links to the study page
 *   labels site_content 'site.labels' ({ min_read, updated }) for the meta line
 *
 * Headline: hero.headline_override → study.headline → study.name.
 * Intro:    hero.intro_override    → study.story_hook → study.summary.
 * Image:    hero.image → study.hero_image → DataTile (first dial).
 * Text panel: eyebrow · h1 · intro · central question · dial rings · CTA · meta.
 * Desktop: image left, text right; mobile: image on top.
 * Renders nothing without a headline.
 */
import { hasText } from './data.js'
import { formatDate, isoDate } from './format.js'
import { fillTemplate, hasMedia, studyHref } from './media.js'
import DataTile from './DataTile.jsx'
import MediaFigure from './MediaFigure.jsx'
import { DialFace } from './Terminal.jsx'

const pick = (...vals) => vals.find((v) => hasText(v)) ?? null

export default function HomeHero({ hero, study, dials, labels }) {
  const h = hero || {}
  const s = study || {}
  const L = labels || {}
  const headline = pick(h.headline_override, s.headline, s.name)
  if (!headline) return null
  const intro = pick(h.intro_override, s.story_hook, s.summary)
  const href = studyHref(s.slug)
  const image = [h.image, s.hero_image].find((m) => hasMedia(m))
  const rings = (dials || []).slice(0, 4)
  const readTime = fillTemplate(L.min_read, s.read_time_minutes)
  const updated = s.updated_at || s.reviewed_at || s.published_at

  return (
    <section className="st-home-hero" aria-labelledby="st-home-hero-h">
      {image ? (
        <MediaFigure media={image} priority sizes="(min-width: 1040px) 600px, 100vw" className="st-home-hero-media" />
      ) : (
        <DataTile code={pick(s.ticker, s.name)} dial={rings[0]} wide className="st-home-hero-media" />
      )}
      <div className="st-home-hero-text">
        {hasText(h.eyebrow) && <p className="st-eyebrow">{h.eyebrow}</p>}
        <h1 id="st-home-hero-h">{headline}</h1>
        {hasText(s.name) && headline !== s.name && <p className="st-meta">{s.name}</p>}
        {intro && <p className="st-hook">{intro}</p>}
        {hasText(s.central_question) && <p className="st-question-box">{s.central_question}</p>}
        {href && rings.length > 0 && (
          <ul className="st-hero-dials">
            {rings.map((d) => (
              <li key={d.code}>
                <a href={href} aria-label={`${d.label}: ${d.value_text}`}>
                  <DialFace d={d} mini />
                  <span className="t">{d.label}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
        {href && hasText(h.cta_label) && (
          <p>
            <a className="st-cta" href={href}>
              {h.cta_label}
            </a>
          </p>
        )}
        {(readTime || (updated && hasText(L.updated))) && (
          <p className="st-meta">
            {readTime}
            {readTime && updated && hasText(L.updated) ? ' · ' : null}
            {updated && hasText(L.updated) && (
              <>
                {`${L.updated} `}
                <time dateTime={isoDate(updated)}>{formatDate(updated)}</time>
              </>
            )}
          </p>
        )}
      </div>
    </section>
  )
}
