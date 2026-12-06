/**
 * /admin/studies/glossary — the translation glossary (study_glossary) and
 * the banned local words (site_content 'i18n.<lang>.banned_words'), per
 * language. The AI draft prompt lists the glossary; the Translations tab
 * checks against both.
 *
 *   keep_english  the term stays in English, in Latin script, inside the
 *                 local sentence (the default for financial terms)
 *   term_local    the translation to use when not kept in English
 *
 * Banned words are matched as substrings (Indic scripts have no \b word
 * boundary), so list whole verb forms. വിൽപ്പന ("sales") must never be
 * banned: every study uses it, and a stem such as വിൽ would catch it.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import { deleteGlossaryTerm, listGlossary, loadBannedWords, loadI18nLanguages, saveBannedWords, saveGlossaryTerm } from './api.js'
import { useLeaveGuard } from './dirty.js'
import { Button, ErrorBox, Notice, Spinner } from './ui.jsx'

const SALES = 'വിൽപ്പന'
const FONT_HREF = 'https://fonts.googleapis.com/css2?family=Noto+Sans+Malayalam:wght@400;600&family=Noto+Sans+Devanagari:wght@400;600&family=Noto+Sans+Tamil:wght@400;600&display=swap'
const blank = (lang) => ({ id: null, lang, term_en: '', keep_english: true, term_local: '', note: '' })
const same = (a, b) =>
  a.term_en === b.term_en && Boolean(a.keep_english) === Boolean(b.keep_english) && (a.term_local || '') === (b.term_local || '') && (a.note || '') === (b.note || '')

/** Why a banned word would be wrong, or null. */
function bannedProblem(w, lang) {
  if (!w) return 'Type a word first.'
  if (lang === 'ml' && (w.includes(SALES) || SALES.includes(w))) return `“${w}” would also match ${SALES} (sales), a neutral word every study uses. Ban whole verb forms instead, such as വിൽക്കുക.`
  if (w.length < 3) return 'Too short: banned words are matched inside other words.'
  return null
}

function TermRow({ term, onSaved, onDeleted, onDirty, setError }) {
  const [d, setD] = useState(term)
  const [busy, setBusy] = useState(false)
  const dirty = !term.id ? Boolean(d.term_en.trim()) : !same(d, term)
  useEffect(() => onDirty(term.id || 'new', dirty), [dirty, term.id, onDirty])
  const set = (k, v) => setD((x) => ({ ...x, [k]: v }))

  async function save() {
    if (!d.term_en.trim()) return setError('The English term is required.')
    if (!d.keep_english && !String(d.term_local || '').trim()) return setError(`“${d.term_en}”: give the local term, or tick “Keep in English”.`)
    setBusy(true)
    const r = await saveGlossaryTerm(d)
    setBusy(false)
    if (r.error) return setError(r.error)
    setError(null)
    onSaved(r.data)
    if (!term.id) setD(blank(term.lang))
  }
  async function remove() {
    if (!window.confirm(`Delete “${term.term_en}” from the glossary?`)) return
    setBusy(true)
    const r = await deleteGlossaryTerm(term.id)
    setBusy(false)
    if (r.error) return setError(r.error)
    onDeleted(term.id)
  }

  return (
    <tr className={term.id ? '' : 'sa-gloss-new'}>
      <td>
        <input className="sa-input" value={d.term_en} onChange={(e) => set('term_en', e.target.value)} placeholder={term.id ? '' : 'New English term'} aria-label="English term" />
      </td>
      <td>
        <input type="checkbox" className="sa-check" checked={Boolean(d.keep_english)} onChange={(e) => set('keep_english', e.target.checked)} aria-label="Keep in English" />
      </td>
      <td>
        <input
          className="sa-input sa-gloss-local"
          lang={term.lang}
          value={d.keep_english ? '' : d.term_local || ''}
          disabled={d.keep_english}
          placeholder={d.keep_english ? 'kept in English' : 'Local term'}
          onChange={(e) => set('term_local', e.target.value)}
          aria-label="Local term"
        />
      </td>
      <td>
        <input className="sa-input" value={d.note || ''} onChange={(e) => set('note', e.target.value)} aria-label="Note" />
      </td>
      <td className="sa-row">
        <Button size="sm" variant={dirty ? 'primary' : 'default'} onClick={save} disabled={busy || !dirty}>
          {term.id ? 'Save' : 'Add'}
        </Button>
        {term.id && (
          <Button size="sm" variant="danger" onClick={remove} disabled={busy}>
            Delete
          </Button>
        )}
      </td>
    </tr>
  )
}

