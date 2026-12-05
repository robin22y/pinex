/**
 * KeyMetrics — sector key metrics (AUM, NIM, GNPA for a lender …) from
 * study_kpi_periods: metrics as rows, periods as columns, latest first.
 * Value + unit; "—" when a metric has no figure for a period. Renders
 * nothing when the study has no key metrics.
 *
 * Units: '%', 'x' and 'bps' follow each value; a unit such as 'INR million'
 * is shown once next to the metric name (see kpiUnit in format.js).
 */
import { kpiRows, kpiTable } from './data.js'
import { DASH, fiscalLabel, formatNumber, givenDecimals, kpiUnit, toNum, usesIndianGrouping } from './format.js'
import { Section, SourceRef } from './primitives.jsx'
import { ChartsThenNumbers } from './charts/Charts.jsx'

export default function KeyMetrics({ title, kpi_periods, currency, sourceNumbers, charts, ctx, periods = 8 }) {
  const rows = kpiRows({ kpi_periods })
  if (!rows.length) return null
  const t = kpiTable(rows, Math.max(1, periods))
  if (!t.metrics.length || !t.periods.length) return null

  return (
    <Section id="key-metrics" title={title}>
      <ChartsThenNumbers charts={charts} ctx={ctx}>
      <div className="st-table-wrap">
        <table>
          <caption>Key operating figures as the company reports them, latest period first. Annual columns cover the fiscal year; quarterly columns, the quarter.</caption>
          <thead>
            <tr>
              <th scope="col">Metric</th>
              {t.periods.map((p) => (
                <th key={p.key} scope="col">
                  {fiscalLabel(p)}
                  <SourceRef id={p.source_id} sourceNumbers={sourceNumbers} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.metrics.map((m) => {
              const unit = kpiUnit(m.unit)
              const cells = t.periods.map((p) => t.get(m.key, p.key))
              const decimals = Math.max(0, ...cells.filter(Boolean).map((r) => givenDecimals(r.value)))
              const indian = /^INR\b/i.test(m.unit || '') || usesIndianGrouping(currency)
              return (
                <tr key={m.key}>
                  <th scope="row">
                    {m.label}
                    {unit.label && <span className="st-unit"> ({unit.label})</span>}
                  </th>
                  {cells.map((r, i) => {
                    if (!r || toNum(r.value) === null) return <td key={t.periods[i].key}>{DASH}</td>
                    const own = (r.unit ?? null) === (m.unit ?? null) ? unit : kpiUnit(r.unit)
                    const extra = own === unit ? '' : own.label ? ` ${own.label}` : ''
                    return (
                      <td key={t.periods[i].key}>
                        {formatNumber(r.value, { indian, decimals })}
                        {own.suffix}
                        {extra}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      </ChartsThenNumbers>
    </Section>
  )
}
