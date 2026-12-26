/**
 * HomePage — the static homepage at "/" (scripts/prerender_studies.mjs
 * writes it to dist/studies-home.html; netlify.toml serves it at "/").
 *
 * Mobile-first: hero (brand line, headline, supporting line), the search
 * box with Popular chips, then the sections in home.sections.order:
 * section cards, latest studies, market overview, research library,
 * sectors, updates (and the older ticker / value strip / series / method
 * if an admin adds them back). Every text comes from site_content with
 * the defaults in homeConfig.js; every figure is real data passed in.
 * A section with no data renders nothing.
 *
 * The page is complete without JS: the search form submits to /search.
 * The page script (PAGE_JS in the prerender) adds the dropdown of study
 * matches from /studies-index.json, the header search icon focus and the
 * profile link.
 *
 * Props: site (site_content values by key), studies, series, whatsNew,
 * labels (site.labels), disclaimer, market (latest market_internals row
 * or null), breadth ({ US_SP500, US_NYSE, US_NASDAQ, UK_FTSE350 }: the
 * newest global_breadth row per market, or null each — breadth.js
 * latestBreadth()).
 */
import { arr, hasText } from './data.js'
import { formatDate, formatNumber, isoDate, safeHref, toNum } from './format.js'
import { hasCardMedia, studyHref } from './media.js'
import { Markdown } from './markdown.jsx'
import { byNewest, featuredStudy, homeTapeItems } from './home.js'
import {
  UPDATE_KIND_DEFAULTS,
  heroCopy,
  heroHeadline,
  studyMarkets,
  typicalMinutes,
  homeSections,
  libraryCopy,
  navCards,
  popularStudies,
  studySectors,
} from './homeConfig.js'
import { navIconSvg } from '../../lib/siteNav.js'
import StudyLayout from './StudyLayout.jsx'
import ValuePropStrip from './ValuePropStrip.jsx'
import SeriesList from './SeriesList.jsx'
import WeeklyEmail from './WeeklyEmail.jsx'
import StudyDisclaimer from './StudyDisclaimer.jsx'
import DataTile from './DataTile.jsx'
import { CardImage } from './DirCard.jsx'
import ContinueReading from './ContinueReading.jsx'
import { countryName } from './labels.js'
import { t } from './uiText.js'

const pick = (...vals) => vals.find((v) => hasText(v)) ?? null

/** Constant SVG markup from siteNav.js — no user input. */
function Ic({ name, size = 20 }) {
  return <span className="hp-ic" aria-hidden="true" dangerouslySetInnerHTML={{ __html: navIconSvg(name, size) }} />
}

function SectionHead({ id, title, more }) {
  return (
    <div className="hp-sh">
      <h2 id={id}>{title}</h2>
      {more && hasText(more.label) && safeHref(more.href) && (
        <a className="hp-more" href={safeHref(more.href)}>
          {more.label} <span aria-hidden="true">→</span>
        </a>
      )}
    </div>
  )
}

function cardMedia(c) {
  return [c?.card_image, c?.hero_image].find((m) => hasCardMedia(m, c?.name)) || null
}

// ── Hero + search ───────────────────────────────────────────────────────

function Search({ placeholder }) {
  return (
    <form className="hp-search" action="/search" method="get" role="search" id="search">
      <label htmlFor="hp-q" className="hp-sr-only">
        {placeholder}
      </label>
      <div className="hp-search-box">
        <Ic name="search" />
        <input
          id="hp-q"
          name="q"
          type="search"
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded="false"
          aria-controls="hp-sr"
        />
        <button type="submit" className="hp-search-go">
          <span className="hp-sr-only">Search</span>
          <Ic name="chevron" />
        </button>
      </div>
      <ul id="hp-sr" className="hp-sr" role="listbox" aria-label="Matching studies" hidden />
    </form>
  )
}

