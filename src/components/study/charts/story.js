/**
 * charts/story.js — story_md as numbered chapters, and the data links in it.
 *
 * Chapters: story_md split on "### " (and "## ") headings. Text before the
 * first heading is an unnumbered lead.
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

/** → { lead: { body, links } | null, chapters: [{ n, title, body, links }] } */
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
    const { text, values } = extractDataLinks(b.lines.join('\n'))
    return { title: b.title, body: text.trim(), links: values }
  })
  const lead = shaped[0].title === null && (shaped[0].body || shaped[0].links.length) ? shaped[0] : null
  const chapters = shaped.filter((b) => b.title !== null).map((b, i) => ({ ...b, n: i + 1 }))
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
