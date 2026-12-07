/**
 * cards.js — what each story card shows (pure; Visual.jsx renders it).
 *   1. the chapter's first dial chip: that dial's value_text + sub_text
 *   2. else the first **bold** text with a number in the summary or body
 *   3. else a keyword icon (money, cash, people, factory, warning, clock;
 *      a page icon by default)
 * Only data already in the study: nothing is computed or invented here.
 */
// First match wins. English stems; other languages use the default icon.
const ICON_WORDS = [
  ['warning', /\b(risk|warn|problem|concern|threat|danger|loss|decline|fall|slow|pledge|fraud|dispute)/],
  ['cash', /\b(cash|debt|borrow|loan|balance sheet|working capital|liquidity|interest)/],
  ['money', /(₹|\$|\b(revenue|sales|profit|margin|earn|income|money|price|valuation|dividend|cost|crore|order book))/],
  ['people', /\b(founder|promoter|family|management|ceo|people|team|employee|leader|board|owner|shareholder|customer|partner)/],
  ['factory', /\b(plant|factory|capacity|manufactur|facility|production|capex|build|site)/],
  ['clock', /\b(year|history|began|start|decade|time|future|next|ahead|timeline|today|origin)/],
]
export function iconFor(text) {
  const s = String(text || '').toLowerCase()
  for (const [k, re] of ICON_WORDS) if (re.test(s)) return k
  return 'story'
}

const BOLD_RE = /\*\*([^*\n]+)\*\*|__([^_\n]+)__/g
/** The first **bold** text that holds a number, in the summary then the body. */
export function boldFigure(...texts) {
  for (const s of texts) {
    for (const m of String(s || '').matchAll(BOLD_RE)) {
      const v = (m[1] ?? m[2]).trim()
      if (/\d/.test(v) && v.length <= 28) return v
    }
  }
  return null
}

/** What a card shows: { kind: 'dial', dial } | { kind: 'figure', text } | { kind: 'icon', icon }. */
export function cardVisual(ch, dials) {
  const chip = (ch.chips || []).find((c) => c.kind === 'dial')
  const dial = chip && (dials || []).find((d) => d.code === chip.target)
  if (dial) return { kind: 'dial', dial }
  const fig = boldFigure(ch.summary, ch.body)
  if (fig) return { kind: 'figure', text: fig }
  return { kind: 'icon', icon: iconFor(`${ch.title} ${ch.summary}`) }
}

