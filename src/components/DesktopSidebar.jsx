import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context'
import { signOut } from '../lib/auth'
import { APP_NAV_TABS, isAppNavActive, isAppNavVisible } from '../lib/appNav'
import { navFor } from '../config/nav.js'
import { isBottomNavActive } from '../lib/siteNav'
import ThemeToggle from './ThemeToggle'
import { BRAND } from '../brand.js'
import ProAccessProgress from './points/ProAccessProgress'
import Icon from './ui/Icon'

/**
 * App header (desktop, md+). File name kept from the sidebar it replaced
 * so App.jsx and other imports stay put.
 *
 * A slim sticky bar with a backdrop blur: wordmark, the primary and
 * secondary nav (site links from src/config/nav.js first), a "More" menu for the reference pages,
 * the theme switch and an account menu. Every destination the sidebar
 * had is still here; the items come from APP_NAV_TABS (src/lib/appNav.js)
 * keyed on PATH, so relabelling an item can never drop it.
 * Mobile uses BottomNav.jsx; this header is hidden below 768px
 * (.app-header in src/styles/ui.css).
 */

// Site links first, from src/config/nav.js (the list the static pages and
// the mobile tab bar use; Screener only when signed in), then the app's
// own pages from APP_NAV_TABS.
const INLINE = ['/home', '/dashboard', '/heatmap', '/breadth-lab']
const MORE = ['/pulse', '/profile']
const FOOTER_LINKS = [['About', '/about'], ['Methodology', '/methodology'], ['Terms', '/terms'], ['Privacy', '/privacy']]

function getInitials(name, email) {
  const n = name?.trim()
  if (n) {
    const parts = n.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
    return parts[0]?.slice(0, 2).toUpperCase() || '?'
  }
  return (email?.split('@')[0] ?? '?').slice(0, 2).toUpperCase()
}

/** Popover menu: button + panel; closes on outside click, Escape, or a pick. */
function Menu({ label, buttonContent, buttonClass = 'ui-btn ui-btn-ghost', children, align = 'right' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        type="button"
        className={buttonClass}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
      >
        {buttonContent}
      </button>
      {open && (
        <div className="app-menu" style={{ [align]: 0 }} onClick={(e) => { if (e.target.closest('a,button')) setOpen(false) }}>
          {children}
        </div>
      )}
    </div>
  )
}

export default function DesktopSidebar() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, profile, isAdmin } = useAuth()

  const displayName =
    profile?.full_name?.trim() ||
    user?.user_metadata?.full_name?.trim() ||
    user?.user_metadata?.name?.trim() ||
    user?.email?.split('@')[0] ||
    'User'
  const avatarUrl = user?.user_metadata?.avatar_url || user?.user_metadata?.picture || null
  const initials = getInitials(displayName, user?.email)

  const tabByPath = Object.fromEntries(APP_NAV_TABS.map((t) => [t.path, t]))
  const visible = (path) => {
    const item = tabByPath[path]
    if (!item) {
      console.warn(`App header: no APP_NAV_TABS entry for ${path}`)
      return null
    }
    return isAppNavVisible(item, profile) ? item : null
  }
  const inline = INLINE.map(visible).filter(Boolean)
  const more = MORE.map(visible).filter(Boolean)
  const isActive = (tab) => isAppNavActive(location.pathname, tab.path, location.search)

  // Static pages (/company, /quickscanner) need a full document load;
  // everything else is a client-side navigation. Real hrefs keep
  // middle-click / open-in-new-tab working.
  const onNav = (tab) => (e) => {
    if (tab.external || e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return
    e.preventDefault()
    navigate(tab.path)
  }
  const go = (path) => (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    navigate(path)
  }

  return (
    <header className="app-header desktop-sidebar">
      <div className="app-header-inner">
        <a href="/home" onClick={go('/home')} className="app-wordmark" aria-label="Home">
          {BRAND.wordmark.lead.charAt(0).toUpperCase() + BRAND.wordmark.lead.slice(1)}<span>{BRAND.wordmark.accent}</span>
        </a>

        <nav aria-label="Main" className="app-nav">
          {navFor(!!user).map((item) => {
            const active = isBottomNavActive(item.key, location.pathname, location.hash)
            return (
              <a
                key={item.key}
                href={item.path}
                onClick={onNav(item)}
                aria-current={active ? 'page' : undefined}
                className={`app-nav-link${active ? ' is-active' : ''}`}
              >
                {item.label}
              </a>
            )
          })}
          {inline.map((tab) => {
            const active = isActive(tab)
            return (
              <a
                key={tab.path}
                href={tab.path}
                onClick={onNav(tab)}
                aria-current={active ? 'page' : undefined}
                title={tab.subtitle || tab.label}
                className={`app-nav-link${active ? ' is-active' : ''}`}
              >
                {tab.label}
              </a>
            )
          })}
          <Menu label="More pages" buttonClass="app-nav-link app-nav-more" buttonContent={<>More <Icon name="chevron-down" style={{ fontSize: 14 }} /></>} align="left">
            {more.map((tab) => (
              <a key={tab.path} href={tab.path} onClick={onNav(tab)} className="app-menu-item" aria-current={isActive(tab) ? 'page' : undefined}>
                {tab.label}
                {tab.subtitle && <span className="app-menu-sub">{tab.subtitle}</span>}
              </a>
            ))}
            {isAdmin && (
              <a href="/admin" onClick={go('/admin')} className="app-menu-item">Settings</a>
            )}
            <div className="app-menu-sep" />
            <div className="app-menu-foot">
              {FOOTER_LINKS.map(([label, path]) => (
                <a key={path} href={path} onClick={go(path)}>{label}</a>
              ))}
            </div>
          </Menu>
        </nav>

        <div className="app-header-tools">
          <ThemeToggle />
          {user ? (
            <Menu
              label={`Account: ${displayName}`}
              buttonClass="ui-btn ui-btn-ghost ui-btn-icon app-avatar-btn"
              buttonContent={(
                <span className="app-avatar">
                  {avatarUrl
                    ? <img src={avatarUrl} alt="" referrerPolicy="no-referrer" />
                    : initials}
                </span>
              )}
            >
              <div className="app-menu-head">
                <strong>{displayName}</strong>
                <span>{user.email}</span>
              </div>
              <div style={{ padding: '4px 8px 8px' }}>
                <ProAccessProgress variant="sidebar" />
              </div>
              <a href="/account" onClick={go('/account')} className="app-menu-item">
                <Icon name="user" style={{ fontSize: 16 }} /> Account
              </a>
              <a href="/dashboard#invite-section" onClick={go('/dashboard#invite-section')} className="app-menu-item">
                <Icon name="user-plus" style={{ fontSize: 16 }} /> Invite friends
              </a>
              <div className="app-menu-sep" />
              <button type="button" onClick={() => signOut()} className="app-menu-item">
                <Icon name="logout" style={{ fontSize: 16 }} /> Sign out
              </button>
            </Menu>
          ) : (
            <a href="/login" onClick={go('/login')} className="ui-btn ui-btn-primary ui-btn-sm">Sign in</a>
          )}
        </div>
      </div>
    </header>
  )
}
