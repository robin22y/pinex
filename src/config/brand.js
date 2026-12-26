// ─────────────────────────────────────────────────────────────────
// Brand constants under the names the rename checklist uses.
//
// These are aliases, not a second copy: the values live in
// src/brand.js (BRAND), which the app, vite.config.js, the prerender
// scripts and scripts/brand.py all read. Change the name there, not
// here. See docs/RENAME.md.
//
// Spelling a brand name as a literal in this file would fail
// scripts/check-brand.mjs (it runs before every build).
// ─────────────────────────────────────────────────────────────────
import { BRAND } from '../brand.js'

/** Display name, e.g. in the header wordmark label, titles, disclaimers. */
export const BRAND_NAME = BRAND.name

/** Name used in study bylines and research credits ("PineX Research"). */
export const BRAND_LEGAL = BRAND.research

/** Bare domain, e.g. "pinex.in". */
export const BRAND_DOMAIN = BRAND.domain

export { BRAND }
