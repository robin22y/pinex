/**
 * uiText.js — the study pages' chrome text ("SEE DATA", "Updated",
 * panel captions, table headings …) and the page language.
 *
 * Every visible chrome string goes through t(key, vars). It resolves, in
 * order: the labels set for the current render (the prerender passes
 * 'i18n.<lang>.site.labels' merged over 'site.labels'), then UI_DEFAULTS —
 * the English the pages have always shown, so English output is unchanged.
 * Financial and accounting terms (Revenue, EBITDA, YoY …) stay English in
 * every language, matching the translation glossary, and are not labels.
 *
 * The current language / labels / link prefix are module state set with
 * withUi() around a SYNCHRONOUS render (react-dom/server renderToStaticMarkup).
 * Outside withUi() everything is English with the defaults — the SPA, the
 * admin preview and the /home strip never call it.
 */
import { createElement } from 'react'
import { setFormatLang } from './format.js'
import { CATEGORY_LABELS, DEVELOPMENT_LABELS, SEVERITY_LABELS } from './labels.js'
import { BRAND } from '../../brand.js'

export const UI_DEFAULTS = {
  // header bar, dials, story
  bar_sector: 'SECTOR',
  bar_basis: 'BASIS',
  bar_last_filing: 'LAST FILING',
  key_numbers: 'Key numbers',
  source: 'Source',
  sources: 'Sources',
  open_panel: 'Open full panel ↓',
  see_data: 'SEE DATA',
  story: 'Story',
  chapters: '{title} · {n} CHAPTERS',
  min_read: '{n} min read',
  updated: 'Updated',
  // visual-first layout: 30-second card, story cards, full study, section cards
  glance: 'In 30 seconds',
  see_chart: 'See the chart',
  cards_title: 'The story in {n} cards',
  cards_label: 'Story cards',
  card_of: '{n} / {total}',
  card_prev: 'Previous card',
  card_next: 'Next card',
  read_part: 'Read this part',
  full_study: 'Read the full study ({n} min)',
  full_study_plain: 'Read the full study',
  // members-only part of a study (guests see the preview + this prompt)
  gate_title: 'Read the full study',
  gate_text: 'The story cards, every data panel, the full study and the detailed sections are for registered members. Signing up is free.',
  gate_login: 'Log in',
  gate_register: 'Create a free account',
  gate_loading: 'Loading the full study…',
  gate_error: 'The full study could not be loaded. Reload the page to try again.',
  open_all: 'Open all',
  close_all: 'Close all',
  count_parts_one: '{n} part',
  count_parts_many: '{n} parts',
  count_people_one: '{n} person',
  count_people_many: '{n} people',
  count_products_one: '{n} product',
  count_products_many: '{n} products',
  count_markets_one: '{n} market',
  count_markets_many: '{n} markets',
  count_developments_one: '{n} development',
  count_developments_many: '{n} developments',
  count_risks_one: '{n} risk',
  count_risks_many: '{n} risks',
  count_watch_one: '{n} thing to watch',
  count_watch_many: '{n} things to watch',
  count_sources_one: '{n} source',
  count_sources_many: '{n} sources',
  count_high: '{n} high',
  // DATA grid and charts
  data_title: 'DATA · ALL PANELS',
  data_hint: 'Tap a panel header to collapse or expand',
  see_numbers: 'See the numbers',
  source_none: 'Source: company filings.',
  calc_by_pinex: `Calculations by ${BRAND.name}.`,
  and_more: 'and {n} more',
  as_of: 'As of {date}',
  other: 'Other',
  promoter_holders: 'Promoter holders',
  promoters_sub: 'promoters',
  pledged_part: '{pct} of it pledged',
  legend_firm: 'Firm',
  legend_not_firm: 'Not yet firm',
  ...Object.fromEntries(Object.entries(CATEGORY_LABELS).map(([k, v]) => [`cat_${k}`, v])),
  // tables and lists
  metric: 'Metric',
  segment: 'Segment',
  holder: 'Holder',
  trend: 'Trend',
  year_earlier: 'Year earlier',
  standalone: 'Standalone',
  consolidated: 'Consolidated',
  reported_figures: 'Reported figures',
  quarter_caption: `{unit}, unless stated. Margins and changes are computed by ${BRAND.name} from the reported figures.`,
  fy_caption: `Fiscal years, {basis}. {unit}; EPS in {eps}. Margins computed by ${BRAND.name}.`,
  basis_standalone: 'standalone',
  basis_consolidated: 'consolidated',
  reporting_currency: 'reporting currency',
  kpi_caption: 'Key operating figures as the company reports them, latest period first. Annual columns cover the fiscal year; quarterly columns, the quarter.',
  segment_caption: `Segment revenue, {unit} ({basis}). Share and margin computed by ${BRAND.name}.`,
  share_at: 'Share, {period}',
  shareholding_caption: 'Disclosed shareholding, % of total shares. Categories follow the company’s filings and can overlap (for example, mutual funds are usually part of domestic institutions).',
  ownership_note: 'Changes in holdings disclosed in shareholding filings. Disclosure thresholds vary by market, so a holding that drops below the threshold is shown as no longer disclosed.',
  period_to: '{from} to {to}',
  change_pp: 'Change {change}',
  accessed: 'Accessed',
  severity: 'Severity',
  ...Object.fromEntries(Object.entries(SEVERITY_LABELS).map(([k, v]) => [`severity_${k}`, v])),
  ...Object.fromEntries(Object.entries(DEVELOPMENT_LABELS).map(([k, v]) => [`dev_${k}`, v])),
  what_changed: 'What changed',
  education: 'Education',
  before_this: 'Before this',
  how_it_started: 'How it started',
  used_for: 'Used for',
  end_markets: 'End markets',
  disclosed_customers: 'Disclosed customers',
  worth_knowing: 'Worth knowing',
  inputs: 'Inputs',
  calculation: 'Calculation',
  result: 'Result',
  notes: 'Notes',
  then: 'Then',
  now: 'Now',
  next: 'Next',
  archived_copy: 'archived copy',
  increases: 'Increases',
  decreases: 'Decreases',
  newly_disclosed: 'Newly disclosed holdings',
  no_longer_disclosed: 'No longer disclosed',
  // directory
  dir_research: 'RESEARCH',
  dir_company_studies: 'Company studies',
  dir_studies: 'STUDIES',
  all_studies: 'All studies',
  study_count_one: '{n} study',
  study_count_many: '{n} studies',
  dir_empty: 'The first studies are on their way.',
  dir_sectors: 'Browse by sector',
  dir_showing: 'Showing',
  dir_show_all: 'Show all studies',
  dir_search: 'Search studies',
  dir_search_ph: 'Company, ticker or sector',
  dir_sort: 'Sort',
  dir_sort_lead: 'Featured first',
  dir_sort_new: 'Recently updated',
  dir_sort_short: 'Shortest read',
  dir_sort_az: 'A to Z',
  dir_count_of: '{n} of {total} studies',
  dir_no_match: 'No study matches that yet.',
  read_next: 'Read next',
  source_close: 'Close',
  source_all: 'All sources',
  checked_against: 'Checked against',
  gl_label: 'What this means',
  gl_more: 'More about this term',
  act_follow: 'Follow',
  act_following: 'Following',
  act_save: 'Save',
  act_saved: 'Saved',
  act_save_card: 'Save {name}',
  act_my: 'My studies',
  act_toast_guest: 'Saved in this browser. Create a free account to keep your studies on every device and get an email when a company you follow has new results.',
  act_toast_join: 'Create a free account',
  act_toast_member: 'Added to My studies. If you follow it, we email you when it has new results.',
  cont_label: 'Continue reading',
  cont_read: '{n}% read',
  cont_back: 'Pick up where you left off',
  log_title: 'Update history ({n})',
  log_results: 'Results for {label} added',
  log_results_plain: 'New results added',
  log_updated: 'Study updated',
  log_published: 'Study first published',
  new_results: 'New results',
  // weekly email sign-up (WeeklyEmail.jsx)
  nl_title: 'Get the weekly email',
  nl_text: 'New and updated studies once a week, in plain English. No tips.',
  nl_label: 'Your email',
  nl_button: 'Sign up',
  nl_ok: 'Thanks, you\u2019re signed up. Every email has a one-click unsubscribe link.',
  nl_err: 'That didn\u2019t work. Check the address and try again.',
  nl_fine: 'We use your email only for this. Unsubscribe anytime.',
  nl_privacy: 'Privacy',
  // Telegram community prompt (TelegramJoin.jsx)
  tg_title: 'Learn markets together on Telegram',
  tg_text: 'Join pineX-Learn, our free Telegram group. Ask questions about a study, share what you\u2019re reading and learn with other readers. No tips.',
  tg_button: 'Join on Telegram',
  sector_count_one: '{n} sector',
  sector_count_many: '{n} sectors',
  // language switcher, page chrome
  language: 'Language',
  study_page_title: '{name} — Company Study',
  nav_company_studies: 'Company studies',
  skip_to_content: 'Skip to content',
}

