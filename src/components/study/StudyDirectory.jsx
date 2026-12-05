/**
 * StudyDirectory — /company in the terminal theme: the header bar, a title
 * and intro, then one panel per study with its code, sector, headline and
 * the first three dials (mini, no sub line). Pure, props-only (SSR).
 *
 * studies: full study objects (company + data), so the dials match the
 * study page exactly.
 */
import { hasText } from './data.js'
import { studyDials } from './charts/dials.js'
import { DialFace } from './Terminal.jsx'

export default function StudyDirectory({ title, intro, listTitle, empty, studies, children }) {
  const rows = (studies || []).filter((s) => s?.company?.slug)
  return (
    <>
      <div className="bar">
        <div className="wrap">
          <span className="code">PINEX</span>
          <span>
            <span className="lab">RESEARCH</span> <span className="v">Company studies</span>
          </span>
          <span>
            <span className="lab">STUDIES</span> <span className="v">{rows.length}</span>
          </span>
        </div>
      </div>
      <header className="wrap hd">
        <h1>{title}</h1>
        {hasText(intro) && <p>{intro}</p>}
      </header>
      <section className="wrap data" aria-labelledby="dir-h">
        <div className="sh">
          <h2 id="dir-h">{(listTitle || 'All studies').toUpperCase()}</h2>
          <span>{rows.length} {rows.length === 1 ? 'study' : 'studies'}</span>
        </div>
        {rows.length ? (
          <ul className="grid dir" role="list">
            {rows.map((s) => {
              const c = s.company
              const dials = studyDials(s).slice(0, 3)
              return (
                <li key={c.slug} className="pnl card">
                  <a href={`/company/${encodeURIComponent(c.slug)}`}>
                    <span className="sm">
                      {hasText(c.ticker) && <span className="k">{c.ticker}</span>}
                      <span className="f">{[c.exchange, c.sector || c.industry].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="bd">
                      <h3>{c.name}</h3>
                      {hasText(c.headline) && <span className="hl">{c.headline}</span>}
                      {dials.length > 0 && (
                        <span className="mini" aria-label={dials.map((d) => `${d.label} ${d.value_text}`).join(', ')}>
                          {dials.map((d) => (
                            <span key={d.code} className="md">
                              <DialFace d={d} mini />
                              <span className="t">{d.label}</span>
                            </span>
                          ))}
                        </span>
                      )}
                    </span>
                  </a>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="empty">{empty || 'The first studies are on their way.'}</p>
        )}
      </section>
      {children}
    </>
  )
}
