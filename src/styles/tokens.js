/**
 * JS-side design tokens. Every value is a CSS variable from
 * src/theme.css, so components using C.* follow the active theme
 * (dark / light) and the brand accent from src/brand.js with no
 * per-callsite work. Add no raw hex here: add a variable to
 * theme.css and point at it.
 */
export const C = {
  base: 'var(--bg-primary)',
  surface: 'var(--bg-surface)',
  surface2: 'var(--bg-elevated)',
  surfaceCard: 'var(--bg-elevated)',
  border: 'var(--border)',
  borderHover: 'var(--border-hover)',
  text: 'var(--text-primary)',
  textHeading: 'var(--text-primary)',
  textMuted: 'var(--text-muted)',
  textFaint: 'var(--text-hint)',
  accent: 'var(--accent)',
  accentMuted: 'var(--accent-border)',
  accentBg: 'var(--accent-dim)',
  accentOn: 'var(--accent-on)',
  green:       'var(--positive)',
  greenBg:     'var(--positive-dim)',
  greenBorder: 'var(--positive-border)',
  amber:       'var(--warning)',
  amberBg:     'var(--warning-dim)',
  amberBorder: 'var(--warning-border)',
  red:         'var(--negative)',
  redBg:       'var(--negative-dim)',
  redBorder:   'var(--negative-border)',
  blue:        'var(--info)',
  blueBg:      'var(--info-dim)',
  purple:      'var(--info)', // closest semantic; the themes have no purple
}

// Space, radius, motion — mirror the CSS scale for inline styles.
export const SPACE = { half: 4, 1: 8, 2: 16, 3: 24, 4: 32, 5: 48, 6: 64 }
export const RADIUS = { sm: 8, md: 12, lg: 16, pill: 999 }
export const SHADOW = { raised: 'var(--shadow-raised)' }

// Font stacks (src/theme.css). `mono` is for figures only; `num`
// gives tabular figures in the UI sans.
export const FONTS = {
  mono: 'var(--font-mono)',
  serif: 'var(--font-serif)',
  sans: 'var(--font-sans)',
}

export const statusColor = (status) => {
  if (status === 'green') return C.green
  if (status === 'amber') return C.amber
  if (status === 'red') return C.red
  return C.textMuted
}

export const statusBg = (status) => {
  if (status === 'green') return C.greenBg
  if (status === 'amber') return C.amberBg
  if (status === 'red') return C.redBg
  return C.surfaceCard
}