/** Chart panel titles / deks: keys chart_<key>_title / chart_<key>_dek (defaults in charts/text.js). */
export const CHART_LABEL_KEYS = [
  'kpi_strip', 'revenue_quarters', 'margins', 'where_100', 'profit_vs_cash', 'balance', 'interest_share',
  'kpi_trend', 'pipeline', 'ownership', 'timeline', 'segment_mix', 'target_progress',
]

let CUR = { lang: 'en', labels: null, prefix: '' }

export const uiLang = () => CUR.lang
/** '' for English, '/ml' for Malayalam: prefix for links to other study pages. */
export const uiPrefix = () => CUR.prefix

const fill = (s, vars) => (vars ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s)
const has = (v) => typeof v === 'string' && v.trim() !== ''

/** The chrome string for key, from the current labels or the English default. */
export function t(key, vars, fallback) {
  const v = CUR.labels?.[key]
  return fill(has(v) ? v : (UI_DEFAULTS[key] ?? fallback ?? key), vars)
}

/** A count label: key_one for 1, key_many otherwise ("8 risks"). */
export const tCount = (key, n) => t(`${key}_${n === 1 ? 'one' : 'many'}`, { n })

/** True when key has a label for the current render (so an English default is not shown as local text). */
export const hasLabel = (key) => has(CUR.labels?.[key])

