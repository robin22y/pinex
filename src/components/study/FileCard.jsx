/**
 * FileCard.jsx — the top of every study page: the depth selector, the File
 * Card (what it does, the 30-second view, what changed, the long view, the
 * fact check) and, at the end of the study, the reader's checklist.
 *
 * Data and rules: fileCard.js. Tap-to-learn text: src/lib/fileCardGlossary.js.
 * Layout is in study.css under .fc / .cf-depth / .cf-check; colours are
 * inline styles from the study tokens (neutral only: no good/bad colours).
 * Behaviour (depth choice, long-view drawer, checklist ticks) is in the page
 * script, charts/terminal.js; everything reads fine with JS off.
 *
 * Guests see all of this: only chapter body text follows the free-study rule.
 */
import { Markdown } from './markdown.jsx'
import { CHECKLIST, DEPTHS, FILE_CARD_FOOTER, fileCard } from './fileCard.js'
import { FILE_CARD_DRAWER, FILE_CARD_GLOSSARY } from '../../lib/fileCardGlossary.js'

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

// ── Tap to learn ────────────────────────────────────────────────────────

function Learn({ keys, source }) {
  const D = FILE_CARD_DRAWER
  return (
    <div className="fc-drawer" style={{ borderTop: RULE, background: 'var(--pn2)' }}>
      {keys.map((k) => {
        const g = FILE_CARD_GLOSSARY[k]
        if (!g) return null
        return (
          <dl key={k} className="fc-g">
            <dt style={MUTE}>{D.what}</dt>
            <dd style={INK}>{g.what}</dd>
            <dt style={MUTE}>{D.how}</dt>
            <dd style={INK}>{g.how}</dd>
            <dt style={MUTE}>{D.check}</dt>
            <dd style={INK}>{g.check}</dd>
          </dl>
        )
      })}
      <p className="fc-src" style={MUTE}>
        {D.source}: <span style={INK}>{source || D.no_source}</span>
      </p>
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
        </summary>
        <Learn keys={r.learn} source={titles.get(r.source_id)} />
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

function LongView({ long, titles }) {
  if (!long || !long.rows.length) return null
  const learnKeys = [...new Set(long.rows.map((r) => r.learn))]
  return (
    <div className="fc-long" id="long-view">
      <h3 className="fc-h3" style={MUTE}>
        The long view {long.unitLabel ? <span className="num" style={MUTE}>· {long.unitLabel}</span> : null}
      </h3>
      <div className="fc-lv" tabIndex={0} role="region" aria-label="The long view">
        <table className="fc-t num">
          <thead>
            <tr>
              <th scope="col" style={{ ...MUTE, background: 'var(--pn)' }}><span className="sr-only">Figure</span></th>
              {long.years.map((y) => (
                <th key={y} scope="col" style={{ ...MUTE, background: 'var(--pn)' }}>{y}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {long.rows.map((r) => (
              <tr key={r.key} style={{ borderTop: RULE }}>
                <th scope="row" style={{ ...MUTE, background: 'var(--pn)' }}>{r.label}</th>
                {r.cells.map((c, i) => (
                  <td key={long.years[i]} style={{ ...INK, background: 'var(--pn)' }}>
                    {c ? (
                      <button type="button" className="fc-cell" data-g={r.learn} data-src={titles.get(c.source_id) || ''} data-at={`${r.label} · ${long.years[i]}`} style={INK}>
                        {c.value}
                      </button>
                    ) : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Filled by the page script from the templates below when a figure is tapped. */}
      <div className="fc-lvd" hidden aria-live="polite" style={{ border: RULE, background: 'var(--pn2)' }}>
        <p className="fc-at num" style={INK} />
        <div className="fc-lvd-b" />
        <button type="button" className="fc-x" style={{ color: 'var(--amb)' }}>Close</button>
      </div>
      {learnKeys.map((k) => (
        <template key={k} data-fc-g={k}>
          <Learn keys={[k]} source="" />
        </template>
      ))}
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

/** Ticks are saved in this browser only (localStorage "cf_checklist_<slug>"); never sent anywhere. */
export function ReaderChecklist({ slug }) {
  if (!slug) return null
  return (
    <section className="cf-check" id="your-checklist" data-slug={slug} aria-labelledby="cf-check-h" style={{ borderTop: RULE, borderBottom: RULE, background: 'var(--pn)' }}>
      <h2 id="cf-check-h" className="fc-h" style={MUTE}>Your checklist — private to you</h2>
      <ul className="fc-list" role="list">
        {CHECKLIST.map((label, i) => (
          <li key={i} style={{ borderTop: RULE }}>
            <label className="cf-ci" style={INK}>
              <input type="checkbox" data-i={i} />
              <span>{label}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  )
}