function Popular({ title, companies }) {
  if (!companies.length) return null
  return (
    <div className="hp-popular">
      {hasText(title) && <p className="hp-popular-t">{title}</p>}
      <ul>
        {companies.map((c) => (
          <li key={c.slug}>
            <a href={studyHref(c.slug)}>{c.name}</a>
          </li>
        ))}
      </ul>
    </div>
  )
}

function FeatureCard({ hero, study }) {
  const s = study || {}
  const headline = pick(hero.headline_override, s.headline, s.card_title, s.name)
  const href = studyHref(s.slug)
  if (!headline || !href) return null
  const media = [hero.image, s.hero_image, s.card_image].find((m) => hasCardMedia(m, s.name)) || null
  return (
    <aside className="hp-feature" aria-label={hasText(hero.eyebrow) ? hero.eyebrow : undefined}>
      <a href={href} className="hp-feature-link">
        <div className="hp-feature-media">
          {media ? (
            <CardImage media={media} alt={media.alt_text || s.name} sizes="(min-width: 1024px) 480px, 0px" />
          ) : (
            <DataTile code={pick(s.ticker, s.name)} />
          )}
        </div>
        <div className="hp-feature-body">
          {hasText(hero.eyebrow) && <p className="hp-eyebrow">{hero.eyebrow}</p>}
          <p className="hp-feature-h">{headline}</p>
          {headline !== s.name && <p className="hp-feature-name">{s.name}</p>}
          {hasText(hero.cta_label) && (
            <span className="hp-feature-cta">
              {hero.cta_label} <span aria-hidden="true">→</span>
            </span>
          )}
        </div>
      </a>
      {media && <Credits items={[media]} />}
    </aside>
  )
}

/** The two hero buttons and the reassurance line under them. */
function HeroCtas({ primary, primaryHref, secondary, trust, where = 'hero' }) {
  const p = hasText(primary) && primaryHref
  const s = hasText(secondary)
  if (!p && !s) return null
  return (
    <>
      <p className="hp-ctas">
        {p && <a className="hp-btn hp-btn-p" href={primaryHref} data-ev="cta_click" data-x={`${where}_read`}>{primary}</a>}
        {s && <a className="hp-btn hp-btn-s" href="/register" data-ev="signup_click" data-x={`${where}_cta`}>{secondary}</a>}
        {/* Signed in (html.px-in, set in the page head): My studies instead of sign-up. */}
        {s && <a className="hp-btn hp-btn-s hp-btn-my" href="/my-studies" data-ev="cta_click" data-x={`${where}_my`}>{t('act_my')}</a>}
      </p>
      {hasText(trust) && <p className="hp-trust">{trust}</p>}
    </>
  )
}

function Hero({ hero, headline, featured, popular, showPopular, popularTitle }) {
  return (
    <section className="hp-hero" aria-labelledby="hp-h">
      <div className="hp-hero-main">
        {hasText(hero.kicker) && <p className="hp-brandline">{hero.kicker}</p>}
        <h1 id="hp-h">{headline}</h1>
        {hasText(hero.supporting) && <p className="hp-lede">{hero.supporting}</p>}
        <HeroCtas
          primary={hero.cta_primary}
          primaryHref={featured ? studyHref(featured.company.slug) : '/company'}
          secondary={hero.cta_secondary}
          trust={hero.trust_line}
        />
        <ContinueReading className="hp-cont" />
        <Search placeholder={hero.search_placeholder} />
        {showPopular && <Popular title={popularTitle} companies={popular} />}
      </div>
      {featured && <FeatureCard hero={hero} study={featured.company} />}
    </section>
  )
}

// ── Sections ────────────────────────────────────────────────────────────

const MARKET_SHORT = { IN: 'India', US: 'US', GB: 'UK' }

