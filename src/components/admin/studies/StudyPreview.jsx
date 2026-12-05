/**
 * /admin/studies/:id/preview — the public StudyPage rendered from the
 * current SAVED data (all statuses), inside .study-surface. noindex.
 * Runs the public page's inline script (dials, drawers, chips, tooltips)
 * so the preview behaves exactly as the published page, and lists story
 * data links that match no dial or panel.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import StudyPage from '../../study/StudyPage.jsx'
import { unknownStoryLinks } from '../../study/charts/page.js'
import { TERMINAL_JS } from '../../study/charts/terminal.js'
import '../../../styles/study.css'
import { loadStudy, previewSiteContent, resolveStudyMedia } from './api.js'
import { STATUS_LABELS } from './config.js'
import { ErrorBox, Notice, Spinner } from './ui.jsx'

export default function StudyPreview({ id }) {
  const [state, setState] = useState(null)
  const [error, setError] = useState(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let live = true
    ;(async () => {
      const [s, site] = await Promise.all([loadStudy(id, { withPeriods: true }), previewSiteContent()])
      if (!live) return
      if (!s.data) {
        setError(s.error)
        return
      }
      const m = await resolveStudyMedia(s.data)
      if (!live) return
      setState({ study: m.data, site: site.data })
      setError([s.error, m.error, site.error].filter(Boolean).join('\n') || null)
    })()
    return () => {
      live = false
    }
  }, [id, tick])

  // The page script, as on the published page. It is our own constant
  // (charts/terminal.js), safe to run again after each reload.
  useEffect(() => {
    if (state) new Function(TERMINAL_JS)()
  }, [state])
  const unknown = useMemo(() => (state ? unknownStoryLinks(state.study) : []), [state])

  const status = state?.study.company.status
  return (
    <>
      <Helmet>
        <title>{`Preview: ${state?.study.company.name || 'study'}`}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <div className={`sa-preview-banner sa-preview-${status || 'draft'}`} role="status">
        <span>
          <strong>Draft preview</strong> — status: {STATUS_LABELS[status] || '…'}. Shows saved data only.
        </span>
        <span className="sa-row">
          <button type="button" className="sa-btn sa-btn-sm sa-btn-default" onClick={() => setTick((t) => t + 1)}>
            Reload
          </button>
          <Link className="sa-btn sa-btn-sm sa-btn-default" to={`/admin/studies/${id}`}>
            Edit
          </Link>
        </span>
      </div>
      <ErrorBox error={error} onDismiss={() => setError(null)} />
      {unknown.length > 0 && (
        <Notice kind="warn">
          Story data links not shown (no dial or panel with this name): {unknown.join(', ')}. Fix them in the Story tab.
        </Notice>
      )}
      {!state ? (
        error ? null : <Spinner />
      ) : (
        <div className="sa-preview-frame">
          <StudyPage
            study={state.study}
            labels={state.site.labels}
            sectionTitles={state.site.sectionTitles}
            disclaimer={state.site.disclaimer}
          />
        </div>
      )}
    </>
  )
}
