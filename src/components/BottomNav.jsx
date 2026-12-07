import { useLocation, useNavigate } from 'react-router-dom'
import { BOTTOM_NAV, isBottomNavActive, navIconSvg } from '../lib/siteNav'

// Mobile tab bar: BOTTOM_NAV in src/lib/siteNav.js — Home, Companies,
// Sectors, Screens, Insights. The static pages (homepage, /company, study
// pages, screener) draw the same bar from the same list, so it does not
// move when crossing between the app and them. Look lives in
// src/styles/ui.css (.app-tabbar / .app-tab). Journal, Profile, Today
// and Health are reached from the desktop header, the homepage and the
// account pages; desktop keeps APP_NAV_TABS / DesktopSidebar.

const TABS = BOTTOM_NAV

function NavIcon({ name }) {
  // Constant SVG markup from siteNav.js — no user input.
  return <span className="app-tab-ic" dangerouslySetInnerHTML={{ __html: navIconSvg(name) }} />
}

export default function BottomNav() {
  const { pathname, hash } = useLocation()
  const navigate = useNavigate()

  return (
    <nav className="mobile-bottom-nav md:hidden app-tabbar" aria-label="Main">
      {TABS.map((tab) => {
        const active = isBottomNavActive(tab.key, pathname, hash)
        return (
          <a
            key={tab.key}
            href={tab.path}
            className="app-tab"
            aria-current={active ? 'page' : undefined}
            onClick={(e) => {
              if (tab.external || e.metaKey || e.ctrlKey) return
              e.preventDefault()
              navigate(tab.path)
            }}
          >
            <NavIcon name={tab.key} />
            <span>{tab.label}</span>
          </a>
        )
      })}
    </nav>
  )
}
