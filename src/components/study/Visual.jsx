/**
 * Visual.jsx — the visual-first study page: the "In 30 seconds" card, the
 * story as a strip of cards, and the full study as <details> chapters.
 *
 * Pure and props-only (SSR). Everything works with JS off: the strip is CSS
 * scroll-snap (each card carries its own "3 / 14"), chapters are native
 * <details>, every link is a plain #anchor. The inline script
 * (charts/terminal.js) adds the live counter and arrows, Open all / Close
 * all, the first chapter open on desktop, and opening a chapter (or any
 * closed <details>) when a link or the URL hash points into it.
 */
import { Inline, Markdown } from './markdown.jsx'
import { hasText } from './data.js'
import { formatDate } from './format.js'
import { BYLINE } from './labels.js'
import { enAttr, t } from './uiText.js'
import { cardVisual } from './cards.js'

const pad2 = (i) => String(i).padStart(2, '0')
const R = 44
const LEN = 2 * Math.PI * R

/** A dial's ring (share arc or negative full ring), or null when it has none. */
function Ring({ d, className }) {
  let arc = null
  if (d.ring_kind === 'negative') arc = <circle className="rg dn" cx="50" cy="50" r={R} />
  else if (d.ring_kind === 'share' && d.ring_value !== null && d.ring_value !== undefined) {
    arc = <circle className={`rg s${d.color_slot}`} cx="50" cy="50" r={R} strokeDasharray={`${(LEN * d.ring_value).toFixed(2)} ${LEN.toFixed(2)}`} transform="rotate(-90 50 50)" />
  }
  if (!arc) return null
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle className="tr" cx="50" cy="50" r={R} />
      {arc}
    </svg>
  )
}

// ── In 30 seconds ───────────────────────────────────────────────────────

