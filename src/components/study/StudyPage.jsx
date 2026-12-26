/**
 * StudyPage — the terminal study page (Phase 7 revised).
 *
 * Pure and props-only: the same tree renders in the admin draft preview
 * (SPA) and in the static prerender (react-dom/server). No window, no
 * fetching, no Date.now() — dates come from the data, so output is stable.
 *
 * Order (visual first): header bar · headline, summary, key-figures tape ·
 * "In 30 seconds" (story hook + dial tiles that jump to their charts) ·
 * Key numbers (latest FY: cash, debt, returns; sticky on desktop) ·
 * "The story in N cards" (scroll-snap strip) · DATA grid of charts ·
 * "Read the full study" (each chapter a <details>) · Then/Now/Next, people,
 * products, market, developments, risks, watching, central question as
 * collapsed cards · sources (collapsed card) · disclaimer.
 *
 * Props
 *   study   { company, sources, founders, timeline, products, tam,
 *             developments, risks, watch_items, financial_periods,
 *             segment_periods, shareholding, ownership_changes, period_notes,
 *             kpi_periods, chart_settings, dials }
 *   labels         site_content 'site.labels' value ({ updated, … })
 *   sectionTitles  site_content 'study.sections' value ({ <section id>: title });
 *                  missing keys fall back to DEFAULT_SECTION_TITLES
 *   disclaimer     site_content 'site.disclaimer' text
 *   lang           page language ('en', 'ml'); chrome text comes from
 *                  uiText.t() inside a withUi() render
 *   languages      [{ lang, name, href, current }] — the switcher (only
 *                  when another language version exists)
 *   notice         text under the header bar on a translated page
 *
 *   part           'all' (default: the whole page, as the admin preview shows
 *                  it), 'preview' (what a guest gets: header, tape, the
 *                  30-second glance, then an empty .st-gated section with a
 *                  log-in prompt, then the disclaimer) or 'members' (only the
 *                  rest, as a fragment, served to signed-in users by
 *                  netlify/functions/member-content.js and dropped into
 *                  .st-gated by the page script)
 *   path           the page's own URL path (log-in links return to it)
 *
 * The inline script (progressive enhancement: card counter and arrows,
 * Open all, opening chapters from links and the URL hash, tooltips) is
 * charts/terminal.js (TERMINAL_JS); the prerender adds it to the page.
 */
import { DEFAULT_SECTION_TITLES, numberSources, readingMinutes, sourceRows } from './data.js'
import StudyLayout from './StudyLayout.jsx'
import { DataGrid, LangNotice, LangSwitch, TermBar, TermHead } from './Terminal.jsx'
import { FullStory, Glance, StoryCards } from './Visual.jsx'
import KeyNumbers from './KeyNumbers.jsx'
import { terminalModel } from './charts/page.js'
import FoundersSection from './Founders.jsx'
import ProductsList from './Products.jsx'
import TamBlock from './TamBlock.jsx'
import DevelopmentsTimeline from './DevelopmentsTimeline.jsx'
import ThenNowNext from './ThenNowNext.jsx'
import RisksList from './Risks.jsx'
import WatchList from './WatchList.jsx'
import CentralQuestion from './CentralQuestion.jsx'
import SourcesList from './SourcesList.jsx'
import StudyDisclaimer from './StudyDisclaimer.jsx'
import WeeklyEmail from './WeeklyEmail.jsx'
import RelatedStudies from './RelatedStudies.jsx'
import Byline from './Byline.jsx'
import StudyActions from './StudyActions.jsx'
import UpdateLog from './UpdateLog.jsx'
import { t } from './uiText.js'

export default function StudyPage({ study, labels, sectionTitles, disclaimer, lang, languages, notice, part = 'all', path, related }) {
  const s = study || {}
  const c = s.company || {}
  const numbered = numberSources(s.sources)
  const refs = numbered.numbers
  const T = { ...DEFAULT_SECTION_TITLES }
  for (const [k, v] of Object.entries(sectionTitles || {})) {
    if (typeof v === 'string' && v.trim()) T[k] = v
  }
  const ctx = { sourceNumbers: refs, sourceTitles: new Map(sourceRows(s).map((x) => [x.id, x.title])) }
  const m = terminalModel(s)
  const p = { s, T, refs, ctx, currency: c.reporting_currency, unit: c.reporting_unit }

  const members = (
    <>
      <StoryCards story={m.story} dials={m.dials} />
      <DataGrid items={m.items} p={p} />
      <FullStory story={m.story} company={c} readingMinutes={readingMinutes(s)} labels={labels} byline={<Byline study={s} labels={labels} refs={refs} className="fs-meta" />} />
      <div className="wrap secs" id="sections">
        <ThenNowNext card title={T['then-now-next']} then_text={c.then_text} now_text={c.now_text} next_text={c.next_text} />
        <FoundersSection card title={T['founders']} founders={s.founders} sourceNumbers={refs} />
        <ProductsList card title={T['products']} products={s.products} sourceNumbers={refs} />
        <TamBlock card title={T['market']} tam={s.tam} sourceNumbers={refs} />
        <DevelopmentsTimeline card title={T['developments']} developments={s.developments} sourceNumbers={refs} />
        <RisksList card title={T['risks']} risks={s.risks} sourceNumbers={refs} />
        <WatchList card title={T['watching']} watch_items={s.watch_items} />
        <CentralQuestion card title={T['central-question']} central_question={c.central_question} />
        {/* Not on an empty study: nothing to follow up on. */}
        {(m.items?.length || m.story?.length) ? <WeeklyEmail src={path || `/company/${c.slug || ''}`} /> : null}
        <SourcesList card title={T['sources']} numbered={numbered} />
        <RelatedStudies studies={related} />
        {part === 'all' ? <StudyDisclaimer text={disclaimer} /> : null}
      </div>
    </>
  )
  if (part === 'members') return members

  return (
    <StudyLayout lang={lang}>
      <TermBar company={c} study={s} switcher={<LangSwitch links={languages} />} />
      <LangNotice text={notice} />
      <TermHead company={c} tape={m.tape} byline={<><Byline study={s} labels={labels} refs={refs} /><StudyActions company={c} /><UpdateLog study={s} /></>} />
      <Glance company={c} dials={m.dials} ctx={ctx} />
      <KeyNumbers study={s} />
      {part === 'preview' ? (
        <>
          <MemberGate slug={c.slug} lang={lang} path={path} />
          <div className="wrap secs">
            <StudyDisclaimer text={disclaimer} />
          </div>
        </>
      ) : members}
    </StudyLayout>
  )
}

/**
 * The members-only slot. Static HTML holds only the prompt; the page
 * script (MEMBER_STUDY_JS in scripts/prerender_studies.mjs) replaces the
 * contents with the fetched fragment when a Supabase session is cached.
 */
function MemberGate({ slug, lang, path }) {
  const next = encodeURIComponent(path || `/company/${slug || ''}`)
  return (
    <section className="st-gated" id="members" data-slug={slug} data-lang={lang || 'en'} aria-live="polite">
      <div className="wrap st-gate">
        <h2>{t('gate_title')}</h2>
        <p className="st-gate-text">{t('gate_text')}</p>
        <p className="st-gate-wait" hidden>{t('gate_loading')}</p>
        <p className="st-gate-err" hidden>{t('gate_error')}</p>
        <p className="st-gate-cta">
          <a className="st-gate-btn" href={`/register?next=${next}`}>{t('gate_register')}</a>
          <a className="st-gate-link" href={`/login?next=${next}`}>{t('gate_login')}</a>
        </p>
      </div>
    </section>
  )
}
