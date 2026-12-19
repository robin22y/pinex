/**
 * "Reader glossary" — in the Homepage tab. The plain-English meanings shown
 * when a reader taps a finance term on an English study page
 * (src/components/study/glossary.js). Saved to site_content
 * 'study.glossary' as the full list: a default that was deleted here is
 * stored with an empty definition, so the build leaves it out. Used at the
 * next build.
 */
import { useEffect, useMemo, useState } from 'react'
import { GLOSSARY_DEFAULTS, resolveGlossary } from '../../study/glossary.js'
import { loadReaderGlossary, saveReaderGlossary } from './api.js'
import { useLeaveGuard } from './dirty.js'
import { Button, ErrorBox, Notice, Spinner } from './ui.jsx'

const toRow = (g) => ({ term: g.term, also: (g.also || []).join(', '), def: g.def })
const clean = (rows) =>
  rows
    .map((r) => ({ term: r.term.trim(), also: r.also.split(',').map((x) => x.trim()).filter(Boolean), def: r.def.trim() }))
    .filter((r) => r.term && r.def)

/** The value to store: the rows, plus an empty definition for each default that was removed. */
function toValue(rows) {
  const terms = clean(rows)
  const have = new Set(terms.map((t) => t.term.toLowerCase()))
  const removed = GLOSSARY_DEFAULTS.filter((g) => !have.has(g.term.toLowerCase())).map((g) => ({ term: g.term, def: '' }))
  return { terms: [...terms, ...removed] }
}

export default function ReaderGlossarySection() {
  const [saved, setSaved] = useState(null)
  const [rows, setRows] = useState([])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let live = true
    loadReaderGlossary().then((r) => {
      if (!live) return
      const list = resolveGlossary(r.data).map(toRow)
      setSaved(list)
      setRows(list)
      if (r.error) setError(r.error)
    })
    return () => {
      live = false
    }
  }, [])

  const dirty = saved !== null && JSON.stringify(clean(rows)) !== JSON.stringify(clean(saved))
  useLeaveGuard(dirty, false)
  const set = (i, k, v) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  const shown = useMemo(() => rows.map((r, i) => [r, i]).filter(([r]) => !q.trim() || `${r.term} ${r.also} ${r.def}`.toLowerCase().includes(q.trim().toLowerCase())), [rows, q])

  async function save() {
    setBusy(true)
    const r = await saveReaderGlossary(toValue(rows))
    setBusy(false)
    if (r.error) return setError(r.error)
    const list = resolveGlossary(r.data.value).map(toRow)
    setSaved(list)
    setRows(list)
    setError(null)
    setNotice('Saved. Study pages use it from the next build.')
  }

  return (
    <section className="sa-panel sa-sitetext" aria-labelledby="rgloss-h">
      <div className="sa-row sa-row-between">
        <h2 className="sa-h2" id="rgloss-h">
          Reader glossary
        </h2>
        <div className="sa-row">
          {dirty && <span className="sa-dirty">Unsaved edits</span>}
          <input className="sa-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter" aria-label="Filter glossary" />
          <Button onClick={() => setRows((rs) => [{ term: '', also: '', def: '' }, ...rs])}>Add term</Button>
          <Button variant="primary" onClick={save} disabled={busy || !dirty}>
            {busy ? 'Saving…' : 'Save glossary'}
          </Button>
        </div>
      </div>
      <p className="sa-help">
        On English study pages, the first mention of each term gets a dotted underline. Tapping it shows the meaning. Terms in capitals (EBITDA, PAT) only match in
        capitals. &ldquo;Also matches&rdquo; takes other spellings, separated by commas.
      </p>
      <ErrorBox error={error} onDismiss={() => setError(null)} />
      <Notice kind="ok" onDismiss={() => setNotice(null)}>
        {notice}
      </Notice>
      {saved === null ? (
        <Spinner />
      ) : (
        <table className="sa-gloss-table">
          <thead>
            <tr>
              <th style={{ width: '18%' }}>Term</th>
              <th style={{ width: '22%' }}>Also matches</th>
              <th>Meaning</th>
              <th aria-label="Remove" />
            </tr>
          </thead>
          <tbody>
            {shown.map(([r, i]) => (
              <tr key={i}>
                <td>
                  <input className="sa-input" value={r.term} onChange={(e) => set(i, 'term', e.target.value)} aria-label="Term" />
                </td>
                <td>
                  <input className="sa-input" value={r.also} onChange={(e) => set(i, 'also', e.target.value)} aria-label={`Other spellings of ${r.term}`} />
                </td>
                <td>
                  <textarea className="sa-input" rows={2} value={r.def} onChange={(e) => set(i, 'def', e.target.value)} aria-label={`Meaning of ${r.term}`} />
                </td>
                <td>
                  <Button onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} aria-label={`Remove ${r.term}`}>
                    Remove
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
