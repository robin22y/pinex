// Login — Google, email + password, or an emailed sign-in link.
//
// ?next=<path> returns the visitor to the study or screener they came from
// (lib/returnTo). Hints:
//   ?hint=existing  Register / Landing / StockDetail found an existing
//                   account for this visitor: greet them, don't confuse them
//   ?error=auth_failed  AuthCallback got no session (expired or used link)
import { useEffect, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { sendMagicLink, signInWithEmail, signInWithGoogle } from '../lib/auth'
import { BRAND } from '../brand.js'
import { goReturnTo, rememberReturnTo } from '../lib/returnTo'
import AuthShell from '../components/auth/AuthShell'
import { sentence } from '../lib/studyContext'
import useStudyContext from '../hooks/useStudyContext'
import { EmailField, GoogleButton, MailIcon, PasswordField } from '../components/auth/fields'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function Login() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const isExisting = searchParams.get('hint') === 'existing'
  const authFailed = searchParams.get('error') === 'auth_failed'
  const nextParam = searchParams.get('next')
  useEffect(() => { rememberReturnTo(nextParam) }, [nextParam])
  const study = useStudyContext(nextParam)
  const nextQs = nextParam ? `?next=${encodeURIComponent(nextParam)}` : ''

  const [method, setMethod] = useState('password') // 'password' | 'link'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [noAccount, setNoAccount] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  const busy = googleLoading || submitting

  async function handleGoogle() {
    setError('')
    setGoogleLoading(true)
    const { error: err } = await signInWithGoogle()
    setGoogleLoading(false)
    if (err) setError(err.message)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setNoAccount(false)
    const addr = email.trim()
    if (!EMAIL_RE.test(addr)) {
      setError('Enter your email address, like you@example.com.')
      return
    }
    if (method === 'password' && !password) {
      setError('Enter your password, or use \u201cEmail me a sign-in link\u201d below.')
      return
    }
    setSubmitting(true)
    if (method === 'link') {
      const { error: err } = await sendMagicLink(addr, { createUser: false })
      setSubmitting(false)
      if (err) {
        // Supabase answers "Signups not allowed for otp" when no account
        // has this address (shouldCreateUser: false).
        if (/signups? not allowed|user not found/i.test(err.message || '')) setNoAccount(true)
        else setError(err.message)
        return
      }
      setSent(true)
      return
    }
    const { error: err } = await signInWithEmail(addr, password)
    setSubmitting(false)
    if (err) {
      setError(/invalid login credentials/i.test(err.message || '')
        ? 'That email and password don\u2019t match. Check them, reset your password, or use an emailed sign-in link.'
        : err.message)
      return
    }
    goReturnTo(navigate, '/dashboard')
  }

  return (
    <>
      <Helmet>
        <title>{`Log in | ${BRAND.name}`}</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>
      <AuthShell mode="login" study={study}>
        {sent ? (
          <div className="auth-sent" role="status">
            <MailIcon />
            <h2>Check your inbox</h2>
            <p>We sent a sign-in link to <strong>{email.trim()}</strong>. Open it and you&rsquo;re in.</p>
            <p className="auth-hint">
              Nothing there after a minute? Check spam, or{' '}
              <button type="button" className="auth-link-btn" style={{ minHeight: 0, padding: 0 }} onClick={() => setSent(false)}>
                try again
              </button>.
            </p>
          </div>
        ) : (
          <>
            <h2>Log in</h2>
            <p className="auth-card-sub">
              {study ? sentence(`We\u2019ll take you back to ${study.name}`) : `Welcome back to ${BRAND.name}.`}
            </p>

            {isExisting && (
              <div className="auth-alert auth-alert-ok" role="status" style={{ marginBottom: 16 }}>
                You already have an account with this email. Log in below, with Google if that&rsquo;s how you signed up.
              </div>
            )}
            {authFailed && (
              <div className="auth-alert auth-alert-error" role="alert" style={{ marginBottom: 16 }}>
                That sign-in link didn&rsquo;t work. It may have expired or been used already. Try again below.
              </div>
            )}

            <GoogleButton onClick={handleGoogle} loading={googleLoading} disabled={busy} />

            <div className="auth-divider">or with your email</div>

            <form className="auth-form" onSubmit={handleSubmit} noValidate>
              <EmailField id="login-email" value={email} onChange={setEmail} />

              {method === 'password' && (
                <PasswordField
                  id="login-password"
                  value={password}
                  onChange={setPassword}
                  labelExtra={<Link to="/forgot-password">Forgot password?</Link>}
                />
              )}

              {error && <div className="auth-alert auth-alert-error" role="alert">{error}</div>}
              {noAccount && (
                <div className="auth-alert auth-alert-error" role="alert">
                  There&rsquo;s no account with that email yet. <Link to={`/register${nextQs}`}>Create a free account</Link>.
                </div>
              )}

              <button type="submit" className="auth-btn auth-btn-primary" disabled={busy}>
                {submitting
                  ? (method === 'link' ? 'Sending link\u2026' : 'Logging in\u2026')
                  : (method === 'link' ? 'Email me a sign-in link' : 'Log in')}
              </button>

              <button
                type="button"
                className="auth-link-btn"
                onClick={() => { setMethod((m) => (m === 'link' ? 'password' : 'link')); setError(''); setNoAccount(false) }}
              >
                {method === 'link' ? 'Use my password instead' : 'Email me a sign-in link instead'}
              </button>
            </form>
          </>
        )}

        <p className="auth-switch">
          New to {BRAND.name}? <Link to={`/register${nextQs}`}>Create a free account</Link>
        </p>
      </AuthShell>
    </>
  )
}