/**
 * Run fn (a synchronous render) with a language, labels and link prefix.
 * Restores the previous state afterwards, even when fn throws.
 */
export function withUi({ lang = 'en', labels = null, prefix = '' }, fn) {
  const prev = CUR
  CUR = { lang, labels, prefix }
  setFormatLang(lang)
  try {
    return fn()
  } finally {
    CUR = prev
    setFormatLang(prev.lang)
  }
}

/** labels for a language: 'i18n.<lang>.site.labels' over 'site.labels'. */
export function resolveLabels(site, lang) {
  const base = site?.['site.labels'] || {}
  if (!lang || lang === 'en') return { ...base }
  return { ...base, ...(site?.[`i18n.${lang}.site.labels`] || {}) }
}

/** Section titles for a language: label keys 'section.<id>' over 'study.sections'. */
export function resolveSectionTitles(site, lang) {
  const base = { ...(site?.['study.sections'] || {}) }
  if (!lang || lang === 'en') return base
  for (const [k, v] of Object.entries(site?.[`i18n.${lang}.site.labels`] || {})) {
    if (k.startsWith('section.') && has(v)) base[k.slice(8)] = v
  }
  return base
}

/** Spread onto the element holding row[field]: lang="en" when that field kept its English. */
export const enAttr = (row, field) => (row?.__en && row.__en.includes(field) ? { lang: 'en' } : {})

/** node, or node inside <div lang="en"> when row[field] kept its English (no wrapper otherwise). */
export const enWrap = (row, field, node, tag = 'div') => (row?.__en && row.__en.includes(field) ? createElement(tag, { lang: 'en' }, node) : node)
