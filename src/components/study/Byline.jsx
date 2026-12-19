/**
 * Byline — "PineX Research · Checked against <newest filing>, <date> [n] ·
 * Updated <date>". The filing is the source with the latest document_date;
 * its [n] marker opens the source pop-up like any other marker. Pieces with
 * no data are left out.
 */
import { hasText, newestFiling } from './data.js'
import { formatDate, isoDate } from './format.js'
import { BYLINE } from './labels.js'
import { SourceRef } from './primitives.jsx'
import { t } from './uiText.js'

export default function Byline({ study, labels, refs, className = 'st-by' }) {
  const s = study || {}
  const c = s.company || {}
  const L = labels || {}
  const updated = c.updated_at || c.reviewed_at || c.published_at
  const f = newestFiling(s.sources)
  return (
    <p className={className}>
      <strong>{BYLINE}</strong>
      {f && (
        <>
          {` · ${t('checked_against')} `}
          <cite>{f.title}</cite>, <time dateTime={isoDate(f.document_date)}>{formatDate(f.document_date)}</time>
          <SourceRef id={f.id} sourceNumbers={refs} />
        </>
      )}
      {updated && (
        <>
          {' · '}
          <span className="st-nw">
            {`${hasText(L.updated) ? L.updated : t('updated')} `}
            <time dateTime={isoDate(updated)}>{formatDate(updated)}</time>
          </span>
        </>
      )}
    </p>
  )
}
