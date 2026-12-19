/**
 * StudyDirectory — /company in the terminal theme: the header bar, a title
 * and intro, then the studies as image-led cards (DirCard). Pure,
 * props-only (SSR), zero client JS.
 *
 * Lead study: the first featured study, else the newest updated — a
 * full-width panel (image left 60% from 1040px, image on top on mobile).
 * The rest: a grid, 1 column → 2 from 640px → 3 from 1040px.
 *
 * Sector filter: one chip per sector present plus "All", done with radio
 * inputs + :checked ~ sibling selectors (rules generated below), so it
 * needs no JS. Shown only when the grid has 2+ sectors and allLabel is
 * set. While a sector is picked the lead panel steps aside and its copy in
 * the grid (li.dlead-dup) obeys the filter like every other card
 * (study.css, .dir-sec:has()).
 *
 * Search + sort (.dtools): shipped hidden, shown and run by the page script
 * (PAGE_JS in scripts/prerender_studies.mjs), which also keeps the count
 * ("8 of 24 studies") and the "no match" line in step. Each grid item
 * carries data-q (name, ticker, sector), data-up (updated) and data-min
 * (read time) for it.
 *
 * studies: full study objects (company + data), so each card's figure is
 * the same first dial the study page shows.
 */
import { hasText, newResults } from './data.js'
import { studyDials } from './charts/dials.js'
import DirCard from './DirCard.jsx'
import { MyStudiesLabels } from './MyStudiesLabels.jsx'
import SaveButton from './SaveButton.jsx'
import ContinueReading from './ContinueReading.jsx'
import { sectorKey, sectorOf, studySectors } from './homeConfig.js'
import { studyHref } from './media.js'
import { t } from './uiText.js'
import { BRAND } from '../../brand.js'

const lc = (x) => String(x || '').toLowerCase()

/** The data the page script filters and sorts by. */
function itemData(c) {
  const sec = sectorOf(c)
  return {
    'data-sec': sec ? sectorKey(sec) : undefined,
    'data-q': [c.name, c.ticker, c.exchange, sec].filter((x) => hasText(x)).map(lc).join(' | '),
    'data-up': String(c.updated_at || c.reviewed_at || c.published_at || ''),
    'data-min': c.read_time_minutes ?? undefined,
    'data-name': c.name,
  }
}

const byLead = (a, b) =>
  Number(Boolean(b.company.featured)) - Number(Boolean(a.company.featured)) ||
  String(b.company.updated_at || '').localeCompare(String(a.company.updated_at || ''))


function SectorFilter({ sectors, allLabel }) {
  // One rule per sector: when its radio is checked, hide grid items of
  // other sectors and mark its chip. Keys are [a-z0-9-] only.
  const css = sectors
    .map(
      ({ key }) =>
        `#dsec-${key}:checked~.dgrid>li:not([data-sec="${key}"]){display:none}` +
        `#dsec-${key}:checked~.dchips label[for="dsec-${key}"]{color:var(--amb);border-color:var(--amb)}` +
        `#dsec-${key}:focus-visible~.dchips label[for="dsec-${key}"]{outline:2px solid var(--amb);outline-offset:2px}`,
    )
    .join('')
  return (
    <>
      {/* Built only from sectorKey() output ([a-z0-9-]), so nothing to escape. */}
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <input className="dsec" type="radio" name="dsec" id="dsec-all" defaultChecked aria-label={allLabel} />
      {sectors.map((s) => (
        <input key={s.key} className="dsec" type="radio" name="dsec" id={`dsec-${s.key}`} aria-label={s.name} />
      ))}
      <div className="dchips" aria-hidden="true">
        <label htmlFor="dsec-all">{allLabel}</label>
        {sectors.map((s) => (
          <label key={s.key} htmlFor={`dsec-${s.key}`}>
            {s.name}
          </label>
        ))}
      </div>
    </>
  )
}

