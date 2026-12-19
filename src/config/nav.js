// nav.js — the site's one navigation list.
//
// Read by the desktop header in the app (DesktopSidebar.jsx), the mobile
// tab bar in the app (BottomNav.jsx, via src/lib/siteNav.js), the static
// pages' top bar and tab bar (scripts/prerender_studies.mjs), the static
// screener page (scripts/generate_screener.py, with a regex: keep every
// entry a plain one-line object literal) and the homepage section cards
// (homeConfig.js navCards()).
//
// auth: true  → shown only to a signed-in user (the static pages ship the
//               link hidden and their page script reveals it when a
//               Supabase session is cached).
// card: true  → also a homepage section card.
// short       → the label on the mobile tab bars (where width is tight).
// external    → a page outside React (static file or a hash on one), so
//               links do a full document load, never navigate().
//
// Old labels: "Studies" is now Companies, "Series" is now Insights,
// "Screener" is now Market Tools (18 Dec 2026; the key stays 'screener').
// /studies and /series redirect (netlify.toml).

export const NAV_HOME = { key: 'home', label: 'Home', path: '/', external: true }

export const NAV = [
  { key: 'companies', label: 'Companies', path: '/company', external: true, card: true },
  { key: 'sectors', label: 'Sectors', path: '/company#sectors', external: true, card: true },
  { key: 'insights', label: 'Insights', path: '/learn', card: true },
  { key: 'screener', label: 'Market Tools', path: '/quickscanner', external: true, auth: true, short: 'Tools' },
  { key: 'about', label: 'About', path: '/about' },
]

/** The nav items a visitor sees: auth-only items need a signed-in user. */
export function navFor(signedIn) {
  return NAV.filter((n) => !n.auth || signedIn)
}

/** The homepage section cards, in nav order. */
export const NAV_CARDS = NAV.filter((n) => n.card)
