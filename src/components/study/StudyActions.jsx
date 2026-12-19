/**
 * StudyActions — Follow / Save for one study, plus a "My studies" link once
 * the reader has any. Rendered hidden: scripts/static/my-studies.js shows
 * it and keeps the pressed state (the list lives in the browser, and in the
 * account when signed in), so nothing shows without JavaScript.
 */
import { t } from './uiText.js'
import { MyStudiesLabels } from './MyStudiesLabels.jsx'

function Btn({ k, off, on, icon }) {
  return (
    <button type="button" className="px-act-b" data-k={k} data-off={off} data-on={on} aria-pressed="false">
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
        <path d={icon} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>{off}</span>
    </button>
  )
}

export default function StudyActions({ company }) {
  const c = company || {}
  if (!c.slug) return null
  return (
    <div className="px-act" data-slug={c.slug} data-name={c.name || ''} hidden>
      <Btn k="f" off={t('act_follow')} on={t('act_following')} icon="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
      <Btn k="s" off={t('act_save')} on={t('act_saved')} icon="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
      <a className="px-act-my" href="/my-studies" hidden>
        {t('act_my')}
      </a>
      <MyStudiesLabels />
      <span className="px-back-l" hidden data-label={t('cont_back')} />
    </div>
  )
}