/** Real counts only: studies, markets, newest update. Nothing estimated. */
function Proof({ studies }) {
  if (!studies.length) return null
  const n = studies.length
  const markets = studyMarkets(studies).map((c) => MARKET_SHORT[c] || countryName(c))
  const newest = studies.map((s) => s.company.updated_at || s.company.published_at).filter(Boolean).sort().pop()
  const items = [
    `${n} ${n === 1 ? 'study' : 'studies'}`,
    markets.length > 0 && `${markets.length === 1 ? 'Market' : `${markets.length} markets`}: ${markets.join(', ')}`,
    newest && (
      <>
        {'Last updated '}
        <time dateTime={isoDate(newest)}>{formatDate(newest)}</time>
      </>
    ),
    'Sources listed in every study',
  ].filter(Boolean)
  return (
    <section className="hp-sec hp-proof" aria-label="About the library">
      <ul>
        {items.map((it, i) => <li key={i}>{it}</li>)}
      </ul>
    </section>
  )
}

function HowItWorks({ sec }) {
  const steps = arr(sec.steps).filter((x) => hasText(x?.title))
  if (!steps.length) return null
  return (
    <section className="hp-sec hp-how" aria-labelledby="hp-how-h">
      <SectionHead id="hp-how-h" title={sec.title} more={{ label: sec.more_label, href: sec.more_href }} />
      <ol>
        {steps.map((st, i) => (
          <li key={st.title}>
            <span className="hp-how-n" aria-hidden="true">{i + 1}</span>
            <span className="hp-how-t">{st.title}</span>
            {hasText(st.text) && <span className="hp-how-d">{st.text}</span>}
          </li>
        ))}
      </ol>
    </section>
  )
}

function Faq({ sec }) {
  const items = arr(sec.items).filter((x) => hasText(x?.q) && hasText(x?.a))
  if (!items.length) return null
  return (
    <section className="hp-sec hp-faq" aria-labelledby="hp-faq-h">
      <SectionHead id="hp-faq-h" title={sec.title} />
      {items.map((it) => (
        <details key={it.q}>
          <summary>{it.q}</summary>
          <p>{it.a}</p>
        </details>
      ))}
    </section>
  )
}

function FinalCta({ sec, hero, featured }) {
  if (!hasText(sec.title)) return null
  return (
    <section className="hp-sec hp-final" aria-labelledby="hp-final-h">
      <h2 id="hp-final-h">{sec.title}</h2>
      {hasText(sec.text) && <p className="hp-final-t">{sec.text}</p>}
      <HeroCtas
        where="final"
        primary={hero.cta_primary}
        primaryHref={featured ? studyHref(featured.company.slug) : '/company'}
        secondary={hero.cta_secondary}
        trust={sec.trust_line}
      />
    </section>
  )
}

