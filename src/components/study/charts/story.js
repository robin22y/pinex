/**
 * charts/story.js — story_md as numbered chapters, and the data links in it.
 *
 * Chapters: story_md split on "### " (and "## ") headings. Text before the
 * first heading is an unnumbered lead.
 *
 * Chapter summary: the first non-empty line under a heading may start with
 * ">> " — the chapter's one-line plain-English summary. It is taken out of
 * the body (a ">>" line never renders as text). Without one, the summary is
 * the first sentence of the chapter's first paragraph, cut at 140
 * characters (summarySource: 'fallback').
 *
 * Data links: a line such as
 *     {{data: cash, balance}}
 * becomes circular "SEE DATA" chips at the end of its chapter. Each value
 * is a dial code (opens that dial's drawer), a chart_key or a panel code
 * (opens and scrolls to that panel). Unknown values are dropped from the
 * page and reported (admin preview warning). The token never reaches the
 * page as text.
 */
const TOKEN_RE = /\{\{\s*data\s*:([^}]*)\}\}/gi
const HEADING_RE = /^#{2,3}\s+(.+?)\s*#*\s*$/

/** Remove every {{data: …}} token; return the cleaned text and the raw values. */
export function extractDataLinks(md) {
  const values = []
  const text = String(md || '').replace(TOKEN_RE, (_, list) => {
    for (const v of list.split(/[,\s]+/)) if (v.trim()) values.push(v.trim())
    return ''
  })
  return { text, values }
}

const SUMMARY_RE = /^\s{0,3}>>\s?(.*)$/
const MAX_SUMMARY = 140

/** Markdown → plain text (links keep their text; **, *, _ dropped). */
export function plainText(md) {
  return String(md || '')
    .replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__/g, (_, a, b) => a ?? b)
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The first sentence of the first paragraph, at most 140 characters (… when cut). */
export function fallbackSummary(body) {
  const paras = String(body || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const first = paras.find((p) => !/^\s{0,3}([-*+]|\d{1,3}[.)])\s/.test(p)) || paras[0]
  if (!first) return ''
  const text = plainText(first.replace(/^\s{0,3}([-*+]|\d{1,3}[.)])\s+/gm, ''))
  // A sentence ends at . ? ! (or the Devanagari danda) followed by a space or the end — not "4.5".
  const m = /^.+?[.?!।](?=\s|$)/u.exec(text)
  const sentence = m ? m[0] : text
  if (sentence.length <= MAX_SUMMARY) return sentence
  const cut = sentence.slice(0, MAX_SUMMARY - 1)
  const sp = cut.lastIndexOf(' ')
  return `${(sp > 60 ? cut.slice(0, sp) : cut).replace(/[\s,;:–—-]+$/, '')}…`
}

/** Split a chapter's raw lines into its ">>" summary (or null) and the rest. */
function takeSummary(lines) {
  let summary = null
  const rest = []
  let seenText = false
  for (const line of lines) {
    const m = SUMMARY_RE.exec(line)
    if (m) {
      // Only the line directly under the heading is the summary; any other
      // ">>" line is dropped so it never renders as text.
      if (!seenText && summary === null && m[1].trim()) summary = m[1].trim()
      seenText = true
      continue
    }
    if (line.trim()) seenText = true
    rest.push(line)
  }
  return { summary, rest }
}

// Ids the study page already uses; a chapter slug never takes one.
const RESERVED_IDS = ['main', 'story', 'glance', 'cards', 'full-story', 'data', 'sections', 'then-now-next', 'founders', 'products', 'market', 'developments', 'risks', 'watching', 'central-question', 'sources', 'disclaimer']

/** URL-safe chapter anchor from its title (any script); "ch<n>" when nothing is left. */
export function chapterSlug(title, n, used) {
  let base = String(title || '')
    .toLowerCase()
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '')
  if (!base || /^\d/.test(base)) base = base ? `ch-${base}` : `ch${n}`
  let id = base
  for (let i = 2; used && used.has(id); i++) id = `${base}-${i}`
  if (used) used.add(id)
  return id
}

/**
 * → { lead: { body, links } | null,
 *     chapters: [{ n, slug, title, heading, summary, summarySource, body, links }] }
 */
export function storyChapters(md) {
  const lines = String(md || '').replace(/\r/g, '').split('\n')
  const blocks = []
  let cur = { title: null, lines: [] }
  for (const line of lines) {
    const h = HEADING_RE.exec(line)
    if (h) {
      blocks.push(cur)
      cur = { title: h[1].trim(), lines: [] }
    } else cur.lines.push(line)
  }
  blocks.push(cur)
  const shaped = blocks.map((b) => {
    const { summary, rest } = takeSummary(b.lines)
    const { text, values } = extractDataLinks(rest.join('\n'))
    return { title: b.title, summary, body: text.trim(), links: values }
  })
  const lead = shaped[0].title === null && (shaped[0].body || shaped[0].links.length) ? { body: shaped[0].body, links: shaped[0].links } : null
  const used = new Set(RESERVED_IDS)
  const chapters = shaped
    .filter((b) => b.title !== null)
    .map((b, i) => {
      const n = i + 1
      const own = b.summary !== null
      return {
        n,
        slug: chapterSlug(b.title, n, used),
        title: b.title,
        heading: b.title,
        summary: own ? b.summary : fallbackSummary(b.body),
        summarySource: own ? 'line' : 'fallback',
        body: b.body,
        links: b.links,
      }
    })
  return { lead, chapters }
}

/**
 * Resolve link values against what the page renders.
 * dials: [{ code }] · panels: [{ key, code }]
 * → { chips: [{ kind: 'dial'|'panel', target, label }], unknown: [value] }
 */
export function resolveDataLinks(values, dials, panels) {
  const chips = []
  const unknown = []
  const seen = new Set()
  for (const raw of values || []) {
    const up = raw.toUpperCase()
    const low = raw.toLowerCase()
    const dial = (dials || []).find((d) => d.code === up)
    const panel = dial ? null : (panels || []).find((p) => p.key === low || p.code === up)
    const chip = dial
      ? { kind: 'dial', target: dial.code, label: dial.code }
      : panel
        ? { kind: 'panel', target: panel.key, label: panel.code }
        : null
    if (!chip) unknown.push(raw)
    else if (!seen.has(`${chip.kind}:${chip.target}`)) {
      seen.add(`${chip.kind}:${chip.target}`)
      chips.push(chip)
    }
  }
  return { chips, unknown }
}
