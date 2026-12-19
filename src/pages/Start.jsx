// /start — the 3-step start for a new account (redesign brief: onboarding
// with a visible goal): 1 pick markets, 2 follow a few companies, 3 choose
// the weekly email. Every step can be skipped. Finishing (or skipping)
// sends the reader back to the study they came from (returnTo.js), or to
// My studies. AuthCallback and Register send new accounts here
// (src/lib/welcome.js decides who is new).
import { useEffect, useMemo, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { useNavigate } from 'react-router-dom'
import { BRAND } from '../brand.js'
import { useAuth } from '../context'
import { readMyStudies, setMyStudy, syncMyStudies } from '../lib/myStudies'
import { goReturnTo } from '../lib/returnTo'
import { MARKETS_KEY, marketOf, markWelcomed } from '../lib/welcome'
import { trackSiteEvent } from '../lib/trackVisit'
import '../styles/auth.css'

const MARKETS = [
  { id: 'in', label: 'India', note: 'NSE and BSE' },
  { id: 'us', label: 'United States', note: 'NYSE and Nasdaq' },
  { id: 'uk', label: 'United Kingdom', note: 'London Stock Exchange' },
]
const GOAL_MAX = 3
const slugOf = (u) => decodeURIComponent(String(u || '').split('/').filter(Boolean).pop() || '')

function readMarkets() {
  try {
    const v = JSON.parse(localStorage.getItem(MARKETS_KEY) || '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

function Progress({ step }) {
  return (
    <div className="st0-prog" aria-label={`Step ${step} of 3`}>
      <p>Step {step} of 3</p>
      <div className="st0-bar" aria-hidden="true">
        <span style={{ width: `${(step / 3) * 100}%` }} />
      </div>
    </div>
  )
}

export default function Start() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [step, setStep] = useState(1)
  const [markets, setMarkets] = useState(readMarkets)
  const [index, setIndex] = useState(null)
  const [mine, setMine] = useState(() => readMyStudies())
  const [email, setEmail] = useState(null) // 'weekly' | 'none'
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)

  useEffect(() => {
    let live = true
    fetch('/studies-index.json')
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => [])
      .then((rows) => live && setIndex(Array.isArray(rows) ? rows : []))
    return () => {
      live = false
    }
  }, [])

  // Only offer markets the library has studies in (all three while loading).
  const offered = useMemo(() => {
    if (!index) return MARKETS
    const have = new Set(index.map((x) => marketOf(x.x)))
    const list = MARKETS.filter((m) => have.has(m.id))
    return list.length ? list : MARKETS
  }, [index])

  const companies = useMemo(() => {
    const rows = index || []
    const pick = markets.length ? rows.filter((x) => markets.includes(marketOf(x.x))) : rows
    return (pick.length ? pick : rows).slice(0, 24)
  }, [index, markets])
  const followed = Object.values(mine.items).filter((x) => x.f).length
  // Never ask for more than the list offers.
  const GOAL = Math.max(1, Math.min(GOAL_MAX, companies.length || GOAL_MAX))

  const finish = (how = 'skip') => {
    trackSiteEvent('welcome_step', how)
    markWelcomed()
    goReturnTo(navigate, '/my-studies')
  }

  const toggleMarket = (id) => {
    setMarkets((m) => {
      const next = m.includes(id) ? m.filter((x) => x !== id) : [...m, id]
      try {
        localStorage.setItem(MARKETS_KEY, JSON.stringify(next))
      } catch {
        /* storage blocked */
      }
      return next
    })
  }

  const toggleFollow = (row) => {
    const slug = slugOf(row.u)
    const on = !mine.items[slug]?.f
    setMine(setMyStudy(slug, row.n, 'f', on))
  }

  const toStep3 = async () => {
    setStep(3)
    trackSiteEvent('welcome_step', 'step3')
    // Keep the follows in the account (no-op until my_studies_v1.sql is run).
    if (user) syncMyStudies()
    if (user && markets.length) {
      import('../lib/supabase').then(({ supabase }) => supabase.auth.updateUser({ data: { markets } })).catch(() => {})
    }
  }

  const done = async () => {
    setErr(null)
    if (email === 'weekly' && user?.email) {
      setBusy(true)
      const r = await fetch('/.netlify/functions/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user.email, src: '/start' }),
      }).catch(() => null)
      setBusy(false)
      if (!r || !r.ok) {
        setErr("Couldn't sign you up for the email just now. You can do it later from any study page.")
        return
      }
    }
    finish('done')
  }

  return (
    <>
      <Helmet>
        <title>{`Get started | ${BRAND.name}`}</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <div className="auth-page" style={{ minHeight: 0 }}>
        <div className="st0">
          <Progress step={step} />

          {step === 1 && (
            <section aria-labelledby="st0-h">
              <h1 className="auth-title" id="st0-h">
                Which markets do you follow?
              </h1>
              <p className="auth-lede">Pick any. We use this to show you the right companies first. You can change it later.</p>
              <div className="st0-opts">
                {offered.map((m) => (
                  <button type="button" key={m.id} className="st0-opt" aria-pressed={markets.includes(m.id)} onClick={() => toggleMarket(m.id)}>
                    <b>{m.label}</b>
                    <span>{m.note}</span>
                  </button>
                ))}
              </div>
              <div className="st0-nav">
                <button type="button" className="st0-skip" onClick={() => finish('skip')}>
                  Skip for now
                </button>
                <button type="button" className="auth-btn auth-btn-primary" onClick={() => { trackSiteEvent('welcome_step', 'step2'); setStep(2) }}>
                  Next
                </button>
              </div>
            </section>
          )}

          {step === 2 && (
            <section aria-labelledby="st0-h">
              <h1 className="auth-title" id="st0-h">
                {GOAL === 1 ? 'Follow a company' : `Follow ${GOAL} companies`}
              </h1>
              <p className="auth-lede">
                Following keeps them in My studies, and we email you when they have new results.{' '}
                <span className="st0-count" aria-live="polite">
                  {Math.min(followed, GOAL)} of {GOAL} followed
                </span>
              </p>
              {!index ? (
                <p className="auth-lede">Loading the studies…</p>
              ) : (
                <ul className="st0-cos">
                  {companies.map((row) => {
                    const on = Boolean(mine.items[slugOf(row.u)]?.f)
                    return (
                      <li key={row.u}>
                        <button type="button" className="st0-co" aria-pressed={on} onClick={() => toggleFollow(row)}>
                          <span className="st0-co-t">
                            <b>{row.n}</b>
                            {row.s && <span>{row.s}</span>}
                          </span>
                          <span className="st0-co-a">{on ? 'Following' : 'Follow'}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
              <div className="st0-nav">
                <button type="button" className="st0-skip" onClick={() => setStep(1)}>
                  Back
                </button>
                <button type="button" className="auth-btn auth-btn-primary" onClick={toStep3}>
                  {followed ? 'Next' : 'Skip this step'}
                </button>
              </div>
            </section>
          )}

          {step === 3 && (
            <section aria-labelledby="st0-h">
              <h1 className="auth-title" id="st0-h">
                Want the weekly email?
              </h1>
              <p className="auth-lede">New and updated studies once a week, in plain English. No tips. Every email has a one-click unsubscribe.</p>
              <div className="st0-opts" role="radiogroup" aria-label="Email">
                <button type="button" role="radio" className="st0-opt" aria-checked={email === 'weekly'} aria-pressed={email === 'weekly'} onClick={() => setEmail('weekly')}>
                  <b>Weekly email</b>
                  <span>{user?.email ? `To ${user.email}` : 'To your account email'}</span>
                </button>
                <button type="button" role="radio" className="st0-opt" aria-checked={email === 'none'} aria-pressed={email === 'none'} onClick={() => setEmail('none')}>
                  <b>No email for now</b>
                  <span>You can sign up later from any study</span>
                </button>
              </div>
              {err && (
                <p className="st0-err" role="alert">
                  {err}
                </p>
              )}
              <div className="st0-nav">
                <button type="button" className="st0-skip" onClick={() => setStep(2)}>
                  Back
                </button>
                <button type="button" className="auth-btn auth-btn-primary" onClick={done} disabled={busy}>
                  {busy ? 'Saving…' : 'Finish'}
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
      <style>{`
        .st0 { width: 100%; max-width: 640px; margin: 0 auto; padding: 40px 20px 64px; box-sizing: border-box; }
        .st0-prog p { margin: 0 0 6px; font-size: 13px; font-weight: 600; color: var(--text-muted); }
        .st0-bar { height: 6px; border-radius: 999px; background: var(--border); overflow: hidden; margin-bottom: 28px; }
        .st0-bar span { display: block; height: 100%; background: var(--accent); transition: width .3s; }
        .st0-opts { display: grid; gap: 10px; margin: 24px 0; }
        .st0-opt { display: grid; gap: 2px; text-align: left; padding: 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-surface); color: var(--text-primary); font: inherit; cursor: pointer; }
        .st0-opt span { font-size: 14px; color: var(--text-muted); }
        .st0-opt[aria-pressed="true"] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
        .st0-count { font-weight: 600; color: var(--accent); white-space: nowrap; }
        .st0-cos { list-style: none; margin: 24px 0; padding: 0; display: grid; gap: 8px; }
        .st0-co { width: 100%; display: flex; align-items: center; gap: 12px; text-align: left; padding: 12px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-surface); color: var(--text-primary); font: inherit; cursor: pointer; }
        .st0-co-t { flex: 1; min-width: 0; display: grid; }
        .st0-co-t span { font-size: 13px; color: var(--text-muted); }
        .st0-co-a { flex: none; padding: 6px 12px; border: 1px solid var(--border); border-radius: 999px; font-size: 14px; font-weight: 600; }
        .st0-co[aria-pressed="true"] { border-color: var(--accent); }
        .st0-co[aria-pressed="true"] .st0-co-a { background: var(--accent); border-color: var(--accent); color: #fff; }
        .st0-nav { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
        .st0-nav .auth-btn { width: auto; padding: 0 24px; }
        .st0-skip { min-height: 44px; padding: 0 8px; border: 0; background: none; color: var(--text-secondary); font: inherit; text-decoration: underline; cursor: pointer; }
        .st0-err { color: var(--danger, #b42318); }
      `}</style>
    </>
  )
}
