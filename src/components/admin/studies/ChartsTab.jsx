/**
 * Charts tab (Phase 7, Part C; regions per the terminal page) — per-study chart settings (study_chart_settings):
 * title and dek (the neutral defaults show as placeholders), hide, and order
 * within the chart's place on the page. Each row has a live mini-preview drawn
 * by the same component as the public page, with the unsaved text applied.
 */
import { useMemo, useState } from 'react'
import '../../../styles/study.css'
import { ChartFigure, Tape } from '../../study/charts/Charts.jsx'
import { CHART_DEFS, buildChart, chartDef } from '../../study/charts/model.js'
import { defaultChartText } from '../../study/charts/text.js'
import { numberSources, sourceRows } from '../../study/data.js'
import { saveChartSettings } from './api.js'
import { useDirtyFlag } from './dirty.js'
import { Button, ErrorBox, Notice } from './ui.jsx'

const REGION_LABELS = {
  tape: 'Key-figures tape (under the headline)',
  panels: 'DATA panels (two-column grid; order applies here)',
}

const NEEDS = {
  kpi_strip: 'two of: quarterly revenue, EBITDA or PAT, annual revenue, cash from operations or borrowings, a headline or firm key metric',
  revenue_quarters: 'revenue for at least 2 quarters',
  margins: 'revenue and EBITDA for at least 3 quarters (PAT and tax for the PBT line)',
  where_100: 'a fiscal year with revenue, PAT, materials, employee and other expenses',
  profit_vs_cash: 'PAT and cash from operations for a fiscal year',
  balance: 'inventory, receivables, borrowings or equity at a fiscal year end',
  interest_share: 'finance cost and a positive EBITDA',
  kpi_trend: 'a key metric (reported figure) with 3 or more periods of one type',
  pipeline: 'key metrics marked firm or not yet firm',
  ownership: 'a shareholding period',
  timeline: 'at least 2 timeline entries (pull quotes do not count)',
  segment_mix: 'segment revenue for a period with at least 2 segments',
  target_progress: 'a key metric X and a stated target X_target in the same unit',
}

/** Saved settings + defaults → { key: { title, dek, is_hidden, sort_order } }, in page order per region. */
function initialDraft(settings) {
  const byKey = new Map((settings || []).map((r) => [r.chart_key, r]))
  const out = {}
  const regions = [...new Set(CHART_DEFS.map((d) => d.region))]
  for (const region of regions) {
    CHART_DEFS.filter((d) => d.region === region)
      .map((d, i) => ({ d, i, s: byKey.get(d.key) }))
      .sort((a, b) => (Number(a.s?.sort_order) || 0) - (Number(b.s?.sort_order) || 0) || a.i - b.i)
      .forEach(({ d, s }, pos) => {
        out[d.key] = { title: s?.title ?? '', dek: s?.dek ?? '', is_hidden: Boolean(s?.is_hidden), sort_order: pos + 1 }
      })
  }
  return out
}

