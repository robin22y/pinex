/**
 * Charts.jsx — the study charts (Phase 7). Server-rendered HTML/CSS with a
 * little inline SVG; no chart library, no state, no effects, so the static
 * prerender (react-dom/server) and the admin preview produce the same markup.
 *
 * Responsive by construction: positions are percentages and every text
 * label is HTML, so nothing needs redrawing on resize. Lines use
 * vector-effect: non-scaling-stroke inside a stretched SVG.
 *
 * Every value is printed as a label (pages read correctly with JS off);
 * data-t carries the hover text for the tooltip script (terminal.js).
 * Colours come from CSS classes (--s1, --s2, --neg in study.css).
 */
import { Fragment } from 'react'
import { defaultChartText } from './text.js'
import { hasLabel, t, uiLang } from '../uiText.js'
import { BALANCE_ITEMS } from './model.js'
import {
  formatAmount,
  formatFigure,
  formatMonthYear,
  formatNumber,
  formatPct,
  givenDecimals,
  kpiUnit,
  usesIndianGrouping,
} from '../format.js'

const r1 = (v) => Math.round(v * 10) / 10
const MINUS = '−'
const pctOf = (v, lo, hi) => r1(((v - lo) / (hi - lo || 1)) * 100)
const signed = (v, d = 1) => `${v > 0 ? '+' : v < 0 ? MINUS : ''}${formatNumber(Math.abs(v), { decimals: d })}`

/** Nice axis bounds for percentages: multiples of 5 (or 10 above 40). */
function pctBounds(values) {
  const lo0 = Math.min(0, ...values)
  const hi0 = Math.max(...values, 1)
  const step = hi0 - lo0 > 40 ? 10 : 5
  return { lo: Math.floor(lo0 / step) * step, hi: Math.ceil(hi0 / step) * step, step }
}

function kpiFormat(value, unit, currency) {
  const u = kpiUnit(unit)
  const indian = /^INR\b/i.test(unit || '') || usesIndianGrouping(currency)
  return `${formatNumber(value, { indian, decimals: Math.min(2, givenDecimals(value)) })}${u.suffix}`
}

// ── Shared frame ────────────────────────────────────────────────────────

function SourceLine({ ids, ctx, computed }) {
  const nums = ctx?.sourceNumbers
  const list = (ids || []).filter((id) => nums?.has(id)).sort((a, b) => nums.get(a) - nums.get(b))
  const tail = computed ? ` ${t('calc_by_pinex')}` : ''
  if (!list.length)
    return (
      <figcaption className="ch-src">
        {t('source_none')}
        {tail}
      </figcaption>
    )
  const shown = list.slice(0, 3)
  return (
    <figcaption className="ch-src">
      {list.length > 1 ? t('sources') : t('source')}:{' '}
      {shown.map((id, i) => (
        <Fragment key={id}>
          {i > 0 && '; '}
          <a href={`#src-${id}`}>
            [{nums.get(id)}]{ctx.sourceTitles?.get(id) ? ` ${ctx.sourceTitles.get(id)}` : ''}
          </a>
        </Fragment>
      ))}
      {list.length > shown.length && ` ${t('and_more', { n: list.length - shown.length })}`}.{tail}
    </figcaption>
  )
}

const COMPUTED = new Set(['margins', 'where_100', 'interest_share', 'kpi_strip', 'segment_mix', 'target_progress'])

/** The chart itself (no frame). Used by the panels, the drawers (cloned) and the admin previews. */
export function ChartBody({ chart, ctx }) {
  const Body = BODIES[chart.key]
  if (!Body) return null
  return (
    <div className="ch-body">
      <Body m={chart.model} ctx={ctx} />
    </div>
  )
}

/** Title and dek for a chart: the editor's text, else the neutral default. */
function chartText(chart) {
  const def = defaultChartText(chart.key, chart.model)
  return { title: chart.title || def.title, dek: chart.dek ?? def.dek }
}

/**
 * One DATA panel: <details> whose summary is the amber code + the finding
 * title + −/+. Open by default (readable with JS off), except `closed`.
 * numbers: the "See the numbers" table(s); extra: content after the chart.
 */
