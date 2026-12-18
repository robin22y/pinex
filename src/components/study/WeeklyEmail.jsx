/**
 * WeeklyEmail — the weekly email sign-up on the static homepage and at
 * the end of each study (redesign brief §5.2: a small yes for readers not
 * ready to create an account). Pure markup for SSR: the page script
 * (PAGE_JS in scripts/prerender_studies.mjs) posts it with fetch and shows
 * the thanks line; without JS the form posts to the function, which
 * answers with a small page. Storage: netlify/functions/newsletter.js.
 */
import { t } from './uiText.js'

export default function WeeklyEmail({ src = '/' }) {
  return (
    <section className="px-nl" aria-labelledby="px-nl-h">
      <h2 id="px-nl-h">{t('nl_title')}</h2>
      <p className="px-nl-text">{t('nl_text')}</p>
      <form className="px-nl-f" action="/.netlify/functions/newsletter" method="post">
        <label className="px-nl-l" htmlFor="px-nl-email">{t('nl_label')}</label>
        <div className="px-nl-row">
          <input id="px-nl-email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
          <button type="submit">{t('nl_button')}</button>
        </div>
        <input type="hidden" name="src" value={src} />
        {/* Honeypot: hidden from people, filled by bots. */}
        <input className="px-nl-hp" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      </form>
      <p className="px-nl-ok" role="status" hidden>{t('nl_ok')}</p>
      <p className="px-nl-err" role="alert" hidden>{t('nl_err')}</p>
      <p className="px-nl-fine">
        {t('nl_fine')} <a href="/privacy">{t('nl_privacy')}</a>
      </p>
    </section>
  )
}
