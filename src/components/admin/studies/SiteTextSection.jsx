/**
 * "Site text (Malayalam)" — in the Homepage tab. Edits site_content
 * 'i18n.<lang>.site.labels': the chrome text of the translated study pages
 * ("SEE DATA", "Updated", table headings, chart titles …), as a two-column
 * list: English key and default | local text. An empty box means the page
 * shows the English default. Keys 'section.<id>' override the section
 * titles from 'study.sections'. Saved as published: used at the next build.
 */
import { useEffect, useMemo, useState } from 'react'
import { UI_DEFAULTS } from '../../study/uiText.js'
import { CHART_TEXT_DEFAULTS } from '../../study/charts/text.js'
import { DEFAULT_SECTION_TITLES } from '../../study/data.js'
import { loadBannedWords, loadI18nLanguages, loadSiteLabels, saveSiteLabels } from './api.js'
import { localBannedHits } from './contentCheck.js'
import { useLeaveGuard } from './dirty.js'
import { Button, ErrorBox, Notice, Spinner } from './ui.jsx'

const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Malayalam:wght@400;600&display=swap'
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const tidy = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => String(v ?? '').trim()))

export default function SiteTextSection() {
  const [lang, setLang] = useState(null)
  const [langInfo, setLangInfo] = useState(null)
  const [saved, setSaved] = useState(null)
  const [draft, setDraft] = useState({})
  const [sections, setSections] = useState({})
  const [banned, setBanned] = useState([])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let live = true
    loadI18nLanguages().then(async (l) => {
      const first = l.data[0]
      if (!live) return
      if (!first) {
        setLangInfo(false)
        return
      }
      const [s, b] = await Promise.all([loadSiteLabels(first.code), loadBannedWords(first.code)])
      if (!live) return
      setLang(first.code)
      setLangInfo(first)
      setSaved(s.data.value)
      setDraft(s.data.value)
      setSections({ ...DEFAULT_SECTION_TITLES, ...s.data.sections })
      setBanned(b.data)
      const err = [l.error, s.error, b.error].filter(Boolean).join('\n')
      if (err) setError(err)
    })
    return () => {
      live = false
    }
  }, [])

  const rows = useMemo(
    () => [
      ['Page text', Object.entries(UI_DEFAULTS)],
      ['Section titles', Object.entries(sections).map(([k, v]) => [`section.${k}`, v])],
      ['Chart titles and captions', Object.entries(CHART_TEXT_DEFAULTS)],
    ],
    [sections],
  )
  const dirty = saved !== null && !same(tidy(draft), tidy(saved))
  useLeaveGuard(dirty, false)
  const hits = useMemo(() => localBannedHits(Object.entries(draft).map(([k, v]) => [k, v]), banned), [draft, banned])

  async function save() {
    if (hits.length) return setError(`Not saved: ${hits.map((h) => `“${h.term}” in ${h.where}`).join(', ')}.`)
    setBusy(true)
    const r = await saveSiteLabels(lang, draft)
    setBusy(false)
    if (r.error) return setError(r.error)
    setSaved(r.data.value)
    setDraft(r.data.value)
    setError(null)
    setNotice('Saved. The translated pages use it from the next build.')
  }

  if (langInfo === false) return null
  const name = langInfo?.name_en || 'Malayalam'
  const filter = (k, en) => !q.trim() || `${k} ${en} ${draft[k] || ''}`.toLowerCase().includes(q.trim().toLowerCase())
  return (
    <section className="sa-panel sa-sitetext" aria-labelledby="sitetext-h">
      <link rel="stylesheet" href={FONT_HREF} />
      <div className="sa-row sa-row-between">
        <h2 className="sa-h2" id="sitetext-h">
          Site text ({name})
        </h2>
        <div className="sa-row">
          {dirty && <span className="sa-dirty">Unsaved edits</span>}
          <input className="sa-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter" aria-label="Filter site text" />
          <Button variant="primary" onClick={save} disabled={busy || !dirty || !lang}>
            {busy ? 'Saving…' : 'Save site text'}
          </Button>
        </div>
      </div>
      <p className="sa-help">
        The words around the study on the {name} pages. Leave a box empty to show the English. Keep {'{n}'}, {'{title}'} and other {'{…}'} placeholders as they are. Financial
        terms (Revenue, EBITDA, YoY) are not listed: they stay English.
      </p>
      <ErrorBox error={error} onDismiss={() => setError(null)} />
      <Notice kind="ok" onDismiss={() => setNotice(null)}>
        {notice}
      </Notice>
      {hits.length > 0 && <p className="sa-i18n-errors">Not allowed: {hits.map((h) => `“${h.term}” in ${h.where}`).join(', ')}</p>}
      {saved === null ? (
        <Spinner />
      ) : (
        rows.map(([group, list]) => {
          const shown = list.filter(([k, en]) => filter(k, en))
          if (!shown.length) return null
          return (
            <div key={group}>
              <h3 className="sa-h3">{group}</h3>
              <table className="sa-gloss-table">
                <thead>
                  <tr>
                    <th style={{ width: '45%' }}>English (key)</th>
                    <th>{name}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map(([k, en]) => (
                    <tr key={k}>
                      <td>
                        {en}
                        <div className="sa-muted">
                          <code>{k}</code>
                        </div>
                      </td>
                      <td>
                        <input
                          className="sa-input sa-gloss-local"
                          lang={lang}
                          value={draft[k] || ''}
                          placeholder={en}
                          onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                          aria-label={`${k} in ${name}`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        })
      )}
    </section>
  )
}
