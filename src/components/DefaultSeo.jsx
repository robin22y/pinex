import { Helmet } from 'react-helmet-async'
import { useLocation } from 'react-router-dom'
import {
  DEFAULT_KEYWORDS,
  DEFAULT_TITLE,
  OG_IMAGE,
  SITE_NAME,
  SITE_URL,
  STRUCTURED_DATA,
} from '../lib/siteMeta'
import { BRAND } from '../brand.js'

// index.html carries static fallbacks (description, robots, og:site_name,
// JSON-LD…) for crawlers and link scrapers that don't run JavaScript; each
// one is marked data-rh="true". Under React 19, react-helmet-async renders
// <Helmet> tags through React's own <head> hoisting and does NOT
// de-duplicate them, so those static tags would sit alongside the ones
// DefaultSeo and the page render (two descriptions, two robots, three
// JSON-LD blocks). Remove the static copies once the app takes over.
// Only static nodes carry data-rh; React-rendered ones never do, so this
// cannot touch a node React owns.
if (typeof document !== 'undefined') {
  document.head.querySelectorAll('[data-rh="true"]').forEach((n) => n.remove())
}

// Routes whose page renders its own <link rel="canonical">. Helmet does
// not de-duplicate (see above), so DefaultSeo must stay out of the way
// there. Keep in step with StockDetail, SectorDetail and Pulse.
const OWN_CANONICAL = /^\/(stock|sector|pulse)(\/|$)/

/**
 * Site-wide default meta.
 *
 * Intentionally does NOT render description / og:title / og:description /
 * og:image / og:url / og:type / twitter:card / twitter:title /
 * twitter:description — those are per-page concerns and the page-level
 * <Helmet> in each route owns them. Helmet does not de-duplicate under
 * React 19, so a tag declared here AND in a page appears twice, and
 * scrapers read the first. The canonical is the exception: DefaultSeo
 * renders it for every route except those whose page sets its own.
 *
 * What stays here = stuff that doesn't change per page: keywords, robots,
 * theme color, geo signals, og:locale / og:site_name, supplementary
 * og:image:width / og:image:height / og:image:alt, twitter:image
 * (the static fallback), favicons, sitemap, font preconnects, JSON-LD.
 */
export default function DefaultSeo() {
  // Self-referencing canonical for every other SPA route: production
  // origin + path, without the query string (?lang=, ?tab=, tracking
  // params) or a trailing slash, so variants of one URL consolidate.
  const { pathname } = useLocation()
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : '/'
  const canonical = OWN_CANONICAL.test(path) ? null : `${SITE_URL}${path}`
  return (
    <Helmet>
      <html lang="en-IN" />
      <title>{DEFAULT_TITLE}</title>
      {canonical ? <link rel="canonical" href={canonical} /> : null}
      <meta name="keywords" content={DEFAULT_KEYWORDS} />
      <meta name="author" content={SITE_NAME} />
      <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
      <meta name="googlebot" content="index, follow" />

      {/* Mobile-first viewport (already in index.html, restated here
          so per-page <Helmet> overrides don't accidentally drop it). */}
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      {/* Browser chrome / address-bar tinting to match the app's
          dark-mode primary background (--bg-primary = #0B0E11). */}
      <meta name="theme-color" content="#0B0E11" />
      <meta name="color-scheme" content="dark" />
      <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
      <meta name="apple-mobile-web-app-title" content={SITE_NAME} />
      <meta name="application-name" content={SITE_NAME} />
      {/* Indian-market geo signals — helps Google understand the
          audience even before page content is indexed. */}
      <meta name="geo.region" content="IN" />
      <meta name="geo.placename" content="India" />

      {/* og:image dimensions + alt describe whichever og:image the
          page-level <Helmet> declares — all pages point at the same
          /og-image.png (1200×630), so these stay valid as fallbacks. */}
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={`${SITE_NAME} — Indian stock intelligence platform`} />
      <meta property="og:locale" content="en_IN" />
      <meta property="og:site_name" content={SITE_NAME} />

      <meta name="twitter:image" content={OG_IMAGE} />
      <meta name="twitter:image:alt" content={`${SITE_NAME} — free Indian stock screener`} />

      <link rel="icon" type="image/svg+xml" href={BRAND.logo.mark} />
      <link rel="apple-touch-icon" href={BRAND.logo.appleTouch} />
      {/* Sitemap pointer — Google reads <link rel="sitemap"> on the
          home page when no robots.txt sitemap directive exists. */}
      <link rel="sitemap" type="application/xml" href="/sitemap.xml" />

      <script type="application/ld+json">{JSON.stringify(STRUCTURED_DATA)}</script>
    </Helmet>
  )
}
