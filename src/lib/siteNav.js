// siteNav.js — the mobile tab bar, in one place.
//
// Exactly five tabs. Drawn by the app (BottomNav.jsx) and by every static
// page (scripts/prerender_studies.mjs: homepage, /company, study pages).
// scripts/generate_screener.py (the screener page, Python) reads BOTTOM_NAV
// and NAV_ICON_PATHS from this file with a regex: keep both as plain
// one-line object literals.
//
// Desktop navigation is separate: the app keeps APP_NAV_TABS /
// DesktopSidebar.jsx; the static pages use site_content 'site.nav'.
// Market Cycles (/pulse) and Today (/home) are not tabs: they are reached
// from the homepage's nav cards and Market Overview, and from the desktop
// header and its "More" menu.
//
// `external`: a page outside React (or a hash on one), so links do a full
// document load instead of a client-side navigation.

export const BOTTOM_NAV = [
  { key: 'home', label: 'Home', path: '/', external: true },
  { key: 'companies', label: 'Companies', path: '/company', external: true },
  { key: 'sectors', label: 'Sectors', path: '/company#sectors', external: true },
  { key: 'screens', label: 'Screens', path: '/quickscanner', external: true },
  { key: 'insights', label: 'Insights', path: '/learn' },
]

/**
 * Is tab `key` the current page? pathname + hash from the URL. On a static
 * page the prerender passes the key it renders for instead.
 */
export function isBottomNavActive(key, pathname, hash = '') {
  switch (key) {
    case 'home': return pathname === '/' || pathname === '/studies-home.html'
    case 'companies': return (pathname === '/company' || pathname.startsWith('/company/')) && hash !== '#sectors'
    case 'sectors': return pathname === '/company' && hash === '#sectors'
    case 'screens': return pathname === '/quickscanner' || pathname === '/quickscanner.html'
    case 'insights': return pathname === '/learn' || pathname.startsWith('/learn/')
    default: return false
  }
}

// 20×20, stroke 1.5, currentColor. Shared by the React tab bar and the
// static pages (as strings), so both draw the same glyphs.
export const NAV_ICON_PATHS = {
  home: '<path d="M3 9.5 10 3.5l7 6V17h-4.5v-4.5h-5V17H3z"/>',
  companies: '<path d="M3.5 17V5.5L10 3l6.5 2.5V17"/><path d="M2 17h16M7 8h1.5M11.5 8H13M7 11h1.5M11.5 11H13M8.5 17v-3h3v3"/>',
  sectors: '<path d="M10 2.75a7.25 7.25 0 1 0 7.25 7.25H10z"/><path d="M12.5 2.9v4.6h4.6a7.3 7.3 0 0 0-4.6-4.6z"/>',
  screens: '<path d="M3 4h14l-5.25 6.25V16L8.25 17.5v-7.25L3 4z"/>',
  cycles: '<path d="M2 13l4-5 3.5 3.5L14 5l4 4"/>',
  insights: '<path d="M3 4.5h5a2 2 0 0 1 2 2V17a2 2 0 0 0-2-2H3z"/><path d="M17 4.5h-5a2 2 0 0 0-2 2V17a2 2 0 0 1 2-2h5z"/>',
  search: '<circle cx="9" cy="9" r="5.5"/><path d="m13 13 4 4"/>',
  profile: '<circle cx="10" cy="7.5" r="3"/><path d="M4 17c0-3.3 2.7-6 6-6s6 2.7 6 6"/>',
  chevron: '<path d="m8 5 5 5-5 5"/>',
}

export function navIconSvg(name, size = 20) {
  const p = NAV_ICON_PATHS[name]
  if (!p) return ''
  return `<svg width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`
}
