/**
 * SaveButton — the bookmark on a directory card, beside (not inside) the
 * card's link. Hidden until scripts/static/my-studies.js shows it and sets
 * aria-pressed.
 */
import { t } from './uiText.js'

export default function SaveButton({ company }) {
  const c = company || {}
  if (!c.slug) return null
  return (
    <button type="button" className="dc-save" data-slug={c.slug} data-name={c.name || ''} aria-label={t('act_save_card', { name: c.name || c.slug })} aria-pressed="false" hidden>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}
