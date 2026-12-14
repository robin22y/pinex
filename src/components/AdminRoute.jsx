import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context'
import { LoadingSpinner } from './LoadingSpinner'
import { isAdmin } from '../lib/isAdmin'

const SESSION_KEY = 'admin_local_auth'
const DEV_PASSWORD = import.meta.env.VITE_ADMIN_LOCAL_PASSWORD

function LocalAdminGate({ children }) {
  const stored = sessionStorage.getItem(SESSION_KEY)
  const [unlocked, setUnlocked] = useState(stored === DEV_PASSWORD)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')

  if (unlocked) return children

  function submit(e) {
    e.preventDefault()
    if (input === DEV_PASSWORD) {
      sessionStorage.setItem(SESSION_KEY, DEV_PASSWORD)
      setUnlocked(true)
    } else {
      setError('Wrong password.')
      setInput('')
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
      <form onSubmit={submit} style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-strong)', borderRadius: 12, padding: '2rem', width: 320, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <p style={{ color: 'var(--text-secondary)', fontSize: 13, margin: 0 }}>Local dev — admin access</p>
        <h2 style={{ color: 'var(--text-primary)', fontSize: 18, fontWeight: 700, margin: 0 }}>Enter admin password</h2>
        <input
          autoFocus
          type="password"
          value={input}
          onChange={e => { setInput(e.target.value); setError('') }}
          placeholder="Password"
          style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-strong)', borderRadius: 8, color: 'var(--text-primary)', fontSize: 14, padding: '8px 12px', outline: 'none' }}
        />
        {error && <p style={{ color: 'var(--negative)', fontSize: 13, margin: 0 }}>{error}</p>}
        <button type="submit" style={{ background: 'var(--info)', border: 'none', borderRadius: 8, color: '#fff', cursor: 'pointer', fontSize: 14, fontWeight: 600, padding: '9px 0' }}>
          Unlock
        </button>
      </form>
    </div>
  )
}

function NotAdmin({ email }) {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)', padding: 24 }}>
      <div style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-strong)', borderRadius: 12, padding: '2rem', maxWidth: 380, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ color: 'var(--text-primary)', fontSize: 18, fontWeight: 700, margin: 0 }}>Admin only</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: 14, margin: 0 }}>
          You're signed in as <strong>{email || 'an account with no email'}</strong>, which isn't an admin account.
          Sign out and sign in with the admin account to open this page.
        </p>
        <Link to="/" style={{ color: 'var(--info)', fontSize: 14 }}>Back to the site</Link>
      </div>
    </div>
  )
}

export function AdminRoute({ children }) {
  const { loading, user } = useAuth()
  const location = useLocation()

  if (loading) return <LoadingSpinner />

  if (isAdmin(user)) return children

  // Dev-only fallback: password gate (never reached in production without the env var)
  if (import.meta.env.DEV && DEV_PASSWORD) {
    return <LocalAdminGate>{children}</LocalAdminGate>
  }

  // Signed out: send to the login page and come back here afterwards.
  // Sessions are per domain, so a login on one domain doesn't carry
  // over to another; this used to bounce silently to the homepage.
  if (!user) {
    const next = location.pathname + location.search
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
  }

  // Signed in with a non-admin account: say so instead of bouncing.
  return <NotAdmin email={user.email} />
}
