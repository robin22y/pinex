/**
 * charts/dials.js — the dial row, the key-figures tape and the header facts
 * of the terminal study page. Pure; imports only series.js / format.js /
 * model.js (no data.js, no labels.js).
 *
 * Dials: study.dials (study_dials rows, studies_v9_dials.sql) when the study
 * has any; otherwise defaults generated from the data (defaultDials). The
 * admin "Generate defaults" button saves the same defaults as editable rows.
 */
import { arr, financialSeries, hasText, kpiRows, latestRevisions, monthIndex, shKey } from '../series.js'
import { currencySymbol, fiscalLabel, formatDateEn, formatFigure, formatMonthYearEn, formatNumber, formatPct, givenDecimals, kpiUnit, toNum } from '../format.js'
import { CHART_KEYS } from './keys.js'
import { BRAND } from '../../../brand.js'

const n = toNum
const MINUS = '−'
export const DIAL_CODE_RE = /^[A-Z0-9]{2,5}$/
export const RING_KINDS = ['share', 'negative', 'none']
export const MAX_DIALS = 8

const UNIT_SHORT = { crore: 'cr', million: 'mn', billion: 'bn', lakh: 'lakh', thousand: 'k' }

function units(study, row) {
  const c = study?.company || {}
  const currency = row?.currency || c.reporting_currency || null
  const unit = row?.unit || c.reporting_unit || null
  const sym = currencySymbol(currency).trim()
  return { currency, unit, label: [sym, UNIT_SHORT[unit] || unit].filter(Boolean).join(' ') }
}
const fig = (v, u) => formatFigure(v, u.currency, u.unit)
const signedPct = (p) => `${p > 0 ? '+' : p < 0 ? MINUS : ''}${formatPct(Math.abs(p), Math.abs(p) >= 100 ? 0 : 1)}`
const clamp01 = (v) => Math.max(0, Math.min(1, v))

function backBy(series, row, months) {
  const target = monthIndex(row.period_end) - months
  return series.find((r) => monthIndex(r.period_end) === target) || null
}

/** Fiscal year end (month index) of the year that contains `iso`. */
function fyEndIndex(iso, fyEndMonth) {
  const i = monthIndex(iso)
  if (i === null) return null
  let e = i
  while (((e - 1) % 12) + 1 !== fyEndMonth) e++
  return e
}

/** Revenue so far in the current fiscal year vs the last full year, when every quarter is on file. */
function revenueYtd(study, q, fy) {
  const latest = q[q.length - 1]
  const fyEnd = Number(study?.company?.fiscal_year_end_month) || 3
  const end = fyEndIndex(latest.period_end, fyEnd)
  if (end === null) return null
  const prevEnd = end - 12
  const inYear = q.filter((r) => monthIndex(r.period_end) > prevEnd && monthIndex(r.period_end) <= monthIndex(latest.period_end))
  const expected = Math.round((monthIndex(latest.period_end) - prevEnd) / 3)
  if (inYear.length !== expected || inYear.some((r) => n(r.revenue) === null)) return null
  const last = fy.find((r) => monthIndex(r.period_end) === prevEnd && n(r.revenue) > 0)
  if (!last) return null
  const ytd = inYear.reduce((a, r) => a + n(r.revenue), 0)
  const label = expected === 2 ? 'H1' : expected === 4 ? 'Full year' : `${expected} quarters`
  return { ytd, quarters: expected, label, last }
}

// ── Default dials ───────────────────────────────────────────────────────

