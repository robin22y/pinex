/**
 * Story tab: story_md in a plain textarea with a live preview rendered by
 * the public page's StoryCards strip and FullStory chapters (side by side on
 * wide screens, stacked on mobile), then the central question and
 * Then / Now / Next. Chapters without a ">> " summary line are listed as a
 * warning (their card falls back to the first sentence).
 *
 * "Link data" inserts a {{data: …}} line at the cursor from a picker of the
 * study's dial codes and DATA panels. On the page that line becomes SEE
 * DATA chips at the end of its chapter; values that match no dial or panel
 * are dropped from the page and listed here as a warning.
 */
import { useMemo, useRef, useState } from 'react'
import { FullStory, StoryCards } from '../../study/Visual.jsx'
import { terminalModel } from '../../study/charts/page.js'
import { chartDef } from '../../study/charts/keys.js'
import '../../../styles/study.css'
import { Button, Field, Modal, Notice } from './ui.jsx'

const AREAS = [
  ['central_question', 'Central question', 3],
  ['then_text', 'Then', 4],
  ['now_text', 'Now', 4],
  ['next_text', 'Next', 4],
]

function LinkPicker({ model, onInsert, onClose }) {
  const [picked, setPicked] = useState([])
  const toggle = (v) => setPicked((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]))
  const options = [
    ...model.dials.map((d) => ({ value: d.code, group: 'Dials (opens the dial’s drawer)', label: `${d.code} · ${d.label}` })),
    ...model.items.map((it) => ({
      value: it.type === 'chart' ? it.key : it.code,
      group: 'DATA panels (opens and scrolls to the panel)',
      label: `${it.code} · ${it.type === 'chart' ? it.chart.title || chartDef(it.key)?.title || it.key : it.panel.title}`,
    })),
  ]
  const groups = [...new Set(options.map((o) => o.group))]
  return (
    <Modal
      title="Link data"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!picked.length} onClick={() => onInsert(picked)}>
            Insert {picked.length ? `{{data: ${picked.join(', ')}}}` : ''}
          </Button>
        </>
      }
    >
      <p className="sa-help">
        Pick what this chapter should link to. The line goes in at the cursor; put it at the end of the chapter. Only dials and panels that
        render for this study are listed.
      </p>
      {!options.length && <p className="sa-muted">Nothing to link yet: this study has no dials or panels.</p>}
      {groups.map((g) => (
        <fieldset key={g} className="sa-link-picker">
          <legend className="sa-label">{g}</legend>
          {options
            .filter((o) => o.group === g)
            .map((o) => (
              <label key={o.value}>
                <input type="checkbox" checked={picked.includes(o.value)} onChange={() => toggle(o.value)} />
                <span>{o.label}</span>
              </label>
            ))}
        </fieldset>
      ))}
    </Modal>
  )
}

export default function StoryTab({ draft, setField, study }) {
  const area = useRef(null)
  const [picking, setPicking] = useState(false)
  const merged = useMemo(() => ({ ...(study || {}), company: { ...(study?.company || {}), ...draft } }), [study, draft])
  const model = useMemo(() => terminalModel(merged), [merged])
  const missingSummary = (model.story?.chapters || []).filter((ch) => ch.summarySource !== 'line')

  function insert(values) {
    const md = draft.story_md ?? ''
    const el = area.current
    const at = el && typeof el.selectionStart === 'number' ? el.selectionStart : md.length
    const before = md.slice(0, at)
    const after = md.slice(at)
    const line = `{{data: ${values.join(', ')}}}`
    const pre = before === '' || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
    const post = after === '' || after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n'
    setField('story_md', `${before}${pre}${line}${post}${after}`)
    setPicking(false)
    requestAnimationFrame(() => {
      if (!area.current) return
      const pos = before.length + pre.length + line.length
      area.current.focus()
      area.current.setSelectionRange(pos, pos)
    })
  }

  return (
    <div className="sa-tabpanel">
      <div className="sa-story">
        <div>
          <div className="sa-row sa-row-between" style={{ marginBottom: 6 }}>
            <span className="sa-small sa-muted">Put a data line at the end of a chapter.</span>
            <Button size="sm" onClick={() => setPicking(true)}>
              Link data
            </Button>
          </div>
          <Field
            label="Story (Markdown)"
            help="### Chapter title starts a numbered chapter. Put a one-line plain-English summary on the line right under it, starting with >> (it shows on the story card and in the chapter's row). **bold**, *italic*, [links](https://…), lists and > quotes. A line {{data: CASH, balance}} adds SEE DATA chips. Raw HTML is shown as text."
            wide
          >
            <textarea ref={area} className="sa-input sa-story-input" value={draft.story_md ?? ''} onChange={(e) => setField('story_md', e.target.value)} rows={24} />
          </Field>
        </div>
        <div className="sa-story-preview" aria-label="Story preview">
          <p className="sa-label">Preview</p>
          {missingSummary.length > 0 && (
            <Notice kind="warn">
              {missingSummary.length === 1 ? '1 chapter has' : `${missingSummary.length} chapters have`} no "&gt;&gt; " summary line, so the card shows the first sentence instead:
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {missingSummary.map((ch) => (
                  <li key={ch.n}>
                    {String(ch.n).padStart(2, '0')} · {ch.title}
                  </li>
                ))}
              </ul>
            </Notice>
          )}
          {model.unknownLinks.length > 0 && (
            <Notice kind="warn">
              Not linked (no dial or panel with this name on this study): {model.unknownLinks.join(', ')}. These are left off the page.
            </Notice>
          )}
          <div className="study-surface">
            {model.story ? (
              <>
                <StoryCards story={model.story} dials={model.dials} />
                <FullStory story={model.story} company={merged.company} />
              </>
            ) : (
              <p className="sa-muted">Nothing to preview yet.</p>
            )}
          </div>
        </div>
      </div>
      <div className="sa-grid2">
        {AREAS.map(([key, label, rows]) => (
          <Field key={key} label={label} wide={key === 'central_question'}>
            <textarea className="sa-input" rows={rows} value={draft[key] ?? ''} onChange={(e) => setField(key, e.target.value)} />
          </Field>
        ))}
      </div>
      {picking && <LinkPicker model={model} onInsert={insert} onClose={() => setPicking(false)} />}
    </div>
  )
}
