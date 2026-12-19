// fields.jsx — form pieces shared by Log in and Register (auth.css).
import { useState } from 'react'

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  )
}

export function GoogleButton({ onClick, loading, disabled }) {
  return (
    <button type="button" className="auth-btn auth-btn-google" onClick={onClick} disabled={disabled}>
      <GoogleLogo />
      {loading ? 'Opening Google\u2026' : 'Continue with Google'}
    </button>
  )
}

export function EmailField({ id, value, onChange }) {
  return (
    <div className="auth-field">
      <label className="auth-label" htmlFor={id}>Email</label>
      <input
        id={id}
        className="auth-input"
        type="email"
        name="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="you@example.com"
      />
    </div>
  )
}

/** 0 (empty) … 4. Length does most of the work; variety adds a step. */
function passwordStrength(pw) {
  if (!pw) return 0
  if (pw.length < 8) return 1
  let kinds = 0
  if (/[a-z]/.test(pw)) kinds++
  if (/[A-Z]/.test(pw)) kinds++
  if (/\d/.test(pw)) kinds++
  if (/[^A-Za-z0-9]/.test(pw)) kinds++
  if (pw.length >= 14 || (pw.length >= 10 && kinds >= 3)) return 4
  if (pw.length >= 10 || kinds >= 3) return 3
  return 2
}
const STRENGTH_TEXT = ['', 'Too short: use at least 8 characters.', 'OK. Longer is stronger.', 'Good.', 'Strong.']

export function PasswordField({ id, value, onChange, isNew, label = 'Password', labelExtra = null }) {
  const [show, setShow] = useState(false)
  const level = isNew ? passwordStrength(value) : 0
  const hintId = `${id}-hint`
  return (
    <div className="auth-field">
      <div className="auth-label">
        <label htmlFor={id}>{label}</label>
        {labelExtra}
      </div>
      <div className="auth-input-wrap">
        <input
          id={id}
          className="auth-input"
          type={show ? 'text' : 'password'}
          name="password"
          autoComplete={isNew ? 'new-password' : 'current-password'}
          minLength={isNew ? 8 : undefined}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={isNew ? hintId : undefined}
        />
        <button
          type="button"
          className="auth-eye"
          onClick={() => setShow((v) => !v)}
          aria-pressed={show}
          aria-label={show ? 'Hide password' : 'Show password'}
        >
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
      {isNew && (
        <>
          <div className="auth-strength" data-level={level} aria-hidden="true">
            <span /><span /><span /><span />
          </div>
          <p className="auth-hint" id={hintId} aria-live="polite">
            {value ? STRENGTH_TEXT[level] : 'At least 8 characters.'}
          </p>
        </>
      )}
    </div>
  )
}

export function MailIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  )
}