export function defaultDials(study) {
  const q = financialSeries(study?.financial_periods, 'Q')
  const fy = financialSeries(study?.financial_periods, 'FY')
  const out = []
  const push = (d) => out.push({ ring_value: null, ring_kind: 'none', color_slot: 1, sub_text: null, note: null, source_id: null, ...d })

  // REV — latest quarter revenue; ring = year to date vs last full year.
  const rq = q.filter((r) => n(r.revenue) !== null)
  if (rq.length) {
    const r = rq[rq.length - 1]
    const u = units(study, r)
    const ago = backBy(q, r, 12)
    const g = ago && n(ago.revenue) > 0 ? ((n(r.revenue) - n(ago.revenue)) / n(ago.revenue)) * 100 : null
    const ytd = revenueYtd(study, rq, fy)
    const share = ytd ? ytd.ytd / n(ytd.last.revenue) : null
    push({
      code: 'REV',
      label: `Revenue ${fiscalLabel(r)}, ${u.label}`,
      value_text: fig(r.revenue, u),
      sub_text: g === null ? fiscalLabel(r) : `${signedPct(g)} YoY`,
      ring_kind: share === null ? 'none' : 'share',
      ring_value: share === null ? null : clamp01(share),
      color_slot: 1,
      chart_key: 'revenue_quarters',
      note: share === null
        ? `Revenue for ${fiscalLabel(r)}${g === null ? '' : `, ${signedPct(g)} from ${fiscalLabel(ago)}`}. No ring: the quarters of this fiscal year are not all on file.`
        : `Revenue for ${fiscalLabel(r)}${g === null ? '' : `, ${signedPct(g)} from ${fiscalLabel(ago)}`}. The ring shows revenue so far this fiscal year (${ytd.label}, ${fig(ytd.ytd, u)}) against ${fiscalLabel(ytd.last)} full-year revenue of ${fig(ytd.last.revenue, u)}: ${formatPct(share * 100, 0)}.`,
      source_id: r.source_id || null,
    })
  }

  // MRGN — EBITDA margin of the latest quarter; ring = the margin.
  const mq = q.filter((r) => n(r.ebitda) !== null && n(r.revenue) > 0)
  if (mq.length) {
    const r = mq[mq.length - 1]
    const m = (n(r.ebitda) / n(r.revenue)) * 100
    const ago = backBy(q, r, 12)
    const pm = ago && n(ago.ebitda) !== null && n(ago.revenue) > 0 ? (n(ago.ebitda) / n(ago.revenue)) * 100 : null
    push({
      code: 'MRGN',
      label: `EBITDA margin ${fiscalLabel(r)}`,
      value_text: formatPct(m),
      sub_text: pm === null ? fiscalLabel(r) : `from ${formatPct(pm)}`,
      ring_kind: m < 0 ? 'negative' : 'share',
      ring_value: m < 0 ? null : clamp01(m / 100),
      color_slot: 1,
      chart_key: 'margins',
      note: `EBITDA as a share of revenue in ${fiscalLabel(r)}${pm === null ? '' : `, against ${formatPct(pm)} in ${fiscalLabel(ago)}`}. ${m < 0 ? 'A red ring marks a negative figure.' : 'The ring shows the margin on a 0–100% scale.'} ${BRAND.calcLabel}.`,
      source_id: r.source_id || null,
    })
  }

  // CFO — latest fiscal year operating cash flow; red ring when negative,
  // otherwise ring = cash from operations ÷ EBITDA (cash conversion).
  const cf = fy.filter((r) => n(r.cfo) !== null)
  if (cf.length) {
    const r = cf[cf.length - 1]
    const u = units(study, r)
    const v = n(r.cfo)
    const conv = v >= 0 && n(r.ebitda) > 0 ? v / n(r.ebitda) : null
    push({
      code: 'CFO',
      label: `Operating cash flow ${fiscalLabel(r)}, ${u.label}`,
      value_text: fig(v, u),
      sub_text: fiscalLabel(r),
      ring_kind: v < 0 ? 'negative' : conv === null ? 'none' : 'share',
      ring_value: v < 0 || conv === null ? null : clamp01(conv),
      color_slot: 1,
      chart_key: 'profit_vs_cash',
      note:
        v < 0
          ? `Cash from operations was negative in ${fiscalLabel(r)}. A red ring marks a negative figure.`
          : conv === null
            ? `Cash from operations in ${fiscalLabel(r)}. No ring: EBITDA is not on file.`
            : `Cash from operations in ${fiscalLabel(r)}. The ring shows it as a share of EBITDA (${fig(r.ebitda, u)}): ${formatPct(conv * 100, 0)}${conv >= 1 ? ' or more' : ''}. ${BRAND.calcLabel}.`,
      source_id: r.source_id || null,
    })
  }

  // DEBT — borrowings at the latest year end; ring = debt ÷ (debt + equity).
  const db = fy.filter((r) => n(r.total_debt) !== null)
  if (db.length) {
    const r = db[db.length - 1]
    const u = units(study, r)
    const d = n(r.total_debt)
    const share = n(r.equity) > 0 && d >= 0 ? d / (d + n(r.equity)) : null
    push({
      code: 'DEBT',
      label: `Borrowings ${formatMonthYearEn(r.period_end)}, ${u.label}`,
      value_text: fig(d, u),
      sub_text: formatMonthYearEn(r.period_end),
      ring_kind: share === null ? 'none' : 'share',
      ring_value: share,
      color_slot: 2,
      chart_key: 'balance',
      note:
        share === null
          ? `Total borrowings at ${formatMonthYearEn(r.period_end)}. No ring: equity is not on file.`
          : `Total borrowings at ${formatMonthYearEn(r.period_end)}, against equity of ${fig(r.equity, u)}. The ring shows debt as a share of debt plus equity: ${formatPct(share * 100, 0)}. ${BRAND.calcLabel}.`,
      source_id: r.source_id || null,
    })
  }

  // INT — finance cost ÷ EBITDA, latest quarter (else latest year).
  const ok = (r) => n(r.finance_cost) !== null && n(r.ebitda) > 0
  const ir = [...q].reverse().find(ok) || [...fy].reverse().find(ok)
  if (ir) {
    const u = units(study, ir)
    const p = n(ir.finance_cost) / n(ir.ebitda)
    push({
      code: 'INT',
      label: `Interest ÷ EBITDA ${fiscalLabel(ir)}`,
      value_text: formatPct(p * 100, 0),
      sub_text: fiscalLabel(ir),
      ring_kind: 'share',
      ring_value: clamp01(p),
      color_slot: 2,
      chart_key: 'interest_share',
      note: `Finance cost of ${fig(ir.finance_cost, u)} against EBITDA of ${fig(ir.ebitda, u)} in ${fiscalLabel(ir)}. The ring shows the share${p > 1 ? ' (full: interest is more than EBITDA)' : ''}. ${BRAND.calcLabel}.`,
      source_id: ir.source_id || null,
    })
  }

  // HDS — promoter holding; ring = the holding.
  const sh = latestRevisions(arr(study?.shareholding).filter((r) => r?.period_end && r?.category === 'promoter_insider'), shKey).filter((r) => n(r.pct) !== null)
  if (sh.length) {
    const r = sh.sort((a, b) => String(a.period_end).localeCompare(String(b.period_end)))[sh.length - 1]
    const pledged = n(r.pledged_pct)
    push({
      code: 'HDS',
      label: `Promoter holding ${formatMonthYearEn(r.period_end)}`,
      value_text: formatPct(n(r.pct)),
      sub_text: formatMonthYearEn(r.period_end),
      ring_kind: 'share',
      ring_value: clamp01(n(r.pct) / 100),
      color_slot: 5,
      chart_key: 'ownership',
      note: `Promoters and the promoter group held ${formatPct(n(r.pct))} of the shares at ${formatMonthYearEn(r.period_end)}${pledged > 0 ? `; ${formatPct(pledged)} of that holding was pledged` : ''}. The ring shows the holding.`,
      source_id: r.source_id || null,
    })
  }

  // Headline key metrics (latest row flagged is_headline).
  const rows = kpiRows(study)
  const taken = new Set(out.map((d) => d.code))
  const byMetric = new Map()
  for (const r of rows.slice().sort((a, b) => String(a.period_end).localeCompare(String(b.period_end)))) byMetric.set(r.metric_key, r)
  const heads = [...byMetric.values()].filter((r) => r.is_headline).sort((a, b) => (n(a.sort_order) ?? 0) - (n(b.sort_order) ?? 0))
  let slot = 3
  for (const r of heads) {
    const code = kpiCode(r.metric_key, taken)
    if (!code) continue
    taken.add(code)
    const u = kpiUnit(r.unit)
    const pct = String(r.unit || '').trim() === '%'
    const firm = r.kind === 'firm' || r.kind === 'not_firm'
    push({
      code,
      label: `${r.label || r.metric_key} ${fiscalLabel(r)}${u.label ? `, ${u.label}` : ''}`,
      value_text: `${formatNumber(r.value, { decimals: Math.min(2, givenDecimals(r.value)) })}${u.suffix}`,
      sub_text: fiscalLabel(r),
      ring_kind: pct && n(r.value) >= 0 && n(r.value) <= 100 ? 'share' : 'none',
      ring_value: pct && n(r.value) >= 0 && n(r.value) <= 100 ? n(r.value) / 100 : null,
      color_slot: slot,
      chart_key: firm ? 'pipeline' : 'kpi_trend',
      note: `${r.label || r.metric_key} as the company reports it for ${fiscalLabel(r)}.${pct ? ' The ring shows the figure on a 0–100% scale.' : ''}`,
      source_id: r.source_id || null,
    })
    slot = slot === 3 ? 4 : 3
  }
  return out.slice(0, MAX_DIALS).map((d, i) => ({ ...d, sort_order: i + 1 }))
}

