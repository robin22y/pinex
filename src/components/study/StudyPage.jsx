/**
 * StudyPage — the terminal study page (Phase 7 revised).
 *
 * Pure and props-only: the same tree renders in the admin draft preview
 * (SPA) and in the static prerender (react-dom/server). No window, no
 * fetching, no Date.now() — dates come from the data, so output is stable.
 *
 * Order (visual first): header bar · headline, summary, key-figures tape ·
 * depth selector (2 min · 10 min · Full study) · the File Card (what it
 * does, 30-second view, what changed, long view, fact check: FileCard.jsx) ·
 * "In 30 seconds" (story hook + dial tiles that jump to their charts) ·
 * "The story in N cards" (scroll-snap strip) · DATA grid of charts ·
 * "Read the full study" (each chapter a <details>) · Then/Now/Next, people,
 * products, market, developments, risks, watching, central question as
 * collapsed cards · sources (collapsed card) · the reader's checklist ·
 * disclaimer.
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
 *                  it), 'preview' (the static page: header, tape, the
 *                  30-second glance, story cards, charts, and the full study
 *                  as an outline of chapter headings with their ">>" lines,
 *                  no chapter text; then an empty .st-gated slot and the
 *                  disclaimer) or 'members' (the full study with chapter
 *                  text plus the section cards, as a fragment served by
 *                  netlify/functions/member-content.js; the page script
 *                  swaps it in for signed-in users and for a guest's one
 *                  free study, see FREE_STUDY_LIMIT in
 *                  scripts/prerender_studies.mjs)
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
import FileCard, { DepthBar, ReaderChecklist } from './FileCard.jsx'
import { fileCard } from './fileCard.js'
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
import { t } from './uiText.js'

export default function StudyPage({ study, labels, sectionTitles, disclaimer, lang, languages, notice, part = 'all', path }) {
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
  // The reader's checklist only on a study with something to check.
  const checklist = fileCard(s) || m.story?.chapters?.length ? <ReaderChecklist slug={c.slug} /> : null

  // Public on the static page (and in the admin preview): cards and charts.
  const visuals = (
    <>
      <StoryCards story={m.story} dials={m.dials} />
      <DataGrid items={m.items} p={p} />
    </>
  )
  // The full text: guests' one free study, signed-in users, admin preview.
  const members = (
    <>
      <FullStory story={m.story} company={c} readingMinutes={readingMinutes(s)} labels={labels} />
      <div className="wrap secs" id="sections">
        <ThenNowNext card title={T['then-now-next']} then_text={c.then_text} now_text={c.now_text} next_text={c.next_text} />
        <FoundersSection card title={T['founders']} founders={s.founders} sourceNumbers={refs} />
        <ProductsList card title={T['products']} products={s.products} sourceNumbers={refs} />
        <TamBlock card title={T['market']} tam={s.tam} sourceNumbers={refs} />
        <DevelopmentsTimeline card title={T['developments']} developments={s.developments} sourceNumbers={refs} />
        <RisksList card title={T['risks']} risks={s.risks} sourceNumbers={refs} />
        <WatchList card title={T['watching']} watch_items={s.watch_items} />
        <CentralQuestion card title={T['central-question']} central_question={c.central_question} />
        <SourcesList card title={T['sources']} numbered={numbered} />
        {part === 'all' ? checklist : null}
        {part === 'all' ? <StudyDisclaimer text={disclaimer} /> : null}
      </div>
    </>
  )
  if (part === 'members') return members
  // Under the first chapter; in the slot when a study has no chapters.
  const lock = <FreeStudyLock path={path} slug={c.slug} />

  return (
    <StudyLayout lang={lang}>
      <TermBar company={c} study={s} switcher={<LangSwitch links={languages} />} />
      <LangNotice text={notice} />
      <TermHead company={c} tape={m.tape} />
      <DepthBar />
      <FileCard study={s} titles={ctx.sourceTitles} />
      <Glance company={c} dials={m.dials} ctx={ctx} />
      {part === 'preview' ? (
        <>
          {visuals}
          <FullStory story={m.story} company={c} readingMinutes={readingMinutes(s)} labels={labels} outline lock={lock} />
          <MemberSlot slug={c.slug} lang={lang} lock={m.story?.chapters?.length ? null : lock} />
          <div className="wrap secs">
            <FreeStudyLine path={path} slug={c.slug} />
            {checklist}
            <StudyDisclaimer text={disclaimer} />
          </div>
        </>
      ) : (
        <>
          {visuals}
          {members}
        </>
      )}
    </StudyLayout>
  )
}

/** Log-in links return here: the page's own path. */
const nextOf = (path, slug) => encodeURIComponent(path || `/company/${slug || ''}`)

/**
 * Where the full text lands. Static HTML holds only the loading and error
 * lines (hidden); the page script (MEMBER_STUDY_JS in
 * scripts/prerender_studies.mjs) swaps the outline for the full study and
 * puts the section cards here. The SEO JSON-LD marks .st-gated as the part
 * that is not free.
 */
function MemberSlot({ slug, lang, lock }) {
  return (
    <section className="st-gated" id="members" data-slug={slug} data-lang={lang || 'en'} aria-live="polite">
      {lock ? <div className="wrap">{lock}</div> : null}
      <p className="wrap st-gate-wait" hidden style={{ color: 'var(--mute)' }}>{t('gate_loading')}</p>
      <p className="wrap st-gate-err" hidden style={{ color: 'var(--mute)' }}>{t('gate_error')}</p>
    </section>
  )
}

/** Under the first chapter, shown by the page script once a guest's free study is used. */
function FreeStudyLock({ path, slug }) {
  const next = nextOf(path, slug)
  return (
    <div className="st-lock" hidden style={{ margin: '0 0 20px', padding: '18px 20px', border: '1px solid var(--rule)', borderRadius: 0, background: 'var(--pn)', color: 'var(--ink)' }}>
      <p style={{ margin: '0 0 14px', fontSize: 17, lineHeight: 1.5, color: 'var(--ink)' }}>{t('free_used')}</p>
      <p style={{ margin: 0, display: 'flex', flexWrap: 'wrap', gap: '10px 18px', alignItems: 'center' }}>
        <a href={`/register?next=${next}`} style={{ display: 'inline-block', padding: '10px 18px', borderRadius: 0, background: 'var(--amb)', color: 'var(--on-acc)', fontWeight: 700, textDecoration: 'none' }}>
          {t('gate_register')}
        </a>
        <a href={`/login?next=${next}`} style={{ color: 'var(--ink)', fontWeight: 600 }}>
          {t('gate_login')}
        </a>
      </p>
    </div>
  )
}

/** Bottom of a guest's free study, shown by the page script. */
function FreeStudyLine({ path, slug }) {
  return (
    <p className="st-free" hidden style={{ margin: '24px 0 0', fontSize: 14, color: 'var(--mute)' }}>
      {t('free_line')} ·{' '}
      <a href={`/register?next=${nextOf(path, slug)}`} style={{ color: 'var(--amb)' }}>
        {t('free_line_cta')}
      </a>
    </p>
  )
}
