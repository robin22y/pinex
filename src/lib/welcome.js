// welcome — the 3-step start for new accounts (/start, src/pages/Start.jsx):
// pick markets, follow a few companies, choose the weekly email. Shown once
// per browser to an account made in the last 24 hours (email confirmation
// can take a while); the reader's
// return path (returnTo.js) is kept, so /start sends them back to the study
// they came from when they finish or skip.
import { storageKey } from '../brand.js'

const DONE_KEY = storageKey('welcomed', '-')
export const MARKETS_KEY = storageKey('markets', '-')
const NEW_MS = 24 * 60 * 60 * 1000

export function needsWelcome(user) {
  if (!user?.id || user.is_anonymous) return false
  try {
    if (localStorage.getItem(DONE_KEY)) return false
  } catch {
    return false
  }
  const made = new Date(user.created_at || 0).getTime()
  return Date.now() - made < NEW_MS
}

export function markWelcomed() {
  try {
    localStorage.setItem(DONE_KEY, String(Date.now()))
  } catch {
    /* storage blocked */
  }
}

/** Market of a study from its exchange code (studies-index.json 'x'). */
export function marketOf(exchange) {
  const x = String(exchange || '').toUpperCase()
  if (x === 'NSE' || x === 'BSE') return 'in'
  if (x === 'NYSE' || x === 'NASDAQ' || x === 'AMEX') return 'us'
  if (x === 'LSE' || x === 'AIM') return 'uk'
  return 'other'
}
