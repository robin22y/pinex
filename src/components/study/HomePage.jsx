/**
 * HomePage — the static Company Studies homepage at "/" (prerendered to
 * dist/studies-home.html by scripts/prerender_studies.mjs). Pure, props-only,
 * zero client JS: the ticker is a CSS marquee.
 *
 * Props
 *   site       site_content values by key: 'site.brand', 'site.nav',
 *              'home.hero' (image resolved), 'home.value_props',
 *              'home.sections', 'site.footer'. No copy lives here: a
 *              missing string hides its element (defaults are filled in by
 *              the prerender script only).
 *   studies    published studies (full objects: company + data + dials)
 *   series     active series with study_count > 0
 *   whatsNew   home_whats_new rows, newest first
 *   labels     site_content 'site.labels'
 *   disclaimer site_content 'site.disclaimer' text
 *
 * Sections, each skipped when home.sections.<key>.visible === false or it
 * has no data: header · ticker · featured hero · value props · latest
 * studies · what's new · series · method · disclaimer + footer.
 */
import { arr, hasText } from './data.js'
import { safeHref } from './format.js'
import { Markdown } from './markdown.jsx'
import { studyDials } from './charts/dials.js'
import { byNewest, featuredStudy, homeTapeItems } from './home.js'
import StudyLayout from './StudyLayout.jsx'
import HomeHero from './HomeHero.jsx'
import ValuePropStrip from './ValuePropStrip.jsx'
import LatestStudies from './LatestStudies.jsx'
import WhatsNewList from './WhatsNewList.jsx'
import SeriesList from './SeriesList.jsx'
import StudyDisclaimer from './StudyDisclaimer.jsx'
import ThemeButton from './ThemeButton.jsx'
import { BRAND } from '../../brand.js'

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1)

const shown = (sec) => sec?.visible !== false

// One header for every static page: the same markup topBar() in
// scripts/prerender_studies.mjs writes for study and directory pages, so the
// wordmark, links and theme button sit in the same place everywhere.
// brand.tagline stays in site_content but is not drawn in the bar.
function SiteHeader({ nav }) {
  const links = arr(nav).filter((n) => n?.visible !== false && hasText(n?.label) && safeHref(n?.href))
  return (
    <header className="px-bar">
      <nav aria-label="Site">
        <a className="px-mark" href="/" aria-label={`${BRAND.name} home`}>
          {cap(BRAND.wordmark.lead)}<span>{BRAND.wordmark.accent}</span>
        </a>
        <span className="px-links">
          {links.map((n) => (
            <a key={`${n.href}-${n.label}`} href={safeHref(n.href)}>{n.label}</a>
          ))}
        </span>
        <span className="px-grow" />
        <ThemeButton />
      </nav>
    </header>
  )
}

function TickerItems({ items, hidden }) {
  return (
    <ul className="hm-tick-list" aria-hidden={hidden ? 'true' : undefined}>
      {items.map((it) => (
        <li key={it.slug}>
          <a href={it.href} tabIndex={hidden ? -1 : undefined}>
            <b>{it.code}</b>
            {it.dials.map((d) => (
              <span key={d.code}>
                <i>{d.code}</i> {d.value_text} <em>{d.label}</em>
              </span>
            ))}
          </a>
        </li>
      ))}
    </ul>
  )
}

/** One item per study (see homeTapeItems in home.js). Duplicated for the loop. */
function Ticker({ section, studies }) {
  const items = homeTapeItems(studies)
  if (!items.length) return null
  return (
    <section className="hm-tick" aria-label={hasText(section?.title) ? section.title : undefined}>
      {hasText(section?.title) && <p className="hm-tick-title">{section.title}</p>}
      <div className="hm-tick-view">
        <div className="hm-tick-track">
          <TickerItems items={items} />
          <TickerItems items={items} hidden />
        </div>
      </div>
    </section>
  )
}

function SiteFooter({ footer }) {
  const f = footer || {}
  const links = arr(f.links).filter((l) => hasText(l?.label) && safeHref(l?.href))
  if (!hasText(f.text) && !links.length) return null
  return (
    <footer className="hm-foot">
      {hasText(f.text) && <p>{f.text}</p>}
      {links.length > 0 && (
        <ul>
          {links.map((l) => (
            <li key={`${l.href}-${l.label}`}>
              <a href={safeHref(l.href)}>{l.label}</a>
            </li>
          ))}
        </ul>
      )}
    </footer>
  )
}

export default function HomePage({ site, studies, series, whatsNew, labels, disclaimer }) {
  const S = site || {}
  const sec = S['home.sections'] || {}
  const hero = S['home.hero'] || {}
  const list = arr(studies).filter((s) => s?.company?.slug).slice().sort(byNewest)
  const featured = featuredStudy(list, hero)
  const latestSec = sec.latest_studies || {}
  const limit = Number(latestSec.limit) > 0 ? Number(latestSec.limit) : 6
  const latest = list
    .filter((s) => s !== featured)
    .slice(0, limit)
    .map((s) => ({ ...s.company, first_dial: studyDials(s)[0] || null }))
  const method = sec.method || {}

  return (
    <StudyLayout lang="en" width="wide">
      <SiteHeader nav={S['site.nav']} />
      {shown(sec.ticker) && <Ticker section={sec.ticker} studies={list} />}
      <div className="wrap hm">
        {featured && <HomeHero hero={hero} study={featured.company} dials={studyDials(featured)} labels={labels} />}
        {shown(sec.value_props) && <ValuePropStrip items={S['home.value_props']} title={sec.value_props?.title} />}
        {shown(latestSec) && (
          <LatestStudies
            title={latestSec.title}
            studies={latest}
            labels={labels}
            lead
            more={{ label: latestSec.more_label, href: '/company' }}
          />
        )}
        {shown(sec.whats_new) && <WhatsNewList title={sec.whats_new?.title} items={whatsNew} labels={labels} />}
        {shown(sec.popular_series) && <SeriesList title={sec.popular_series?.title} series={series} labels={labels} />}
        {method.visible !== false && hasText(method.text) && (
          <section className="st-section hm-method" aria-labelledby={hasText(method.title) ? 'hm-method-h' : undefined}>
            {hasText(method.title) && <h2 id="hm-method-h">{method.title}</h2>}
            <Markdown source={method.text} keyPrefix="method" />
          </section>
        )}
        <StudyDisclaimer text={disclaimer} />
        <SiteFooter footer={S['site.footer']} />
      </div>
    </StudyLayout>
  )
}
