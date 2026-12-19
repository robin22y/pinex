/**
 * Glossary pages (static, built by scripts/prerender_studies.mjs):
 *   /glossary/          every reader-glossary term, A–Z, with its meaning
 *   /glossary/<term>/   one term: meaning, other names, and the studies
 *                       whose text uses it
 * Definitions come from resolveGlossary() (glossary.js defaults merged
 * with site_content 'study.glossary', edited in Admin > Homepage > Reader
 * glossary). A term gets its own page only when a study uses it.
 */
import { hasText } from './data.js'
import { studyHref } from './media.js'
import { termSlug } from './glossary.js'

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

function StudyLinks({ studies }) {
  if (!studies?.length) return null
  return (
    <ul className="gl-studies">
      {studies.map((c) => (
        <li key={c.slug}>
          <a href={studyHref(c.slug)}>
            <b>{c.name}</b>
            {hasText(c.headline) && c.headline !== c.name && <span>{c.headline}</span>}
          </a>
        </li>
      ))}
    </ul>
  )
}

export function GlossaryIndex({ terms, usage }) {
  const list = [...(terms || [])].sort((a, b) => a.term.localeCompare(b.term, 'en', { sensitivity: 'base' }))
  return (
    <div className="wrap gl-page">
      <p className="gl-kicker">Glossary</p>
      <h1>Finance terms in plain English</h1>
      <p className="gl-lede">The words our company studies use, explained without jargon. Each term links to the studies where it comes up.</p>
      <dl className="gl-list">
        {list.map((g) => {
          const n = usage.get(g.term)?.length || 0
          return (
            <div key={g.term} id={termSlug(g.term)}>
              <dt>{n ? <a href={`/glossary/${termSlug(g.term)}/`}>{cap(g.term)}</a> : cap(g.term)}</dt>
              <dd>
                {g.def}
                {n > 0 && <span className="gl-n"> {n === 1 ? 'Used in 1 study.' : `Used in ${n} studies.`}</span>}
              </dd>
            </div>
          )
        })}
      </dl>
    </div>
  )
}

export function GlossaryTerm({ entry, studies }) {
  const also = (entry.also || []).filter((x) => x.toLowerCase() !== entry.term.toLowerCase())
  return (
    <div className="wrap gl-page">
      <p className="gl-kicker">
        <a href="/glossary/">Glossary</a>
      </p>
      <h1>What is {/^[A-Z]{2,}$/.test(entry.term) ? entry.term : entry.term.toLowerCase()}?</h1>
      <p className="gl-def">{entry.def}</p>
      {also.length > 0 && <p className="gl-also">Also written as: {also.join(', ')}</p>}
      {studies?.length > 0 && (
        <section aria-labelledby="gl-st-h">
          <h2 id="gl-st-h">Studies that use this term</h2>
          <StudyLinks studies={studies} />
        </section>
      )}
      <p className="gl-back">
        <a href="/glossary/">All terms</a> · <a href="/company">All company studies</a>
      </p>
    </div>
  )
}
