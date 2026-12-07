/**
 * primitives.jsx — small building blocks shared by every study section.
 */
import { SECTION_CODES, sectionLabel } from './data.js'


/**
 * <section id> + <h2> with its amber code. Callers return null BEFORE
 * rendering this when empty. bare: just the children (the component's body
 * goes inside a DATA panel instead).
 */
export function Section({ id, title, children, className, bare, card }) {
  if (bare) return <>{children}</>
  const code = SECTION_CODES[id]
  if (card) {
    // Collapsed card: a native <details> whose summary row shows the title,
    // a count ("8 risks") and the top item. Works with JS off.
    return (
      <details id={id} className={`st-section scard${className ? ` ${className}` : ''}`}>
        <summary>
          <h2 id={`${id}-h`}>{title ?? sectionLabel(id)}</h2>
          {(card.count || card.extra) && (
            <span className="sc-count">
              {card.count}
              {card.extra}
            </span>
          )}
          {card.top && <span className="sc-top">{card.top}</span>}
        </summary>
        <div className="scard-b">{children}</div>
      </details>
    )
  }
  return (
    <section id={id} className={`st-section${className ? ` ${className}` : ''}`} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>
        {code && (
          <span className="k" aria-hidden="true">
            {code}
          </span>
        )}
        {title ?? sectionLabel(id)}
      </h2>
      {children}
    </section>
  )
}

/**
 * Footnote marker linking to #src-<id> in the Sources list. Renders nothing
 * when the row has no source_id or the source is not in the list, so a
 * marker never points at a missing anchor.
 */
export function SourceRef({ id, sourceNumbers }) {
  if (!id || !sourceNumbers || !sourceNumbers.has(id)) return null
  const n = sourceNumbers.get(id)
  return (
    <sup className="st-ref">
      <a href={`#src-${id}`} aria-label={`Source ${n}`}>
        [{n}]
      </a>
    </sup>
  )
}
