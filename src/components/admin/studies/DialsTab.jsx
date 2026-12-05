/**
 * Dials tab (Phase 7 revised, Part C2) — the dial row under the study
 * header (study_dials). List, edit, reorder, add and remove dials, each with
 * a live preview drawn by the public page's DialFace. "Generate defaults
 * from data" fills the list with the dials the page would generate, as
 * editable rows. With no saved rows the page shows the generated dials.
 *
 * Ring rules: share = an arc of ring_value (0–1) in the colour slot;
 * negative = a full ring in the "down" colour; none = no ring. The note
 * must say what the ring shows.
 */
import { useMemo, useState } from 'react'
import '../../../styles/study.css'
import { DialFace } from '../../study/Terminal.jsx'
import { DIAL_CODE_RE, MAX_DIALS, RING_KINDS, defaultDials, studyDials } from '../../study/charts/dials.js'
import { CHART_DEFS } from '../../study/charts/keys.js'
import { buildChart } from '../../study/charts/model.js'
import { saveDials } from './api.js'
import { useDirtyFlag } from './dirty.js'
import SourcePicker from './SourcePicker.jsx'
import { Button, ErrorBox, Notice } from './ui.jsx'

const RING_LABELS = {
  share: 'Share: an arc of the ring value (0–1)',
  negative: 'Negative: a full ring in red (e.g. negative cash flow)',
  none: 'None: no ring',
}
const SLOT_COLOURS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b']
const PANELS = CHART_DEFS.filter((d) => d.region === 'panels')
const FIELDS = ['code', 'label', 'value_text', 'sub_text', 'ring_kind', 'ring_value', 'color_slot', 'chart_key', 'note', 'source_id']

let seq = 0
const toDraft = (r) => {
  const o = { _k: `d${++seq}` }
  for (const f of FIELDS) o[f] = r?.[f] ?? (f === 'ring_kind' ? 'share' : f === 'color_slot' ? 1 : '')
  if (o.ring_value === null) o.ring_value = ''
  return o
}
const fromSaved = (rows) => (rows || []).slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map(toDraft)
const snapshot = (list) => JSON.stringify(list.map(({ _k, ...r }) => r)) // eslint-disable-line no-unused-vars

/** Problems that block saving, and softer warnings, per row. */
function check(list) {
  const errors = []
  const warnings = []
  const codes = new Map()
  list.forEach((d, i) => {
    const n = `Dial ${i + 1}${d.code ? ` (${d.code})` : ''}`
    const code = String(d.code || '').trim().toUpperCase()
    if (!DIAL_CODE_RE.test(code)) errors.push(`${n}: the code must be 2–5 capital letters or digits.`)
    else if (codes.has(code)) errors.push(`${n}: the code ${code} is used twice.`)
    codes.set(code, true)
    if (!String(d.label || '').trim()) errors.push(`${n}: needs a label.`)
    if (!String(d.value_text || '').trim()) errors.push(`${n}: needs a value.`)
    if (d.ring_kind === 'share') {
      const v = Number(d.ring_value)
      if (d.ring_value === '' || Number.isNaN(v) || v < 0 || v > 1) errors.push(`${n}: a share ring needs a ring value from 0 to 1.`)
    }
    if (d.ring_kind !== 'none' && !/\bring\b/i.test(d.note || '')) warnings.push(`${n}: the note should say what the ring shows ("Ring: …").`)
  })
  if (list.length > MAX_DIALS) errors.push(`At most ${MAX_DIALS} dials; the page shows the first ${MAX_DIALS}.`)
  return { errors, warnings }
}

