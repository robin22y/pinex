// Register — create a free account.
//
// Order of options (least effort first): Google, an emailed sign-up link,
// then email + password (one password field with show/hide and a strength
// hint; no "confirm password"). ?next=<path> (a study or the screener)
// survives Google and the emailed link via lib/returnTo, and the page
// greets the visitor with the study they came from (AuthShell).
//
// Consent: the Terms/Privacy tick is required for the email options. It is
// written to the profile by signUpWithEmail (password) or, after a redirect,
// by AuthCallback (applyPendingConsent).
import { useEffect, useRef, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  forgetConsent, rememberConsent, sendMagicLink, signInWithGoogle, signUpWithEmail,
} from '../lib/auth'
import { BRAND } from '../brand.js'
import { rememberReturnTo } from '../lib/returnTo'
import { trackSiteEvent } from '../lib/trackVisit'
import AuthShell from '../components/auth/AuthShell'
import useStudyContext from '../hooks/useStudyContext'
import { EmailField, GoogleButton, MailIcon, PasswordField } from '../components/auth/fields'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function isExistingUserError(error) {
  const msg = String(error?.message || '').toLowerCase()
  return msg.includes('already been registered') || msg.includes('already registered') || msg.includes('already exists')
}

export default function Register() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const nextParam = searchParams.get('next')
  useEffect(() => { rememberReturnTo(nextParam) }, [nextParam])
  useEffect(() => { trackSiteEvent('register_view') }, [])
  const study = useStudyContext(nextParam)
  const nextQs = nextParam ? `?next=${encodeURIComponent(nextParam)}` : ''

  const [method, setMethod] = useState('link') // 'link' | 'password'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState('')
  const [googleLoading, setGoogleLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(null) // null | 'link' | 'confirm'
  const consentRef = useRef(null)

  const busy = googleLoading || submitting

  async function handleGoogle() {
    setError('')
    // Google returns via /auth/callback; carry the tick across if given.
    if (agreed) rememberConsent()
    else forgetConsent()
    setGoogleLoading(true)
    trackSiteEvent('register_submit', 'google')
    const { error: err } = await signInWithGoogle()
    setGoogleLoading(false)
    if (err) setError(err.message)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    const addr = email.trim()
    if (!EMAIL_RE.test(addr)) {
      setError('Enter your email address, like you@example.com.')
      return
    }
    if (method === 'password' && password.length < 8) {
      setError('Use at least 8 characters for your password.')
      return
    }
    if (!agreed) {
      setError('Tick the box to agree to the Terms and Privacy Policy, then try again.')
      consentRef.current?.focus()
      return
    }

    setSubmitting(true)
    if (method === 'link') {
      rememberConsent()
      trackSiteEvent('register_submit', 'link')
      const { error: err } = await sendMagicLink(addr, { createUser: true })
      setSubmitting(false)
      if (err) { forgetConsent(); setError(err.message); return }
      setSent('link')
      return
    }

    trackSiteEvent('register_submit', 'password')
    const { data, error: err } = await signUpWithEmail(addr, password, '', { tosAccepted: true })
    setSubmitting(false)
    if (err) {
      if (isExistingUserError(err)) {
        navigate(`/login?hint=existing${nextParam ? `&next=${encodeURIComponent(nextParam)}` : ''}`, { replace: true })
        return
      }
      setError(err.message)
      return
    }
    if (data?.session) { trackSiteEvent('signup_complete', 'password'); navigate('/start', { replace: true }); return }
    setSent('confirm')
  }

  return (
    <>
      <Helmet>
        <title>{`Create a free account | ${BRAND.name}`}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <AuthShell mode="register" study={study}>
        {sent ? (
          <div className="auth-sent" role="status">
            <MailIcon />
            <h2>Check your inbox</h2>
            <p>
              {sent === 'link'
                ? <>We sent a sign-up link to <strong>{email.trim()}</strong>. Open it and you&rsquo;re in.</>
                : <>We sent a confirmation link to <strong>{email.trim()}</strong>. Open it to finish creating your account.</>}
            </p>
            <p className="auth-hint">
              {study
                ? `You\u2019ll land back on ${study.name}. `
                : ''}
              Nothing there after a minute? Check spam, or{' '}
              <button type="button" className="auth-link-btn" style={{ minHeight: 0, padding: 0 }} onClick={() => setSent(null)}>
                try again
              </button>.
            </p>
          </div>
        ) : (
          <>
            <h2>Create your free account</h2>
            <p className="auth-card-sub">No card. Takes a few seconds.</p>

            <GoogleButton onClick={handleGoogle} loading={googleLoading} disabled={busy} />

            <div className="auth-divider">or with your email</div>

            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              <EmailField id="register-email" value={email} onChange={setEmail} />

              {method === 'password' && (
                <PasswordField id="register-password" value={password} onChange={setPassword} isNew />
              )}

              <label className="auth-check">
                <input
                  ref={consentRef}
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => { setAgreed(e.target.checked); if (e.target.checked) setError('') }}
                  aria-describedby="register-consent-why"
                />
                <span>
                  I agree to the{' '}
                  <Link to="/terms" target="_blank" rel="noopener noreferrer">Terms</Link>
                  {' '}and{' '}
                  <Link to="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</Link>.
                </span>
              </label>

              {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}

              <button
                type="submit"
                className="auth-btn auth-btn-primary"
                aria-disabled={!agreed}
                disabled={busy}
              >
                {submitting
                  ? (method === 'link' ? 'Sending link\u2026' : 'Creating account\u2026')
                  : (method === 'link' ? 'Email me a sign-up link' : 'Create free account')}
              </button>
              {!agreed && !error && (
                <p className="auth-hint" id="register-consent-why" style={{ textAlign: 'center' }}>
                  Tick the box above to continue.
                </p>
              )}

              <button
                type="button"
                className="auth-link-btn"
                onClick={() => { setMethod((m) => (m === 'link' ? 'password' : 'link')); setError('') }}
              >
                {method === 'link' ? 'Use a password instead' : 'Email me a link instead'}
              </button>
            </form>
          </>
        )}

        <p className="auth-switch">
          Already have an account? <Link to={`/login${nextQs}`}>Log in</Link>
        </p>
      </AuthShell>
    </>
  )
}
