/**
 * MediaLibrary — grid of study_media with search (alt / credit / tags /
 * caption) and "used by". In page mode a tile opens an edit panel
 * (metadata, focal point, delete — blocked while the image is used).
 * In picker mode (onSelect) a tile returns the media row.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MEDIA_BASE, attachMedia, errorText, listMedia, listStudies, liveWhenText, mediaUsage, publishAction, removeFiles, studyImageSlots, thumbUrl, updateMedia } from './api.js'
import { withMediaBase } from '../../study/media.js'
import { supabase } from '../../../lib/supabase'
import FocalPicker from './FocalPicker.jsx'
import { Button, ErrorBox, Field, MediaWarning, Notice, Spinner } from './ui.jsx'

export default function MediaLibrary({ onSelect, selectedId, refreshKey = 0 }) {
  const [rows, setRows] = useState(null)
  const [usage, setUsage] = useState(new Map())
  const [q, setQ] = useState('')
  const [unusedOnly, setUnusedOnly] = useState(false)
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let live = true
    Promise.all([listMedia(), mediaUsage()]).then(([m, u]) => {
      if (!live) return
      setRows(m.data || [])
      setUsage(u.data || new Map())
      setError([m.error, u.error].filter(Boolean).join('\n') || null)
    })
    return () => {
      live = false
    }
  }, [refreshKey, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase()
    if (!rows) return []
    return rows.filter(
      (m) =>
        (!unusedOnly || !(usage.get(m.id) || []).length) &&
        (!term || [m.alt_text, m.credit, m.caption, ...(m.tags || [])].some((s) => String(s || '').toLowerCase().includes(term))),
    )
  }, [rows, q, unusedOnly, usage])

  return (
    <div className="sa-library">
      <div className="sa-row">
        <input
          className="sa-input sa-search"
          type="search"
          placeholder="Search alt text, credit, tags…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search images"
        />
        <label className="sa-row" style={{ gap: 6 }}>
          <input type="checkbox" className="sa-check" checked={unusedOnly} onChange={(e) => setUnusedOnly(e.target.checked)} /> Not used yet
        </label>
        <span className="sa-muted">{rows ? `${shown.length} of ${rows.length}` : ''}</span>
      </div>
      <ErrorBox error={error} onDismiss={() => setError(null)} />
      {!rows ? (
        <Spinner />
      ) : !shown.length ? (
        <p className="sa-muted">{rows.length ? 'No images match.' : 'No images yet. Upload one.'}</p>
      ) : (
        <ul className="sa-media-grid">
          {shown.map((m) => {
            const used = usage.get(m.id) || []
            return (
              <li key={m.id} className={`sa-media-tile${selectedId === m.id ? ' is-selected' : ''}`}>
                <button type="button" onClick={() => (onSelect ? onSelect(m) : setEditing(m))} aria-label={`${onSelect ? 'Use' : 'Edit'}: ${m.alt_text}`}>
                  <img src={thumbUrl(m)} alt="" loading="lazy" style={{ objectPosition: `${m.focal_x * 100}% ${m.focal_y * 100}%` }} />
                </button>
                <MediaWarning media={withMediaBase(m, MEDIA_BASE)} />
                <p className="sa-tile-alt">{m.alt_text}</p>
                <p className="sa-tile-meta">{m.credit}</p>
                <p className="sa-tile-meta">
                  {m.width}×{m.height} · {used.length ? `Used ${used.length}×` : 'Unused'}
                </p>
              </li>
            )
          })}
        </ul>
      )}
      {editing && (
        <MediaEditPanel
          media={editing}
          used={usage.get(editing.id) || []}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
          }}
          onAttached={reload}
        />
      )}
    </div>
  )
}

function MediaEditPanel({ media, used, onClose, onSaved, onAttached }) {
  const [m, setM] = useState({ ...media, tags: (media.tags || []).join(', ') })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setM((x) => ({ ...x, [k]: e.target.value }))

  async function save() {
    if (!m.alt_text.trim() || !m.credit.trim()) {
      setError('Alt text and credit are required.')
      return
    }
    setBusy(true)
    const r = await updateMedia(media.id, {
      alt_text: m.alt_text.trim(),
      credit: m.credit.trim(),
      caption: m.caption?.trim() || null,
      source_url: m.source_url?.trim() || null,
      focal_x: m.focal_x,
      focal_y: m.focal_y,
      tags: m.tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean),
    })
    setBusy(false)
    if (r.error) setError(r.error)
    else onSaved()
  }

  async function remove() {
    setError(null)
    // Re-check usage right before deleting — another tab may have linked it.
    const fresh = await mediaUsage()
    if (fresh.error) {
      setError(`${fresh.error}\nNot deleted: couldn't confirm the image is unused.`)
      return
    }
    const now = fresh.data.get(media.id) || []
    if (now.length) {
      setError(`Can't delete: this image is used by ${now.map((u) => u.label).join('; ')}.`)
      return
    }
    if (!window.confirm('Delete this image and all its sizes from storage? This cannot be undone.')) return
    setBusy(true)
    const del = await supabase.from('study_media').delete().eq('id', media.id)
    if (del.error) {
      setBusy(false)
      setError(errorText(del.error, 'Deleting image'))
      return
    }
    const paths = [...new Set([media.storage_path, ...(media.variants || []).map((v) => v.path)].filter(Boolean))]
    const r = await removeFiles(paths)
    setBusy(false)
    if (r.error) {
      setError(`${r.error}\nThe library entry was deleted but these files remain in storage: ${paths.join(', ')}`)
      return
    }
    onSaved()
  }

  return (
    <div className="sa-panel sa-media-edit">
      <div className="sa-row sa-row-between">
        <h3>Edit image</h3>
        <Button size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
      <FocalPicker
        src={thumbUrl(media, 960)}
        alt={m.alt_text}
        x={Number(m.focal_x)}
        y={Number(m.focal_y)}
        onChange={(x, y) => setM((v) => ({ ...v, focal_x: x, focal_y: y }))}
      />
      <div className="sa-grid2">
        <Field label="Alt text" required wide>
          <input className="sa-input" value={m.alt_text} onChange={set('alt_text')} />
        </Field>
        <Field label="Credit" required wide>
          <input className="sa-input" value={m.credit} onChange={set('credit')} />
        </Field>
        <Field label="Caption" wide>
          <input className="sa-input" value={m.caption || ''} onChange={set('caption')} />
        </Field>
        <Field label="Source URL">
          <input className="sa-input" type="url" value={m.source_url || ''} onChange={set('source_url')} />
        </Field>
        <Field label="Tags" help="Comma separated">
          <input className="sa-input" value={m.tags} onChange={set('tags')} />
        </Field>
      </div>
      <div className="sa-usedby">
        <strong>Used by</strong>
        {used.length ? (
          <ul>
            {used.map((u, i) => (
              <li key={i}>{u.href ? <Link to={u.href}>{u.label}</Link> : u.label}</li>
            ))}
          </ul>
        ) : (
          <p className="sa-muted">Not used anywhere.</p>
        )}
      </div>
      <UseInStudy media={media} onAttached={onAttached} />
      <p className="sa-help">
        Sizes: {(media.variants || []).map((v) => `${v.width}w ${v.format}`).join(', ') || '—'}
      </p>
      <ErrorBox error={error} onDismiss={() => setError(null)} />
      <div className="sa-row">
        <Button variant="primary" onClick={save} disabled={busy}>
          Save details
        </Button>
        <Button variant="danger" onClick={remove} disabled={busy || used.length > 0} title={used.length ? 'In use — remove it from those places first' : ''}>
          Delete
        </Button>
        {used.length > 0 && <Notice kind="info">Delete is blocked while the image is in use.</Notice>}
      </div>
    </div>
  )
}

/**
 * "Use in a study": put this library image into a study's hero, card or logo
 * slot, or on one of its founders, products or timeline entries. A published
 * study joins the rebuild queue, so the change goes out with the next build.
 */