export function Panel({ chart, ctx, numbers, extra }) {
  const { title, dek } = chartText(chart)
  return (
    <details className={`pnl${chart.wide ? ' wide' : ''}`} id={`p-${chart.key}`} data-chart={chart.key} open={!chart.closed}>
      <summary>
        <span className="k">{chart.code}</span>
        <h3 className="f" lang={chart.title && uiLang() !== 'en' ? 'en' : undefined}>
          {title}
        </h3>
        <span className="x" aria-hidden="true" />
      </summary>
      <div className="bd">
        {dek && (
          <p className="ch-dek" lang={chart.dek && uiLang() !== 'en' ? 'en' : undefined}>
            {dek}
          </p>
        )}
        <ChartBody chart={chart} ctx={ctx} />
        <SourceLine ids={chart.model.sourceIds} ctx={ctx} computed={COMPUTED.has(chart.key)} />
        {extra}
        {numbers && (
          <details className="ch-numbers">
            <summary>{t('see_numbers')}</summary>
            {numbers}
          </details>
        )}
      </div>
    </details>
  )
}

/** A panel with no chart (a table, a list): same frame. */
export function PlainPanel({ id, code, title, children, wide, closed }) {
  return (
    <details className={`pnl${wide ? ' wide' : ''}`} id={id} open={!closed}>
      <summary>
        <span className="k">{code}</span>
        <h3 className="f">{title}</h3>
        <span className="x" aria-hidden="true" />
      </summary>
      <div className="bd">{children}</div>
    </details>
  )
}

/** Admin previews: a single panel, always open. */
export function ChartFigure({ chart, ctx }) {
  return <Panel chart={{ ...chart, code: chart.code || chart.key, closed: false }} ctx={ctx} />
}

