// /pricing — what PineX costs today, stated plainly (redesign brief §5.8).
//
// There are no paid plans. This page says so, says what a free account
// adds, and promises notice before anything changes. Do NOT add a price,
// a "Pro" tier or a launch date here without robin's say-so; refund and
// cancellation terms must be in /terms before any price goes live.
// Renders inside the app shell (its header and footer). Styles:
// src/styles/auth.css (.auth-page tokens) + the small block below.
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { BRAND } from '../brand.js'
import '../styles/auth.css'

function Tick() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

const PLANS = [
  {
    name: 'Reading as a guest',
    price: 'Free',
    note: 'No account',
    items: [
      'Company studies from filings, with every figure sourced',
      'Sector pages and the market overview',
      'Insights and lessons',
    ],
  },
  {
    name: 'Free account',
    price: 'Free',
    note: 'No card asked for',
    featured: true,
    items: [
      'Everything a guest gets',
      'Market Tools, including the stock screener',
      'A watchlist of the companies you follow',
      'Delete your account anytime',
    ],
  },
]

const FAQ = [
  ['Is there a paid plan?', `No. ${BRAND.name} has no paid plan today and never asks for a card.`],
  ['Will that change?', 'It might. If what is free changes, this page will say so before it happens.'],
  ['Is this investment advice?', `No. ${BRAND.name} is research and education. It gives no tips, recommendations or price targets, and it is not registered with SEBI or the FCA.`],
]

export default function Pricing() {
  return (
    <>
      <Helmet>
        <title>{`Pricing | ${BRAND.name}`}</title>
        <meta name="description" content={`${BRAND.name} is free: company studies for everyone, and a free account for Market Tools and a watchlist. No card, no paid plan.`} />
      </Helmet>
      <div className="auth-page" style={{ minHeight: 0 }}>
        <main className="pr-body">
          <p className="auth-eyebrow">Pricing</p>
          <h1 className="auth-title">{`${BRAND.name} is free.`}</h1>
          <p className="auth-lede">
            Read the studies without an account. Create a free account to use Market Tools and keep a
            watchlist. There is no paid plan, and nothing asks for a card.
          </p>

          <div className="pr-plans">
            {PLANS.map((p) => (
              <section key={p.name} className={`pr-plan${p.featured ? ' is-featured' : ''}`} aria-label={p.name}>
                <h2>{p.name}</h2>
                <p className="pr-price">{p.price}</p>
                <p className="pr-note">{p.note}</p>
                <ul className="auth-perks">
                  {p.items.map((it) => <li key={it}><Tick /><span>{it}</span></li>)}
                </ul>
                {p.featured ? (
                  <Link to="/register" className="auth-btn auth-btn-primary">Create free account</Link>
                ) : (
                  <a href="/company" className="auth-btn auth-btn-google">Read a study</a>
                )}
              </section>
            ))}
          </div>

          <section className="pr-faq" aria-labelledby="pr-faq-h">
            <h2 id="pr-faq-h">Questions</h2>
            <dl>
              {FAQ.map(([q, a]) => (
                <div key={q}>
                  <dt>{q}</dt>
                  <dd>{a}</dd>
                </div>
              ))}
            </dl>
          </section>
        </main>
      </div>
      <style>{`
        .pr-body { width: 100%; max-width: 880px; margin: 0 auto; padding: 48px 20px 64px; box-sizing: border-box; }
        .pr-body .auth-lede { max-width: 640px; }
        .pr-plans { display: grid; gap: 16px; margin: 32px 0 48px; }
        @media (min-width: 720px) { .pr-plans { grid-template-columns: 1fr 1fr; } }
        .pr-plan { display: flex; flex-direction: column; padding: 24px; border: 1px solid var(--border); border-radius: 16px; background: var(--bg-surface); }
        .pr-plan.is-featured { border-color: var(--accent); box-shadow: var(--shadow-raised, none); }
        .pr-plan h2 { margin: 0; font-family: 'Newsreader', Georgia, serif; font-weight: 500; font-size: 22px; }
        .pr-price { margin: 8px 0 0; font-family: 'Newsreader', Georgia, serif; font-size: 40px; line-height: 1.1; }
        .pr-note { margin: 2px 0 16px; font-size: 14px; color: var(--text-muted); }
        .pr-plan .auth-perks { flex: 1; }
        .pr-plan .auth-btn { text-decoration: none; box-sizing: border-box; }
        .pr-faq h2 { margin: 0 0 12px; font-family: 'Newsreader', Georgia, serif; font-weight: 500; font-size: 26px; }
        .pr-faq dl { margin: 0; display: grid; gap: 16px; }
        .pr-faq dt { font-weight: 600; color: var(--text-primary); }
        .pr-faq dd { margin: 4px 0 0; color: var(--text-secondary); }
      `}</style>
    </>
  )
}