export default function DialsTab({ studyId, study, setStudy }) {
  const [list, setList] = useState(() => fromSaved(study.dials))
  const [saved, setSaved] = useState(() => snapshot(fromSaved(study.dials)))
  const [error, setError] = useState(null)
  const [note, setNote] = useState(null)
  const [busy, setBusy] = useState(false)
  const dirty = snapshot(list) !== saved
  useDirtyFlag('dials', dirty)

  const generated = useMemo(() => defaultDials({ ...study, dials: [] }), [study])
  const available = useMemo(() => new Set(PANELS.filter((d) => buildChart(d.key, study)).map((d) => d.key)), [study])
  const { errors, warnings } = check(list)

  if (study.dials_missing) {
    return (
      <div className="sa-tabpanel">
        <h2 className="sa-h2">Dials</h2>
        <Notice kind="warn">The dials table is not in the database yet. Run scripts/sql/{study.dials_missing} in the Supabase SQL editor, then reload.</Notice>
      </div>
    )
  }

  const set = (k, patch) => setList((l) => l.map((d) => (d._k === k ? { ...d, ...patch } : d)))
  const move = (i, dir) =>
    setList((l) => {
      const j = i + dir
      if (j < 0 || j >= l.length) return l
      const next = l.slice()
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  const remove = (k) => setList((l) => l.filter((d) => d._k !== k))
  const add = () => setList((l) => [...l, toDraft({ ring_kind: 'none', color_slot: 1 })])
  function generate() {
    if (list.length && !window.confirm(`Replace the ${list.length} dial(s) in this list with ${generated.length} generated from the data? Nothing is saved until you press Save.`)) return
    setList(generated.map(toDraft))
    setNote('Generated dials added below. Check each note, then save.')
  }

  async function save() {
    if (errors.length) return setError(`Fix these first:\n${errors.join('\n')}`)
    setBusy(true)
    setError(null)
    const r = await saveDials(studyId, list)
    setBusy(false)
    if (r.error) return setError(`${r.error}\nThe dials may be partly saved: reload the tab to see what is stored.`)
    const rows = r.data || []
    setStudy((s) => ({ ...s, dials: rows }))
    const fresh = fromSaved(rows)
    setList(fresh)
    setSaved(snapshot(fresh))
    setNote(rows.length ? 'Dials saved. The public page changes at the next site rebuild.' : 'All dials removed: the page shows generated dials.')
  }

  const preview = (d) => {
    const code = String(d.code || '').trim().toUpperCase()
    const label = String(d.label || '').trim() || 'Label'
    const value = String(d.value_text || '').trim() || '—'
    return studyDials({ dials: [{ ...d, code: DIAL_CODE_RE.test(code) ? code : 'XX', label, value_text: value }] })[0]
  }

  return (
    <div className="sa-tabpanel">
      <div className="sa-row sa-row-between">
        <h2 className="sa-h2">Dials</h2>
        <span className="sa-row">
          <Button onClick={generate} disabled={busy || !generated.length}>
            Generate defaults from data
          </Button>
          <Button variant="primary" onClick={save} disabled={busy || !dirty}>
            {busy ? 'Saving…' : dirty ? 'Save dials' : 'Saved'}
          </Button>
        </span>
      </div>
      <p className="sa-help">
        Up to {MAX_DIALS} dials sit under the study header; the first one is open when the page loads. Each dial is one number. The ring shows a
        share (0–1) in the dial’s colour, a full red ring for a negative figure, or nothing. <strong>The note must say what the ring shows</strong>{' '}
        (“Ring: debt as a share of debt plus equity”). A story line such as <code>{'{{data: DEBT}}'}</code> links to a dial by its code.
      </p>
      {note && (
        <Notice kind="info" onDismiss={() => setNote(null)}>
          {note}
        </Notice>
      )}
      <ErrorBox error={error} onDismiss={() => setError(null)} />
      {!list.length && (
        <div className="sa-panel">
          <p className="sa-small">
            No dials saved. The page shows {generated.length ? `these ${generated.length} generated from the data` : 'no dials (not enough data yet)'}:
          </p>
          {generated.length > 0 && (
            <div className="study-surface sa-dial-strip">
              {studyDials({ ...study, dials: [] }).map((d) => (
                <span key={d.code} className="md">
                  <DialFace d={d} />
                  <span className="t">{d.label}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      {(errors.length > 0 || warnings.length > 0) && list.length > 0 && (
        <Notice kind="warn">
          {[...errors, ...warnings].map((t) => (
            <div key={t}>{t}</div>
          ))}
        </Notice>
      )}
      {list.map((d, i) => {
        const p = preview(d)
        const id = `dl-${d._k}`
        return (
          <div key={d._k} className="sa-panel sa-chart-row">
            <div className="sa-chart-fields">
              <div className="sa-row sa-row-between">
                <strong>Dial {i + 1}</strong>
                <span className="sa-row">
                  <Button size="sm" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move dial ${i + 1} up`}>
                    ↑
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label={`Move dial ${i + 1} down`}>
                    ↓
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(d._k)} aria-label={`Remove dial ${i + 1}`}>
                    Remove
                  </Button>
                </span>
              </div>
              <div className="sa-grid2">
                <label className="sa-metric-label" htmlFor={`${id}-code`}>
                  Code (2–5 capitals or digits)
                  <input id={`${id}-code`} className="sa-input" value={d.code} maxLength={5} onChange={(e) => set(d._k, { code: e.target.value.toUpperCase() })} />
                </label>
                <label className="sa-metric-label" htmlFor={`${id}-label`}>
                  Label
                  <input id={`${id}-label`} className="sa-input" value={d.label} placeholder="Borrowings" onChange={(e) => set(d._k, { label: e.target.value })} />
                </label>
                <label className="sa-metric-label" htmlFor={`${id}-value`}>
                  Value, as printed
                  <input id={`${id}-value`} className="sa-input" value={d.value_text} placeholder="409" onChange={(e) => set(d._k, { value_text: e.target.value })} />
                </label>
                <label className="sa-metric-label" htmlFor={`${id}-sub`}>
                  Small line under the value
                  <input id={`${id}-sub`} className="sa-input" value={d.sub_text} placeholder="₹ cr, Mar 2026" onChange={(e) => set(d._k, { sub_text: e.target.value })} />
                </label>
                <label className="sa-metric-label" htmlFor={`${id}-ring`}>
                  Ring
                  <select id={`${id}-ring`} className="sa-input" value={d.ring_kind} onChange={(e) => set(d._k, { ring_kind: e.target.value })}>
                    {RING_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {RING_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </label>
                {d.ring_kind === 'share' && (
                  <label className="sa-metric-label" htmlFor={`${id}-rv`}>
                    Ring value (0–1, e.g. 0.73 for 73%)
                    <input id={`${id}-rv`} className="sa-input" type="number" min="0" max="1" step="0.01" value={d.ring_value} onChange={(e) => set(d._k, { ring_value: e.target.value })} />
                  </label>
                )}
                {d.ring_kind === 'share' && (
                  <label className="sa-metric-label" htmlFor={`${id}-slot`}>
                    Colour
                    <select id={`${id}-slot`} className="sa-input" value={d.color_slot} onChange={(e) => set(d._k, { color_slot: Number(e.target.value) })}>
                      {SLOT_COLOURS.map((c, j) => (
                        <option key={c} value={j + 1}>
                          {`Series ${j + 1} (${['blue', 'orange', 'teal', 'gold', 'pink'][j]})`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="sa-metric-label" htmlFor={`${id}-chart`}>
                  Drawer chart and full panel
                  <select id={`${id}-chart`} className="sa-input" value={d.chart_key || ''} onChange={(e) => set(d._k, { chart_key: e.target.value })}>
                    <option value="">None</option>
                    {PANELS.map((c) => (
                      <option key={c.key} value={c.key}>
                        {`${c.code} · ${c.title}${available.has(c.key) ? '' : ' (no data yet)'}`}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="sa-metric-label" htmlFor={`${id}-note`}>
                Note (drawer text){d.ring_kind !== 'none' ? ': say what the ring shows' : ''}
              </label>
              <textarea id={`${id}-note`} className="sa-input" rows={3} value={d.note} placeholder={d.ring_kind === 'none' ? '' : 'Ring: …'} onChange={(e) => set(d._k, { note: e.target.value })} />
              <span className="sa-metric-label">Source</span>
              <SourcePicker
                value={d.source_id || null}
                onChange={(v) => set(d._k, { source_id: v || '' })}
                sources={study.sources}
                studyId={studyId}
                onSourceAdded={(row) => setStudy((s) => ({ ...s, sources: [...s.sources, row] }))}
              />
            </div>
            <div className="sa-chart-preview" aria-label={`Preview of dial ${i + 1}`}>
              <div className="study-surface sa-dial-preview">
                <span className="md">
                  <DialFace d={p} />
                  <span className="t">{p.label}</span>
                </span>
              </div>
            </div>
          </div>
        )
      })}
      <Button onClick={add} disabled={list.length >= MAX_DIALS}>
        Add a dial
      </Button>
    </div>
  )
}