function UseInStudy({ media, onAttached }) {
  const [studies, setStudies] = useState(null)
  const [studyId, setStudyId] = useState('')
  const [slots, setSlots] = useState(null)
  const [slotKey, setSlotKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(null)

  useEffect(() => {
    let live = true
    listStudies().then((r) => {
      if (!live) return
      setStudies((r.data || []).filter((s) => s.status !== 'archived').sort((a, b) => a.name.localeCompare(b.name)))
      if (r.error) setError(r.error)
    })
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (!studyId) return
    let live = true
    studyImageSlots(studyId).then((r) => {
      if (!live) return
      setSlots(r.data)
      if (r.error) setError(r.error)
    })
    return () => {
      live = false
    }
  }, [studyId])

  const slot = slots?.slots.find((x) => x.key === slotKey) || null

  async function attach() {
    if (!slot) return
    if (slot.current && slot.current !== media.id && !window.confirm(`${slot.label} already has an image. Replace it with this one? The old image stays in the library.`)) return
    setError(null)
    setDone(null)
    setBusy(true)
    const r = await attachMedia(slot, media.id)
    if (r.error) {
      setBusy(false)
      return setError(r.error)
    }
    let when = 'It shows on the study page after the study is published.'
    if (slots.study.status === 'published') {
      const b = await publishAction('queue', slots.study.id)
      when = b.error ? `Queueing the site build failed: ${b.error} Use “Rebuild now” on the Studies page.` : liveWhenText(b.data.pending, 'It goes live')
    }
    setBusy(false)
    setSlots((x) => ({ ...x, slots: x.slots.map((y) => (y.key === slot.key ? { ...y, current: media.id } : y)) }))
    setDone(`Added to ${slots.study.name} · ${slot.label}. ${when}`)
    onAttached?.()
  }

  return (
    <div className="sa-usein">
      <strong>Use in a study</strong>
      <div className="sa-grid2">
        <Field label="Study">
          <select
            className="sa-input sa-select"
            value={studyId}
            onChange={(e) => {
              setSlots(null)
              setSlotKey('')
              setDone(null)
              setStudyId(e.target.value)
            }}
            disabled={!studies}
          >
            <option value="">{studies ? 'Choose a study…' : 'Loading…'}</option>
            {(studies || []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.status !== 'published' ? ` (${s.status})` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Where">
          <select className="sa-input sa-select" value={slotKey} onChange={(e) => setSlotKey(e.target.value)} disabled={!slots}>
            <option value="">{studyId && !slots ? 'Loading…' : 'Choose a place…'}</option>
            {(slots?.slots || []).map((x) => (
              <option key={x.key} value={x.key}>
                {x.label}
                {x.current === media.id ? ' (this image)' : x.current ? ' (has an image)' : ''}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <ErrorBox error={error} onDismiss={() => setError(null)} />
      <Notice kind="ok" onDismiss={() => setDone(null)}>
        {done}
      </Notice>
      <div className="sa-row">
        <Button onClick={attach} disabled={busy || !slot || slot.current === media.id}>
          {busy ? 'Adding…' : slot?.current && slot.current !== media.id ? 'Replace with this image' : 'Add to study'}
        </Button>
        {studyId && (
          <Link to={`/admin/studies/${studyId}`} className="sa-muted">
            Open the study ↗
          </Link>
        )}
      </div>
    </div>
  )
}
