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
 * data-t carries the hover text for the tooltip script (tooltip.js).
 * Colours come from CSS classes (--s1, --s2, --neg in study.css).
 */
import { Fragment } from 'react'
import { defaultChartText } from './text.js'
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
const arrow = (up) => (up ? '▲' : '▼')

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
  const tail = computed ? ' Calculations by PineX.' : ''
  if (!list.length) return <figcaption className="ch-src">Source: company filings.{tail}</figcaption>
  const shown = list.slice(0, 3)
  return (
    <figcaption className="ch-src">
      {list.length > 1 ? 'Sources' : 'Source'}:{' '}
      {shown.map((id, i) => (
        <Fragment key={id}>
          {i > 0 && '; '}
          <a href={`#src-${id}`}>
            [{nums.get(id)}]{ctx.sourceTitles?.get(id) ? ` ${ctx.sourceTitles.get(id)}` : ''}
          </a>
        </Fragment>
      ))}
      {list.length > shown.length && ` and ${list.length - shown.length} more`}.{tail}
    </figcaption>
  )
}

const COMPUTED = new Set(['margins', 'where_100', 'interest_share', 'kpi_strip'])

/** One chart: heading, dek, the chart, source caption. */
export function ChartFigure({ chart, ctx, bare = false }) {
  const Body = BODIES[chart.key]
  if (!Body) return null
  const def = defaultChartText(chart.key, chart.model)
  const title = chart.title || def.title
  const dek = chart.dek ?? def.dek
  return (
    <figure className={`ch ch-${chart.key.replace(/_/g, '-')}`} data-chart={chart.key}>
      {!bare && <h3 className="ch-title">{title}</h3>}
      {dek && <p className="ch-dek">{dek}</p>}
      <Body m={chart.model} ctx={ctx} />
      <SourceLine ids={chart.model.sourceIds} ctx={ctx} computed={COMPUTED.has(chart.key)} />
    </figure>
  )
}

export function ChartList({ charts, ctx }) {
  if (!charts?.length) return null
  return (
    <div className="ch-list">
      {charts.map((c) => (
        <ChartFigure key={c.key} chart={c} ctx={ctx} />
      ))}
    </div>
  )
}

/** Charts first, then the existing table collapsed under "See the numbers". */
export function ChartsThenNumbers({ charts, ctx, children, summary = 'See the numbers' }) {
  if (!charts?.length) return children
  return (
    <>
      <ChartList charts={charts} ctx={ctx} />
      <details className="ch-numbers">
        <summary>{summary}</summary>
        {children}
      </details>
    </>
  )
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

// ── 1. KPI strip ────────────────────────────────────────────────────────

function KpiStrip({ m }) {
  const value = (t) =>
    t.kind === 'amount' ? formatAmount(t.value, t.currency, t.unit) : t.kind === 'pct' ? formatPct(t.value) : kpiFormat(t.value, t.unit)
  const delta = (t) => {
    const d = t.delta
    if (!d) return null
    if (d.pct !== undefined) return `${arrow(d.pct >= 0)} ${formatPct(Math.abs(d.pct))} ${d.text}`
    const from = t.kind === 'amount' ? formatAmount(d.from, t.currency, t.unit) : t.kind === 'pct' ? formatPct(d.from) : kpiFormat(d.from, d.unit)
    return `${d.from === t.value ? '' : `${arrow(d.up)} `}from ${from} in ${d.fromLabel}`
  }
  return (
    <ul className={`ch-tiles ch-tiles-${m.tiles.length}`}>
      {m.tiles.map((t) => {
        const unitLabel = t.kind === 'kpi' ? kpiUnit(t.unit).label : ''
        return (
          <li key={t.label} className="ch-tile">
            <span className="ch-tile-label">{t.label}</span>
            <span className="ch-tile-value">
              {value(t)}
              {unitLabel && <span className="ch-tile-unit"> {unitLabel}</span>}
            </span>
            {t.delta && <span className="ch-tile-delta">{delta(t)}</span>}
          </li>
        )
      })}
    </ul>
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

// ── 6. Balance sheet (paired horizontal bars) ───────────────────────────

function Balance({ m }) {
  const w = (v) => `${Math.max(0.5, pctOf(Math.abs(v), 0, m.max))}%`
  const fmt = (v) => formatFigure(v, m.currency, m.unit)
  const rows = m.items.map((it) => ({ ...it, label: BALANCE_ITEMS.find(([k]) => k === it.key)?.[1] || it.label }))
  return (
    <>
      <div className="ch-hbars" role="list">
        {rows.map((it) => (
          <div key={it.key} role="listitem" className="ch-hrow">
            <span className="ch-hrow-lab">{it.label}</span>
            <span className="ch-hrow-bars">
              {m.prevLabel && it.prev !== null && (
                <span className="ch-hbar-line" data-t={`${it.label}, ${m.prevLabel}: ${formatAmount(it.prev, m.currency, m.unit)}`}>
                  <span className={`ch-hbar ${it.prev < 0 ? 'neg' : 's2'}`} style={{ width: w(it.prev) }} />
                  <span className="ch-hbar-val">{fmt(it.prev)}</span>
                </span>
              )}
              <span className="ch-hbar-line" data-t={`${it.label}, ${m.latestLabel}: ${formatAmount(it.latest, m.currency, m.unit)}`}>
                <span className={`ch-hbar ${it.latest < 0 ? 'neg' : 's1'}`} style={{ width: w(it.latest) }} />
                <span className="ch-hbar-val">{fmt(it.latest)}</span>
              </span>
            </span>
          </div>
        ))}
      </div>
      <Legend items={[...(m.prevLabel ? [['s2', m.prevLabel]] : []), ['s1', m.latestLabel]]} />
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
          ...(m.items.some((i) => i.kind === 'firm') ? [['s1', 'Firm']] : []),
          ...(m.items.some((i) => i.kind === 'not_firm') ? [['soft', 'Not yet firm']] : []),
          ...(m.withRevenue ? [['neg', 'Reported revenue']] : []),
        ]}
      />
    </>
  )
}

// ── 10. Ownership (stacked bar + promoter detail) ───────────────────────

function Ownership({ m }) {
  const maxP = Math.max(...m.promoters.map((p) => p.pct), 1)
  return (
    <>
      <p className="ch-asof">As of {formatMonthYear(m.asOf)}</p>
      <div className="ch-stack" aria-hidden="true">
        {m.segments.map((s) => (
          <span key={s.key} className={`ch-seg ${s.tone}`} style={{ width: `${r1(s.pct)}%` }} data-t={`${s.label}: ${formatPct(s.pct)}`} />
        ))}
      </div>
      <ul className="ch-stack-legend">
        {m.segments.map((s) => (
          <li key={s.key}>
            <span className={`ch-key ${s.tone}`} aria-hidden="true" />
            {s.label} <b>{formatPct(s.pct)}</b>
            {s.key === 'promoter_insider' && m.pledged !== null && <span className="ch-muted"> · {formatPct(m.pledged)} of it pledged</span>}
          </li>
        ))}
        {m.ofWhich.map((o) => (
          <li key={o.key} className="ch-muted">
            {o.label} {formatPct(o.pct)}
          </li>
        ))}
      </ul>
      {m.promoters.length > 0 && (
        <div className="ch-promoters">
          <h4 className="ch-sub">Promoter holders</h4>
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
  kpi_strip: KpiStrip,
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
}
