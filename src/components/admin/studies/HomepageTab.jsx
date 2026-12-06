/**
 * /admin/studies/homepage — edit the static homepage's site_content keys
 * (HOME_KEYS in api.js) without SQL.
 *
 * Each key has a live `value` and an unpublished `draft_value`. The editor
 * shows draft_value when there is one, otherwise value.
 *   Save draft        writes draft_value only; the live site is unchanged.
 *   Publish homepage  validates, refuses blocked words (contentCheck.js),
 *                     then value = the edited value, status 'published',
 *                     draft_value = null for each changed key, then asks
 *                     admin-publish-study for a (debounced) rebuild.
 *   Discard draft     clears draft_value after a confirmation.
 *
 * The preview renders the real HomePage with the edited values and the live
 * published studies, inside an iframe so the 390px setting gets the page's
 * real mobile layout (study.css uses viewport media queries).
 */
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import HomePage from '../../study/HomePage.jsx'
import { featuredStudy, homeTapeItems } from '../../study/home.js'
import { ICON_KEYS } from '../../study/icons.js'
import studyCss from '../../../styles/study.css?inline'
import {
  HOME_KEYS,
  discardHomeDraft,
  getMediaByIds,
  loadHomeContent,
  loadHomePreviewData,
  publishAction,
  publishHomeContent,
  saveHomeDraft,
} from './api.js'
import { blockedHits } from './contentCheck.js'
import MediaField from './MediaPicker.jsx'
import SiteTextSection from './SiteTextSection.jsx'
import { Button, ErrorBox, Field, Modal, Notice, Spinner } from './ui.jsx'

const FONTS_URL = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600&display=swap'
const MAX_VALUE_PROPS = 4
const LIMIT_MIN = 3
const LIMIT_MAX = 12

// ── Shapes ──────────────────────────────────────────────────────────────

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
const list = (v) => (Array.isArray(v) ? v : [])
const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v))

/** Fill a stored value into the shape the form edits (keeps unknown fields). */
function shape(key, v) {
  switch (key) {
    case 'site.brand':
      return { ...obj(v), name: str(obj(v).name), tagline: str(obj(v).tagline) }
    case 'site.nav':
      return list(v).map((n) => ({ ...obj(n), label: str(n?.label), href: str(n?.href), visible: n?.visible !== false }))
    case 'home.hero': {
      const h = obj(v)
      return {
        ...h,
        study_company_id: h.study_company_id || null,
        eyebrow: str(h.eyebrow),
        headline_override: str(h.headline_override),
        intro_override: str(h.intro_override),
        cta_label: str(h.cta_label),
        image_id: h.image_id || null,
      }
    }
    case 'home.value_props':
      return list(v).map((p) => ({ ...obj(p), title: str(p?.title), text: str(p?.text), icon_key: str(p?.icon_key) }))
    case 'home.sections': {
      const s = obj(v)
      const sec = (k, extra = {}) => ({ ...obj(s[k]), title: str(obj(s[k]).title), visible: obj(s[k]).visible !== false, ...extra })
      return {
        ...s,
        ticker: sec('ticker'),
        latest_studies: sec('latest_studies', {
          more_label: str(obj(s.latest_studies).more_label),
          limit: obj(s.latest_studies).limit == null ? '' : String(obj(s.latest_studies).limit),
        }),
        whats_new: sec('whats_new'),
        popular_series: sec('popular_series'),
        method: sec('method', { text: str(obj(s.method).text) }),
      }
    }
    case 'site.footer':
      return { ...obj(v), text: str(obj(v).text), links: list(obj(v).links).map((l) => ({ ...obj(l), label: str(l?.label), href: str(l?.href) })) }
    case 'site.disclaimer':
      return typeof v === 'string' ? { text: v } : { ...obj(v), text: str(obj(v).text) }
    default:
      return v
  }
}

const t = (s) => str(s).trim()
const orNull = (s) => t(s) || null

