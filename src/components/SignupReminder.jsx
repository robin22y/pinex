// ── SignupReminder ──────────────────────────────────────────────────────────
// A small "create a free account" card for signed-out visitors, every 2
// minutes. The static pages (company studies, screener) carry the same
// reminder as scripts/static/signup-reminder.js; both use the same
// localStorage key, so the 2 minutes run on across the app and the studies.
//
// Not a gate: nothing is blocked, the card closes with × or Escape, and it
// comes back 2 minutes later. Showing it also starts the next 2 minutes.
// A stored time more than 30 minutes old (a new visit) restarts the count,
// so nobody is met by the card on arrival. Only counts while the tab is
// visible. Hidden on the log-in, register, auth and admin pages.

import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context'
import { storageKey } from '../brand.js'
import { C } from '../styles/tokens'

const KEY = storageKey('signup-next', '-')
const GAP = 2 * 60 * 1000
const STALE = 30 * 60 * 1000
const TICK = 5000
const HIDDEN_ON = /^\/(login|register|auth|admin)(\/|$)/

const readNext = () => {
  try { return Number(localStorage.getItem(KEY)) || 0 } catch { return 0 }
}
const writeNext = (t) => {
  try { localStorage.setItem(KEY, String(t)) } catch { /* storage blocked */ }
}

export default function SignupReminder() {
  const { user, loading } = useAuth()
  const { pathname, search } = useLocation()
  const [open, setOpen] = useState(false)
  const next = useRef(0)
  const hiddenHere = HIDDEN_ON.test(pathname)
  const active = !loading && !user && !hiddenHere

  useEffect(() => {
    if (!active) return undefined
    const now = Date.now()
    let n = readNext()
    if (!n || n < now - STALE) { n = now + GAP; writeNext(n) }
    next.current = n
    const id = setInterval(() => {
      if (document.visibilityState === 'hidden') { next.current += TICK; return }
      const stored = readNext()
      if (stored > next.current) next.current = stored // shown in another tab
      if (Date.now() >= next.current) {
        next.current = Date.now() + GAP
        writeNext(next.current)
        setOpen(true)
      }
    }, TICK)
    return () => clearInterval(id)
  }, [active])

  const close = useCallback(() => {
    setOpen(false)
    next.current = Date.now() + GAP
    writeNext(next.current)
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, close])

  if (!open || !active) return null
  const nextParam = encodeURIComponent(pathname + search)

  return (
    <div role="dialog" aria-label="Create a free account" className="px-signup-reminder" style={box}>
      <style>{'@media (max-width:560px){.px-signup-reminder{left:12px!important;right:12px!important;bottom:76px!important;max-width:none!important}}'}</style>
      <button type="button" aria-label="Close" onClick={close} style={closeBtn}>×</button>
      <strong style={{ display: 'block', fontSize: 15, marginBottom: 4 }}>Create your free account</strong>
      <p style={{ margin: '0 0 12px', color: C.textMuted }}>
        Sign up free to use the stock screener and get unlimited access to every company study.
      </p>
      <Link to={`/register?next=${nextParam}`} onClick={close} style={goBtn}>Create free account</Link>
      <Link to={`/login?next=${nextParam}`} onClick={close} style={{ color: C.text, fontWeight: 600 }}>Log in</Link>
    </div>
  )
}

const box = {
  position: 'fixed', zIndex: 9999, right: 16, bottom: 16, maxWidth: 340, boxSizing: 'border-box',
  padding: '16px 40px 16px 16px', borderRadius: 12, background: C.surface2, color: C.text,
  border: `1px solid ${C.border}`, boxShadow: '0 10px 30px rgba(0,0,0,.25)', fontSize: 14, lineHeight: 1.5,
}
const closeBtn = {
  position: 'absolute', top: 6, right: 6, width: 32, height: 32, border: 0, background: 'none',
  color: 'inherit', fontSize: 20, lineHeight: 1, cursor: 'pointer', opacity: 0.7,
}
const goBtn = {
  display: 'inline-block', background: C.accent, color: C.accentOn, fontWeight: 700, textDecoration: 'none',
  padding: '8px 14px', borderRadius: 8, marginRight: 12,
}