function Legend({ items }) {
  return (
    <ul className="ch-legend">
      {items.map(([cls, label]) => (
        <li key={label}>
          <span className={`ch-key ${cls}`} aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  )
}

// ── 1. Key-figures tape (kpi_strip) ─────────────────────────────────────

export function Tape({ m }) {
  return (
    <div className="tape notranslate" translate="no" role="list" aria-label="Key figures">
      {m.items.map((t) => (
        <span key={t.code} role="listitem">
          <b>{t.code}</b>
          <span className={t.neg ? 'd' : undefined}>{t.value}</span>
          {t.change && <span className={t.change.dir === 'up' ? 'u' : t.change.dir === 'dn' ? 'd' : undefined}> {t.change.text}</span>}
        </span>
      ))}
    </div>
  )
}

// ── 2. Quarterly revenue (columns) ──────────────────────────────────────

function RevenueQuarters({ m }) {
  const max = Math.max(...m.points.map((p) => p.value), 1)
  const n = m.points.length
  return (
    <div className="ch-cols" role="list">
      {m.points.map((p, i) => (
        <div
          key={p.label}
          role="listitem"
          className={`ch-col${i === n - 1 ? ' is-last' : ''}${i < n - 6 ? ' ch-old' : ''}`}
          data-t={`${p.label}: ${formatAmount(p.value, m.currency, m.unit)}`}
        >
          <div className="ch-col-plot">
            <span className="ch-col-val">{formatFigure(p.value, m.currency, m.unit)}</span>
            <span className="ch-col-bar s1" style={{ height: `${Math.max(0.5, pctOf(Math.max(0, p.value), 0, max))}%` }} />
          </div>
          <span className="ch-col-lab">{p.label}</span>
        </div>
      ))}
    </div>
  )
}

// ── 3. Margins (two lines, shaded gap) ──────────────────────────────────

function Margins({ m }) {
  const vals = m.points.flatMap((p) => [p.a, p.b]).filter((v) => v !== null)
  const { lo, hi, step } = pctBounds(vals)
  const n = m.points.length
  const x = (i) => r1(4 + (i / Math.max(1, n - 1)) * 92)
  const y = (v) => r1(100 - pctOf(v, lo, hi))
  const line = (k) => m.points.map((p, i) => `${x(i)},${y(p[k])}`).join(' ')
  const hasB = m.second !== null
  const gap = hasB ? `${line('a')} ${m.points.map((p, i) => `${x(i)},${y(p.b)}`).reverse().join(' ')}` : null
  const ticks = []
  for (let v = lo; v <= hi + 1e-9; v += step) ticks.push(v)
  return (
    <>
      <div className="ch-lines">
        <div className="ch-lines-plot">
          {ticks.map((v) => (
            <span key={v} className={`ch-grid${v === 0 ? ' is-zero' : ''}`} style={{ top: `${y(v)}%` }}>
              <span className="ch-grid-lab">{formatPct(v, 0)}</span>
            </span>
          ))}
          <svg className="ch-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            {gap && <polygon className="ch-gap" points={gap} />}
            {hasB && <polyline className="ch-ln s2" points={line('b')} />}
            <polyline className="ch-ln s1" points={line('a')} />
          </svg>
          {m.points.map((p, i) => (
            <Fragment key={p.label}>
              <span
                className="ch-pt s1"
                style={{ left: `${x(i)}%`, top: `${y(p.a)}%` }}
                data-t={`${p.label}: EBITDA margin ${formatPct(p.a)}${hasB ? `, ${m.second} margin ${formatPct(p.b)}` : ''}`}
              >
                <span className="ch-pt-lab up">{formatPct(p.a)}</span>
              </span>
              {hasB && (
                <span className="ch-pt s2" style={{ left: `${x(i)}%`, top: `${y(p.b)}%` }} data-t={`${p.label}: ${m.second} margin ${formatPct(p.b)}`}>
                  <span className={`ch-pt-lab ${p.b > p.a ? 'up' : 'down'}`}>{formatPct(p.b)}</span>
                </span>
              )}
            </Fragment>
          ))}
        </div>
        <div className="ch-xlabs">
          {m.points.map((p, i) => (
            <span key={p.label} style={{ left: `${x(i)}%` }}>
              {p.label}
            </span>
          ))}
        </div>
      </div>
      <Legend items={[['s1', 'EBITDA margin'], ...(hasB ? [['s2', `${m.second} margin`]] : [])]} />
    </>
  )
}

// ── 4. Where each ₹100 went (step-down) ─────────────────────────────────

function Where100({ m }) {
  const pos = (v) => pctOf(v, m.lo, m.hi)
  return (
    <div className="ch-steps" role="list">
      {m.bars.map((b, i) => {
        const left = pos(b.a)
        const width = Math.max(0.6, r1(pos(b.b) - left))
        const text = b.type === 'total' ? formatNumber(b.value, { decimals: 1 }) : signed(b.value)
        return (
          <div key={`${b.label}-${i}`} role="listitem" className={`ch-step is-${b.type}`} data-t={`${b.label}: ${text} per 100 of revenue`}>
            <span className="ch-step-lab">{b.label}</span>
            <span className="ch-step-track">
              <span className="ch-step-bar" style={{ left: `${left}%`, width: `${width}%` }} />
            </span>
            <span className="ch-step-val">{text}</span>
          </div>
        )
      })}
    </div>
  )
}

// ── 5. Profit vs cash (paired columns around zero) ──────────────────────

function ProfitVsCash({ m }) {
  const all = m.points.flatMap((p) => [p.pat, p.cfo])
  const hi = Math.max(0, ...all)
  const lo = Math.min(0, ...all)
  const z = pctOf(0, lo, hi)
  const bar = (v) => {
    const h = Math.max(0.5, r1(Math.abs(pctOf(v, lo, hi) - z)))
    return v >= 0 ? { bottom: `${z}%`, height: `${h}%` } : { top: `${r1(100 - z)}%`, height: `${h}%` }
  }
  const lab = (v) => (v >= 0 ? { bottom: `${r1(pctOf(v, lo, hi))}%` } : { top: `${r1(100 - pctOf(v, lo, hi))}%` })
  const fmt = (v) => formatFigure(v, m.currency, m.unit)
  return (
    <>
      <div className="ch-pairs" role="list">
        {m.points.map((p) => (
          <div
            key={p.label}
            role="listitem"
            className="ch-pair"
            data-t={`${p.label}: profit after tax ${formatAmount(p.pat, m.currency, m.unit)}, cash from operations ${formatAmount(p.cfo, m.currency, m.unit)}`}
          >
            <div className="ch-pair-plot">
              <span className="ch-zero" style={{ bottom: `${z}%` }} />
              {[
                ['pat', 's1'],
                ['cfo', 's2'],
              ].map(([k, cls]) => (
                <span key={k} className={`ch-pair-slot ${k}`}>
                  <span className={`ch-pair-bar ${cls}`} style={bar(p[k])} />
                  <span className={`ch-pair-val${p[k] < 0 ? ' is-neg' : ''}`} style={lab(p[k])}>
                    {fmt(p[k])}
                  </span>
                </span>
              ))}
            </div>
            <span className="ch-col-lab">{p.label}</span>
          </div>
        ))}
      </div>
      <Legend items={[['s1', 'Profit after tax'], ['s2', 'Cash from operations']]} />
    </>
  )
}

// ── 6. Balance sheet (dumbbell: prior year end → latest) ───────────────

function Balance({ m }) {
  const lo = Math.min(0, ...m.items.flatMap((i) => [i.prev ?? 0, i.latest ?? 0]))
  const hi = Math.max(...m.items.flatMap((i) => [i.prev ?? 0, i.latest ?? 0]), 1)
  const x = (v) => pctOf(v, lo, hi)
  const fmt = (v) => formatFigure(v, m.currency, m.unit)
  return (
    <>
      <Legend items={[...(m.prevLabel ? [['s2', m.prevLabel]] : []), ['s1', m.latestLabel]]} />
      <div className="db-rows" role="list">
        {m.items.map((it) => {
          const label = BALANCE_ITEMS.find(([k]) => k === it.key)?.[1] || it.label
          const has = m.prevLabel && it.prev !== null
          const ch = has && it.prev !== 0 ? ((it.latest - it.prev) / Math.abs(it.prev)) * 100 : null
          const a = has ? Math.min(x(it.prev), x(it.latest)) : x(it.latest)
          const b = has ? Math.max(x(it.prev), x(it.latest)) : x(it.latest)
          return (
            <div
              key={it.key}
              role="listitem"
              className="db-row"
              data-t={`${label}: ${has ? `${formatAmount(it.prev, m.currency, m.unit)} → ` : ''}${formatAmount(it.latest, m.currency, m.unit)}`}
            >
              <div className="db-h">
                <span>{label}</span>
                <span>
                  {has && <>{fmt(it.prev)} → </>}
                  <b>{fmt(it.latest)}</b>
                  {ch !== null && <span className={ch > 0 ? 'u' : ch < 0 ? 'd' : undefined}> {signed(ch, 0)}%</span>}
                </span>
              </div>
              <div className="db" aria-hidden="true">
                {has && <span className="db-ln" style={{ left: `${a}%`, width: `${r1(b - a)}%` }} />}
                {has && <span className="db-dt s2" style={{ left: `${x(it.prev)}%` }} />}
                <span className="db-dt s1" style={{ left: `${x(it.latest)}%` }} />
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

// ── 7. Interest share (meters) ──────────────────────────────────────────

function InterestShare({ m }) {
  return (
    <div className="ch-meters" role="list">
      {m.rows.map((r) => (
        <div
          key={r.label}
          role="listitem"
          className="ch-meter"
          data-t={`${r.label}: finance cost ${formatAmount(r.finance, m.currency, m.unit)} of EBITDA ${formatAmount(r.ebitda, m.currency, m.unit)}`}
        >
          <span className="ch-meter-lab">{r.label}</span>
          <span className="ch-meter-track">
            <span className="ch-meter-fill s1" style={{ width: `${Math.max(0.5, Math.min(100, r1(r.pct)))}%` }} />
          </span>
          <span className="ch-meter-val">
            {formatPct(r.pct)}
            <span className="ch-meter-sub">
              {' '}
              {formatFigure(r.finance, m.currency, m.unit)} of {formatFigure(r.ebitda, m.currency, m.unit)}
            </span>
          </span>
        </div>
      ))}
    </div>
  )
}

// ── 8. KPI trend (small multiples) ──────────────────────────────────────

function KpiTrend({ m }) {
  return (
    <div className="ch-multi">
      {m.metrics.map((k) => {
        const vals = k.points.map((p) => p.value)
        const lo = k.line ? Math.min(...vals) : Math.min(0, ...vals)
        const hi = Math.max(...vals)
        const span = hi - lo || Math.abs(hi) || 1
        const pad = k.line ? span * 0.15 : 0
        const y = (v) => r1(4 + (1 - (v - (lo - pad)) / (span + 2 * pad)) * 92)
        const n = k.points.length
        const slot = 100 / n
        const x = (i) => r1(slot * i + slot / 2)
        const u = kpiUnit(k.unit)
        const first = k.points[0]
        const last = k.points[n - 1]
        return (
          <div key={k.key} className="ch-mini">
            <span className="ch-mini-lab">
              {k.label}
              {u.label && <span className="ch-tile-unit"> ({u.label})</span>}
            </span>
            <span className="ch-mini-val">{kpiFormat(last.value, k.unit, m.currency)}</span>
            <span className="ch-mini-plot">
            <svg className="ch-svg ch-mini-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              {k.line ? (
                <polyline className="ch-ln s1" points={k.points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />
              ) : (
                k.points.map((p, i) => {
                  const top = Math.min(y(p.value), y(Math.max(lo, 0)))
                  return (
                    <rect
                      key={p.label}
                      className={`${i === n - 1 ? 's1' : 's1 dim'}${p.value < 0 ? ' neg' : ''}`}
                      x={r1(slot * i + slot * 0.2)}
                      y={top}
                      width={r1(slot * 0.6)}
                      height={Math.max(0.8, r1(Math.abs(y(p.value) - y(Math.max(lo, 0)))))}
                    />
                  )
                })
              )}
            </svg>
            <span className="ch-mini-hits">
              {k.points.map((p) => (
                <span key={p.label} data-t={`${p.label}: ${kpiFormat(p.value, k.unit, m.currency)}${u.label ? ` ${u.label}` : ''}`} />
              ))}
            </span>
            </span>
            <span className="ch-mini-axis">
              <span>
                {first.label} {kpiFormat(first.value, k.unit, m.currency)}
              </span>
              <span>{last.label}</span>
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ── 9. Pipeline (firm solid, not firm hatched) ──────────────────────────

function Pipeline({ m }) {
  const fmt = (v) => kpiFormat(v, m.unit, m.currency)
  // Reported revenue is formatted like the financial tables; KPI values keep their own precision.
  const show = (it) => (it.kind === 'actual' ? formatFigure(it.value, m.currency, null) : fmt(it.value))
  const kindLabel = { firm: 'firm', not_firm: 'not yet firm', actual: 'reported revenue' }
  return (
    <>
      <div className="ch-hbars" role="list">
        {m.items.map((it, i) => (
          <div key={`${it.label}-${i}`} role="listitem" className={`ch-hrow is-${it.kind}`} data-t={`${it.label}: ${show(it)} (${kindLabel[it.kind]})`}>
            <span className="ch-hrow-lab">{it.label}</span>
            <span className="ch-hrow-bars">
              <span className="ch-hbar-line">
                <span className={`ch-hbar ${it.kind === 'firm' ? 's1' : it.kind === 'not_firm' ? 'soft' : 'neg'}`} style={{ width: `${Math.max(0.5, pctOf(Math.abs(it.value), 0, m.max))}%` }} />
                <span className="ch-hbar-val">{show(it)}</span>
              </span>
            </span>
          </div>
        ))}
      </div>
      <Legend
        items={[
          ...(m.items.some((i) => i.kind === 'firm') ? [['s1', t('legend_firm')]] : []),
          ...(m.items.some((i) => i.kind === 'not_firm') ? [['soft', t('legend_not_firm')]] : []),
          ...(m.withRevenue ? [['neg', 'Reported revenue']] : []),
        ]}
      />
    </>
  )
}

// ── 10. Ownership (donut of parts of 100% + promoter detail) ────────────

const SLOTS = ['c1', 'c2', 'c3', 'c4', 'c5']

/** Donut slices as SVG paths. parts: [{ label, pct, slot }] summing to ≤ 100. */
function Donut({ parts, center, sub, size = 180 }) {
  const c = size / 2
  const R = c - 4
  const r = R * 0.62
  const P = (rr, an) => `${r1(c + rr * Math.cos(an))},${r1(c + rr * Math.sin(an))}`
  const sweeps = parts.map((p) => (Math.min(100, p.pct) / 100) * Math.PI * 2)
  const starts = sweeps.map((_, i) => -Math.PI / 2 + sweeps.slice(0, i).reduce((x, y) => x + y, 0))
  const paths = parts.map((p, i) => {
    const sw = sweeps[i]
    const a = starts[i]
    const g = parts.length > 1 ? 0.012 : 0
    const s1 = a + g
    const s2 = a + Math.max(sw - g, g + 0.001)
    const large = s2 - s1 > Math.PI ? 1 : 0
    if (sw >= Math.PI * 2 - 0.001) {
      return { ...p, d: `M${P(R, -Math.PI / 2)}A${R},${R} 0 1 1 ${P(R, Math.PI * 1.5 - 0.0001)}L${P(r, Math.PI * 1.5 - 0.0001)}A${r},${r} 0 1 0 ${P(r, -Math.PI / 2)}Z` }
    }
    return { ...p, d: `M${P(R, s1)}A${R},${R} 0 ${large} 1 ${P(R, s2)}L${P(r, s2)}A${r},${r} 0 ${large} 0 ${P(r, s1)}Z` }
  })
  return (
    <svg className="donut" viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label={parts.map((p) => `${p.label} ${formatPct(p.pct)}`).join(', ')}>
      {paths.map((p) => (
        <path key={p.label} className={`fill-${p.slot}`} d={p.d} data-t={`${p.label}: ${formatPct(p.pct)}`} />
      ))}
      {center && (
        <text x={c} y={c} textAnchor="middle" className="donut-c">
          {center}
        </text>
      )}
      {sub && (
        <text x={c} y={r1(c + size / 9)} textAnchor="middle" className="donut-s">
          {sub}
        </text>
      )}
    </svg>
  )
}

function Ownership({ m }) {
  // At most 5 slices (5 series colours, never cycled); the rest fold into "Other".
  const segs = m.segments.slice()
  let parts = segs.slice(0, 5)
  if (segs.length > 5) {
    const rest = segs.slice(4)
    parts = [...segs.slice(0, 4), { key: 'other_fold', label: t('other'), pct: rest.reduce((a, s) => a + s.pct, 0) }]
  }
  parts = parts.map((p, i) => ({ ...p, slot: SLOTS[i] }))
  const promoter = m.segments.find((s) => s.key === 'promoter_insider')
  const maxP = Math.max(...m.promoters.map((p) => p.pct), 1)
  return (
    <>
      <p className="ch-asof">{t('as_of', { date: formatMonthYear(m.asOf) })}</p>
      <div className="own">
        <Donut parts={parts} center={promoter ? formatPct(promoter.pct) : null} sub={promoter ? t('promoters_sub') : null} />
        <ul className="ol">
          {parts.map((p) => (
            <li key={p.key}>
              <i className={`fill-bg-${p.slot}`} aria-hidden="true" />
              <span>
                {hasLabel(`cat_${p.key}`) ? t(`cat_${p.key}`) : p.label}
                {p.key === 'promoter_insider' && m.pledged !== null && <span className="ch-muted"> · {t('pledged_part', { pct: formatPct(m.pledged) })}</span>}
              </span>
              <b>{formatPct(p.pct)}</b>
            </li>
          ))}
          {m.ofWhich.map((o) => (
            <li key={o.key} className="ch-muted">
              <i aria-hidden="true" />
              <span>{o.label}</span>
              <span>{formatPct(o.pct)}</span>
            </li>
          ))}
        </ul>
      </div>
      {m.promoters.length > 0 && (
        <div className="ch-promoters">
          <h4 className="ch-sub">{t('promoter_holders')}</h4>
          <div className="ch-hbars" role="list">
            {m.promoters.map((p) => (
              <div key={p.name} role="listitem" className="ch-hrow" data-t={`${p.name}: ${formatPct(p.pct)} (${formatMonthYear(p.asOf)})`}>
                <span className="ch-hrow-lab">{p.name}</span>
                <span className="ch-hrow-bars">
                  <span className="ch-hbar-line">
                    <span className="ch-hbar s1" style={{ width: `${Math.max(0.5, pctOf(p.pct, 0, maxP))}%` }} />
                    <span className="ch-hbar-val">{formatPct(p.pct, 2)}</span>
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

// ── 12. Segment mix (100% stacked bars, one per period) ─────────────────

function SegmentMix({ m }) {
  const slot = (name) => SLOTS[m.names.indexOf(name)] || 'c5'
  return (
    <>
      <ul className="ch-legend">
        {m.names.map((nm) => (
          <li key={nm}>
            <span className={`ch-key fill-bg-${slot(nm)}`} aria-hidden="true" />
            {nm}
          </li>
        ))}
      </ul>
      <div className="mix-rows" role="list">
        {m.periods.map((p) => (
          <div key={p.label} role="listitem" className="mix-row">
            <span className="mix-lab">{p.label}</span>
            <span className="mix-bar">
              {p.parts
                .filter((x) => x.pct > 0)
                .map((x) => (
                  <span
                    key={x.name}
                    className={`mix-seg fill-bg-${slot(x.name)}`}
                    style={{ width: `${r1(x.pct)}%` }}
                    data-t={`${p.label} · ${x.name}: ${formatPct(x.pct)} (${formatFigure(x.value, m.currency, m.unit)})`}
                  />
                ))}
            </span>
            <span className="mix-vals">
              {p.parts
                .filter((x) => x.pct > 0)
                .map((x) => `${x.name} ${formatPct(x.pct, 0)}`)
                .join(' · ')}
            </span>
          </div>
        ))}
      </div>
    </>
  )
}

// ── 13. Target progress (meters) ────────────────────────────────────────

function TargetProgress({ m }) {
  return (
    <div className="ch-meters" role="list">
      {m.items.map((t) => (
        <div
          key={t.key}
          role="listitem"
          className="ch-meter"
          data-t={`${t.label}: ${kpiFormat(t.actual, t.unit, m.currency)} of ${kpiFormat(t.target, t.unit, m.currency)}`}
        >
          <span className="ch-meter-lab">{t.label}</span>
          <span className="ch-meter-track">
            <span className="ch-meter-fill s3" style={{ width: `${Math.max(0.5, Math.min(100, r1(t.pct)))}%` }} />
          </span>
          <span className="ch-meter-val">
            {formatPct(t.pct, 0)}
            <span className="ch-meter-sub">
              {' '}
              {kpiFormat(t.actual, t.unit, m.currency)} ({t.actualLabel}) of {t.targetLabel.toLowerCase()} {kpiFormat(t.target, t.unit, m.currency)}
              {kpiUnit(t.unit).label ? ` ${kpiUnit(t.unit).label}` : ''}
            </span>
          </span>
        </div>
      ))}
    </div>
  )
}

// ── 11. Timeline (dots) ─────────────────────────────────────────────────

function TimelineDots({ m }) {
  return (
    <ol className="ch-tl">
      {m.events.map((e, i) => (
        <li key={`${e.when}-${i}`}>
          <span className="ch-tl-dot" aria-hidden="true" />
          {e.when && <span className="ch-tl-when">{e.when}</span>}
          <span className="ch-tl-what">{e.title}</span>
        </li>
      ))}
    </ol>
  )
}

const BODIES = {
  kpi_strip: Tape,
  revenue_quarters: RevenueQuarters,
  margins: Margins,
  where_100: Where100,
  profit_vs_cash: ProfitVsCash,
  balance: Balance,
  interest_share: InterestShare,
  kpi_trend: KpiTrend,
  pipeline: Pipeline,
  ownership: Ownership,
  timeline: TimelineDots,
  segment_mix: SegmentMix,
  target_progress: TargetProgress,
}
