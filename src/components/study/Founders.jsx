/**
 * FounderCard + FoundersSection.
 *
 * Header row: optional 64px photo + name/role. With no photo, MediaFigure
 * renders nothing and the name/role block takes the full width. Detail
 * sections always sit below the header at full card width.
 */
import { Paras } from './markdown.jsx'
import { hasText, sortedRows } from './data.js'
import MediaFigure from './MediaFigure.jsx'
import { Section, SourceRef } from './primitives.jsx'
import { enAttr, t, tCount } from './uiText.js'

export function FounderCard({ founder, sourceNumbers }) {
  const f = founder || {}
  if (!hasText(f.name)) return null
  const role = f.current_role
  return (
    <li className="st-card st-founder">
      <div className="st-founder-head">
        <MediaFigure media={f.image} sizes="64px" className="st-founder-fig" />
        <div className="st-founder-id">
          <h3>
            {f.name}
            <SourceRef id={f.source_id} sourceNumbers={sourceNumbers} />
          </h3>
          {hasText(role) && (
            <p className="st-small" {...enAttr(f, 'current_role')}>
              {role}
            </p>
          )}
        </div>
      </div>
      {(hasText(f.education) || hasText(f.previous_career) || hasText(f.founding_story)) && (
          <dl className="st-dl">
            {hasText(f.education) && (
              <>
                <dt>{t('education')}</dt>
                <dd {...enAttr(f, 'education')}>{f.education}</dd>
              </>
            )}
            {hasText(f.previous_career) && (
              <>
                <dt>{t('before_this')}</dt>
                <dd {...enAttr(f, 'previous_career')}>{f.previous_career}</dd>
              </>
            )}
            {hasText(f.founding_story) && (
              <>
                <dt>{t('how_it_started')}</dt>
                <dd {...enAttr(f, 'founding_story')}>
                  <Paras text={f.founding_story} />
                </dd>
              </>
            )}
          </dl>
      )}
    </li>
  )
}

export default function FoundersSection({ title, founders, sourceNumbers, card }) {
  const rows = sortedRows(founders).filter((f) => hasText(f?.name))
  if (!rows.length) return null
  return (
    <Section id="founders" title={title} card={card ? { count: tCount('count_people', rows.length), top: [rows[0].name, rows[0].current_role].filter(hasText).join(' · ') } : null}>
      <ul className="st-cards st-founders">
        {rows.map((f, i) => (
          <FounderCard key={f.id ?? i} founder={f} sourceNumbers={sourceNumbers} />
        ))}
      </ul>
    </Section>
  )
}