export default function StudyDirectory({ title, intro, listTitle, empty, allLabel, studies, labels, switcher, notice, children }) {
  const rows = (studies || []).filter((s) => s?.company?.slug && hasText(s.company.name)).slice().sort(byLead)
  const [lead, ...rest] = rows
  const sectors = [...new Map(rows.map((s) => sectorOf(s.company)).filter(Boolean).map((n) => [sectorKey(n), n])).entries()]
    .map(([key, name]) => ({ key, name }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const dialOf = (s) => studyDials(s)[0] || null
  const sectorGroups = studySectors(rows)

  return (
    <>
      <div className="bar">
        <div className="wrap">
          <span className="code">{BRAND.name.toUpperCase()}</span>
          <span>
            <span className="lab">{t('dir_research')}</span> <span className="v">{t('dir_company_studies')}</span>
          </span>
          <span>
            <span className="lab">{t('dir_studies')}</span> <span className="v">{rows.length}</span>
          </span>
          {switcher}
        </div>
      </div>
      {notice}
      <header className="wrap hd">
        <h1>{title}</h1>
        {hasText(intro) && <p>{intro}</p>}
        <ContinueReading />
      </header>
      <section className="wrap data dir-sec" aria-labelledby="dir-h">
        <div className="sh">
          <h2 id="dir-h">{(listTitle || t('all_studies')).toUpperCase()}</h2>
          <span
            className="dcount"
            aria-live="polite"
            data-n={rows.length}
            data-of={t('dir_count_of', { n: '{n}', total: '{total}' })}
          >
            {t(rows.length === 1 ? 'study_count_one' : 'study_count_many', { n: rows.length })}
          </span>
        </div>
        {rows.length > 1 && (
          <div className="dtools" hidden>
            <label className="dtools-q">
              <span className="dtools-l">{t('dir_search')}</span>
              <input id="dq" type="search" autoComplete="off" spellCheck={false} placeholder={t('dir_search_ph')} />
            </label>
            <label className="dtools-s">
              <span className="dtools-l">{t('dir_sort')}</span>
              <select id="dsort" defaultValue="lead">
                <option value="lead">{t('dir_sort_lead')}</option>
                <option value="new">{t('dir_sort_new')}</option>
                <option value="short">{t('dir_sort_short')}</option>
                <option value="az">{t('dir_sort_az')}</option>
              </select>
            </label>
          </div>
        )}
        {/* Filled and shown by the page script for /company?sector=… */}
        <p className="dsx-note" hidden>
          {t('dir_showing')} <b /> · <a href="/company">{t('dir_show_all')}</a>
        </p>
        {lead ? (
          <>
            <div className="dlead" {...itemData(lead.company)}>
              <DirCard company={lead.company} dial={dialOf(lead)} labels={labels} fresh={newResults(lead)} lead />
              <SaveButton company={lead.company} />
            </div>
            <MyStudiesLabels />
            {rest.length > 0 && (
              <div className="dfilter">
                {sectors.length > 1 && hasText(allLabel) && <SectorFilter sectors={sectors} allLabel={allLabel} />}
                <ul className="dgrid" role="list">
                  {/* The lead again, as a grid card: shown only while a
                      filter, search or sort is on (study.css). */}
                  <li className="dlead-dup" {...itemData(lead.company)}>
                    <DirCard company={lead.company} dial={dialOf(lead)} labels={labels} fresh={newResults(lead)} />
                    <SaveButton company={lead.company} />
                  </li>
                  {rest.map((s) => (
                    <li key={s.company.slug} {...itemData(s.company)}>
                      <DirCard company={s.company} dial={dialOf(s)} labels={labels} fresh={newResults(s)} />
                      <SaveButton company={s.company} />
                    </li>
                  ))}
                </ul>
                <p className="dnone" hidden>
                  {t('dir_no_match')} <a href="/company">{t('dir_show_all')}</a>
                </p>
              </div>
            )}
          </>
        ) : (
          <p className="empty">{empty || t('dir_empty')}</p>
        )}
      </section>
      {sectorGroups.length > 0 && (
        <section className="wrap data dsx" id="sectors" aria-labelledby="dsx-h">
          <div className="sh">
            <h2 id="dsx-h">{t('dir_sectors').toUpperCase()}</h2>
            <span>{t(sectorGroups.length === 1 ? 'sector_count_one' : 'sector_count_many', { n: sectorGroups.length })}</span>
          </div>
          {/* Every study grouped by sector: the no-JS view of ?sector=
              (the page script filters the grid above instead). */}
          <ul className="dsx-list" role="list">
            {sectorGroups.map((g) => (
              <li key={g.key} className="dsx-g" id={`sector-${g.key}`} data-sec={g.key}>
                <h3>
                  <a href={`?sector=${encodeURIComponent(g.key)}`}>{g.name}</a>
                  <span>{t(g.count === 1 ? 'study_count_one' : 'study_count_many', { n: g.count })}</span>
                </h3>
                <ul>
                  {g.studies.map((c) => (
                    <li key={c.slug}>
                      <a href={studyHref(c.slug)}>{c.name}</a>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
      {children}
    </>
  )
}