function NavCards({ cards }) {
  if (!cards.length) return null
  return (
    <nav className="hp-sec hp-cards-sec" aria-label="Sections">
      <ul className="hp-cards">
        {cards.map((c) => (
          <li key={`${c.href}-${c.title}`}>
            <a className="hp-card" href={safeHref(c.href) || '#'}>
              <Ic name={c.icon} size={22} />
              <span className="hp-card-t">{c.title}</span>
              {hasText(c.subtitle) && <span className="hp-card-s">{c.subtitle}</span>}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

// One credit per image, gathered on one quiet line under the section so
// the rows stay clean (media credits are required wherever an image shows).
function Credits({ items }) {
  const list = items.filter((m) => m && hasText(m.credit))
  if (!list.length) return null
  return (
    <p className="hp-credits">
      Images:{' '}
      {list.map((m, i) => (
        <span key={i}>
          {i > 0 && ', '}
          <span className="st-credit">{m.credit}</span>
        </span>
      ))}
    </p>
  )
}

function LatestStudies({ sec, studies }) {
  if (!studies.length) return null
  const media = studies.map(cardMedia)
  return (
    <section className="hp-sec hp-latest-sec" aria-labelledby="hp-latest-h">
      <SectionHead id="hp-latest-h" title={sec.title} more={{ label: sec.more_label, href: '/company' }} />
      <ol className="hp-latest">
        {studies.map((c, i) => {
          const img = media[i]
          const desc = pick(c.card_summary, c.card_title, c.story_hook)
          const date = c.updated_at || c.published_at
          return (
            <li key={c.slug} className={img ? 'has-img' : undefined}>
              <a className="hp-row" href={studyHref(c.slug)}>
                {img && (
                  <span className="hp-row-img">
                    <CardImage media={img} alt={hasText(img.alt_text) ? img.alt_text : c.name} sizes="(min-width: 1024px) 380px, 72px" />
                  </span>
                )}
                <span className="hp-row-body">
                  <span className="hp-row-name">{c.name}</span>
                  {desc && <span className="hp-row-desc">{desc}</span>}
                  <span className="hp-row-meta">
                    {hasText(c.label) && <span className="hp-badge">{c.label}</span>}
                    {date && <time dateTime={isoDate(date)}>{formatDate(date)}</time>}
                  </span>
                </span>
                <span className="hp-row-go">
                  <Ic name="chevron" size={18} />
                </span>
              </a>
            </li>
          )
        })}
      </ol>
      <Credits items={media} />
    </section>
  )
}

function Change({ value }) {
  const n = toNum(value)
  if (n == null) return null
  const txt = `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(2)}%`
  return <span className={n > 0 ? 'hp-chg is-up' : 'hp-chg'}>{txt}</span>
}

/** India (NSE) panel items: exactly the figures the section has always shown. */
function nseItems(m) {
  const close = toNum(m.nifty_close)
  const adv = toNum(m.advances)
  const dec = toNum(m.declines)
  const hi = toNum(m.new_52w_highs)
  const lo = toNum(m.new_52w_lows)
  const ma = toNum(m.above_ma30w_pct)
  const fmt = (n, d = 0) => formatNumber(n, { indian: true, decimals: d })
  return [
    close != null && { k: 'Nifty 50', v: fmt(close, 2), extra: <Change value={m.nifty_change_1d} /> },
    adv != null && dec != null && { k: 'Advances / declines', v: `${fmt(adv)} / ${fmt(dec)}` },
    hi != null && lo != null && { k: '52-week highs / lows', v: `${fmt(hi)} / ${fmt(lo)}` },
    ma != null && { k: 'Stocks above 30-week average', v: `${ma.toFixed(1)}%` },
  ].filter(Boolean)
}

/** global_breadth figures use western digit grouping (India keeps Indian). */
const fmtWest = (n) => formatNumber(n, { indian: false, decimals: 0 })

/** "highs / lows" for a global_breadth row, or null when either is missing. */
function highsLows(r) {
  const hi = toNum(r.new_52w_highs)
  const lo = toNum(r.new_52w_lows)
  return hi == null || lo == null ? null : `${fmtWest(hi)} / ${fmtWest(lo)}`
}

/** UK panel items (global_breadth): breadth only. */
function breadthItems(r) {
  const adv = toNum(r.advances)
  const dec = toNum(r.declines)
  const unch = toNum(r.unchanged)
  const ratio = toNum(r.ad_ratio)
  const hl = highsLows(r)
  return [
    adv != null && dec != null && { k: 'Advances / declines', v: `${fmtWest(adv)} / ${fmtWest(dec)}` },
    hl != null && { k: '52-week highs / lows', v: hl },
    unch != null && { k: 'Unchanged', v: fmtWest(unch) },
    ratio != null && { k: 'Advance/decline ratio', v: ratio.toFixed(2) },
  ].filter(Boolean)
}

/** United States: one row per measure, in this order. */
const US_ROWS = [
  { key: 'US_SP500', label: 'S&P 500 members' },
  { key: 'US_NYSE', label: 'NYSE common stocks' },
  { key: 'US_NASDAQ', label: 'Nasdaq common stocks' },
]

/** US rows that have figures: { key, label, date, ad, hl, ratio, unch }. */
function usRows(b) {
  return US_ROWS.map(({ key, label }) => {
    const r = b[key]
    const adv = toNum(r?.advances)
    const dec = toNum(r?.declines)
    if (!r?.trade_date || adv == null || dec == null) return null
    const ratio = toNum(r.ad_ratio)
    const unch = toNum(r.unchanged)
    return {
      key,
      label,
      date: r.trade_date,
      ad: `${fmtWest(adv)} / ${fmtWest(dec)}`,
      hl: highsLows(r),
      ratio: ratio == null ? null : ratio.toFixed(2),
      unch: unch == null ? null : fmtWest(unch),
    }
  }).filter(Boolean)
}

// Market Overview footnotes, keyed by panel id. A region with no entry
// shows no footnote (India has none).
const BREADTH_NOTES = {
  us: 'A stock advances when it closes above the previous day’s close. NYSE and Nasdaq figures count common stocks only, so they differ from exchange totals that include funds and preferred shares.',
  uk: 'A stock advances when it closes above the prior day’s close. Covers current FTSE 350 constituents only.',
}

/**
 * The US panel's body: label, advances / declines, 52-week highs / lows,
 * ratio. The highs / lows column is left out when no row has it; a row
 * without it (or without a ratio) has an empty cell. Unchanged is in each
 * row's tooltip to keep the panel short. When the rows' dates differ,
 * each row carries its own date (sameDate false) instead of the heading.
 */
function UsTable({ rows, sameDate }) {
  const showHl = rows.some((r) => r.hl != null)
  return (
    <table className="hp-mtable">
      <thead>
        <tr>
          <th scope="col">
            <span className="sr-only">Stocks counted</span>
          </th>
          <th scope="col">Advances / declines</th>
          {showHl && <th scope="col">52-week highs / lows</th>}
          <th scope="col">Ratio</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} title={r.unch != null ? `Unchanged: ${r.unch}` : undefined}>
            <th scope="row">
              {r.label}
              {!sameDate && (
                <time className="hp-mtable-date" dateTime={isoDate(r.date)}>
                  As of {formatDate(r.date)} close
                </time>
              )}
            </th>
            <td>
              <span className="hp-num">{r.ad}</span>
            </td>
            {showHl && <td>{r.hl != null && <span className="hp-num">{r.hl}</span>}</td>}
            <td>{r.ratio != null && <span className="hp-num">{r.ratio}</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/**
 * Market Overview: one panel per market, each with its own heading line and
 * its own as-of date (markets close on different days, so no shared date).
 * India (NSE) from market_internals; United States and United Kingdom from
 * global_breadth. A market with no row is left out; the section renders
 * nothing only when every market is empty. Figures are neutral (no up/down
 * colours on advances or declines): the words say which is which.
 */
function MarketOverview({ sec, market, breadth }) {
  const m = market || {}
  const b = breadth || {}
  const panels = []
  const nse = nseItems(m)
  if (m.date && nse.length) panels.push({ id: 'in', name: 'India (NSE)', date: m.date, items: nse })
  const us = usRows(b)
  if (us.length) {
    const dates = [...new Set(us.map((r) => String(r.date)))]
    const sameDate = dates.length === 1
    panels.push({
      id: 'us',
      name: 'United States',
      // One date for all rows goes in the heading; otherwise each row has its own.
      date: sameDate ? us[0].date : null,
      body: <UsTable rows={us} sameDate={sameDate} />,
      note: BREADTH_NOTES.us,
    })
  }
  const uk = b.UK_FTSE350
  const ukItems = uk?.trade_date ? breadthItems(uk) : []
  if (ukItems.length) {
    panels.push({ id: 'uk', name: 'United Kingdom · FTSE 350 members', date: uk.trade_date, items: ukItems, note: BREADTH_NOTES.uk })
  }
  if (!panels.length) return null
  return (
    <section className="hp-sec hp-market-sec" aria-labelledby="hp-market-h">
      <SectionHead id="hp-market-h" title={sec.title} more={{ label: sec.more_label, href: sec.more_href }} />
      <div className={`hp-markets n${panels.length}`}>
        {panels.map((p) => (
          <div key={p.id} className="hp-panel" role="group" aria-labelledby={`hp-mk-${p.id}`}>
            <p className="hp-market-tab">
              <span id={`hp-mk-${p.id}`}>{p.name}</span>
              {p.date && <time dateTime={isoDate(p.date)}>As of {formatDate(p.date)} close</time>}
            </p>
            {p.body || (
              <dl className="hp-market">
                {p.items.map((it) => (
                  <div key={it.k}>
                    <dt>{it.k}</dt>
                    <dd>
                      <span className="hp-num">{it.v}</span>
                      {it.extra}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {p.note && <p className="st-note hp-market-note">{p.note}</p>}
          </div>
        ))}
      </div>
    </section>
  )
}

function LibraryMotif() {
  // Plain decorative motif: stacked pages with a bar chart. No tickers.
  return (
    <svg className="hp-lib-motif" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <rect x="38" y="14" width="86" height="100" rx="10" className="m1" />
      <rect x="26" y="8" width="86" height="100" rx="10" className="m2" />
      <rect x="14" y="2" width="86" height="100" rx="10" className="m3" />
      <rect x="28" y="20" width="44" height="6" rx="3" className="m4" />
      <rect x="28" y="32" width="58" height="4" rx="2" className="m5" />
      <rect x="28" y="41" width="50" height="4" rx="2" className="m5" />
      <rect x="30" y="76" width="9" height="14" rx="2" className="m6" />
      <rect x="44" y="66" width="9" height="24" rx="2" className="m6" />
      <rect x="58" y="58" width="9" height="32" rx="2" className="m6" />
      <rect x="72" y="50" width="9" height="40" rx="2" className="m7" />
    </svg>
  )
}

function Library({ lib, count }) {
  if (!count) return null
  const media = hasCardMedia(lib.image, lib.title) ? lib.image : null
  return (
    <section className="hp-sec" aria-labelledby="hp-lib-h">
      <div className="hp-lib">
        <div className="hp-lib-body">
          <p className="hp-eyebrow">{count === 1 ? '1 study' : `${count} studies`}</p>
          <h2 id="hp-lib-h">{lib.title}</h2>
          {hasText(lib.text) && <p>{lib.text}</p>}
          {safeHref(lib.href) && hasText(lib.button_label) && (
            <a className="hp-btn" href={safeHref(lib.href)}>
              {lib.button_label} <span aria-hidden="true">→</span>
            </a>
          )}
        </div>
        <div className="hp-lib-art">
          {media ? <CardImage media={media} alt={hasText(media.alt_text) ? media.alt_text : lib.title} sizes="(min-width: 1024px) 420px, 100vw" /> : <LibraryMotif />}
        </div>
        {media && <Credits items={[media]} />}
      </div>
    </section>
  )
}

function Sectors({ sec, sectors }) {
  if (!sectors.length) return null
  return (
    <section className="hp-sec" aria-labelledby="hp-sectors-h">
      <SectionHead id="hp-sectors-h" title={sec.title} more={{ label: sec.more_label, href: '/company#sectors' }} />
      <ul className="hp-sectors">
        {sectors.map((s) => (
          <li key={s.key}>
            <a className="hp-sector" href={`/company?sector=${encodeURIComponent(s.key)}`}>
              <span className="hp-sector-n">{s.name}</span>
              <span className="hp-sector-c">{s.count === 1 ? '1 study' : `${s.count} studies`}</span>
            </a>
          </li>
        ))}
        {hasText(sec.more_label) && (
          <li>
            <a className="hp-sector hp-sector-more" href="/company#sectors">
              <span className="hp-sector-n">
                {sec.more_label} <span aria-hidden="true">→</span>
              </span>
            </a>
          </li>
        )}
      </ul>
    </section>
  )
}

function Updates({ sec, items, labels }) {
  const rows = arr(items)
    .filter((it) => hasText(it?.title))
    .slice(0, 5)
  if (!rows.length) return null
  const L = { ...UPDATE_KIND_DEFAULTS, ...(labels || {}) }
  return (
    <section className="hp-sec" aria-labelledby="updates">
      <SectionHead id="updates" title={sec.title} more={{ label: sec.more_label, href: sec.more_href }} />
      <ol className="hp-updates hp-panel">
        {rows.map((it, i) => {
          const href = safeHref(it.link_href) || studyHref(it.study_slug)
          const kind = L[`kind_${it.kind}`]
          return (
            <li key={it.id ?? i}>
              <a href={href || '/company'} className="hp-up">
                <span className="hp-up-meta">
                  {it.date && <time dateTime={isoDate(it.date)}>{formatDate(it.date)}</time>}
                  {hasText(kind) && <span className="hp-badge">{kind}</span>}
                </span>
                <span className="hp-up-t">
                  {hasText(it.study_name) && <strong>{it.study_name}</strong>}
                  {hasText(it.study_name) && ' — '}
                  {it.title}
                </span>
              </a>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

// Older sections, kept for admins who add them back to the order.
function Ticker({ studies }) {
  const items = homeTapeItems(studies)
  if (!items.length) return null
  return (
    <section className="hp-sec hm-tick">
      <ul className="hm-tick-list">
        {items.map((it) => (
          <li key={it.slug}>
            <a href={it.href}>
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

export default function HomePage({ site, studies, series, whatsNew, labels, disclaimer, market, breadth }) {
  const S = site || {}
  const { order, sec } = homeSections(S['home.sections'])
  const hero = heroCopy(S['home.hero'])
  const list = arr(studies).filter((s) => s?.company?.slug && hasText(s.company.name)).slice().sort(byNewest)
  const featured = featuredStudy(list, S['home.hero'] || {})
  const limit = Math.min(12, Math.max(3, Number(sec.latest_studies.limit) || 6))
  const latest = list.slice(0, limit).map((s) => s.company)
  const popular = popularStudies(list, S['home.popular'])
  const sectors = studySectors(list)
  const lib = libraryCopy(S['home.library'])

  const render = {
    proof: () => <Proof studies={list} />,
    how: () => <HowItWorks sec={sec.how} />,
    faq: () => <Faq sec={sec.faq} />,
    cta: () => <FinalCta sec={sec.cta} hero={hero} featured={featured} />,
    nav_cards: () => <NavCards cards={navCards(S['home.nav_cards'])} />,
    latest_studies: () => <LatestStudies sec={sec.latest_studies} studies={latest} />,
    market: () => <MarketOverview sec={sec.market} market={market} breadth={breadth} />,
    library: () => <Library lib={lib} count={list.length} />,
    sectors: () => <Sectors sec={sec.sectors} sectors={sectors} />,
    whats_new: () => <Updates sec={sec.whats_new} items={whatsNew} labels={labels} />,
    popular_series: () => <SeriesList title={sec.popular_series.title} series={series} labels={labels} />,
    value_props: () => <ValuePropStrip items={S['home.value_props']} title={sec.value_props.title} />,
    ticker: () => <Ticker studies={list} />,
    method: () =>
      hasText(sec.method.text) ? (
        <section className="hp-sec st-section hm-method" aria-labelledby={hasText(sec.method.title) ? 'hm-method-h' : undefined}>
          {hasText(sec.method.title) && <h2 id="hm-method-h">{sec.method.title}</h2>}
          <Markdown source={sec.method.text} keyPrefix="method" />
        </section>
      ) : null,
  }

  return (
    <StudyLayout lang="en" width="wide">
      <div className="wrap hp">
        <Hero hero={hero} headline={heroHeadline(hero.headline, typicalMinutes(list))} featured={featured} popular={popular} showPopular={order.includes('popular')} popularTitle={sec.popular.title} />
        <div className="hp-body">
          {order
            .filter((k) => k !== 'popular' && render[k])
            .map((k) => (
              <div key={k} className={`hp-slot hp-slot-${k}`}>
                {render[k]()}
              </div>
            ))}
        </div>
        <WeeklyEmail src="/" />
        <StudyDisclaimer text={disclaimer} />
        <SiteFooter footer={S['site.footer']} />
      </div>
    </StudyLayout>
  )
}
