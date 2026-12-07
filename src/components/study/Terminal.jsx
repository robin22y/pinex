/**
 * Terminal.jsx — the pieces of the terminal study page (Phase 7 revised):
 * header bar, headline + key-figures tape, dial row with drawers, story
 * chapters with SEE DATA chips, and the DATA grid of panels.
 *
 * Pure and props-only (SSR). Everything a drawer shows with JS on is also
 * on the page with JS off: drawers are server-rendered (hidden ones are
 * shown by a <noscript> style) and every chart lives in its panel. The
 * inline script (charts/terminal.js) only toggles, clones and scrolls.
 */
import { Markdown } from './markdown.jsx'
import { fySeries, hasText } from './data.js'
import { formatDate } from './format.js'
import { BYLINE } from './labels.js'
import { enAttr, t, uiLang } from './uiText.js'
import { Panel, PlainPanel, Tape } from './charts/Charts.jsx'
import { basisLabel, lastFiling } from './charts/dials.js'
import FinancialHistory from './FinancialHistory.jsx'
import LatestQuarter, { LatestNote } from './LatestQuarter.jsx'
import KeyMetrics from './KeyMetrics.jsx'
import SegmentTable from './SegmentTable.jsx'
import ShareholdingTable from './ShareholdingTable.jsx'
import OwnershipChanges from './OwnershipChanges.jsx'
import Timeline from './Timeline.jsx'

const pad2 = (i) => String(i).padStart(2, '0')

// ── Header bar + headline ───────────────────────────────────────────────

/**
 * "English | മലയാളം": links: [{ lang, name, href, current }]. Renders
 * nothing unless another language version exists (2+ links).
 */
export function LangSwitch({ links }) {
  if (!links || links.length < 2) return null
  return (
    <nav className="lsw" aria-label={t('language')}>
      {links.map((l, i) => (
        <span key={l.lang}>
          {i > 0 && <span aria-hidden="true"> | </span>}
          {l.current ? (
            <span lang={l.lang} aria-current="page">
              {l.name}
            </span>
          ) : (
            <a href={l.href} lang={l.lang} hrefLang={l.lang}>
              {l.name}
            </a>
          )}
        </span>
      ))}
    </nav>
  )
}

/** The notice under the header bar on a translated page (plain text). */
export function LangNotice({ text }) {
  if (!hasText(text)) return null
  return (
    <div className="wrap lnotice" role="note">
      <p>{text}</p>
    </div>
  )
}

