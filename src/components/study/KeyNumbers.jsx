/**
 * KeyNumbers — the Key numbers panel under the study header and dials.
 * Data and rules: keyNumbers.js. Layout (grid, sticky on desktop) is in
 * study.css under .kn; colours are inline styles from the study tokens.
 * Renders nothing when the study has no FY row with numbers.
 */
import { keyNumbers } from './keyNumbers.js'

export const KEY_NUMBERS_FOOTER = 'From company filings · our calculations marked · not investment advice'

export default function KeyNumbers({ study }) {
  const k = keyNumbers(study)
  if (!k) return null
  return (
    <section
      className="kn"
      id="key-numbers"
      aria-labelledby="kn-h"
      data-layout={k.lender ? 'lender' : 'company'}
      style={{ background: 'var(--pn)', borderTop: '1px solid var(--rule)', borderBottom: '1px solid var(--rule)' }}
    >
      <div className="wrap kn-in">
        <h2 id="kn-h" className="kn-h" style={{ color: 'var(--mute)' }}>
          Key numbers <span className="num" style={{ color: 'var(--ink)' }}>{k.fiscal_label}</span>
        </h2>
        <dl className="kn-grid">
          {k.cells.map((c) => (
            <div key={c.key} className="kn-c" data-key={c.key} style={{ borderLeft: '1px solid var(--rule)' }}>
              <dt className="kn-l" style={{ color: 'var(--mute)' }}>{c.label}</dt>
              <dd className="kn-v num" style={{ color: 'var(--ink)' }}>{c.value}</dd>
            </div>
          ))}
        </dl>
        <p className="kn-f" style={{ color: 'var(--mute)' }}>{KEY_NUMBERS_FOOTER}</p>
      </div>
    </section>
  )
}
