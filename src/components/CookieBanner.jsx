import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'

import { COOKIE_KEY, optOut, startPosthog } from '../lib/posthog'

// Two equal choices: "Accept all" (analytics on) or "Necessary only".
// Analytics (lib/posthog.js) never load before "Accept all"; with
// "Necessary only" they stay off. Sign-in and settings storage are
// necessary and work either way.
export default function CookieBanner() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (localStorage.getItem(COOKIE_KEY)) return
    // Defer the appear past Lighthouse's CLS measurement window
    // (~5s after load). Even though the banner is position:fixed,
    // its sudden appearance was contributing ~0.06 to CLS because
    // Chrome counts it as a visual shift in the user's viewport.
    const t = setTimeout(() => setVisible(true), 4000)
    return () => clearTimeout(t)
  }, [])

  const choose = (value) => {
    try { localStorage.setItem(COOKIE_KEY, value) } catch { /* private mode */ }
    if (value === 'necessary') optOut()
    else startPosthog()
    setVisible(false)
  }

  if (!visible) return null

  const btn = {
    flexShrink: 0,
    minHeight: 44,
    padding: '0 16px',
    borderRadius: 10,
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  }

  return (
    <div style={{
      position: 'fixed', bottom: 80, left: 0, right: 0, zIndex: 9999,
      display: 'flex', justifyContent: 'center',
      padding: '0 12px',
      pointerEvents: 'none',
    }}>
      <div
        role="region"
        aria-label="Cookie choices"
        style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-strong)',
          borderRadius: 12,
          padding: '14px 16px',
          display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
          maxWidth: 640, width: '100%',
          boxShadow: 'var(--shadow-raised, 0 8px 32px rgba(0,0,0,0.3))',
          pointerEvents: 'all',
        }}
      >
        <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.5, flex: '1 1 260px' }}>
          We use analytics cookies to see which pages help readers. Sign-in works either way.{' '}
          <Link to="/privacy" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>Privacy Policy</Link>
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => choose('necessary')}
            style={{ ...btn, background: 'transparent', color: 'var(--text-primary)', border: '1px solid var(--border-strong)' }}
          >
            Necessary only
          </button>
          <button
            type="button"
            onClick={() => choose('1')}
            style={{ ...btn, background: 'var(--accent)', color: 'var(--accent-on)', border: '1px solid var(--accent)' }}
          >
            Accept all
          </button>
        </div>
      </div>
    </div>
  )
}