export default function GlossaryPage() {
  const [langs, setLangs] = useState(null)
  const [lang, setLang] = useState(null)
  const [terms, setTerms] = useState(null)
  const [banned, setBanned] = useState([])
  const [savedBanned, setSavedBanned] = useState([])
  const [newWord, setNewWord] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [busy, setBusy] = useState(false)
  const [dirtyRows, setDirtyRows] = useState({})
  const onDirty = useMemo(() => (k, v) => setDirtyRows((p) => (Boolean(p[k]) === v ? p : { ...p, [k]: v })), [])

  useEffect(() => {
    loadI18nLanguages().then((r) => {
      // The glossary is edited for every configured language, enabled or not.
      const list = r.all?.length ? r.all : r.data
      setLangs(list)
      setLang(list[0]?.code || 'ml')
      if (r.error) setError(r.error)
    })
  }, [])

  useEffect(() => {
    if (!lang) return
    let live = true
    Promise.all([listGlossary(lang), loadBannedWords(lang)]).then(([g, b]) => {
      if (!live) return
      setTerms(g.data || [])
      setBanned(b.data)
      setSavedBanned(b.data)
      setDirtyRows({})
      const err = [g.error, b.error].filter(Boolean).join('\n')
      setError(err || null)
    })
    return () => {
      live = false
    }
  }, [lang])

  const bannedDirty = JSON.stringify(banned) !== JSON.stringify(savedBanned)
  const anyDirty = bannedDirty || Object.values(dirtyRows).some(Boolean)
  useLeaveGuard(anyDirty, false)

  const wordProblem = newWord.trim() ? bannedProblem(newWord.trim(), lang) : null
  function addWord() {
    const w = newWord.trim()
    const p = bannedProblem(w, lang)
    if (p) return setError(p)
    if (!banned.includes(w)) setBanned((b) => [...b, w])
    setNewWord('')
  }
  async function saveWords() {
    const bad = banned.map((w) => bannedProblem(w, lang)).find(Boolean)
    if (bad) return setError(bad)
    setBusy(true)
    const r = await saveBannedWords(lang, banned)
    setBusy(false)
    if (r.error) return setError(r.error)
    setBanned(r.data.value)
    setSavedBanned(r.data.value)
    setError(null)
    setNotice('Banned words saved. The Translations tab checks against them from now on.')
  }

  const shown = (terms || []).filter((t) => !q.trim() || `${t.term_en} ${t.term_local || ''} ${t.note || ''}`.toLowerCase().includes(q.trim().toLowerCase()))
  const info = langs?.find((l) => l.code === lang)

  return (
    <div className="sa-page">
      <Helmet>
        <title>Translation glossary — Studies admin</title>
        <meta name="robots" content="noindex, nofollow" />
        <link rel="stylesheet" href={FONT_HREF} />
      </Helmet>
      <div className="sa-row sa-row-between">
        <div>
          <Link to="/admin/studies" className="sa-back">
            ← Studies
          </Link>
          <h1 className="sa-h1">Translation glossary</h1>
        </div>
        {langs && langs.length > 0 && (
          <label className="sa-inline-label">
            <span className="sa-label">Language </span>
            <select
              className="sa-input sa-select"
              value={lang || ''}
              onChange={(e) => {
                if (anyDirty && !window.confirm('You have unsaved changes. Switch language and drop them?')) return
                setTerms(null)
                setLang(e.target.value)
              }}
            >
              {langs.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name_en || l.code} — {l.name}
                  {l.enabled ? '' : ' (not enabled)'}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <ErrorBox error={error} onDismiss={() => setError(null)} />
      <Notice kind="ok" onDismiss={() => setNotice(null)}>
        {notice}
      </Notice>

      {!terms ? (
        <Spinner />
      ) : (
        <>
          <section className="sa-panel">
            <h2 className="sa-h2">Banned {info?.name_en || lang} words</h2>
            <p className="sa-muted">
              A translation that contains one of these cannot be marked reviewed or published. Matched anywhere inside the text, so list whole words (buy / sell / invest verbs, target price).
            </p>
            {lang === 'ml' && (
              <Notice kind="warn">
                Do not add <b lang="ml">{SALES}</b> (sales) or any part of it: it is a neutral word every study uses.
              </Notice>
            )}
            <div className="sa-chips">
              {banned.map((w) => (
                <span key={w} className="sa-chip" lang={lang}>
                  {w}
                  <button type="button" className="sa-x" onClick={() => setBanned((b) => b.filter((x) => x !== w))} aria-label={`Remove ${w}`}>
                    ×
                  </button>
                </span>
              ))}
              {!banned.length && <span className="sa-muted">None.</span>}
            </div>
            <div className="sa-row">
              <input
                className="sa-input sa-gloss-local"
                lang={lang}
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addWord())}
                placeholder="Add a word"
                aria-label="New banned word"
              />
              <Button onClick={addWord} disabled={!newWord.trim() || Boolean(wordProblem)}>
                Add
              </Button>
              <Button variant="primary" onClick={saveWords} disabled={busy || !bannedDirty}>
                Save banned words
              </Button>
            </div>
            {wordProblem && <p className="sa-i18n-errors">{wordProblem}</p>}
          </section>

          <section className="sa-panel">
            <div className="sa-row sa-row-between">
              <h2 className="sa-h2">
                Terms <span className="sa-muted">({terms.length})</span>
              </h2>
              <input className="sa-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter" aria-label="Filter terms" />
            </div>
            <p className="sa-muted">The AI draft is told to keep “Keep in English” terms in English (Latin script) and to use the given local term otherwise. The checker warns when a kept term goes missing.</p>
            <table className="sa-gloss-table">
              <thead>
                <tr>
                  <th>English term</th>
                  <th>Keep in English</th>
                  <th>{info?.name_en || lang} term</th>
                  <th>Note</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                <TermRow key={`new-${lang}`} term={blank(lang)} onDirty={onDirty} setError={setError} onSaved={(row) => setTerms((t) => [...t, row].sort((a, b) => a.term_en.localeCompare(b.term_en)))} />
                {shown.map((t) => (
                  <TermRow
                    key={t.id}
                    term={t}
                    onDirty={onDirty}
                    setError={setError}
                    onSaved={(row) => setTerms((list) => list.map((x) => (x.id === row.id ? row : x)))}
                    onDeleted={(id) => {
                      setTerms((list) => list.filter((x) => x.id !== id))
                      onDirty(id, false)
                    }}
                  />
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  )
}