/** Splits a long dial sub-text into 2 lines at the space nearest the middle (no truncation). */
function twoLines(text) {
  const mid = text.length / 2
  let best = -1
  for (let i = 0; i < text.length; i++) if (text[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i
  return best < 0 ? [text] : [text.slice(0, best), text.slice(best + 1)]
}

export function TermBar({ company, study, switcher }) {
  const c = company || {}
  const facts = [
    [c.exchange || null, c.name],
    [t('bar_sector'), c.sector || c.industry],
    [t('bar_basis'), basisLabel(study)],
    [t('bar_last_filing'), lastFiling(study)],
  ].filter(([, v]) => hasText(v))
  return (
    <div className="bar">
      <div className="wrap">
        {hasText(c.ticker) && <span className="code">{c.ticker}</span>}
        {facts.map(([k, v]) => (
          <span key={k || 'name'}>
            {k && <span className="lab">{k}</span>} <span className="v">{v}</span>
          </span>
        ))}
        {switcher}
      </div>
    </div>
  )
}

export function TermHead({ company, tape }) {
  const c = company || {}
  const lede = hasText(c.summary) ? c.summary : hasText(c.story_hook) ? c.story_hook : null
  return (
    <header className="wrap hd">
      <h1>{hasText(c.headline) ? c.headline : c.name}</h1>
      {lede && <p>{lede}</p>}
      {tape && <Tape m={tape.model} />}
    </header>
  )
}

// ── Dials ───────────────────────────────────────────────────────────────

const R = 44
const LEN = 2 * Math.PI * R

/** The ring face. size: 'full' (dial row) or 'mini' (directory card). */
export function DialFace({ d, mini }) {
  const v = d.value_text
  const fs = v.length > 7 ? 13 : v.length > 5 ? 15 : 18
  let arc = null
  if (d.ring_kind === 'negative') arc = <circle className="rg dn" cx="50" cy="50" r={R} />
  else if (d.ring_kind === 'share' && d.ring_value !== null) {
    const f = d.ring_value
    arc = <circle className={`rg s${d.color_slot}`} cx="50" cy="50" r={R} strokeDasharray={`${(LEN * f).toFixed(2)} ${LEN.toFixed(2)}`} transform="rotate(-90 50 50)" />
  }
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle className="face" cx="50" cy="50" r="48" />
      <circle className="tr" cx="50" cy="50" r={R} />
      {arc}
      <text className="dc" x="50" y="32" textAnchor="middle">
        {d.code}
      </text>
      <text className="dv" x="50" y="56" textAnchor="middle" fontSize={fs}>
        {v}
      </text>
      {!mini && d.sub_text && uiLang() === 'en' && (
        <text className="ds" x="50" y="70" textAnchor="middle">
          {d.sub_text.length > 18 ? `${d.sub_text.slice(0, 17)}…` : d.sub_text}
        </text>
      )}
      {/* Other languages: never truncate; a long sub-text wraps to 2 lines. */}
      {!mini && d.sub_text && uiLang() !== 'en' && (
        <text className="ds" x="50" y={d.sub_text.length > 18 ? 67 : 70} textAnchor="middle" {...enAttr(d, 'sub_text')}>
          {(d.sub_text.length > 18 ? twoLines(d.sub_text) : [d.sub_text]).map((line, i) => (
            <tspan key={i} x="50" dy={i ? 8 : 0}>
              {line}
            </tspan>
          ))}
        </text>
      )}
    </svg>
  )
}

export function DialRow({ dials, ctx }) {
  if (!dials.length) return null
  return (
    <section className="wrap dialrow" aria-labelledby="dials-h">
      <h2 id="dials-h" className="sr-only">
        {t('key_numbers')}
      </h2>
      <div className={`dials n${dials.length}`}>
        {dials.map((d, i) => (
          <button key={d.code} type="button" className="dial" id={`dial-${d.code}`} data-code={d.code} aria-expanded={i === 0 ? 'true' : 'false'} aria-controls={`dr-${d.code}`}>
            <DialFace d={d} />
            <span className="t" {...enAttr(d, 'label')}>
              {d.label}
            </span>
          </button>
        ))}
      </div>
      {dials.map((d, i) => (
        <div key={d.code} className="drawer" id={`dr-${d.code}`} role="region" aria-labelledby={`dr-${d.code}-h`} hidden={i !== 0} data-panel={d.chart_key ? `p-${d.chart_key}` : undefined}>
          <div className="tx">
            <h3 id={`dr-${d.code}-h`} {...enAttr(d, 'label')}>
              {d.code} · {d.label.toUpperCase()}
            </h3>
            <div className="big">{d.value_text}</div>
            {d.sub_text && (
              <p className="sub" {...enAttr(d, 'sub_text')}>
                {d.sub_text}
              </p>
            )}
            {d.note && <p {...enAttr(d, 'note')}>{d.note}</p>}
            {d.source_id && ctx.sourceNumbers?.get(d.source_id) && (
              <p className="src">
                {t('source')}: <a href={`#src-${d.source_id}`}>[{ctx.sourceNumbers.get(d.source_id)}] {ctx.sourceTitles?.get(d.source_id) || ''}</a>
              </p>
            )}
            {d.chart_key && (
              <a className="go" href={`#p-${d.chart_key}`}>
                {t('open_panel')}
              </a>
            )}
          </div>
          {d.chart_key && <div className="viz" />}
        </div>
      ))}
      <noscript>
        <style>{'.drawer[hidden]{display:grid}.drawer .viz{display:none}'}</style>
      </noscript>
    </section>
  )
}

// ── Story ───────────────────────────────────────────────────────────────

function Chips({ chips, firstDial }) {
  if (!chips?.length) return null
  return (
    <div className="chips">
      <span className="m">{t('see_data')}</span>
      {chips.map((c) =>
        c.kind === 'dial' ? (
          <button key={`d-${c.target}`} type="button" className="chip" data-dial={c.target} aria-controls={`dr-${c.target}`} aria-expanded={c.target === firstDial ? 'true' : 'false'}>
            {c.label}
          </button>
        ) : (
          <button key={`p-${c.target}`} type="button" className="chip" data-panel={c.id} aria-controls={c.id} aria-expanded="false">
            {c.label}
          </button>
        ),
      )}
    </div>
  )
}

export function StoryChapters({ story, title, company, readingMinutes, labels, firstDial }) {
  if (!story) return null
  const c = company || {}
  const L = labels || {}
  const updated = c.updated_at || c.reviewed_at || c.published_at
  const minutes = c.read_time_minutes ?? readingMinutes
  const meta = [BYLINE, minutes ? t('min_read', { n: minutes }) : null, updated ? `${hasText(L.updated) ? L.updated : t('updated')} ${formatDate(updated)}` : null].filter(Boolean)
  const n = story.chapters.length
  const label = (hasText(title) ? title : t('story')).toUpperCase()
  // Chapter rail: sticky contents on desktop (hidden below 1100px, see
  // study.css .rail). Plain links, so it works without JS; the page
  // script only marks the chapter in view.
  const rail = n > 1 && (
    <nav className="rail" aria-label={hasText(title) ? title : t('story')}>
      <p className="rail-h">{hasText(title) ? title : t('story')}</p>
      <ol>
        {story.chapters.map((ch) => (
          <li key={ch.n}>
            <a href={`#ch${ch.n}`} data-rail={`ch${ch.n}`}>
              <span className="rail-n m" aria-hidden="true">{pad2(ch.n)}</span>
              <span>{ch.title}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
  return (
    <section className="wrap story" id="story" aria-label={hasText(title) ? title : t('story')}>
      {rail}
      <div className="story-main">
      <div className="sh">
        <b>{n > 1 ? t('chapters', { title: label, n }) : label}</b>
        <span>{meta.join(' · ')}</span>
      </div>
      {story.lead && (story.lead.body || story.lead.chips?.length) && (
        <div className="chap lead">
          <div className="cn m" aria-hidden="true" />
          <div>
            <Markdown source={story.lead.body} keyPrefix="lead" />
            <Chips chips={story.lead.chips} firstDial={firstDial} />
          </div>
        </div>
      )}
      {story.chapters.map((ch) => (
        <article className="chap" id={`ch${ch.n}`} key={ch.n} aria-labelledby={`ch${ch.n}-h`}>
          <div className="cn m" aria-hidden="true">
            {pad2(ch.n)}
          </div>
          <div>
            <h2 id={`ch${ch.n}-h`}>{ch.title}</h2>
            {ch.body && <Markdown source={ch.body} keyPrefix={`ch${ch.n}`} />}
            <Chips chips={ch.chips} firstDial={firstDial} />
          </div>
        </article>
      ))}
      </div>
    </section>
  )
}

// ── DATA grid ───────────────────────────────────────────────────────────

/** "See the numbers" content for a table group (null when the group has no rows). */
function groupTable(group, p) {
  const { s, T, refs, currency, unit } = p
  switch (group) {
    case 'quarter':
      return <LatestQuarter bare title={T['latest-quarter']} financial_periods={s.financial_periods} period_notes={s.period_notes} currency={currency} unit={unit} sourceNumbers={refs} />
    case 'kpi':
      return <KeyMetrics bare title={T['key-metrics']} kpi_periods={s.kpi_periods} currency={currency} sourceNumbers={refs} />
    case 'segments':
      return <SegmentTable bare title={T['segments']} segment_periods={s.segment_periods} currency={currency} unit={unit} sourceNumbers={refs} />
    case 'shareholding':
      return <ShareholdingTable bare title={T['shareholding']} shareholding={s.shareholding} sourceNumbers={refs} />
    case 'timeline':
      return <Timeline bare title={T['timeline']} timeline={s.timeline} sourceNumbers={refs} />
    default:
      return null
  }
}

function ExtraPanel({ item, p }) {
  const { s, T, refs, currency, unit } = p
  const panel = item.panel
  const title = T[{ fin: 'financial-history', qtr: 'latest-quarter', met: 'key-metrics', seg: 'segments', shp: 'shareholding', chg: 'ownership-changes', hist: 'timeline' }[panel.id]] || panel.title
  let body
  if (panel.id === 'fin') {
    const small = fySeries(s).length < 2 ? null : <FinancialHistory part="charts" financial_periods={s.financial_periods} currency={currency} unit={unit} sourceNumbers={refs} />
    const table = <FinancialHistory part="table" financial_periods={s.financial_periods} currency={currency} unit={unit} sourceNumbers={refs} />
    body = (
      <>
        {small}
        <details className="ch-numbers" open={fySeries(s).length < 2}>
          <summary>{t('see_numbers')}</summary>
          {table}
        </details>
      </>
    )
  } else if (panel.id === 'chg') {
    body = <OwnershipChanges bare title={title} ownership_changes={s.ownership_changes} sourceNumbers={refs} />
  } else {
    body = (
      <>
        {panel.id === 'qtr' && <LatestNote financial_periods={s.financial_periods} period_notes={s.period_notes} />}
        {groupTable(panel.group, p)}
      </>
    )
  }
  return (
    <PlainPanel id={item.id} code={panel.code} title={title} wide={panel.wide} closed={panel.closed}>
      {body}
    </PlainPanel>
  )
}

export function DataGrid({ items, p }) {
  if (!items.length) return null
  return (
    <section className="wrap data" id="data" aria-labelledby="data-h">
      <div className="sh">
        <h2 id="data-h">{t('data_title')}</h2>
        <span>{t('data_hint')}</span>
      </div>
      <div className="grid">
        {items.map((it) =>
          it.type === 'chart' ? (
            <Panel
              key={it.id}
              chart={it.chart}
              ctx={p.ctx}
              numbers={it.first ? groupTable(it.group, p) : null}
              extra={it.first && it.group === 'quarter' ? <LatestNote financial_periods={p.s.financial_periods} period_notes={p.s.period_notes} /> : null}
            />
          ) : (
            <ExtraPanel key={it.id} item={it} p={p} />
          ),
        )}
      </div>
    </section>
  )
}