export default function ChartsTab({ studyId, study, setStudy }) {
  const [draft, setDraft] = useState(() => initialDraft(study.chart_settings))
  const [saved, setSaved] = useState(() => JSON.stringify(initialDraft(study.chart_settings)))
  const [error, setError] = useState(null)
  const [note, setNote] = useState(null)
  const [busy, setBusy] = useState(false)
  const dirty = JSON.stringify(draft) !== saved
  useDirtyFlag('charts', dirty)

  const models = useMemo(() => Object.fromEntries(CHART_DEFS.map((d) => [d.key, buildChart(d.key, study)])), [study])
  const ctx = useMemo(
    () => ({ sourceNumbers: numberSources(study.sources).numbers, sourceTitles: new Map(sourceRows(study).map((x) => [x.id, x.title])) }),
    [study],
  )

  if (study.chart_settings_missing) {
    return (
      <div className="sa-tabpanel">
        <h2 className="sa-h2">Charts</h2>
        <Notice kind="warn">The chart settings table is not in the database yet. Run scripts/sql/{study.chart_settings_missing} in the Supabase SQL editor, then reload.</Notice>
      </div>
    )
  }

  const set = (key, patch) => setDraft((d) => ({ ...d, [key]: { ...d[key], ...patch } }))
  function move(region, key, dir) {
    setDraft((d) => {
      const keys = CHART_DEFS.filter((x) => x.region === region).map((x) => x.key).sort((a, b) => d[a].sort_order - d[b].sort_order)
      const i = keys.indexOf(key)
      const j = i + dir
      if (j < 0 || j >= keys.length) return d
      ;[keys[i], keys[j]] = [keys[j], keys[i]]
      const next = { ...d }
      keys.forEach((k, pos) => (next[k] = { ...next[k], sort_order: pos + 1 }))
      return next
    })
  }

  async function save() {
    setBusy(true)
    setError(null)
    const rows = CHART_DEFS.map((d) => ({ chart_key: d.key, ...draft[d.key] }))
    const r = await saveChartSettings(studyId, rows)
    setBusy(false)
    if (r.error) return setError(`${r.error}\nNothing was saved.`)
    setStudy((s) => ({ ...s, chart_settings: r.data || [] }))
    setSaved(JSON.stringify(draft))
    setNote('Chart settings saved. The public page changes at the next site rebuild.')
  }

  const regions = [...new Set(CHART_DEFS.map((d) => d.region))]
  return (
    <div className="sa-tabpanel">
      <div className="sa-row sa-row-between">
        <h2 className="sa-h2">Charts</h2>
        <Button variant="primary" onClick={save} disabled={busy || !dirty}>
          {busy ? 'Saving…' : dirty ? 'Save charts' : 'Saved'}
        </Button>
      </div>
      <p className="sa-help">
        Each chart draws itself from the study’s data and appears only when that data exists. Leave the title and dek empty for the neutral
        default (shown greyed out); write a title that states the finding when you have one. Order applies within each place on the page.
      </p>
      {note && <Notice kind="info" onDismiss={() => setNote(null)}>{note}</Notice>}
      <ErrorBox error={error} onDismiss={() => setError(null)} />
      {regions.map((region) => {
        const keys = CHART_DEFS.filter((d) => d.region === region).map((d) => d.key).sort((a, b) => draft[a].sort_order - draft[b].sort_order)
        return (
          <section key={region} className="sa-chart-region">
            <h3 className="sa-metric-group">{REGION_LABELS[region]}</h3>
            {keys.map((key, i) => {
              const d = draft[key]
              const model = models[key]
              const def = defaultChartText(key, model)
              return (
                <div key={key} className={`sa-panel sa-chart-row${d.is_hidden ? ' is-hidden' : ''}`}>
                  <div className="sa-chart-fields">
                    <div className="sa-row sa-row-between">
                      <code>{key}</code>
                      <span className="sa-row">
                        {keys.length > 1 && (
                          <>
                            <Button size="sm" variant="ghost" onClick={() => move(region, key, -1)} disabled={i === 0} aria-label={`Move ${key} up`}>
                              ↑
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => move(region, key, 1)} disabled={i === keys.length - 1} aria-label={`Move ${key} down`}>
                              ↓
                            </Button>
                          </>
                        )}
                      </span>
                    </div>
                    <label className="sa-metric-label" htmlFor={`ch-${key}-title`}>
                      Title
                    </label>
                    <input id={`ch-${key}-title`} className="sa-input" value={d.title} placeholder={def.title} onChange={(e) => set(key, { title: e.target.value })} />
                    <label className="sa-metric-label" htmlFor={`ch-${key}-dek`}>
                      Dek (one line under the title)
                    </label>
                    <textarea id={`ch-${key}-dek`} className="sa-input" rows={2} value={d.dek} placeholder={def.dek} onChange={(e) => set(key, { dek: e.target.value })} />
                    <label className="sa-checkline">
                      <input type="checkbox" checked={d.is_hidden} onChange={(e) => set(key, { is_hidden: e.target.checked })} />
                      Hide this chart
                    </label>
                  </div>
                  <div className="sa-chart-preview" aria-label={`Preview of ${key}`}>
                    {model ? (
                      <div className="study-surface">
                        {key === 'kpi_strip' ? (
                          <Tape m={model} />
                        ) : (
                          <ChartFigure chart={{ key, code: chartDef(key)?.code, model, title: d.title.trim() || null, dek: d.dek.trim() || null }} ctx={ctx} />
                        )}
                      </div>
                    ) : (
                      <p className="sa-muted sa-small">Not shown: no data yet. Needs {NEEDS[key]}.</p>
                    )}
                  </div>
                </div>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}
