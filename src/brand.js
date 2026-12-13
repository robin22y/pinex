// ─────────────────────────────────────────────────────────────────
// BRAND — the single source of truth for the product's name, domain,
// contact details, social handles and logo files.
//
// To rename the product, edit this file, replace the files in
// public/brand/, and rebuild. Full checklist: docs/RENAME.md.
// `npm run build` runs scripts/check-brand.mjs, which fails if a
// hard-coded brand name sneaks back in anywhere else.
//
// Plain ES module with no Vite-only features: it is imported by the
// app, by vite.config.js and by Node scripts (prerender_studies.mjs,
// check-brand.mjs). scripts/generate_static_quickscanner.py reads the
// name / domain / url lines below with a regex, so keep each of those
// on one line in the `key: 'value'` form.
// ─────────────────────────────────────────────────────────────────

export const BRAND = {
  name: 'PineX', // display name
  shortName: 'PineX', // PWA short name, tight UI spots
  legalName: 'PineX', // Terms / Privacy
  domain: 'pinex.in',
  url: 'https://pinex.in',
  research: 'PineX Research', // study byline
  calcLabel: 'PineX calculation',
  tagline: 'Company Research • Market Cycles • Business Insights', // homepage hero subtitle

  // Styled wordmark: `lead` in the text colour, `accent` in the accent
  // colour (see src/components/PineXMark.jsx and the index.html loader).
  // `lead + accent` should read as the name.
  wordmark: { lead: 'pine', accent: 'X' },

  email: {
    contact: 'robin@pinex.in',
    support: 'support@pinex.in',
    noreply: 'noreply@pinex.in',
  },

  social: {
    // Public Telegram channel (handle without the @).
    telegramChannel: 'pinexin',
    // Telegram bot for personal alerts / account linking.
    telegramBot: 'pinex_Alerts_bot',
    // Daily market-pulse Telegram channel.
    telegramPulse: 'pinex_market_pulse',
    // WhatsApp channel slug (whatsapp.com/channel/<slug>).
    whatsappChannel: 'pinex',
  },

  logo: {
    mark: '/brand/mark.svg', // square mark, also the favicon
    wordmark: '/brand/wordmark.svg',
    ogImage: '/brand/og.png', // 1200×630 social preview
    appleTouch: '/brand/apple-touch-icon.png',
    pwa192: '/brand/pwa-192.png',
    pwa512: '/brand/pwa-512.png',
  },

  themeColor: '#863bff', // PWA manifest theme_color

  // IndexNow (Bing, Yandex, Seznam…): public key, served as /<key>.txt by
  // the study prerender. Not a secret. Keep it on a rename: Bing ties the
  // key to the host it is served from, so a new domain just serves it too.
  indexNowKey: '8b964dba0dc772d7f79fb227c1d535c5',

  // The one brand accent. brandCss() below turns it into CSS variables
  // (--brand-accent*), which src/theme.css and src/styles/study.css map
  // onto --accent / --st-accent, so a rename changes it here only.
  // `on*` is the text colour drawn on top of the accent (buttons).
  // Both pairs meet WCAG AA (4.5:1) on their theme's surfaces.
  accent: {
    light: '#4A43B0', // on #F9FAFB / #FFFFFF
    onLight: '#FFFFFF',
    dark: '#ABA6F5', // on #0E0F12 / #15171B
    onDark: '#121117',
  },

  // Service-worker cache version. Bump (1 → 2 …) on a rename so installed
  // PWAs drop the old cached shell, icons and manifest.
  swVersion: 1,

  // DO NOT change on rename — prefixes localStorage / sessionStorage
  // keys, so changing it would wipe every user's saved settings.
  storagePrefix: 'pinex',
}

/** Absolute URL for a site path, e.g. brandUrl('/pulse'). */
export function brandUrl(path = '') {
  return `${BRAND.url}${path}`
}

/**
 * The brand accent as CSS custom properties, for a <style> in <head>
 * (index.html via vite.config.js, every static study page via
 * prerender_studies.mjs). The theme files read these and never spell
 * the colour themselves.
 */
export function brandCss() {
  const a = BRAND.accent
  return `:root{--brand-accent:${a.light};--brand-accent-on:${a.onLight};--brand-accent-dark:${a.dark};--brand-accent-dark-on:${a.onDark}}`
}

/** Lowercase, dash-separated name for download file names (e.g. "pinex"). */
export function brandFileSlug() {
  return BRAND.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

/** localStorage / sessionStorage key under the fixed storage prefix. */
export function storageKey(suffix, sep = '_') {
  return `${BRAND.storagePrefix}${sep}${suffix}`
}

/**
 * Fill brand placeholders in copy stored outside the code (Supabase
 * site_content, study text, academy lessons, email templates):
 *   {{brand}}         → BRAND.name
 *   {{brand_domain}}  → BRAND.domain
 *   {{brand_url}}     → BRAND.url
 *   {{brand_research}}→ BRAND.research
 * Non-strings pass through unchanged.
 */
export function applyBrand(text) {
  if (typeof text !== 'string' || !text.includes('{{')) return text
  return text
    .replace(/\{\{\s*brand_domain\s*\}\}/g, BRAND.domain)
    .replace(/\{\{\s*brand_url\s*\}\}/g, BRAND.url)
    .replace(/\{\{\s*brand_research\s*\}\}/g, BRAND.research)
    .replace(/\{\{\s*brand\s*\}\}/g, BRAND.name)
}

/**
 * applyBrand over every string inside a value (objects, arrays, nested
 * JSON). Use at the boundary where rows arrive from Supabase so every
 * renderer downstream sees filled-in text. Returns a new value; the
 * input is not mutated.
 */
export function applyBrandDeep(value) {
  if (typeof value === 'string') return applyBrand(value)
  if (Array.isArray(value)) return value.map(applyBrandDeep)
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = applyBrandDeep(v)
    return out
  }
  return value
}

export default BRAND
