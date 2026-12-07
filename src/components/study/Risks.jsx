/**
 * RiskCard + RisksList. Severity is a text label with a shape icon (never
 * colour alone): ▲ high, ◆ medium, ● low.
 */
import { Paras } from './markdown.jsx'
import { hasText, sortedRows } from './data.js'
import { Section, SourceRef } from './primitives.jsx'
import { SEVERITY_LABELS } from './labels.js'
import { enAttr, enWrap, t, tCount } from './uiText.js'

const SEV_ORDER = { high: 0, medium: 1, low: 2 }
const SEV_ICON = {
  high: <path d="M8 2 15 14H1z" />,
  medium: <path d="M8 1.5 14.5 8 8 14.5 1.5 8z" />,
  low: <circle cx="8" cy="8" r="5.5" />,
}

/** Severity label: icon + "High" (class sev-high colours it; the text carries the meaning). */
export function Severity({ level, withWord = true, text }) {
  if (!SEVERITY_LABELS[level]) return null
  const word = text ?? t(`severity_${level}`, null, SEVERITY_LABELS[level])
  return (
    <span className={`sev sev-${level}`}>
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        {SEV_ICON[level]}
      </svg>
      {withWord && text === undefined ? `${t('severity')}: ${word}` : word}
    </span>
  )
}

export function RiskCard({ risk, sourceNumbers }) {
  const r = risk || {}
  if (!hasText(r.title)) return null
  return (
    <li className="st-card">
      {SEVERITY_LABELS[r.severity] && (
        <p className="st-label">
          <Severity level={r.severity} />
        </p>
      )}
      <h3 {...enAttr(r, 'title')}>
        {r.title}
        <SourceRef id={r.source_id} sourceNumbers={sourceNumbers} />
      </h3>
      {enWrap(r, 'body', <Paras text={r.body} />)}
    </li>
  )
}

export default function RisksList({ title, risks, sourceNumbers, card }) {
  const rows = sortedRows(risks).filter((r) => hasText(r?.title))
  if (!rows.length) return null
  // Top item: the first of the most severe risks.
  const top = [...rows].sort((a, b) => (SEV_ORDER[a.severity] ?? 3) - (SEV_ORDER[b.severity] ?? 3))[0]
  const high = rows.filter((r) => r.severity === 'high').length
  const meta = card
    ? {
        count: tCount('count_risks', rows.length),
        extra: high ? (
          <>
            {' · '}
            <Severity level="high" text={t('count_high', { n: high })} />
          </>
        ) : null,
        top: (
          <>
            {SEVERITY_LABELS[top.severity] && <Severity level={top.severity} withWord={false} />} <span {...enAttr(top, 'title')}>{top.title}</span>
          </>
        ),
      }
    : null
  return (
    <Section id="risks" title={title} card={meta}>
      <ul className="st-cards">
        {rows.map((r, i) => (
          <RiskCard key={r.id ?? i} risk={r} sourceNumbers={sourceNumbers} />
        ))}
      </ul>
    </Section>
  )
}
