# Renaming the product

The brand lives in one file: **`src/brand.js`**. Everything the site
shows (page titles, meta and social tags, JSON-LD, the PWA manifest,
emails, PDFs, AI prompts, the static study pages, the QuickScanner page,
robots.txt and the sitemap) reads from it. `npm run build` runs
`scripts/check-brand.mjs`, which fails the build if a hard-coded name or
domain appears anywhere else.

`src/config/brand.js` re-exports the three most-used values as
`BRAND_NAME` (`BRAND.name`), `BRAND_LEGAL` (`BRAND.research`) and
`BRAND_DOMAIN` (`BRAND.domain`). It holds no values of its own, so a
rename never touches it.

## Steps

1. **Edit `src/brand.js`.**
   - `name`, `shortName`, `legalName`, `research`, `calcLabel`, `tagline`.
   - `domain` and `url`.
   - `wordmark.lead` + `wordmark.accent` (the two-colour text wordmark
     in the sidebar, the loading screen and the study pages).
   - `email.*`, `social.*` (Telegram channel and bot, WhatsApp channel),
     and `themeColor` if the colour changes.
   - **Bump `swVersion`** (for example 1 → 2). Installed PWAs then drop
     their old cached shell, icons and manifest on the next visit.
   - **Do not change `storagePrefix`.** It prefixes every localStorage
     key; changing it would sign users out and reset their saved
     settings (theme, language, Gemini key, journal, and more).
   - Keep `name`, `domain` and `url` on one line each in the
     `key: 'value'` form: `scripts/brand.py` reads them with a regex for
     the Python page generator.

2. **Replace the files in `public/brand/`** with the new artwork, using
   the same file names (or update `BRAND.logo` to match):
   - `mark.svg`: square mark, also the favicon.
   - `wordmark.svg`: horizontal wordmark.
   - `og.png`: 1200×630 social preview image.
   - `apple-touch-icon.png` (180×180), `pwa-192.png`, `pwa-512.png`.

3. **Update stored copy in Supabase.** Run
   `scripts/sql/find_brand_rows.sql` (read-only) in the Supabase SQL
   editor. It lists every table and column, and every `site_content`
   key, that spells the old name or domain. In each of those rows,
   replace the name with a placeholder rather than the new name, so the
   next rename needs no database edit:

   | Placeholder        | Becomes            |
   |--------------------|--------------------|
   | `{{brand}}`        | `BRAND.name`       |
   | `{{brand_domain}}` | `BRAND.domain`     |
   | `{{brand_url}}`    | `BRAND.url`        |
   | `{{brand_research}}` | `BRAND.research` |

   Placeholders are filled in for:
   - everything `scripts/prerender_studies.mjs` reads (studies,
     translations and the `site_content` homepage rows);
   - academy modules, lessons and questions in the app;
   - admin emails (template subject/body and bulk emails).

   Any other screen that shows stored copy needs `applyBrand()` from
   `src/brand.js` where it reads the row.

4. **Update the Netlify site.**
   - Site settings → change the site name, add the new custom domain,
     make it primary, and let Netlify issue the certificate.
   - In `netlify.toml`, update the `www.` / `http://` → `https://`
     redirects at the top to the new domain. Add a 301 from the old
     domain to the new one (`from = "https://<old-domain>/*"`,
     `to = "https://<new-domain>/:splat"`, `status = 301`, `force = true`)
     so old links and search results keep working.
   - Update Supabase Auth → URL configuration (Site URL + redirect URLs)
     and any OAuth providers' allowed redirect URLs to the new domain.
   - Update the sending domain in the email provider (Resend) if the
     email addresses change.

5. **Leave the old name in `FORMER_NAMES` / `FORMER_DOMAINS`** in
   `scripts/check-brand.mjs`. After a rename, the post-build check looks
   for them in `dist/`. Add the new name to those lists only at the
   rename after this one.

6. **Regenerate the QuickScanner page.** `public/quickscanner.html` is
   written daily by `scripts/generate_screener.py` (the GitHub Actions
   pipeline) and committed. It reads the brand from `src/brand.js`, but
   the committed copy keeps the old name until the next run. Run the
   pipeline (or `python scripts/generate_screener.py` and copy
   `static_build/quickscanner.html` to `public/`) before deploying.
   Otherwise the post-build check flags it.

7. **Rebuild and check.**

   ```
   npm run build
   ```

   `prebuild` checks the source and `postbuild` checks `dist/`. Fix
   anything it lists, then deploy.

## What does not change

- localStorage / sessionStorage keys (`BRAND.storagePrefix`, fixed).
- Window event names (`pinex:points-awarded`, `pinex-theme-change`),
  CSS class and keyframe names (`pinex-skeleton`, `pinex-dot`), DOM
  ids and anchors (`what-is-pinex`), and data keys (`calc_by_pinex`,
  `pinex_calc`). These are never shown to users.
- Supabase tables, columns and functions; env var names; the repo and
  package name; source file names such as `PineXMark.jsx`; code comments.
- Telegram bot and channel usernames are in `BRAND.social`. Renaming the
  actual bot/channel happens in Telegram (BotFather / channel settings).
  The `TELEGRAM_CHANNEL_ID` env var in Netlify must match.
