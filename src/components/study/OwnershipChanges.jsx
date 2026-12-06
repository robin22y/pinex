/**
 * OwnershipChanges — disclosed holding changes, increases AND decreases,
 * in neutral factual wording. Never framed as "who is buying".
 */
import { Paras } from './markdown.jsx'
import { hasText, ownershipDirection, sortedRows } from './data.js'
import { formatMonthYear, formatPp, toNum } from './format.js'
import { Section, SourceRef } from './primitives.jsx'
import { HOLDER_TYPE_LABELS, ownershipSentence } from './labels.js'
import { enWrap, t, uiLang } from './uiText.js'

const GROUPS = [
  ['increase', 'increases'],
  ['decrease', 'decreases'],
  ['new', 'newly_disclosed'],
  ['exit', 'no_longer_disclosed'],
]

export default function OwnershipChanges({ title, ownership_changes, sourceNumbers, bare }) {
  const rows = sortedRows(ownership_changes).filter((o) => hasText(o?.holder_name) && ownershipDirection(o))
  if (!rows.length) return null
  return (
    <Section id="ownership-changes" title={title} bare={bare}>
      <p className="st-note">
        {t('ownership_note')}
      </p>
      {GROUPS.map(([dir, label]) => {
        const items = rows.filter((o) => ownershipDirection(o) === dir)
        if (!items.length) return null
        return (
          <div key={dir} className="st-own-group">
            <h3>{t(label)}</h3>
            <ul className="st-own-list">
              {items.map((o, i) => {
                const typeLabel = HOLDER_TYPE_LABELS[o.holder_type] ?? (hasText(o.holder_type) ? o.holder_type : null)
                const change = dir === 'increase' || dir === 'decrease' ? formatPp(o.change_pct ?? (toNum(o.pct_to) ?? 0) - (toNum(o.pct_from) ?? 0), 2) : null
                return (
                  <li key={o.id ?? i}>
                    <p lang={uiLang() !== 'en' ? 'en' : undefined}>
                      {ownershipSentence(o)}
                      <SourceRef id={o.source_id} sourceNumbers={sourceNumbers} />
                    </p>
                    <p className="st-small">
                      {[
                        typeLabel,
                        t('period_to', { from: formatMonthYear(o.period_from), to: formatMonthYear(o.period_to) }),
                        change ? t('change_pp', { change }) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {hasText(o.profile) && enWrap(o, 'profile', <Paras text={o.profile} className="st-small" />)}
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </Section>
  )
}
