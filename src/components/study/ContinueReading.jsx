/**
 * ContinueReading — an empty, hidden slot that scripts/static/my-studies.js
 * fills with the study the reader last left part-way ("Continue reading
 * <name> · 40% read"). Nothing shows for a new visitor or without
 * JavaScript. Labels come from uiText so they translate.
 */
import { t } from './uiText.js'

export default function ContinueReading({ className = '' }) {
  return <div className={`px-cont ${className}`.trim()} hidden data-label={t('cont_label')} data-read={t('cont_read')} data-close={t('source_close')} />
}
