/**
 * ThemeButton — the light/dark switch in the static pages' header (the
 * homepage SiteHeader and the prerender's top bar). Server-rendered and
 * inert on its own: the page script in prerender_studies.mjs (PAGE_JS)
 * flips <html data-theme> ("sepia" = light, none = dark), saves the
 * choice under the same localStorage key the app uses, and keeps
 * aria-pressed in step. study.css shows the sun in light, the moon in
 * dark.
 */
export default function ThemeButton() {
  return (
    <button type="button" className="px-theme" aria-pressed="false" aria-label="Dark mode" title="Dark mode">
      <svg className="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" />
      </svg>
      <svg className="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11z" />
      </svg>
    </button>
  )
}
