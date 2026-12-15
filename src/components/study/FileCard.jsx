/**
 * FileCard.jsx — the top of every study page: the depth selector, the File
 * Card (what it does, the 30-second view, what changed, the long view, the
 * fact check) and, at the end of the study, the reader's checklist.
 *
 * Data and rules: fileCard.js. Tap-to-learn text and checklist labels:
 * src/lib/fileCardGlossary.js, which the page does NOT carry: the page script
 * (charts/fileCardScript.js) fetches it as /file-card-glossary.json on the
 * first tap or when the checklist comes near. The long view ships as a
 * small JSON block and is built when it comes near the screen. So the
 * first view carries only the card's facts.
 * Layout is in study.css under .fc / .cf-depth / .cf-check; colours are
 * inline styles from the study tokens (neutral only: no good/bad colours).
 * Behaviour (depth choice, long-view drawer, checklist ticks) is in the page
 * script, charts/terminal.js; everything reads fine with JS off.
 *
 * Guests see all of this: only chapter body text follows the free-study rule.
 */
import { Markdown } from './markdown.jsx'
import { DEPTHS, FILE_CARD_FOOTER, fileCard } from './fileCard.js'

const INK = { color: 'var(--ink)' }
const MUTE = { color: 'var(--mute)' }
const RULE = '1px solid var(--rule)'

// ── Depth selector ──────────────────────────────────────────────────────

export function DepthBar() {
  return (
    <div className="wrap cf-depth" id="cf-depth" role="group" aria-label="Reading depth" hidden>
      {DEPTHS.map(([v, label]) => (
        <button key={v} type="button" className="cf-d num" data-depth={v} aria-pressed="false" style={{ border: RULE, background: 'var(--pn)', color: 'var(--ink)' }}>
          {label}
        </button>
      ))}
    </div>
  )
}

// ── The card ────────────────────────────────────────────────────────────

function ViewRow({ r, titles }) {
  return (
    <li className="fc-row" data-key={r.key} style={{ borderTop: RULE }}>
      <details className="fc-tap">
        <summary>
          <span className="fc-l" style={MUTE}>{r.label}</span>
          <span className="fc-v num" style={INK}>{r.figure}</span>
          {r.dir ? (
            <span className="fc-dir num" style={MUTE}>
              {r.dir.arrow ? <span aria-hidden="true">{r.dir.arrow} </span> : null}
              {r.dir.text}
            </span>
          ) : null}
          {r.sub ? <span className="fc-sub" style={MUTE}>{r.sub}</span> : null}
          {r.line ? <span className="fc-line" style={INK}>{r.line}</span> : null}
          {r.note ? <span className="fc-oo" style={MUTE}>{r.note}</span> : null}
        </summary>
        {/* Tap to learn: filled by the page script from the glossary. */}
        <div className="fc-drawer" data-g={r.learn.join(',')} data-src={titles.get(r.source_id) || ''} hidden style={{ borderTop: RULE, background: 'var(--pn2)' }} />
      </details>
    </li>
  )
}

