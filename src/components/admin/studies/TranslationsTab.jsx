/**
 * Translations tab (StudyEditor ?tab=translations) — side-by-side review of
 * a study's translations (study_translations, studies_v10_i18n.sql).
 *
 * Left: the current English of every translatable unit (story chapters as
 * markdown), in page order. Right: the local text. Each row shows its state
 * (Missing / AI draft / Draft / Reviewed / Published / Stale), the checker's
 * errors (red, block "Mark reviewed") and warnings (amber), and for a stale
 * row a word diff of what changed in the English.
 *
 *   Save           status 'draft'; translated_by 'human' when the text
 *                  differs from the AI's; source_hash / source_text = the
 *                  current English (so it is no longer stale)
 *   Mark reviewed  saves too; status 'reviewed', reviewed_at now
 *   Revert         drops the unsaved edit
 *
 * Bulk: "AI draft: missing / stale" start admin-translate-study-background
 * and poll its progress every 3 s; "Publish reviewed" publishes every
 * fresh reviewed row, then asks admin-publish-study for a rebuild.
 * The language's page goes live at the next build only when every
 * required unit (company text + every story chapter) is published.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Markdown } from '../../study/markdown.jsx'
import { I18N_GROUPS, STATES, STATE_LABELS, classify, englishUnits, isRequiredUnit, storyIndex, unitKey, validateTranslation, wordDiff } from '../../study/i18n.js'
import {
  listGlossary,
  loadBannedWords,
  loadI18nLanguages,
  loadTranslateJob,
  loadTranslations,
  publishAction,
  publishTranslations,
  startTranslateJob,
  upsertTranslation,
} from './api.js'
import { localBannedHits } from './contentCheck.js'
import { useDirtyFlag } from './dirty.js'
import { Button, ErrorBox, Notice, Spinner } from './ui.jsx'

const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Malayalam:wght@400;600&family=Noto+Sans+Devanagari:wght@400;600&family=Noto+Sans+Tamil:wght@400;600&display=swap'
const POLL_MS = 3000
const without = (obj, key) => {
  const next = { ...obj }
  delete next[key]
  return next
}

function AutoGrow({ value, onChange, lang, font, label }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      className="sa-input sa-i18n-text"
      lang={lang}
      style={{ fontFamily: `'${font}', system-ui, sans-serif` }}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      rows={2}
    />
  )
}

function Diff({ from, to }) {
  return (
    <p className="sa-i18n-diff">
      {wordDiff(from || '', to || '').map((d, i) =>
        d.op === 'same' ? <span key={i}>{d.text} </span> : d.op === 'del' ? <del key={i}>{d.text} </del> : <ins key={i}>{d.text} </ins>,
      )}
    </p>
  )
}

function Row({ s, value, edited, lang, font, banned, glossary, busy, onEdit, onSave, onReview, onRevert }) {
  const [showDiff, setShowDiff] = useState(false)
  const { unit, row, state } = s
  const isStory = storyIndex(unit.field) !== null
  const v = value ?? ''
  const check = useMemo(() => (v.trim() ? validateTranslation(unit.text, v, { banned, glossary, lang }) : { errors: [], warnings: [] }), [unit.text, v, banned, glossary, lang])
  const shownState = edited ? 'edited' : state
  return (
    <div className={`sa-i18n-row is-${state}`} id={`u-${unitKey(unit).replace(/[^a-z0-9]/gi, '_')}`}>
      <div className="sa-i18n-meta">
        <span className={`sa-i18n-pill is-${shownState}`}>{edited ? 'Unsaved' : STATE_LABELS[state]}</span>
        <span className="sa-i18n-title">{unit.title || unit.field}</span>
        {isRequiredUnit(unit) && <span className="sa-muted sa-i18n-req">required for the page</span>}
        {row?.translated_by && <span className="sa-muted">· by {row.translated_by === 'ai' ? `AI${row.ai_model ? ` (${row.ai_model})` : ''}` : 'a person'}</span>}
        {state === 'stale' && row?.source_text && (
          <button type="button" className="sa-linkbtn" onClick={() => setShowDiff((x) => !x)}>
            {showDiff ? 'Hide what changed' : 'What changed'}
          </button>
        )}
      </div>
      {showDiff && <Diff from={row?.source_text} to={unit.text} />}
      <div className="sa-i18n-cols">
        <div className="sa-i18n-en" lang="en">
          {isStory ? <Markdown source={unit.text} keyPrefix={`en-${unit.field}`} /> : <p>{unit.text}</p>}
        </div>
        <div className="sa-i18n-local">
          <AutoGrow value={v} onChange={onEdit} lang={lang} font={font} label={`${unit.title || unit.field} — translation`} />
          {check.errors.length > 0 && (
            <ul className="sa-i18n-errors">
              {check.errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          )}
          {check.warnings.length > 0 && (
            <ul className="sa-i18n-warnings">
              {check.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          )}
          <div className="sa-row">
            <Button size="sm" variant="primary" onClick={onSave} disabled={busy || !v.trim() || (!edited && state !== 'stale' && state !== 'ai_draft')}>
              Save
            </Button>
            <Button
              size="sm"
              onClick={onReview}
              disabled={busy || !v.trim() || check.errors.length > 0 || (!edited && (state === 'reviewed' || state === 'published'))}
              title={check.errors.length ? 'Fix the errors first' : ''}
            >
              Mark reviewed
            </Button>
            <Button size="sm" variant="ghost" onClick={onRevert} disabled={busy || !edited}>
              Revert
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function TranslationsTab({ studyId, study }) {
  const [langs, setLangs] = useState(null)
  const [lang, setLang] = useState(null)
  const [rows, setRows] = useState([])
  const [glossary, setGlossary] = useState([])
  const [banned, setBanned] = useState([])
  const [states, setStates] = useState(null)
  const [edits, setEdits] = useState({})
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [noticeKind, setNoticeKind] = useState('ok')
  const [job, setJob] = useState(null)
  const [filter, setFilter] = useState('all')

  // ── languages ──
  useEffect(() => {
    let live = true
    loadI18nLanguages().then((r) => {
      if (!live) return
      setLangs(r.data)
      setLang(r.data[0]?.code || null)
      if (r.error) setError(r.error)
    })
    return () => {
      live = false
    }
  }, [])

  // ── rows, glossary, banned words for the language ──
  const fetchLang = useCallback(() => Promise.all([loadTranslations(studyId, lang), listGlossary(lang), loadBannedWords(lang)]), [studyId, lang])
  const applyLang = useCallback(([t, g, b]) => {
    setRows(t.data || [])
    setGlossary(g.data || [])
    setBanned(b.data || [])
    const err = [t.error, g.error, b.error].filter(Boolean).join('\n')
    if (err) setError(err)
  }, [])
  const reload = useCallback(async () => {
    if (lang) applyLang(await fetchLang())
  }, [lang, fetchLang, applyLang])
  useEffect(() => {
    if (!lang) return
    let live = true
    fetchLang().then((r) => live && applyLang(r))
    return () => {
      live = false
    }
  }, [lang, fetchLang, applyLang])

  const units = useMemo(() => englishUnits(study), [study])
  useEffect(() => {
    if (!lang) return
    let live = true
    classify(units, rows, lang).then((s) => live && setStates(s))
    return () => {
      live = false
    }
  }, [units, rows, lang])

  const dirtyKeys = Object.keys(edits)
  useDirtyFlag('translations', dirtyKeys.length > 0)

  // ── AI job polling ──
  const pollRef = useRef(null)
  const poll = useCallback(async () => {
    const r = await loadTranslateJob(studyId)
    if (r.error) {
      setError(r.error)
      return false
    }
    const j = r.data
    if (j && j.lang === lang) setJob(j)
    if (j?.state === 'running') return true
    await reload()
    return false
  }, [studyId, lang, reload])
  const startPolling = useCallback(() => {
    clearInterval(pollRef.current)
    pollRef.current = setInterval(async () => {
      if (!(await poll())) clearInterval(pollRef.current)
    }, POLL_MS)
  }, [poll])
  useEffect(() => {
    // A job still running from before (e.g. after a reload): keep following it.
    let live = true
    loadTranslateJob(studyId).then((r) => {
      if (!live || !r.data || r.data.lang !== lang) return
      setJob(r.data)
      if (r.data.state === 'running') startPolling()
    })
    return () => {
      live = false
      clearInterval(pollRef.current)
    }
  }, [studyId, lang, startPolling])

  const langInfo = langs?.find((l) => l.code === lang)
  const font = langInfo?.font || 'Noto Sans Malayalam'
  const company = study.company

  const counts = useMemo(() => {
    const c = Object.fromEntries(STATES.map((s) => [s, 0]))
    for (const s of states || []) c[s.state]++
    return c
  }, [states])
  const missingRequired = useMemo(() => (states || []).filter((s) => isRequiredUnit(s.unit) && s.state !== 'published'), [states])

  // ── actions ──
  const rowFor = (s) => ({
    study_company_id: studyId,
    lang,
    ref_table: s.unit.ref_table,
    ref_id: s.unit.ref_id,
    field: s.unit.field,
    source_hash: s.unit.hash,
    source_text: s.unit.text,
    ai_model: s.row?.ai_model || null,
  })

  async function save(s, review) {
    const key = unitKey(s.unit)
    const text = (edits[key] ?? s.row?.text_value ?? '').trim()
    if (!text) return
    const aiText = s.row?.translated_by === 'ai' ? String(s.row.text_value || '').trim() : null
    const now = new Date().toISOString()
    setBusy(key)
    const r = await upsertTranslation({
      ...rowFor(s),
      text_value: text,
      status: review ? 'reviewed' : 'draft',
      translated_by: aiText !== null && aiText === text ? 'ai' : 'human',
      reviewed_at: review ? now : null,
      published_at: null,
    })
    setBusy(null)
    if (r.error) return setError(r.error)
    setRows((rs) => [...rs.filter((x) => x.id !== r.data.id), r.data])
    setEdits((e) => without(e, key))
    setNoticeKind('ok')
    setNotice(
      `${s.unit.title || s.unit.field}: ${review ? 'marked reviewed' : 'saved as draft'}.${s.state === 'published' ? ' It is off the live page until you publish it again.' : ''}`,
    )
  }

  async function aiDraft(scope) {
    setError(null)
    setBusy('ai')
    const r = await startTranslateJob(studyId, lang, scope)
    setBusy(null)
    if (r.error) return setError(r.error)
    setJob({ state: 'running', lang, done: 0, total: 0, errors: [] })
    setNoticeKind('info')
    setNotice('AI draft started. Rows appear as each batch finishes; your own drafts and reviewed rows are never overwritten.')
    startPolling()
  }

  async function publishReviewed() {
    const ready = (states || []).filter((s) => s.state === 'reviewed' && !edits[unitKey(s.unit)])
    const blocked = ready.filter(
      (s) => validateTranslation(s.unit.text, s.row.text_value, { banned, glossary, lang }).errors.length || localBannedHits([[s.unit.title, s.row.text_value]], banned).length,
    )
    const go = ready.filter((s) => !blocked.includes(s))
    if (!go.length) {
      setNoticeKind('warn')
      setNotice(blocked.length ? `Nothing published: ${blocked.length} reviewed row(s) now fail the check.` : 'Nothing to publish: no fresh reviewed rows.')
      return
    }
    if (!window.confirm(`Publish ${go.length} reviewed translation(s) and rebuild the site?`)) return
    setBusy('publish')
    const p = await publishTranslations(go.map((s) => s.row.id))
    if (p.error) {
      setBusy(null)
      return setError(p.error)
    }
    const done = new Map((p.data || []).map((r) => [r.id, r]))
    setRows((rs) => rs.map((r) => done.get(r.id) || r))
    const b = await publishAction('rebuild', studyId)
    setBusy(null)
    const skipped = blocked.length ? ` ${blocked.length} reviewed row(s) were skipped: they now fail the check.` : ''
    if (b.error) {
      setNoticeKind('warn')
      setNotice(`Published ${done.size} translation(s). The rebuild did not start: ${b.error}${skipped}`)
      return
    }
    const d = b.data
    setNoticeKind(d.queued ? 'ok' : 'warn')
    setNotice(`Published ${done.size} translation(s). ${d.queued ? 'Rebuild started; the site updates in about 2 minutes.' : 'Rebuild not started.'} ${[d.reason, ...(d.warnings || [])].filter(Boolean).join(' ')}${skipped}`.trim())
  }

  if (!langs) return <Spinner />
  if (!langs.length) {
    return <Notice kind="warn">No language is enabled. Enable one in site_content “i18n.languages” (studies_v10_i18n.sql seeds Malayalam).</Notice>
  }

  const running = job?.state === 'running'
  const reviewedCount = counts.reviewed
  const shown = (states || []).filter((s) => filter === 'all' || (filter === 'todo' ? s.state !== 'published' : s.state === filter))

  return (
    <div className="sa-i18n">
      <Helmet>
        <link rel="stylesheet" href={FONT_HREF} />
      </Helmet>
      <div className="sa-i18n-head">
        <label className="sa-inline-label">
          <span className="sa-label">Language</span>
          <select
            className="sa-input sa-select"
            value={lang}
            onChange={(e) => {
              if (dirtyKeys.length && !window.confirm('You have unsaved translations. Switch language and drop them?')) return
              setEdits({})
              setStates(null)
              setJob(null)
              setLang(e.target.value)
            }}
          >
            {langs.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name_en || l.code} — {l.name}
              </option>
            ))}
          </select>
        </label>
        <div className="sa-row sa-i18n-bulk">
          <Button onClick={() => aiDraft('missing')} disabled={running || busy === 'ai' || !counts.missing}>
            AI draft: missing ({counts.missing})
          </Button>
          <Button onClick={() => aiDraft('stale')} disabled={running || busy === 'ai' || !counts.stale}>
            AI draft: stale ({counts.stale})
          </Button>
          <Button variant="primary" onClick={publishReviewed} disabled={busy === 'publish' || !reviewedCount || dirtyKeys.length > 0} title={dirtyKeys.length ? 'Save or revert your edits first' : ''}>
            {busy === 'publish' ? 'Publishing…' : `Publish reviewed (${reviewedCount})`}
          </Button>
        </div>
      </div>

      <div className="sa-i18n-summary" role="status">
        <div className="sa-row">
          {STATES.map((s) => (
            <button key={s} type="button" className={`sa-i18n-count is-${s}${filter === s ? ' is-active' : ''}`} onClick={() => setFilter(filter === s ? 'all' : s)}>
              {STATE_LABELS[s]} <b>{counts[s]}</b>
            </button>
          ))}
          <button type="button" className={`sa-i18n-count${filter === 'todo' ? ' is-active' : ''}`} onClick={() => setFilter(filter === 'todo' ? 'all' : 'todo')}>
            Not published <b>{(states || []).length - counts.published}</b>
          </button>
        </div>
        <p className={missingRequired.length ? 'sa-i18n-live is-no' : 'sa-i18n-live is-yes'}>
          {langInfo?.name_en || lang} page will go live on next build:{' '}
          {missingRequired.length ? (
            <>
              <b>NO</b> — missing: {missingRequired.slice(0, 8).map((s) => s.unit.title || s.unit.field).join(', ')}
              {missingRequired.length > 8 ? ` and ${missingRequired.length - 8} more` : ''}
            </>
          ) : company.status === 'published' ? (
            <b>YES</b>
          ) : (
            <>
              <b>NO</b> — the study itself is not published
            </>
          )}
        </p>
        {job && (
          <p className={`sa-i18n-job is-${job.state}`}>
            AI draft {job.state === 'running' ? 'running' : job.state.replace(/_/g, ' ')}: {job.done}/{job.total}
            {job.skipped ? ` · ${job.skipped} human row(s) left alone` : ''}
            {job.errors?.length ? ` · ${job.errors.length} error(s)` : ''}
          </p>
        )}
        {job?.errors?.length > 0 && !running && (
          <ul className="sa-i18n-errors">
            {job.errors.slice(0, 6).map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
        )}
      </div>

      <ErrorBox error={error} onDismiss={() => setError(null)} />
      <Notice kind={noticeKind} onDismiss={() => setNotice(null)}>
        {notice}
      </Notice>

      {!states ? (
        <Spinner />
      ) : (
        I18N_GROUPS.map(([g, label]) => {
          const list = shown.filter((s) => s.unit.group === g)
          if (!list.length) return null
          return (
            <section key={g} className="sa-i18n-group">
              <h2 className="sa-h2">
                {label} <span className="sa-muted">({list.length})</span>
              </h2>
              {list.map((s) => {
                const key = unitKey(s.unit)
                return (
                  <Row
                    key={key}
                    s={s}
                    value={edits[key] ?? s.row?.text_value ?? ''}
                    edited={edits[key] !== undefined}
                    lang={lang}
                    font={font}
                    banned={banned}
                    glossary={glossary}
                    busy={busy === key}
                    onEdit={(v) => setEdits((e) => (v === (s.row?.text_value ?? '') ? without(e, key) : { ...e, [key]: v }))}
                    onSave={() => save(s, false)}
                    onReview={() => save(s, true)}
                    onRevert={() => setEdits((e) => without(e, key))}
                  />
                )
              })}
            </section>
          )
        })
      )}
    </div>
  )
}
