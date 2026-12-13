// scripts/indexnow.mjs
//
// IndexNow (Bing, Yandex, Seznam, Naver): tells search engines which URLs
// are new or changed, instead of waiting for a crawl. Google does not use
// IndexNow; it reads the sitemap (robots.txt points to it).
//
// Build time (scripts/prerender_studies.mjs, after the sitemap is final):
//   dist/<key>.txt                   the key file IndexNow checks
//   private_build/indexnow.json      { host, key, urls } — the URLs whose
//                                    <lastmod> differs from the sitemap that
//                                    is live right now (the previous deploy),
//                                    plus URLs that are new
// Not served as a page: netlify/functions/deploy-succeeded.js bundles it
// (netlify.toml included_files) and submits it once the deploy is live, so
// Bing never fetches a URL before it exists.
//
// When the live sitemap cannot be read (first deploy on a new domain,
// network error), every sitemap URL changed in the last FALLBACK_DAYS is
// sent; with INDEXNOW_ALL=1 every URL is.

import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

export const ENDPOINT = 'https://api.indexnow.org/indexnow'
const FALLBACK_DAYS = 3
const MAX_URLS = 10000

/** [{ loc, lastmod }] from a sitemap's XML. */
export function parseSitemap(xml) {
  const out = []
  for (const m of String(xml || '').matchAll(/<url>([\s\S]*?)<\/url>/g)) {
    const loc = m[1].match(/<loc>\s*([^<]+?)\s*<\/loc>/)?.[1]
    if (!loc) continue
    const lastmod = m[1].match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/)?.[1] || null
    out.push({ loc: loc.replace(/&amp;/g, '&'), lastmod })
  }
  return out
}

/**
 * URLs to submit. prev: the live sitemap's entries, or null when unknown.
 * now: Date (tests). all: submit everything.
 */
export function changedUrls(next, prev, { all = false, now = new Date() } = {}) {
  if (all) return next.map((e) => e.loc)
  if (prev) {
    const before = new Map(prev.map((e) => [e.loc, e.lastmod]))
    return next.filter((e) => !before.has(e.loc) || (e.lastmod && e.lastmod !== before.get(e.loc))).map((e) => e.loc)
  }
  const since = new Date(now.getTime() - FALLBACK_DAYS * 864e5).toISOString().slice(0, 10)
  return next.filter((e) => e.lastmod && e.lastmod >= since).map((e) => e.loc)
}

/** The sitemap that is live now, or null. */
export async function fetchLiveSitemap(url, timeoutMs = 10000) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { 'cache-control': 'no-cache' } })
    if (!res.ok) return null
    const entries = parseSitemap(await res.text())
    return entries.length ? entries : null
  } catch {
    return null
  }
}

/**
 * Write the key file and the manifest. sitemapXml: the new sitemap;
 * site: the origin (https://host). Returns { urls, basis }.
 */
export async function writeIndexNow({ key, site, sitemapXml, outDir, privateDir, live = true, all = false, log = () => {} }) {
  if (!key || !/^[A-Za-z0-9-]{8,128}$/.test(key)) {
    log('IndexNow: no valid key in BRAND.indexNowKey — skipped')
    return { urls: [], basis: 'skipped' }
  }
  writeFileSync(resolve(outDir, `${key}.txt`), key, 'utf8')
  const host = new URL(site).host
  const next = parseSitemap(sitemapXml).filter((e) => {
    try {
      return new URL(e.loc).host === host
    } catch {
      return false
    }
  })
  const prev = live ? await fetchLiveSitemap(`${site}/sitemap.xml`) : null
  const urls = changedUrls(next, prev, { all }).slice(0, MAX_URLS)
  const basis = all ? 'all' : prev ? 'diff with the live sitemap' : `lastmod in the last ${FALLBACK_DAYS} days`
  mkdirSync(privateDir, { recursive: true })
  writeFileSync(resolve(privateDir, 'indexnow.json'), JSON.stringify({ host, key, keyLocation: `${site}/${key}.txt`, urls }, null, 1), 'utf8')
  log(`IndexNow: ${urls.length} URL(s) queued for after the deploy (${basis})`)
  return { urls, basis }
}
