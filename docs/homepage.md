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

A section with no data hides itself: no studies, no market data (no `market_internals` row and no `global_breadth` rows), no sectors, or no updates.

## Market Overview

The overview is read when the site is built. It has one panel per market, each with its own "As of … close" date, because the markets do not close on the same day. A market with no data is left out; the section hides only when all three are empty.

**India (NSE)**: the newest `market_internals` row:

- the Nifty 50 close and its 1-day change;
- advances and declines;
- 52-week highs and lows;
- the share of stocks above their 30-week average.

These figures refresh with each build. `daily.yml` step (12) commits the screener files after the data update, and that commit triggers the Netlify rebuild.

**United States** and **United Kingdom · FTSE 350 members**: the newest `global_breadth` row per market (`scripts/sql/global_breadth.sql`, public read). Breadth only, with no index levels. Numbers use western digit grouping, and there are no up/down colours.

- **United States** is a small table with one row per measure: S&P 500 members, NYSE common stocks, Nasdaq common stocks. Each row shows advances / declines, new 52-week highs / lows, and the advance/decline ratio. A missing figure leaves its cell blank, and the 52-week column is left out when no row has it. Unchanged is in the row's tooltip. A row with no data is left out. When all rows share a date it sits in the heading; otherwise each row shows its own.
- **United Kingdom** shows advances / declines, new 52-week highs / lows, unchanged, and the advance/decline ratio. The 52-week item is left out when missing, and the ratio when there were no declines.
- A footnote under each says how a stock is counted, and that NYSE and Nasdaq count common stocks only, so they differ from exchange totals that include funds and preferred shares.

- **Table:** one row per market (`US_SP500`, `US_NYSE`, `US_NASDAQ`, `UK_FTSE350`) per trading day: `universe`, `advances`, `declines`, `unchanged`, `net_advances` (generated), `ad_ratio`, `new_52w_highs` and `new_52w_lows`.
- **Source:** `scripts/fetch_global_breadth.py`. S&P 500 and FTSE 350 members come from Wikipedia (the S&P 500 list; the FTSE 100 and FTSE 250 lists). NYSE and Nasdaq common stocks come from the Nasdaq Trader symbol directory (`otherlisted.txt`, exchange N; `nasdaqlisted.txt`), leaving out ETFs, test issues, preferred shares, warrants, units, rights and notes; ADRs stay in. Daily closes, highs and lows come from yfinance (two years each run); listings yfinance has no prices for are left out. A new 52-week high is an intraday high above the highest high of the previous 252 sessions, and a new low an intraday low below the lowest low. Stocks with under 240 earlier sessions are not counted, and both figures are NULL on a day when most stocks lack that history. A stock advances when it closes above the previous trading day's close. A day is written only after its market has closed and when at least 80% of members have both closes.
- **Schedule:** `.github/workflows/global_breadth.yml`, at 22:15 UTC Monday to Friday, after the US close. Rows are upserted on (market, trade_date), so a re-run or a manual run with `days` (up to 250, about a year) is safe.
- **Retention:** after each write the script deletes rows dated more than 365 days ago, so the table holds one rolling year. A backfill uses today's member lists, so its older days leave out companies that have since left the index or delisted.
- **Rebuild:** the last step pings the Netlify build hook in the `NETLIFY_BUILD_HOOK_URL` secret, so new rows appear on the homepage that night. Without the secret they appear at the next build.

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