/** 'capacity_util' → 'CAP', unique against `taken`. */
function kpiCode(key, taken) {
  const parts = String(key || '').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean)
  const tries = [
    parts.map((p) => p[0]).join('').slice(0, 5),
    (parts[0] || '').slice(0, 4),
    (parts[0] || '').slice(0, 3) + (parts[1] || '').slice(0, 1),
    parts.join('').slice(0, 5),
  ]
  for (const t of tries) if (DIAL_CODE_RE.test(t) && !taken.has(t)) return t
  for (let i = 2; i < 10; i++) {
    const t = `${(parts[0] || 'K').slice(0, 3)}${i}`
    if (DIAL_CODE_RE.test(t) && !taken.has(t)) return t
  }
  return null
}

/** The dials the page shows: the editor's rows, else the defaults. */
export function studyDials(study) {
  const rows = arr(study?.dials)
    .filter((d) => d && DIAL_CODE_RE.test(String(d.code || '')) && hasText(d.label) && hasText(d.value_text))
    .slice()
    .sort((a, b) => (n(a.sort_order) ?? 0) - (n(b.sort_order) ?? 0))
  // On a translated page (study.__lang, set by i18n.applyTranslations) the
  // generated default dials are English: mark them so they render lang="en".
  const generated = !rows.length && study?.__lang && study.__lang !== 'en'
  const list = rows.length ? rows : defaultDials(study)
  const seen = new Set()
  return list
    .filter((d) => (seen.has(d.code) ? false : seen.add(d.code)))
    .slice(0, MAX_DIALS)
    .map((d) => {
      const kind = RING_KINDS.includes(d.ring_kind) ? d.ring_kind : 'share'
      const rv = n(d.ring_value)
      return {
        code: d.code,
        label: d.label.trim(),
        value_text: d.value_text.trim(),
        sub_text: hasText(d.sub_text) ? d.sub_text.trim() : null,
        ring_kind: kind === 'share' && rv === null ? 'none' : kind,
        ring_value: rv === null ? null : clamp01(rv),
        color_slot: Math.min(5, Math.max(1, n(d.color_slot) || 1)),
        chart_key: CHART_KEYS.includes(d.chart_key) ? d.chart_key : null,
        note: hasText(d.note) ? d.note.trim() : null,
        source_id: d.source_id || null,
        ...(generated ? { __en: ['label', 'sub_text', 'note'] } : d.__en ? { __en: d.__en } : {}),
      }
    })
}