/** story_hook + the dials as big-number tiles; a tile links to its chart. */
export function Glance({ company, dials, ctx }) {
  const c = company || {}
  // The header already shows the hook when there is no summary: no repeat.
  const hook = hasText(c.story_hook) && hasText(c.summary) && c.story_hook.trim() !== c.summary.trim() ? c.story_hook : null
  if (!hook && !dials.length) return null
  return (
    <section className="wrap glance" id="glance" aria-labelledby="glance-h">
      <div className="gl">
        <h2 id="glance-h" className="gl-h">
          {t('glance')}
        </h2>
        {hook && <p className="gl-hook">{hook}</p>}
        {dials.length > 0 && (
          <ul className={`tiles n${Math.min(dials.length, 4)}`} role="list">
            {dials.map((d) => {
              const src = d.source_id && ctx.sourceNumbers?.get(d.source_id)
              const inner = (
                <>
                  <Ring d={d} className="tl-ring" />
                  <span className={`tl-v${String(d.value_text).length > 7 ? ' long' : ''}`}>{d.value_text}</span>
                  <span className="tl-l" {...enAttr(d, 'label')}>
                    {d.label}
                  </span>
                  {d.sub_text && (
                    <span className="tl-s" {...enAttr(d, 'sub_text')}>
                      {d.sub_text}
                    </span>
                  )}
                  {d.chart_key && (
                    <span className="tl-go">
                      {t('see_chart')} <span aria-hidden="true">↓</span>
                    </span>
                  )}
                </>
              )
              return (
                <li key={d.code} className="tl">
                  {d.chart_key ? (
                    <a className="tile" id={`tile-${d.code}`} href={`#p-${d.chart_key}`} data-code={d.code}>
                      {inner}
                    </a>
                  ) : (
                    <div className="tile" id={`tile-${d.code}`} data-code={d.code}>
                      {inner}
                    </div>
                  )}
                  {(d.note || src) && (
                    <p className="tl-n">
                      {d.note && <span {...enAttr(d, 'note')}>{d.note}</span>}
                      {src && (
                        <>
                          {d.note ? ' ' : ''}
                          <a href={`#src-${d.source_id}`} aria-label={`${t('source')} ${src}`}>
                            [{src}]
                          </a>
                        </>
                      )}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}

// ── Story cards ─────────────────────────────────────────────────────────

const ICONS = {
  warning: <path d="M12 3.5 2.5 20h19zM12 10v4.5M12 17.2v.3" />,
  cash: <path d="M3.5 7.5h15a2.5 2.5 0 0 1 2.5 2.5v7.5a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2zM3.5 7.5v-1a2 2 0 0 1 2-2H16M16.5 13.5h.5" />,
  money: <path d="M2.5 6.5h19v11h-19zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M5.5 9.5v5M18.5 9.5v5" />,
  people: <path d="M9 4.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6M3 20a6 6 0 0 1 12 0M16.5 6a2.5 2.5 0 1 1 0 5M17 14a5 5 0 0 1 4 6" />,
  factory: <path d="M3 20.5v-10l5 3v-3l5 3v-3l3-2V4h3v16.5zM2 20.5h20M7 17h2M12 17h2" />,
  clock: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7.5V12l3 2" />,
  story: <path d="M6 3h9l4 4v14H6zM14.5 3v4.5H19M9 12h7M9 16h7" />,
}
function CardVisual({ v }) {
  if (v.kind === 'dial') {
    const d = v.dial
    return (
      <div className="sc-v dial-v">
        {d.ring_kind === 'share' && <Ring d={d} className="sc-ring" />}
        <span>
          <span className={`sc-big${String(d.value_text).length > 10 ? ' long' : ''}`}>{d.value_text}</span>
          {d.sub_text && (
            <span className="sc-sub" {...enAttr(d, 'sub_text')}>
              {d.sub_text}
            </span>
          )}
        </span>
      </div>
    )
  }
  if (v.kind === 'figure') {
    return (
      <div className="sc-v">
        <span className={`sc-big${v.text.length > 10 ? ' long' : ''}`}>{v.text}</span>
      </div>
    )
  }
  return (
    <div className="sc-v ico">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        {ICONS[v.icon]}
      </svg>
    </div>
  )
}

/** The story as a horizontal scroll-snap strip of cards (role=list). */
export function StoryCards({ story, dials }) {
  const ch = story?.chapters || []
  if (ch.length < 2) return null
  const n = ch.length
  return (
    <section className="wrap cards" id="cards" aria-labelledby="cards-h">
      <div className="sh2">
        <h2 id="cards-h">{t('cards_title', { n })}</h2>
        {/* Live counter + arrows: shown by the page script. */}
        <div className="cs-nav" hidden>
          <button type="button" className="cs-btn" data-dir="-1" aria-label={t('card_prev')}>
            <span aria-hidden="true">←</span>
          </button>
          <span className="cs-count m" aria-hidden="true" data-tpl={t('card_of', { n: '#', total: n })}>
            {t('card_of', { n: 1, total: n })}
          </span>
          <button type="button" className="cs-btn" data-dir="1" aria-label={t('card_next')}>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
      {/* tabIndex: the strip scrolls with the arrow keys once focused. */}
      <ol className="cs" role="list" aria-label={t('cards_label')} tabIndex={0}>
        {ch.map((c) => (
          <li className="sc" key={c.n}>
            <p className="sc-n m">
              <span aria-hidden="true">{t('card_of', { n: c.n, total: n })}</span>
            </p>
            <h3 className="sc-h">{c.title}</h3>
            <CardVisual v={cardVisual(c, dials)} />
            {hasText(c.summary) && (
              <p className="sc-s">
                <Inline text={c.summary} keyPrefix={`cs${c.n}`} />
              </p>
            )}
            <a className="sc-go" href={`#${c.slug}`}>
              {t('read_part')}
              <span className="sr-only">: {c.title}</span>
              <span aria-hidden="true"> →</span>
            </a>
          </li>
        ))}
      </ol>
    </section>
  )
}

// ── Full study ──────────────────────────────────────────────────────────

function Chips({ chips }) {
  if (!chips?.length) return null
  return (
    <div className="chips">
      <span className="m">{t('see_data')}</span>
      {chips.map((c) => (
        <a key={`${c.kind}-${c.target}`} className="chip" href={c.href} data-kind={c.kind}>
          {c.label}
        </a>
      ))}
    </div>
  )
}

/** The chapter's number, heading and ">>" line. */
function ChapterHead({ ch }) {
  return (
    <>
      <span className="cn m" aria-hidden="true">
        {pad2(ch.n)}
      </span>
      <span className="chap-t">
        <h3>{ch.title}</h3>
        {hasText(ch.summary) && (
          <span className="chap-s">
            <Inline text={ch.summary} keyPrefix={`s${ch.n}`} />
          </span>
        )}
      </span>
    </>
  )
}

/**
 * Each chapter a <details>: summary row = number, heading, ">>" line.
 *
 * outline: the static page's version — every chapter's heading and ">>"
 * line, no chapter text and no lead (those come with the full study, which
 * the page script swaps in for this whole section). `lock` renders under
 * the first chapter (the guest panel, hidden until the script shows it).
 */
export function FullStory({ story, company, readingMinutes, labels, outline = false, lock = null }) {
  if (!story) return null
  const c = company || {}
  const L = labels || {}
  const updated = c.updated_at || c.reviewed_at || c.published_at
  const minutes = c.read_time_minutes ?? readingMinutes
  const meta = [BYLINE, updated ? `${hasText(L.updated) ? L.updated : t('updated')} ${formatDate(updated)}` : null].filter(Boolean)
  const many = story.chapters.length > 1
  return (
    <section className="wrap fs" id="story" aria-labelledby="story-h">
      <div className="sh2">
        <h2 id="story-h">{minutes ? t('full_study', { n: minutes }) : t('full_study_plain')}</h2>
        {many && !outline && (
          <button type="button" className="fs-all" hidden data-open={t('open_all')} data-close={t('close_all')} aria-controls={story.chapters.map((ch) => ch.slug).join(' ')}>
            {t('open_all')}
          </button>
        )}
      </div>
      <p className="fs-meta">{meta.join(' · ')}</p>
      {!outline && story.lead && (story.lead.body || story.lead.chips?.length) && (
        <div className="fs-lead">
          <Markdown source={story.lead.body} keyPrefix="lead" />
          <Chips chips={story.lead.chips} />
        </div>
      )}
      {outline
        ? story.chapters.map((ch, i) => (
            <div className="chap chap-x" id={ch.slug} key={ch.n} data-n={ch.n}>
              <div className="chap-row">
                <ChapterHead ch={ch} />
              </div>
              {i === 0 ? lock : null}
            </div>
          ))
        : story.chapters.map((ch) => (
            <details className="chap" id={ch.slug} key={ch.n} data-n={ch.n}>
              <summary>
                <ChapterHead ch={ch} />
              </summary>
              <div className="chap-b">
                {ch.body && <Markdown source={ch.body} keyPrefix={`ch${ch.n}`} />}
                <Chips chips={ch.chips} />
              </div>
            </details>
          ))}
    </section>
  )
}
