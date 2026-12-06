/**
 * format.js — deterministic formatting for Company Study components.
 *
 * Everything here is hand-rolled rather than Intl-based on purpose: the same
 * components render in Node (static prerender) and in the browser (admin
 * preview), and ICU data differs between runtimes. Hand-rolled output is
 * byte-identical in both.
 *
 * Missing values (null / undefined / '' / NaN) always render as DASH —
 * never as 0.
 */

export const DASH = '—'
const MINUS = '−' // U+2212, typographic minus

/** Parse a number from a number or numeric string (PostgREST may send either). */
export function toNum(v) {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : null
}

export function isMissing(v) {
  return toNum(v) === null
}

// ── Currency ────────────────────────────────────────────────────────────

const SYMBOLS = {
  INR: '₹',
  USD: 'US$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  CNY: 'CN¥',
  HKD: 'HK$',
  SGD: 'S$',
  AUD: 'A$',
  CAD: 'C$',
  NZD: 'NZ$',
  KRW: '₩',
  TWD: 'NT$',
}

/** '₹', 'US$', or the ISO code followed by a space for anything unmapped. */
export function currencySymbol(currency) {
  if (!currency) return ''
  const code = String(currency).toUpperCase()
  return SYMBOLS[code] ?? `${code} `
}

/** Indian lakh/crore digit grouping for INR or lakh/crore units. */
export function usesIndianGrouping(currency, unit) {
  return String(currency || '').toUpperCase() === 'INR' || unit === 'lakh' || unit === 'crore'
}

/** "₹ crore", "US$ million", "€ billion". */
export function unitLabel(currency, unit) {
  return [currencySymbol(currency).trim(), unit].filter(Boolean).join(' ')
}

// ── Numbers ─────────────────────────────────────────────────────────────

function groupDigits(intStr, indian) {
  if (!indian) return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  if (intStr.length <= 3) return intStr
  const last3 = intStr.slice(-3)
  const rest = intStr.slice(0, -3)
  return `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${last3}`
}

/** Fewer decimals for big numbers: 1,234 · 85.4 · 4.56 */
export function autoDecimals(n) {
  const a = Math.abs(n)
  if (a >= 100) return 0
  if (a >= 10) return 1
  return 2
}

/**
 * formatNumber(1234567.8, { indian: true }) -> "12,34,568"
 * formatNumber(1234567.8)                   -> "1,234,568"
 */
export function formatNumber(value, { indian = false, decimals } = {}) {
  const n = toNum(value)
  if (n === null) return DASH
  const d = decimals ?? autoDecimals(n)
  const fixed = Math.abs(n).toFixed(d)
  const [int, frac] = fixed.split('.')
  const body = groupDigits(int, indian) + (frac ? `.${frac}` : '')
  const isNeg = n < 0 && Number(fixed) !== 0
  return (isNeg ? MINUS : '') + body
}

/** Number only, grouped for the given currency/unit (for table cells). */
export function formatFigure(value, currency, unit, opts = {}) {
  return formatNumber(value, { indian: usesIndianGrouping(currency, unit), decimals: opts.decimals })
}

/**
 * formatAmount(1234.5, 'INR', 'crore')   -> "₹1,235 crore"
 * formatAmount(48.25, 'USD', 'million')  -> "US$48.3 million"
 * formatAmount(-12, 'INR', 'crore')      -> "−₹12.0 crore"
 */
export function formatAmount(value, currency, unit, opts = {}) {
  const n = toNum(value)
  if (n === null) return DASH
  const num = formatFigure(n, currency, unit, opts)
  const sign = num.startsWith(MINUS) ? MINUS : ''
  const abs = sign ? num.slice(1) : num
  return `${sign}${currencySymbol(currency)}${abs}${unit ? ` ${unit}` : ''}`
}

/**
 * How a key-metric unit is shown (study_kpi_periods.unit is free text).
 *   '%' → after the value ("6.8%") · 'x' → after the value ("2.43x")
 *   'bps' → after the value ("25 bps") · 'count' / empty → nothing
 *   'INR million' → once, by the metric name ("₹ million") · anything else → by the name
 * → { suffix, label }
 */