/** Upper-case label cut at a word boundary (≤ 18 characters, never mid-word unless one word is longer). */
function tapeLabel(text) {
  const words = String(text).toUpperCase().split(/\s+/).filter(Boolean)
  let out = ''
  for (const w of words) {
    if (!out) out = w
    else if (out.length + 1 + w.length <= 18) out += ` ${w}`
    else break
  }
  return out.slice(0, 18)
}

// ── Key-figures tape ────────────────────────────────────────────────────

/** 6–10 figures from the latest periods: { code, value, change: { text, dir } | null }. Never price data. */
export function tapeItems(study) {
  const q = financialSeries(study?.financial_periods, 'Q')
  const fy = financialSeries(study?.financial_periods, 'FY')
  const items = []
  const yoy = (now, then) => {
    if (n(now) === null || n(then) === null || n(then) === 0) return null
    const p = ((n(now) - n(then)) / Math.abs(n(then))) * 100
    return { text: signedPct(p), dir: p > 0 ? 'up' : p < 0 ? 'dn' : null }
  }
  const short = (r) => String(fiscalLabel(r)).replace(/\s*FY\d+$/, '').toUpperCase() || 'Q'
  const lq = q[q.length - 1]
  if (lq) {
    const u = units(study, lq)
    const ago = backBy(q, lq, 12)
    for (const [k, code] of [['revenue', 'REV'], ['ebitda', 'EBITDA'], ['pat', 'PAT']]) {
      if (n(lq[k]) !== null) items.push({ code: `${code} ${short(lq)}`, value: fig(lq[k], u), change: yoy(lq[k], ago?.[k]) })
    }
    const ytd = revenueYtd(study, q.filter((r) => n(r.revenue) !== null), fy)
    if (ytd && ytd.quarters > 1 && ytd.quarters < 4) {
      const prevYtd = q.filter((r) => monthIndex(r.period_end) > monthIndex(ytd.last.period_end) - 12 && monthIndex(r.period_end) <= monthIndex(lq.period_end) - 12)
      const prev = prevYtd.length === ytd.quarters && prevYtd.every((r) => n(r.revenue) !== null) ? prevYtd.reduce((a, r) => a + n(r.revenue), 0) : null
      items.push({ code: `REV ${ytd.quarters === 2 ? 'H1' : `${ytd.quarters}Q`}`, value: fig(ytd.ytd, u), change: yoy(ytd.ytd, prev) })
    }
  }
  const lf = fy[fy.length - 1]
  if (lf) {
    const u = units(study, lf)
    const prev = fy.length > 1 ? fy[fy.length - 2] : null
    const yr = String(fiscalLabel(lf)).toUpperCase()
    if (n(lf.revenue) !== null) items.push({ code: `REV ${yr}`, value: fig(lf.revenue, u), change: yoy(lf.revenue, prev?.revenue) })
    if (n(lf.cfo) !== null) items.push({ code: `OCF ${yr}`, value: fig(lf.cfo, u), change: null, neg: n(lf.cfo) < 0 })
    const end = formatMonthYearEn(lf.period_end).toUpperCase().replace(' 20', '')
    if (n(lf.total_debt) !== null) items.push({ code: `DEBT ${end}`, value: fig(lf.total_debt, u), change: yoy(lf.total_debt, prev?.total_debt) })
  }
  const byMetric = new Map()
  for (const r of kpiRows(study).slice().sort((a, b) => String(a.period_end).localeCompare(String(b.period_end)))) byMetric.set(r.metric_key, r)
  const kp = [...byMetric.values()].filter((r) => r.is_headline || r.kind === 'firm').sort((a, b) => (n(a.sort_order) ?? 0) - (n(b.sort_order) ?? 0))
  for (const r of kp) {
    const u = kpiUnit(r.unit)
    items.push({
      code: tapeLabel(r.label || r.metric_key),
      value: `${formatNumber(r.value, { decimals: Math.min(2, givenDecimals(r.value)) })}${u.suffix}`,
      change: null,
    })
  }
  const shown = items.slice(0, 10)
  return shown.length >= 2 ? shown : []
}