function Changed({ notes }) {
  if (!notes.length) return null
  return (
    <div className="fc-changed" id="what-changed">
      <h3 className="fc-h3" style={MUTE}>What changed</h3>
      <ul className="fc-list" role="list">
        {notes.map((x) => (
          <li key={x.id} style={{ borderTop: RULE }}>
            <details className="fc-note">
              <summary>
                <span className="fc-nl num" style={INK}>{x.label}</span>
                <span className="fc-nt" style={INK}>{x.line}</span>
                <span className="fc-more" style={{ color: 'var(--amb)' }}>More</span>
              </summary>
              <div className="fc-nb" style={INK}>
                <Markdown source={x.md} keyPrefix={`wc-${x.id}`} />
              </div>
            </details>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Escaped for a <script type="application/json"> block. */
const jsonBlock = (v) => JSON.stringify(v).replace(/</g, '\\u003c')

/**
 * The long view ships as JSON: { y: years, u: unit, s: source titles,
 * r: [{ k, l, g, c: [value | null], i: [source index], o: [one-off note] }] }.
 * The page script builds the table (and its tap-to-learn drawer) when it
 * comes near the screen.
 */
function LongView({ long, titles }) {
  if (!long || !long.rows.length) return null
  const src = []
  const idx = (id) => {
    const t = titles.get(id)
    if (!t) return -1
    if (!src.includes(t)) src.push(t)
    return src.indexOf(t)
  }
  const data = {
    y: long.years,
    r: long.rows.map((r) => ({
      k: r.key, l: r.label, g: r.learn,
      c: r.cells.map((c) => (c ? c.value : null)),
      i: r.cells.map((c) => (c ? idx(c.source_id) : -1)),
      o: r.cells.map((c) => (c?.note ? c.note : null)),
    })),
  }
  data.s = src
  return (
    <div className="fc-long" id="long-view">
      <h3 className="fc-h3" style={MUTE}>
        The long view {long.unitLabel ? <span className="num" style={MUTE}>· {long.unitLabel}</span> : null}
      </h3>
      <div className="fc-lv" tabIndex={0} role="region" aria-label="The long view" />
      <script type="application/json" className="fc-lv-data" dangerouslySetInnerHTML={{ __html: jsonBlock(data) }} />
      <div className="fc-lvd" hidden aria-live="polite" style={{ border: RULE, background: 'var(--pn2)' }}>
        <p className="fc-at num" style={INK} />
        <div className="fc-lvd-b" />
        <button type="button" className="fc-x" style={{ color: 'var(--amb)' }}>Close</button>
      </div>
    </div>
  )
}

function FactCheck({ facts }) {
  if (!facts.length) return null
  return (
    <div className="fc-facts" id="fact-check">
      <h3 className="fc-h3" style={MUTE}>Fact check — what the numbers show. You decide what matters.</h3>
      <ol className="fc-list" role="list">
        {facts.map((f) => (
          <li key={f.key} className="fc-f" data-key={f.key} style={{ borderTop: RULE }}>
            <span className="fc-ft" style={INK}>{f.text}</span>
            <span className="fc-fa num" style={INK}>
              {f.answer}
              {f.note ? <span style={MUTE}> {f.note}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

export default function FileCard({ study, titles }) {
  const k = fileCard(study)
  if (!k) return null
  const t = titles || new Map()
  return (
    <section className="fc" id="file-card" aria-labelledby="fc-h" data-lender={k.type.lender ? '1' : '0'} data-market={k.type.market || ''} style={{ background: 'var(--pn)', borderTop: RULE, borderBottom: RULE }}>
      <div className="wrap fc-in">
        <h2 id="fc-h" className="fc-h" style={MUTE}>
          The file{k.upTo ? <span className="num" style={INK}> · Figures up to {k.upTo}</span> : null}
        </h2>
        {k.what ? (
          <div className="fc-what">
            {k.what.summary ? <p className="fc-sum" style={INK}>{k.what.summary}</p> : null}
            {k.what.sector ? <p className="fc-sec" style={MUTE}>{k.what.sector}</p> : null}
          </div>
        ) : null}
        {k.view.length ? (
          <div className="fc-view" id="thirty-seconds">
            <h3 className="fc-h3" style={MUTE}>The 30-second view</h3>
            <ul className="fc-list" role="list">
              {k.view.map((r) => (
                <ViewRow key={r.key} r={r} titles={t} />
              ))}
            </ul>
          </div>
        ) : null}
        <Changed notes={k.changed} />
        <LongView long={k.long} titles={t} />
        <FactCheck facts={k.facts} />
        <p className="fc-foot" style={MUTE}>{FILE_CARD_FOOTER}</p>
      </div>
    </section>
  )
}

// ── Your checklist (end of the study) ───────────────────────────────────

/**
 * Ticks are saved in this browser only (localStorage "cf_checklist_<slug>");
 * never sent anywhere. The 8 boxes are built by the page script from the
 * glossary file (CHECKLIST) when the section comes near.
 */
export function ReaderChecklist({ slug }) {
  if (!slug) return null
  return (
    <section className="cf-check" id="your-checklist" data-slug={slug} aria-labelledby="cf-check-h" style={{ borderTop: RULE, borderBottom: RULE, background: 'var(--pn)' }}>
      <h2 id="cf-check-h" className="fc-h" style={MUTE}>Your checklist — private to you</h2>
      <ul className="fc-list" role="list" />
    </section>
  )
}
