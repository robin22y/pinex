/**
 * DataTile — stands in for a missing image (study cards, the homepage hero),
 * so a card never shows an empty box. A dark panel with the same aspect
 * ratio as the image it replaces: the ticker (or name) in mono, the study's
 * first dial value large in amber with its label, a thin ring when the dial
 * has one, over a faint 1px grid drawn with CSS background lines.
 *
 * code   ticker or company name
 * dial   the study's first dial (studyDials row) or null
 * wide   true for the 16:10 hero ratio; cards use 3:2
 * Decorative copy of figures shown elsewhere: aria-hidden.
 */
import { hasText } from './data.js'

const R = 44
const LEN = 2 * Math.PI * R

export default function DataTile({ code, dial, wide, className }) {
  const d = dial || null
  const ring = d && d.ring_kind === 'share' && d.ring_value !== null ? d.ring_value : d && d.ring_kind === 'negative' ? 1 : null
  return (
    <div className={`st-datatile${wide ? ' is-wide' : ''}${className ? ` ${className}` : ''}`} aria-hidden="true">
      {hasText(code) && <span className="dt-code">{code}</span>}
      {d && (
        <span className="dt-fig">
          {ring !== null && (
            <svg viewBox="0 0 100 100" className="dt-ring" focusable="false">
              <circle className="tr" cx="50" cy="50" r={R} />
              <circle
                className={`rg ${d.ring_kind === 'negative' ? 'dn' : `s${d.color_slot || 1}`}`}
                cx="50"
                cy="50"
                r={R}
                strokeDasharray={`${(LEN * ring).toFixed(2)} ${LEN.toFixed(2)}`}
                transform="rotate(-90 50 50)"
              />
            </svg>
          )}
          <span className="dt-val">{d.value_text}</span>
          <span className="dt-lab">{d.label}</span>
        </span>
      )}
    </div>
  )
}