// ── Header facts ────────────────────────────────────────────────────────

/** "Q2 FY27 · 4 Nov 2026": latest quarter label + the newest source document date. */
export function lastFiling(study) {
  const dates = arr(study?.sources).map((s) => s?.document_date).filter(Boolean).sort()
  const date = dates[dates.length - 1]
  const all = financialSeries(study?.financial_periods, 'Q')
  const lq = all[all.length - 1] || financialSeries(study?.financial_periods, 'FY').slice(-1)[0]
  const parts = [lq ? fiscalLabel(lq) : null, date ? formatDateEn(date) : null].filter(Boolean)
  return parts.length ? parts.join(' · ') : null
}

/** "Consolidated · ₹ crore" from the latest financial row. */
export function basisLabel(study) {
  const rows = arr(study?.financial_periods).filter((r) => r?.period_end)
  const latest = rows.sort((a, b) => String(a.period_end).localeCompare(String(b.period_end)))[rows.length - 1]
  const c = study?.company || {}
  const basis = latest?.basis === 'standalone' ? 'Standalone' : latest ? 'Consolidated' : null
  const u = [currencySymbol(latest?.currency || c.reporting_currency).trim(), latest?.unit || c.reporting_unit].filter(Boolean).join(' ')
  const out = [basis, u].filter(Boolean)
  return out.length ? out.join(' · ') : null
}
