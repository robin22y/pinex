// css-min.mjs — a small, safe CSS minifier for the CSS the study prerender
// inlines into every static page (study.css, study-i18n.css, fonts.css).
// Removes comments and collapses whitespace around { } ; , and >. It never
// touches a space before ':' (".a :focus-visible" is a descendant
// selector) and leaves quoted strings alone.
const STRINGS = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/

export function minifyCss(css) {
  return String(css)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(STRINGS)
    .map((p, i) =>
      i % 2
        ? p
        : p
            .replace(/\s+/g, ' ')
            .replace(/\s*([{};,>])\s*/g, '$1')
            .replace(/;}/g, '}'),
    )
    .join('')
    .trim()
}
