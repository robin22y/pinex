/** ProductCard + ProductsList. */
import { Paras } from './markdown.jsx'
import { hasText, sortedRows } from './data.js'
import { Section, SourceRef } from './primitives.jsx'
import MediaFigure from './MediaFigure.jsx'
import { enAttr, enWrap, t, tCount } from './uiText.js'

const FIELDS = [
  ['applications', 'used_for'],
  ['end_markets', 'end_markets'],
  ['customers_disclosed', 'disclosed_customers'],
  ['interesting_fact', 'worth_knowing'],
]

export function ProductCard({ product, sourceNumbers }) {
  const p = product || {}
  if (!hasText(p.name)) return null
  return (
    <li className="st-card">
      {hasText(p.category) && (
        <p className="st-label" {...enAttr(p, 'category')}>
          {p.category}
        </p>
      )}
      <h3>
        {p.name}
        <SourceRef id={p.source_id} sourceNumbers={sourceNumbers} />
      </h3>
      <MediaFigure media={p.image} sizes="(min-width: 720px) 640px, 100vw" />
      {enWrap(p, 'description', <Paras text={p.description} />)}
      {FIELDS.some(([k]) => hasText(p[k])) && (
        <dl className="st-dl">
          {FIELDS.filter(([k]) => hasText(p[k])).map(([k, label]) => (
            <div key={k}>
              <dt>{t(label)}</dt>
              <dd {...enAttr(p, k)}>{p[k]}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  )
}

export default function ProductsList({ title, products, sourceNumbers, card }) {
  const rows = sortedRows(products).filter((p) => hasText(p?.name))
  if (!rows.length) return null
  return (
    <Section id="products" title={title} card={card ? { count: tCount('count_products', rows.length), top: rows[0].name } : null}>
      <ul className="st-cards">
        {rows.map((p, i) => (
          <ProductCard key={p.id ?? i} product={p} sourceNumbers={sourceNumbers} />
        ))}
      </ul>
    </Section>
  )
}
