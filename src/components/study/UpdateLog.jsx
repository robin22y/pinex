/**
 * UpdateLog — "Update history": when results were added, when the study
 * was last updated and first published (updateLog() in data.js). Closed by
 * default, under the byline.
 */
import { updateLog } from './data.js'
import { formatDate, isoDate } from './format.js'
import { t } from './uiText.js'

const text = (e) => (e.kind === 'results' ? (e.label ? t('log_results', { label: e.label }) : t('log_results_plain')) : e.kind === 'updated' ? t('log_updated') : t('log_published'))

export default function UpdateLog({ study }) {
  const log = updateLog(study)
  if (!log.length) return null
  return (
    <details className="px-log">
      <summary>{t('log_title', { n: log.length })}</summary>
      <ol>
        {log.map((e, i) => (
          <li key={`${e.kind}-${i}`}>
            <time dateTime={isoDate(e.date)}>{formatDate(e.date)}</time> <span>{text(e)}</span>
          </li>
        ))}
      </ol>
    </details>
  )
}