/** The form value as it is stored: trimmed, empty optional text → null, limit → number. */
function stored(key, v) {
  switch (key) {
    case 'site.brand':
      return { ...v, name: t(v.name), tagline: t(v.tagline) }
    case 'site.nav':
      return v.map((n) => ({ ...n, label: t(n.label), href: t(n.href), visible: n.visible !== false }))
    case 'home.hero':
      return {
        ...v,
        study_company_id: v.study_company_id || null,
        eyebrow: t(v.eyebrow),
        headline_override: orNull(v.headline_override),
        intro_override: orNull(v.intro_override),
        cta_label: t(v.cta_label),
        image_id: v.image_id || null,
      }
    case 'home.value_props':
      return v.map((p) => ({ ...p, title: t(p.title), text: t(p.text), icon_key: orNull(p.icon_key) }))
    case 'home.sections': {
      const sec = (k, extra = {}) => ({ ...v[k], title: t(v[k].title), visible: v[k].visible !== false, ...extra })
      const lim = t(v.latest_studies.limit)
      return {
        ...v,
        ticker: sec('ticker'),
        latest_studies: sec('latest_studies', { more_label: t(v.latest_studies.more_label), limit: lim === '' ? null : Number(lim) }),
        whats_new: sec('whats_new'),
        popular_series: sec('popular_series'),
        method: sec('method', { text: str(v.method.text).replace(/\s+$/, '') }),
      }
    }
    case 'site.footer':
      return { ...v, text: t(v.text), links: v.links.map((l) => ({ ...l, label: t(l.label), href: t(l.href) })) }
    case 'site.disclaimer':
      return { ...v, text: t(v.text) }
    default:
      return v
  }
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

// ── Validation ──────────────────────────────────────────────────────────

const goodHref = (h) => /^\/(?!\/)/.test(h) || /^https:\/\/[^\s/]+/.test(h)
const HREF_MSG = 'Must start with / (a page on this site) or https://'

/** → { 'path': message } for inline errors. */
function validate(form) {
  const e = {}
  if (!t(form['site.brand'].name)) e['brand.name'] = 'The brand name is required.'
  const nav = form['site.nav']
  nav.forEach((n, i) => {
    if (!t(n.label) && t(n.href)) e[`nav.${i}.label`] = 'Give this link a label, or remove the row.'
    if (t(n.label) && !t(n.href)) e[`nav.${i}.href`] = 'Required.'
    else if (t(n.href) && !goodHref(t(n.href))) e[`nav.${i}.href`] = HREF_MSG
  })
  if (!nav.some((n) => n.visible !== false && t(n.label) && t(n.href))) e.nav = 'At least one visible link with a label and an address is required.'
  form['home.value_props'].forEach((p, i) => {
    if (!t(p.title) && t(p.text)) e[`vp.${i}.title`] = 'Give this item a title, or remove it.'
  })
  if (form['home.value_props'].length > MAX_VALUE_PROPS) e.vp = `At most ${MAX_VALUE_PROPS} items.`
  const lim = t(form['home.sections'].latest_studies.limit)
  if (lim !== '' && !(Number.isInteger(Number(lim)) && Number(lim) >= LIMIT_MIN && Number(lim) <= LIMIT_MAX)) {
    e['sections.limit'] = `A whole number from ${LIMIT_MIN} to ${LIMIT_MAX}.`
  }
  form['site.footer'].links.forEach((l, i) => {
    if (!t(l.label) && t(l.href)) e[`footer.${i}.label`] = 'Give this link a label, or remove the row.'
    if (t(l.label) && !t(l.href)) e[`footer.${i}.href`] = 'Required.'
    else if (t(l.href) && !goodHref(t(l.href))) e[`footer.${i}.href`] = HREF_MSG
  })
  return e
}

/** Every text field, labelled, for the blocked-word check. */
function textFields(form) {
  const out = []
  const b = form['site.brand']
  out.push(['Brand · name', b.name], ['Brand · tagline', b.tagline])
  form['site.nav'].forEach((n, i) => out.push([`Navigation ${i + 1} · label`, n.label]))
  const h = form['home.hero']
  out.push(['Featured · eyebrow', h.eyebrow], ['Featured · headline', h.headline_override], ['Featured · intro', h.intro_override], ['Featured · button', h.cta_label])
  form['home.value_props'].forEach((p, i) => out.push([`Value strip ${i + 1} · title`, p.title], [`Value strip ${i + 1} · text`, p.text]))
  const s = form['home.sections']
  out.push(
    ['Ticker · title', s.ticker.title],
    ['Latest studies · title', s.latest_studies.title],
    ['Latest studies · link label', s.latest_studies.more_label],
    ["What's new · title", s.whats_new.title],
    ['Series · title', s.popular_series.title],
    ['Method · title', s.method.title],
    ['Method · text', s.method.text],
  )
  const f = form['site.footer']
  out.push(['Footer · text', f.text])
  f.links.forEach((l, i) => out.push([`Footer link ${i + 1} · label`, l.label]))
  out.push(['Disclaimer', form['site.disclaimer'].text])
  return out
}

// ── Small pieces ────────────────────────────────────────────────────────

function move(arr, i, d) {
  const j = i + d
  if (j < 0 || j >= arr.length) return arr
  const next = arr.slice()
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

function RowTools({ i, n, onMove, onRemove, what }) {
  return (
    <span className="sa-row sa-hp-rowtools">
      <Button size="sm" variant="ghost" disabled={i === 0} onClick={() => onMove(i, -1)} aria-label={`Move ${what} ${i + 1} up`}>
        ↑
      </Button>
      <Button size="sm" variant="ghost" disabled={i === n - 1} onClick={() => onMove(i, 1)} aria-label={`Move ${what} ${i + 1} down`}>
        ↓
      </Button>
      <Button size="sm" variant="danger" onClick={() => onRemove(i)} aria-label={`Remove ${what} ${i + 1}`}>
        Remove
      </Button>
    </span>
  )
}

function Check({ label, checked, onChange }) {
  return (
    <label className="sa-checkline">
      <input type="checkbox" className="sa-check" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  )
}

function Panel({ title, help, children }) {
  return (
    <section className="sa-panel sa-hp-panel">
      <h2 className="sa-h2">{title}</h2>
      {help && <p className="sa-help">{help}</p>}
      {children}
    </section>
  )
}

/** Renders children into an iframe document (its own viewport for media queries). */
function PreviewFrame({ width, children }) {
  const [doc, setDoc] = useState(null)
  return (
    <>
      <iframe
        title="Homepage preview"
        className="sa-hp-frame"
        style={{ width: `${width}px` }}
        srcDoc='<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><base target="_blank"><style>html{scrollbar-width:none}html::-webkit-scrollbar{display:none}</style></head><body style="margin:0"></body></html>'
        onLoad={(e) => setDoc(e.currentTarget.contentDocument)}
      />
      {doc?.body &&
        createPortal(
          <>
            <link rel="stylesheet" href={FONTS_URL} />
            <style>{studyCss}</style>
            {children}
          </>,
          doc.body,
        )}
    </>
  )
}

// ── Tab ─────────────────────────────────────────────────────────────────

export default function HomepageTab() {
  const [rows, setRows] = useState(null)
  const [labels, setLabels] = useState()
  const [form, setForm] = useState(null)
  const [preview, setPreview] = useState(null)
  const [heroMedia, setHeroMedia] = useState(null)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [noticeKind, setNoticeKind] = useState('ok')
  const [blocked, setBlocked] = useState([])
  const [showErrors, setShowErrors] = useState(false)
  const [busy, setBusy] = useState(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [view, setView] = useState('mobile')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let live = true
    Promise.all([loadHomeContent(), loadHomePreviewData()]).then(([c, p]) => {
      if (!live) return
      if (c.data) {
        setRows(c.data.rows)
        setLabels(c.data.labels)
        setForm(Object.fromEntries(HOME_KEYS.map((k) => [k, shape(k, c.data.rows[k]?.draft_value ?? c.data.rows[k]?.value)])))
      }
      setPreview(p.data || { studies: [], series: [], whatsNew: [] })
      setError([c.error, p.error].filter(Boolean).join('\n') || null)
    })
    return () => {
      live = false
    }
  }, [tick])

  const heroImageId = form?.['home.hero'].image_id
  useEffect(() => {
    let live = true
    if (!heroImageId) return
    getMediaByIds([heroImageId]).then((r) => live && setHeroMedia(r.data.get(heroImageId) || null))
    return () => {
      live = false
    }
  }, [heroImageId])

  const values = useMemo(() => (form ? Object.fromEntries(HOME_KEYS.map((k) => [k, stored(k, form[k])])) : null), [form])
  const errors = useMemo(() => (form ? validate(form) : {}), [form])
  const hasErrors = Object.keys(errors).length > 0
  const err = (path) => (showErrors ? errors[path] : undefined)

  // Compare in the form's normalised shape, so filling in defaults (e.g. an
  // empty method section) is not counted as an edit.
  const canon = (k, v) => stored(k, shape(k, v))
  const savedDraft = (k) => (rows?.[k]?.draft_value != null ? canon(k, rows[k].draft_value) : null)
  // What draft_value should hold: null when the edit equals the live value.
  const wantDraft = (k) => (rows?.[k]?.status === 'published' && same(values[k], canon(k, rows[k].value)) ? null : values[k])
  const unsavedKeys = values
    ? HOME_KEYS.filter((k) => (rows?.[k] ? !same(wantDraft(k), savedDraft(k)) && !(rows[k].status !== 'published' && same(values[k], canon(k, rows[k].value))) : !same(values[k], canon(k, undefined))))
    : []
  const draftKeys = rows ? HOME_KEYS.filter((k) => rows[k]?.draft_value != null || (rows[k] && rows[k].status !== 'published')) : []
  const toPublish = values ? HOME_KEYS.filter((k) => draftKeys.includes(k) || unsavedKeys.includes(k)) : []

  const set = (key, patch) => setForm((f) => ({ ...f, [key]: typeof patch === 'function' ? patch(f[key]) : { ...f[key], ...patch } }))
  const setSec = (sec, patch) => set('home.sections', (s) => ({ ...s, [sec]: { ...s[sec], ...patch } }))
  const setItem = (key, i, patch) => set(key, (arr) => arr.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  const setFooterLink = (i, patch) => set('site.footer', (f) => ({ ...f, links: f.links.map((x, j) => (j === i ? { ...x, ...patch } : x)) }))

  function say(kind, text) {
    setNoticeKind(kind)
    setNotice(text)
  }

  async function reloadRows() {
    const c = await loadHomeContent()
    if (c.data) setRows(c.data.rows)
    if (c.error) setError(c.error)
  }

  async function saveDraft() {
    setNotice(null)
    setError(null)
    if (hasErrors) {
      setShowErrors(true)
      setError('Fix the fields marked below, then save again.')
      return
    }
    const drafts = Object.fromEntries(unsavedKeys.map((k) => [k, wantDraft(k)]))
    if (!Object.keys(drafts).length) {
      say('info', 'Nothing new to save.')
      return
    }
    setBusy('save')
    const r = await saveHomeDraft(drafts, rows)
    await reloadRows()
    setBusy(null)
    if (r.error) setError(r.error)
    else say('ok', 'Draft saved. The live homepage has not changed.')
  }

  async function publish() {
    setNotice(null)
    setError(null)
    setBlocked([])
    if (hasErrors) {
      setShowErrors(true)
      setError('Fix the fields marked below, then publish again.')
      return
    }
    const hits = blockedHits(textFields(form))
    if (hits.length) {
      setBlocked(hits)
      return
    }
    if (!toPublish.length) {
      say('info', 'Nothing to publish: the live homepage already matches.')
      return
    }
    setBusy('publish')
    const r = await publishHomeContent(Object.fromEntries(toPublish.map((k) => [k, values[k]])))
    await reloadRows()
    if (r.error) {
      setBusy(null)
      setError(r.error)
      return
    }
    const b = await publishAction('rebuild')
    setBusy(null)
    if (b.error) {
      say('warn', `Published. The rebuild could not be started: ${b.error} Use “Rebuild site” on the Studies page.`)
    } else if (b.data.queued) {
      say('ok', 'Published. Rebuild queued — the live homepage updates when the build finishes, usually in a few minutes.')
    } else if (/ago/.test(b.data.reason || '')) {
      say('ok', `Published. A rebuild ran less than 3 minutes ago — it will include this if it started after now. ${b.data.reason}`)
    } else {
      say('warn', `Published. ${String(b.data.reason || 'The site was not rebuilt.').replace(/^The status was saved, but /, 'But ')}`)
    }
  }

  async function discard() {
    setConfirmDiscard(false)
    setNotice(null)
    setError(null)
    setBusy('discard')
    const r = await discardHomeDraft(draftKeys, rows)
    setBusy(null)
    if (r.error) setError(r.error)
    else say('ok', 'Draft discarded. Showing the live homepage content.')
    setTick((x) => x + 1)
  }

  if (!form || !preview) {
    return (
      <div className="sa-page">
        <h1 className="sa-h1">Homepage</h1>
        <ErrorBox error={error} />
        {!error && <Spinner />}
      </div>
    )
  }

  const studies = preview.studies
  const published = studies
    .map((s) => s.company)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
  const hero = form['home.hero']
  const sec = form['home.sections']
  const autoPick = featuredStudy(studies, { ...hero, study_company_id: null })?.company
  const tape = homeTapeItems(studies)
  const vp = form['home.value_props']
  const nav = form['site.nav']
  const footer = form['site.footer']

  const site = {
    'site.brand': values['site.brand'],
    'site.nav': values['site.nav'],
    'home.hero': { ...values['home.hero'], image: hero.image_id && heroMedia?.id === hero.image_id ? heroMedia : null },
    'home.value_props': values['home.value_props'],
    'home.sections': values['home.sections'],
    'site.footer': values['site.footer'],
  }

  return (
    <div className="sa-page sa-hp">
      <div className="sa-row sa-row-between">
        <div>
          <Link to="/admin/studies" className="sa-back">
            ← Studies
          </Link>
          <h1 className="sa-h1">Homepage</h1>
        </div>
        <div className="sa-row">
          {draftKeys.length > 0 && <span className="sa-dirty">Unpublished changes</span>}
          {unsavedKeys.length > 0 && <span className="sa-dirty">Unsaved edits</span>}
          <Button onClick={saveDraft} disabled={!!busy}>
            {busy === 'save' ? 'Saving…' : 'Save draft'}
          </Button>
          <Button variant="danger" onClick={() => setConfirmDiscard(true)} disabled={!!busy || !draftKeys.length}>
            Discard draft
          </Button>
          <Button variant="primary" onClick={publish} disabled={!!busy}>
            {busy === 'publish' ? 'Publishing…' : 'Publish homepage'}
          </Button>
        </div>
      </div>
      <p className="sa-help">
        Edits stay in a draft until you publish. Publishing updates the live homepage after the next site rebuild.
        {draftKeys.length > 0 && ` Draft changes in: ${draftKeys.join(', ')}.`}
      </p>
      <ErrorBox error={error} onDismiss={() => setError(null)} />
      {blocked.length > 0 && (
        <div className="sa-alert sa-alert-error" role="alert">
          <div style={{ flex: 1 }}>
            <strong>Not published.</strong> Remove these words first; the homepage must not use them:
            <ul className="sa-warn-list">
              {blocked.map((h, i) => (
                <li key={i}>
                  <b>“{h.term}”</b> in {h.where}: <span className="sa-muted">{h.excerpt}</span>
                </li>
              ))}
            </ul>
          </div>
          <button type="button" className="sa-x" onClick={() => setBlocked([])} aria-label="Dismiss">
            ×
          </button>
        </div>
      )}
      <Notice kind={noticeKind} onDismiss={() => setNotice(null)}>
        {notice}
      </Notice>

      <div className={`sa-hp-layout is-${view}`}>
        <div className="sa-hp-form">
          <Panel title="Brand">
            <div className="sa-grid2">
              <Field label="Name" required error={err('brand.name')}>
                <input className="sa-input" value={form['site.brand'].name} onChange={(e) => set('site.brand', { name: e.target.value })} />
              </Field>
              <Field label="Tagline" help="Shown next to the name and in the page title.">
                <input className="sa-input" value={form['site.brand'].tagline} onChange={(e) => set('site.brand', { tagline: e.target.value })} />
              </Field>
            </div>
          </Panel>

          <Panel title="Navigation" help="Links in the homepage header, in this order. Addresses start with / or https://.">
            {err('nav') && <p className="sa-field-error">{err('nav')}</p>}
            <ol className="sa-hp-list">
              {nav.map((n, i) => (
                <li key={i} className="sa-hp-item">
                  <div className="sa-hp-fields">
                    <Field label="Label" error={err(`nav.${i}.label`)}>
                      <input className="sa-input" value={n.label} onChange={(e) => setItem('site.nav', i, { label: e.target.value })} />
                    </Field>
                    <Field label="Address" error={err(`nav.${i}.href`)}>
                      <input className="sa-input" inputMode="url" value={n.href} onChange={(e) => setItem('site.nav', i, { href: e.target.value })} />
                    </Field>
                  </div>
                  <div className="sa-row sa-row-between">
                    <Check label="Visible" checked={n.visible !== false} onChange={(v) => setItem('site.nav', i, { visible: v })} />
                    <RowTools
                      i={i}
                      n={nav.length}
                      what="link"
                      onMove={(a, d) => set('site.nav', (arr) => move(arr, a, d))}
                      onRemove={(a) => set('site.nav', (arr) => arr.filter((_, j) => j !== a))}
                    />
                  </div>
                </li>
              ))}
            </ol>
            <div>
              <Button size="sm" onClick={() => set('site.nav', (arr) => [...arr, { label: '', href: '', visible: true }])}>
                + Add link
              </Button>
            </div>
          </Panel>

          <Panel title="Featured study" help="The large study at the top of the homepage.">
            <Field label="Study">
              <select className="sa-input" value={hero.study_company_id || ''} onChange={(e) => set('home.hero', { study_company_id: e.target.value || null })}>
                <option value="">Automatic (newest featured){autoPick ? ` — now ${autoPick.name}` : ''}</option>
                {published.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.slug})
                  </option>
                ))}
                {hero.study_company_id && !published.some((c) => c.id === hero.study_company_id) && (
                  <option value={hero.study_company_id}>Not published — the homepage uses Automatic</option>
                )}
              </select>
            </Field>
            <div className="sa-grid2">
              <Field label="Eyebrow" help="Small label above the headline.">
                <input className="sa-input" value={hero.eyebrow} onChange={(e) => set('home.hero', { eyebrow: e.target.value })} />
              </Field>
              <Field label="Button label">
                <input className="sa-input" value={hero.cta_label} onChange={(e) => set('home.hero', { cta_label: e.target.value })} />
              </Field>
            </div>
            <Field label="Headline override" help="Leave empty to use the study's own headline.">
              <input className="sa-input" value={hero.headline_override} onChange={(e) => set('home.hero', { headline_override: e.target.value })} />
            </Field>
            <Field label="Intro override" help="Leave empty to use the study's hook.">
              <textarea className="sa-input" rows={3} value={hero.intro_override} onChange={(e) => set('home.hero', { intro_override: e.target.value })} />
            </Field>
            <Field label="Image" help="Leave empty to use the study's hero image (or a data tile when it has none).">
              <MediaField value={hero.image_id} onChange={(id) => set('home.hero', { image_id: id })} />
            </Field>
          </Panel>

          <Panel title="Ticker" help="The moving strip under the header: each published study's first two dials.">
            <div className="sa-grid2">
              <Check label="Show the ticker" checked={sec.ticker.visible} onChange={(v) => setSec('ticker', { visible: v })} />
              <Field label="Title" help="Read by screen readers; shown above the strip.">
                <input className="sa-input" value={sec.ticker.title} onChange={(e) => setSec('ticker', { title: e.target.value })} />
              </Field>
            </div>
            {tape.length ? (
              <ul className="sa-hp-tape" aria-label="Ticker items">
                {tape.map((it) => (
                  <li key={it.slug}>
                    <b>{it.code}</b>
                    {it.dials.map((d) => (
                      <span key={d.code}>
                        <i>{d.code}</i> {d.value_text} <em>{d.label}</em>
                      </span>
                    ))}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="sa-muted">No published study has dials yet, so the ticker is hidden.</p>
            )}
          </Panel>

          <Panel title="Value strip" help={`Up to ${MAX_VALUE_PROPS} short points under the featured study.`}>
            <Check label="Show the value strip" checked={sec.value_props?.visible !== false} onChange={(v) => setSec('value_props', { visible: v })} />
            {err('vp') && <p className="sa-field-error">{err('vp')}</p>}
            <ol className="sa-hp-list">
              {vp.map((p, i) => (
                <li key={i} className="sa-hp-item">
                  <div className="sa-hp-fields">
                    <Field label="Title" error={err(`vp.${i}.title`)}>
                      <input className="sa-input" value={p.title} onChange={(e) => setItem('home.value_props', i, { title: e.target.value })} />
                    </Field>
                    <Field label="Icon">
                      <select className="sa-input" value={p.icon_key} onChange={(e) => setItem('home.value_props', i, { icon_key: e.target.value })}>
                        <option value="">None</option>
                        {ICON_KEYS.map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <Field label="Text">
                    <textarea className="sa-input" rows={2} value={p.text} onChange={(e) => setItem('home.value_props', i, { text: e.target.value })} />
                  </Field>
                  <div className="sa-row" style={{ justifyContent: 'flex-end' }}>
                    <RowTools
                      i={i}
                      n={vp.length}
                      what="item"
                      onMove={(a, d) => set('home.value_props', (arr) => move(arr, a, d))}
                      onRemove={(a) => set('home.value_props', (arr) => arr.filter((_, j) => j !== a))}
                    />
                  </div>
                </li>
              ))}
            </ol>
            <div>
              <Button
                size="sm"
                disabled={vp.length >= MAX_VALUE_PROPS}
                onClick={() => set('home.value_props', (arr) => [...arr, { title: '', text: '', icon_key: '' }])}
              >
                + Add item
              </Button>
              {vp.length >= MAX_VALUE_PROPS && <span className="sa-help"> Maximum reached.</span>}
            </div>
          </Panel>

          <Panel title="Sections">
            <fieldset className="sa-fieldset">
              <legend>Latest studies</legend>
              <Check label="Show" checked={sec.latest_studies.visible} onChange={(v) => setSec('latest_studies', { visible: v })} />
              <div className="sa-grid2">
                <Field label="Title">
                  <input className="sa-input" value={sec.latest_studies.title} onChange={(e) => setSec('latest_studies', { title: e.target.value })} />
                </Field>
                <Field label="“All studies” link label">
                  <input className="sa-input" value={sec.latest_studies.more_label} onChange={(e) => setSec('latest_studies', { more_label: e.target.value })} />
                </Field>
                <Field label="How many studies" help={`${LIMIT_MIN}–${LIMIT_MAX}. Empty shows 6.`} error={err('sections.limit')}>
                  <input
                    className="sa-input"
                    type="number"
                    inputMode="numeric"
                    min={LIMIT_MIN}
                    max={LIMIT_MAX}
                    step={1}
                    value={sec.latest_studies.limit}
                    onChange={(e) => setSec('latest_studies', { limit: e.target.value })}
                  />
                </Field>
              </div>
            </fieldset>
            <fieldset className="sa-fieldset">
              <legend>What&rsquo;s new</legend>
              <Check label="Show" checked={sec.whats_new.visible} onChange={(v) => setSec('whats_new', { visible: v })} />
              <Field label="Title">
                <input className="sa-input" value={sec.whats_new.title} onChange={(e) => setSec('whats_new', { title: e.target.value })} />
              </Field>
            </fieldset>
            <fieldset className="sa-fieldset">
              <legend>Series</legend>
              <Check label="Show" checked={sec.popular_series.visible} onChange={(v) => setSec('popular_series', { visible: v })} />
              <Field label="Title">
                <input className="sa-input" value={sec.popular_series.title} onChange={(e) => setSec('popular_series', { title: e.target.value })} />
              </Field>
            </fieldset>
            <fieldset className="sa-fieldset">
              <legend>Method</legend>
              <Check label="Show" checked={sec.method.visible} onChange={(v) => setSec('method', { visible: v })} />
              <Field label="Title">
                <input className="sa-input" value={sec.method.title} onChange={(e) => setSec('method', { title: e.target.value })} />
              </Field>
              <Field
                label="Text (Markdown)"
                help="**bold**, *italic*, [links](https://…), lists and > quotes, as in the study story. Empty hides the section."
                wide
              >
                <textarea className="sa-input" rows={6} value={sec.method.text} onChange={(e) => setSec('method', { text: e.target.value })} />
              </Field>
            </fieldset>
          </Panel>

          <Panel title="Footer and disclaimer">
            <Field label="Footer text">
              <textarea className="sa-input" rows={2} value={footer.text} onChange={(e) => set('site.footer', { text: e.target.value })} />
            </Field>
            <ol className="sa-hp-list">
              {footer.links.map((l, i) => (
                <li key={i} className="sa-hp-item">
                  <div className="sa-hp-fields">
                    <Field label="Label" error={err(`footer.${i}.label`)}>
                      <input className="sa-input" value={l.label} onChange={(e) => setFooterLink(i, { label: e.target.value })} />
                    </Field>
                    <Field label="Address" error={err(`footer.${i}.href`)}>
                      <input className="sa-input" inputMode="url" value={l.href} onChange={(e) => setFooterLink(i, { href: e.target.value })} />
                    </Field>
                  </div>
                  <div className="sa-row" style={{ justifyContent: 'flex-end' }}>
                    <RowTools
                      i={i}
                      n={footer.links.length}
                      what="footer link"
                      onMove={(a, d) => set('site.footer', (f) => ({ ...f, links: move(f.links, a, d) }))}
                      onRemove={(a) => set('site.footer', (f) => ({ ...f, links: f.links.filter((_, j) => j !== a) }))}
                    />
                  </div>
                </li>
              ))}
            </ol>
            <div>
              <Button size="sm" onClick={() => set('site.footer', (f) => ({ ...f, links: [...f.links, { label: '', href: '' }] }))}>
                + Add footer link
              </Button>
            </div>
            <Field label="Disclaimer" help="Shown above the footer on the homepage and on every study page.">
              <textarea
                className="sa-input"
                rows={4}
                value={form['site.disclaimer'].text}
                onChange={(e) => set('site.disclaimer', { text: e.target.value })}
              />
            </Field>
          </Panel>
        </div>

        <aside className="sa-hp-preview" aria-label="Homepage preview">
          <div className="sa-row sa-row-between">
            <p className="sa-label">Preview (unsaved edits included)</p>
            <div className="sa-subtabs" role="group" aria-label="Preview width">
              {[
                ['mobile', '390px'],
                ['desktop', 'Desktop'],
              ].map(([id, label]) => (
                <button key={id} type="button" aria-pressed={view === id} className={view === id ? 'is-active' : ''} onClick={() => setView(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className={`sa-hp-stage is-${view}`}>
            <PreviewFrame key={view} width={view === 'mobile' ? 390 : 1280}>
              <HomePage
                site={site}
                studies={studies}
                series={preview.series}
                whatsNew={preview.whatsNew}
                labels={labels}
                disclaimer={values['site.disclaimer'].text}
              />
            </PreviewFrame>
          </div>
        </aside>
      </div>

      <SiteTextSection />

      {confirmDiscard && (
        <Modal
          title="Discard draft?"
          onClose={() => setConfirmDiscard(false)}
          footer={
            <>
              <Button onClick={() => setConfirmDiscard(false)}>Keep draft</Button>
              <Button variant="danger" onClick={discard}>
                Discard draft
              </Button>
            </>
          }
        >
          <p>
            This throws away the saved draft of {draftKeys.join(', ')} and any unsaved edits. The live homepage is not changed. This cannot be
            undone.
          </p>
        </Modal>
      )}
    </div>
  )
}