export function kpiUnit(unit) {
  const u = String(unit ?? '').trim()
  if (!u || /^(count|number|no\.?|#)$/i.test(u)) return { suffix: '', label: '' }
  if (u === '%') return { suffix: '%', label: '' }
  if (/^(x|×|times)$/i.test(u)) return { suffix: 'x', label: '' }
  if (/^bps$/i.test(u)) return { suffix: ' bps', label: '' }
  const cur = /^([A-Z]{3})\s+(.+)$/.exec(u)
  if (cur) return { suffix: '', label: `${currencySymbol(cur[1]).trim()} ${cur[2]}` }
  return { suffix: '', label: u }
}

/** Decimal places a value was given with (0.66 → 2, 13.4 → 1, 72659 → 0), capped. */
export function givenDecimals(value, cap = 2) {
  const n = toNum(value)
  if (n === null) return 0
  const m = /\.(\d+)$/.exec(String(value).trim()) || /\.(\d+)$/.exec(String(n))
  return Math.min(cap, m ? m[1].replace(/0+$/, '').length : 0)
}

/** "12.3%" */
export function formatPct(value, decimals = 1) {
  const n = toNum(value)
  if (n === null) return DASH
  return `${formatNumber(n, { decimals })}%`
}

/** "+12.3%" / "−4.0%" — for growth rates. */
export function formatSignedPct(value, decimals = 1) {
  const n = toNum(value)
  if (n === null) return DASH
  const body = formatNumber(n, { decimals })
  return `${n > 0 && body !== formatNumber(0, { decimals }) ? '+' : ''}${body}%`
}

/** "+1.2 pp" — for changes in margins / holdings. */
export function formatPp(value, decimals = 1) {
  const n = toNum(value)
  if (n === null) return DASH
  const body = formatNumber(n, { decimals })
  return `${n > 0 && body !== formatNumber(0, { decimals }) ? '+' : ''}${body} pp`
}

/** Growth in % from prev to curr. Null when prev is missing or not positive. */
export function growth(curr, prev) {
  const c = toNum(curr)
  const p = toNum(prev)
  if (c === null || p === null || p <= 0) return null
  return ((c - p) / p) * 100
}

/** num / den in %. Null when den is missing or not positive. */
export function margin(num, den) {
  const n = toNum(num)
  const d = toNum(den)
  if (n === null || d === null || d <= 0) return null
  return (n / d) * 100
}

// ── Dates ───────────────────────────────────────────────────────────────

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function dateParts(value) {
  if (!value) return null
  const s = value instanceof Date ? value.toISOString() : String(value)
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  if (!m) return null
  const month = Number(m[2])
  if (month < 1 || month > 12) return null
  return { y: Number(m[1]), m: month, d: Number(m[3]) }
}

// Page language for dates (set by uiText.withUi around a static render).
// English keeps the hand-rolled format; other languages use Intl with
// Western digits (e.g. ml-IN: "8 നവംബർ 2026").
let FORMAT_LANG = 'en'
export function setFormatLang(lang) {
  FORMAT_LANG = lang || 'en'
}
const INTL_DATE = new Map()
function intlDate(p, withDay) {
  const key = `${FORMAT_LANG}|${withDay}`
  if (!INTL_DATE.has(key)) {
    INTL_DATE.set(
      key,
      new Intl.DateTimeFormat(`${FORMAT_LANG}-IN-u-nu-latn`, withDay ? { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' } : { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    )
  }
  return INTL_DATE.get(key).format(new Date(Date.UTC(p.y, p.m - 1, p.d)))
}

/** "8 Nov 2026" — always English (terminal codes, generated English text). */
export function formatDateEn(value) {
  const p = dateParts(value)
  return p ? `${p.d} ${MONTHS[p.m - 1]} ${p.y}` : DASH
}

/** "Nov 2026" — always English. */
export function formatMonthYearEn(value) {
  const p = dateParts(value)
  return p ? `${MONTHS[p.m - 1]} ${p.y}` : DASH
}

/** "8 Nov 2026" (page language). Reads the YYYY-MM-DD part only, so no timezone drift. */
export function formatDate(value) {
  const p = dateParts(value)
  if (!p) return DASH
  return FORMAT_LANG === 'en' ? formatDateEn(value) : intlDate(p, true)
}

/** "Nov 2026" (page language) */
export function formatMonthYear(value) {
  const p = dateParts(value)
  if (!p) return DASH
  return FORMAT_LANG === 'en' ? formatMonthYearEn(value) : intlDate(p, false)
}

/** "2026-11-08" for <time dateTime>. */
export function isoDate(value) {
  const p = dateParts(value)
  if (!p) return undefined
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`
}

/** The row's own fiscal_label, else "Sep 2026" from period_end. */
export function fiscalLabel(row) {
  const label = typeof row?.fiscal_label === 'string' ? row.fiscal_label.trim() : ''
  if (label) return label
  return row?.period_end ? formatMonthYear(row.period_end) : DASH
}

// ── URLs ────────────────────────────────────────────────────────────────

/** Only http(s), mailto, same-site paths and in-page anchors are linked. */
export function safeHref(url) {
  if (typeof url !== 'string') return null
  const u = url.trim()
  if (/^https?:\/\//i.test(u) || /^mailto:/i.test(u)) return u
  if (u.startsWith('#')) return u
  if (u.startsWith('/') && !u.startsWith('//')) return u
  return null
}

/** Images: http(s) or same-site paths only. */
export function safeSrc(url) {
  if (typeof url !== 'string') return null
  const u = url.trim()
  if (/^https?:\/\//i.test(u)) return u
  if (u.startsWith('/') && !u.startsWith('//')) return u
  return null
}
