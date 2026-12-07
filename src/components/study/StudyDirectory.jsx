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
 * set; it filters the grid, not the lead.
 *
 * studies: full study objects (company + data), so each card's figure is
 * the same first dial the study page shows.
 */
import { hasText } from './data.js'
import { studyDials } from './charts/dials.js'
import DirCard from './DirCard.jsx'
import { t } from './uiText.js'
import { BRAND } from '../../brand.js'

const byLead = (a, b) =>
  Number(Boolean(b.company.featured)) - Number(Boolean(a.company.featured)) ||
  String(b.company.updated_at || '').localeCompare(String(a.company.updated_at || ''))

const sectorOf = (c) => (hasText(c.sector) ? c.sector : hasText(c.industry) ? c.industry : null)
const sectorKey = (name) =>
  String(name)
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'x'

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
  const sectors = [...new Map(rest.map((s) => sectorOf(s.company)).filter(Boolean).map((n) => [sectorKey(n), n])).entries()]
    .map(([key, name]) => ({ key, name }))
    .sort((a, b) => a.name.localeCompare(b.name))
  const dialOf = (s) => studyDials(s)[0] || null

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
      </header>
      <section className="wrap data dir-sec" aria-labelledby="dir-h">
        <div className="sh">
          <h2 id="dir-h">{(listTitle || t('all_studies')).toUpperCase()}</h2>
          <span>{t(rows.length === 1 ? 'study_count_one' : 'study_count_many', { n: rows.length })}</span>
        </div>
        {lead ? (
          <>
            <div className="dlead">
              <DirCard company={lead.company} dial={dialOf(lead)} labels={labels} lead />
            </div>
            {rest.length > 0 && (
              <div className="dfilter">
                {sectors.length > 1 && hasText(allLabel) && <SectorFilter sectors={sectors} allLabel={allLabel} />}
                <ul className="dgrid" role="list">
                  {rest.map((s) => {
                    const sec = sectorOf(s.company)
                    return (
                      <li key={s.company.slug} data-sec={sec ? sectorKey(sec) : undefined}>
                        <DirCard company={s.company} dial={dialOf(s)} labels={labels} />
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </>
        ) : (
          <p className="empty">{empty || t('dir_empty')}</p>
        )}
      </section>
      {children}
    </>
  )
}
