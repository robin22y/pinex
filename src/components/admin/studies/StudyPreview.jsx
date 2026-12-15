/**
 * /admin/studies/:id/preview — the public StudyPage rendered from the
 * current SAVED data (all statuses), inside .study-surface. noindex.
 * Runs the public page's inline script (dials, drawers, chips, tooltips)
 * so the preview behaves exactly as the published page, and lists story
 * data links that match no dial or panel.
 *
 * EN | <language> toggle: swaps in every saved translation that is not
 * stale — any status, drafts included — with English where none exists
 * (applyTranslations). The live page uses published rows only.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import StudyPage from '../../study/StudyPage.jsx'
import { unknownStoryLinks } from '../../study/charts/page.js'
import { TERMINAL_JS } from '../../study/charts/terminal.js'
import { FILE_CARD_JS } from '../../study/charts/fileCardScript.js'
import '../../../styles/study.css'
import { applyTranslations } from '../../study/i18n.js'
import { loadI18nLanguages, loadStudy, loadTranslations, previewSiteContent, resolveStudyMedia } from './api.js'
import { STATUS_LABELS } from './config.js'
import { ErrorBox, Notice, Spinner } from './ui.jsx'

export default function StudyPreview({ id }) {
  const [state, setState] = useState(null)
  const [error, setError] = useState(null)
  const [tick, setTick] = useState(0)
  const [langs, setLangs] = useState([])
  const [lang, setLang] = useState('en')
  const [local, setLocal] = useState(null)

  useEffect(() => {
    loadI18nLanguages().then((r) => setLangs(r.data || []))
  }, [])

  // The translated study for the chosen language (non-stale rows, any status).
  useEffect(() => {
    if (!state || lang === 'en') return
    let live = true
    ;(async () => {
      const t = await loadTranslations(id, lang)
      if (!live) return
      if (t.error) {
        setError(t.error)
        return
      }
      const m = await applyTranslations(state.study, t.data || [], { lang, accept: () => true })
      if (live) setLocal({ lang, study: m.study, count: (t.data || []).length, missing: m.missingRequired.length })
    })()
    return () => {
      live = false
    }
  }, [state, lang, id])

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
  const shownLocal = lang !== 'en' && local?.lang === lang ? local : null
  const shown = shownLocal ? shownLocal.study : state?.study
  useEffect(() => {
    if (!shown) return
    new Function(TERMINAL_JS)()
    // The File Card's glossary is loaded on demand, as on the live page.
    import('../../../lib/fileCardGlossary.js').then((m) => {
      window.pxFcG = m.fileCardGlossaryJson()
      new Function(FILE_CARD_JS)()
    })
  }, [shown])
  const unknown = useMemo(() => (state ? unknownStoryLinks(state.study) : []), [state])

  const status = state?.study.company.status
  return (
    <>
      <Helmet>
        <title>{`Preview: ${state?.study.company.name || 'study'}`}</title>
        <meta name="robots" content="noindex, nofollow" />
        {lang !== 'en' && <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+Malayalam:wght@400;600;700&family=Noto+Sans+Devanagari:wght@400;600;700&family=Noto+Sans+Tamil:wght@400;600;700&display=swap" />}
      </Helmet>
      <div className={`sa-preview-banner sa-preview-${status || 'draft'}`} role="status">
        <span>
          <strong>Draft preview</strong> — status: {STATUS_LABELS[status] || '…'}. Shows saved data only.
        </span>
        <span className="sa-row">
          {langs.length > 0 && (
            <span className="sa-seg" role="group" aria-label="Preview language">
              {[{ code: 'en', name_en: 'EN' }, ...langs].map((l) => (
                <button
                  key={l.code}
                  type="button"
                  className={`sa-btn sa-btn-sm ${lang === l.code ? 'sa-btn-primary' : 'sa-btn-default'}`}
                  aria-pressed={lang === l.code}
                  onClick={() => setLang(l.code)}
                >
                  {l.code.toUpperCase()}
                </button>
              ))}
            </span>
          )}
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
      {lang !== 'en' && (
        <Notice kind="info">
          {shownLocal
            ? `${langs.find((l) => l.code === lang)?.name_en || lang} preview: every saved translation that is not stale (drafts and AI drafts too), English where there is none. The live page uses published translations only.${
                shownLocal.missing ? ` ${shownLocal.missing} required text(s) are not translated yet.` : ''
              }`
            : 'Loading translations…'}
        </Notice>
      )}
      {!state ? (
        error ? null : <Spinner />
      ) : (
        <div className="sa-preview-frame" lang={shownLocal ? lang : 'en'}>
          <StudyPage
            key={shownLocal ? lang : 'en'}
            study={shown}
            labels={state.site.labels}
            sectionTitles={state.site.sectionTitles}
            disclaimer={state.site.disclaimer}
          />
        </div>
      )}
    </>
  )
}
