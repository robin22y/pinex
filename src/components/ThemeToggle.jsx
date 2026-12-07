/**
 * ThemeToggle.jsx
 *
 * Switches between the dark and light themes (light is stored and set
 * on <html> as data-theme="sepia" — see src/theme.css).
 *
 * First visit follows the OS (prefers-color-scheme); after that the
 * user's own choice is remembered. See the bootstrap in index.html —
 * it resolves the theme before first paint and this component reads
 * the result off <html data-theme>.
 * Add to the topbar of Home.jsx and other pages.
 *
 * Usage:
 *   import ThemeToggle from './ThemeToggle'
 *   <ThemeToggle />
 *
 * The toggle reads/writes to localStorage
 * so theme persists across sessions.
 *
 * For FOUC prevention, add this to
 * index.html <head> BEFORE the CSS link:
 *
 *   <script>
 *     (function() {
 *       try {
 *         var t = localStorage
 *           .getItem('pinex-theme')
 *         if (t === 'sepia')
 *           document.documentElement
 *             .setAttribute('data-theme','sepia')
 *       } catch(e) {}
 *     })()
 *   </script>
 */

import { useState, useEffect } from 'react'
import { BRAND } from '../brand.js'

const STORAGE_KEY = `${BRAND.storagePrefix}-theme`

/**
 * Put the resolved theme on <html>. Single writer, so the attribute and
 * the React state can never disagree about what "sepia" means.
 */
function applyThemeAttribute(theme) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (theme === 'sepia') root.setAttribute('data-theme', 'sepia')
  else root.removeAttribute('data-theme')
}

export default function ThemeToggle() {
  // Seed from the attribute the index.html bootstrap already resolved,
  // NOT from localStorage. The bootstrap knows about the OS preference;
  // localStorage on its own does not, and reading it here re-introduced
  // the sepia default one render after the bootstrap had correctly
  // chosen dark.
  const [theme, setTheme] = useState(() => {
    if (typeof document === 'undefined') return 'sepia'
    return document.documentElement.getAttribute('data-theme') === 'sepia'
      ? 'sepia'
      : 'dark'
  })

  // Sync with document attribute. Deliberately does NOT write
  // localStorage — that would stamp the OS-derived default as an
  // explicit choice on first paint and permanently stop the app
  // following the device. Only `toggle` persists.
  useEffect(() => {
    applyThemeAttribute(theme)
  }, [theme])

  // Follow the OS while the user has expressed no preference of their
  // own. Once they touch the toggle, this stops applying.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onOSChange = () => {
      let stored = null
      try { stored = localStorage.getItem(STORAGE_KEY) } catch { /* ignore */ }
      if (stored === 'dark' || stored === 'sepia') return
      setTheme(mq.matches ? 'dark' : 'sepia')
    }
    mq.addEventListener?.('change', onOSChange)
    return () => mq.removeEventListener?.('change', onOSChange)
  }, [])

  // Stay in sync when another surface toggles the theme (Account and
  // Dashboard each host their own switch).
  //
  // This listener is why `toggle` has to write the attribute itself.
  // The event dispatch is synchronous, so it runs BEFORE React has
  // flushed the state update and before the [theme] effect above has
  // touched the DOM. If the attribute were still stale at that moment,
  // this handler would read the OLD value and setTheme back to it —
  // React batches both updates, the later one wins, and the toggle
  // silently reverts. That is exactly what happened: localStorage
  // flipped to 'dark' while data-theme stayed 'sepia', so the button
  // looked dead.
  useEffect(() => {
    const handleExternalChange = () => {
      const current = document.documentElement.getAttribute('data-theme')
      setTheme(current === 'sepia' ? 'sepia' : 'dark')
    }
    window.addEventListener('pinex-theme-change', handleExternalChange)
    return () => window.removeEventListener('pinex-theme-change', handleExternalChange)
  }, [])

  const toggle = () => {
    const next = theme === 'dark' ? 'sepia' : 'dark'

    // ORDER IS LOAD-BEARING — see the note on handleExternalChange.
    // The attribute must be on the document BEFORE the event fires,
    // because every listener (including this component's own) resolves
    // the new theme by reading it back off the DOM.
    applyThemeAttribute(next)
    setTheme(next)

    // An explicit click is the only thing that persists a choice, and
    // the only thing that stops the OS listener above.
    try { localStorage.setItem(STORAGE_KEY, next) } catch { /* ignore */ }
    // Account and Dashboard host their own toggles and listen for this.
    try { window.dispatchEvent(new Event('pinex-theme-change')) } catch { /* ignore */ }
  }

  const isDark = theme === 'dark'
  const label = isDark ? 'Dark mode is on — switch to light' : 'Dark mode is off — switch to dark'

  // One quiet icon button: the moon is filled while dark mode is on.
  // aria-pressed carries the state for screen readers.
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isDark}
      title={label}
      aria-label={label}
      className="ui-btn ui-btn-ghost ui-btn-icon"
      style={{ flexShrink: 0 }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill={isDark ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
      </svg>
    </button>
  )
}
