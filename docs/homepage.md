# Homepage ("/")

The homepage is a static page. `scripts/prerender_studies.mjs` writes it to `dist/studies-home.html`, and netlify.toml serves that file at `/`.

- It renders fully without JavaScript.
- One inline script (`PAGE_JS`, under 8 KB) adds four things on top:
  - the search dropdown;
  - the `?sector=` filter on `/company`;
  - the profile-link swap;
  - the visit beacon.
- Markup: `src/components/study/HomePage.jsx`
- Defaults and helpers: `src/components/study/homeConfig.js`
- Styles: `src/styles/home.css` (inlined only on the homepage and the `/company` pages)
- Tab bar: `src/lib/siteNav.js`. The app (`BottomNav.jsx`), the static pages and the screener (`scripts/generate_screener.py`) all draw it from there.

## Editing

Everything is edited in **Admin → Homepage** through the usual draft / publish flow. Publishing triggers a site rebuild.

Values saved in `site_content` always win. The defaults below only fill keys that are missing or empty.

| Key | Field | Default |
|---|---|---|
| `home.hero` | `headline` | Explore companies. Understand businesses. Follow the data. |
| | `supporting` | Company research, financial analysis, market cycles and business insights based on filings, financial data and structured analysis. |
| | `search_placeholder` | Search company… |
| | `eyebrow` (desktop feature card) | Featured study |
| | `cta_label` | Read the study |
| `home.popular` | array of study slugs (max 6) | empty; the chips then fill with featured studies, then the newest |
| `home.nav_cards` | `[{ title, subtitle, href, visible }]` | Companies → `/company`<br>Sectors → `/company#sectors`<br>Screens → `/quickscanner`<br>Market Cycles → `/pulse`<br>Insights → `/learn` |
| `home.library` | `title` | Company Research Library |
| | `text` | Explore our growing library of in-depth company studies, financial analysis and business updates. |
| | `button_label` | Browse Companies |
| | `href` | `/company` |
| | `image_id` | null (draws the built-in SVG motif) |
| `home.sections` | `order` | popular, nav_cards, latest_studies, market, library, sectors, whats_new |
| | `latest_studies.title` / `more_label` / `limit` | Latest Company Studies / View all / 6 |
| | `market.title` / `more_label` / `more_href` | Market Overview / More market data / `/home` |
| | `sectors.title` / `more_label` | Explore by Sector / More |
| | `whats_new.title` / `more_label` / `more_href` | Updates / View all / `/company` |
| | `popular.title` | Popular |
| | `<key>.visible` | true (untick in the editor to hide) |
| `site.labels` | `kind_update` | Study update |
| | `kind_period_note` | Quarterly update |
| | `kind_development` | Business development |
| | `kind_published` | Study published |

The brand line under the logo is `BRAND.tagline` in `src/brand.js`.

A section with no data hides itself: no studies, no `market_internals` row, no sectors, or no updates.

## Market Overview

The overview reads the newest `market_internals` row when the site is built. It shows India (NSE) only:

- the Nifty 50 close and its 1-day change;
- advances and declines;
- 52-week highs and lows;
- the share of stocks above their 30-week average.

The figures refresh with each build. `daily.yml` step (12) commits the screener files after the data update, and that commit triggers the Netlify rebuild.

TODO: add BSE and Global tabs when a source table exists. The component (`MarketOverview` in `HomePage.jsx`) is written as one panel per market.

## Banned words

The homepage is research, not advice. The list is in `src/lib/bannedWords.js`:

> buy, sell, hold, signal, target, entry, stop loss, bullish, bearish, rating, recommendation, upside, downside, undervalued, overvalued

The list is enforced in three places:

- the admin Homepage tab warns before publishing (`contentCheck.js`);
- `npm run build` fails if any of these words appears in `dist/studies-home.html` (`scripts/check-homepage-words.mjs`, run by postbuild);
- `scripts/test_study_render.mjs` checks the rendered homepage.

## Visit tracking (Admin → Visits)

How visits are recorded:

- Each page view on the static pages (`PAGE_JS`) and in the app (`src/lib/trackVisit.js`) sends a beacon to `netlify/functions/track-visit`.
- The function writes a row to `public.page_visits`. Run `scripts/sql/page_visits.sql` once to create the table; only admins can read it.

What is stored:

- Bots are dropped.
- The user comes only from a verified Supabase session.
- No IP address is stored.
- Do Not Track and Global Privacy Control drop the visitor and session ids.
- `/admin` pages are not recorded.
