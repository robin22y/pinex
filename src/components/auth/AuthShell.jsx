// AuthShell — the frame shared by Log in and Register.
//
// Top bar (wordmark, a way back to the study), the context column (what an
// account is for, and the study the visitor came from) and the form card
// (children). Styles: src/styles/auth.css.
//
// Copy rules: say only what is true today. Studies are free to read without
// an account; an account adds the screener and a watchlist. No reader
// counts, testimonials or claims we can't back. The app's own footer
// (disclaimer, © year) renders below this.
import { useState } from 'react'
import { BRAND } from '../../brand.js'
import { sentence } from '../../lib/studyContext'
import '../../styles/auth.css'

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

export function Wordmark() {
  return (
    <a href="/" className="auth-wordmark" aria-label={`${BRAND.name} home`}>
      <span>{cap(BRAND.wordmark.lead)}</span>
      <span className="x">{BRAND.wordmark.accent}</span>
    </a>
  )
}

function Tick() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

function StudyThumb({ image, name }) {
  const [broken, setBroken] = useState('')
  if (image && broken !== image) {
    return <img src={image} alt="" width="112" height="59" loading="lazy" onError={() => setBroken(image)} />
  }
  return <span className="auth-study-noimg" aria-hidden="true">{name.charAt(0)}</span>
}

const PERKS = [
  ['Every company study stays free', ', with or without an account.'],
  ['Market Tools', ', including the stock screener, for members only.'],
  ['A watchlist', ' of the companies you follow.'],
]

export default function AuthShell({ mode, study, children }) {
  const isRegister = mode === 'register'

  let eyebrow
  let title
  let lede
  if (study) {
    eyebrow = isRegister ? 'Free account' : 'Log in'
    title = isRegister
      ? sentence(`Create your free account, then carry on with ${study.name}`)
      : `Welcome back. ${study.name} is where you left it.`
    lede = isRegister
      ? 'It takes a few seconds. You\u2019ll come straight back to the study when you\u2019re done.'
      : 'Log in and we\u2019ll take you straight back to the study.'
  } else {
    eyebrow = isRegister ? 'Free account' : 'Log in'
    title = isRegister
      ? 'Company studies from the filings, not the headlines.'
      : 'Welcome back.'
    lede = isRegister
      ? `For investors who read the filings themselves. ${BRAND.name} turns annual reports and quarterly filings into clear, sourced studies, with no tips and no recommendations.`
      : 'Log in to use Market Tools and your watchlist.'
  }

  return (
    <div className="auth-page">
      <header className="auth-top">
        <Wordmark />
        {study ? (
          <a className="auth-back" href={study.path}>{`\u2190 Back to ${study.name}`}</a>
        ) : (
          <a className="auth-back" href="/company">{'\u2190 Browse studies'}</a>
        )}
      </header>

      <main className="auth-body">
        <section className="auth-context" aria-label="About your account">
          <p className="auth-eyebrow">{eyebrow}</p>
          <h1 className="auth-title">{title}</h1>
          <p className="auth-lede">{lede}</p>

          {study && (
            <a className="auth-study" href={study.path}>
              <StudyThumb image={study.image} name={study.name} />
              <span>
                <span className="auth-study-name">{study.name}</span>
                {study.description && <span className="auth-study-desc">{study.description}</span>}
              </span>
            </a>
          )}

          <ul className="auth-perks">
            {PERKS.map(([strong, rest]) => (
              <li key={strong}><Tick /><span><strong>{strong}</strong>{rest}</span></li>
            ))}
          </ul>
          <p className="auth-reassure">
            Free account. No card. No tips or recommendations. Delete your account anytime.
          </p>
        </section>

        <section className="auth-card" aria-label={isRegister ? 'Create account' : 'Log in'}>
          {children}
        </section>
      </main>

    </div>
  )
}
