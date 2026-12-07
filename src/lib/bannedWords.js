// Words the public homepage must never show. The homepage is research
// and education, not advice: none of these may appear in its copy.
// Used by the admin content check (contentCheck.js) and by the build
// (scripts/check-homepage-words.mjs, postbuild), which fails if any of
// them shows up in dist/studies-home.html. Plain data — no imports, so
// Node can load it without Vite.
export const HOMEPAGE_BANNED_WORDS = [
  'buy', 'sell', 'hold', 'signal', 'target', 'entry', 'stop loss', 'bullish', 'bearish',
  'rating', 'recommendation', 'upside', 'downside', 'undervalued', 'overvalued',
]

const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\s-]+')
// Whole words, with simple inflections (buys, buying, signals, entries,
// ratings, …). "holding(s)" and "shareholding" are not hits: the first
// is a noun the studies use for ownership, the second is one word.
const forms = (w) => {
  if (w === 'entry') return 'entr(?:y|ies)'
  if (w === 'hold') return 'holds?'
  return `${esc(w)}(?:s|ing|ed)?`
}
export const bannedWordRe = () =>
  new RegExp(`\\b(${HOMEPAGE_BANNED_WORDS.slice().sort((a, b) => b.length - a.length).map(forms).join('|')})\\b`, 'gi')
