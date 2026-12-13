// node --test scripts/seo-publish.test.mjs
// Share images (scripts/share-cards.mjs) and IndexNow (scripts/indexnow.mjs).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { makeShareCard, sourceVariant } from './share-cards.mjs'
import { changedUrls, parseSitemap, writeIndexNow } from './indexnow.mjs'

test('sourceVariant picks the smallest non-AVIF variant at least 1200 wide', () => {
  const v = sourceVariant({
    variants: [
      { width: 640, path: 'a', format: 'webp' },
      { width: 1280, path: 'b', format: 'webp' },
      { width: 1600, path: 'c', format: 'webp' },
      { width: 1600, path: 'd', format: 'avif' },
    ],
  })
  assert.equal(v.path, 'b')
  assert.equal(sourceVariant({ variants: [{ width: 640, path: 'a', format: 'webp' }] }).path, 'a')
  assert.equal(sourceVariant(null), null)
})

test('makeShareCard writes a 1200x630 JPEG from a WebP source', async () => {
  const webp = await sharp({ create: { width: 1600, height: 900, channels: 3, background: '#336699' } }).webp().toBuffer()
  const server = createServer((req, res) => {
    if (req.url === '/m/hero-1600.webp') return res.end(webp)
    res.statusCode = 404
    res.end()
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${server.address().port}`
  const out = mkdtempSync(join(tmpdir(), 'share-'))
  try {
    const absUrl = (u) => (/^https?:/.test(u) ? u : `${base}${u}`)
    const media = { alt_text: 'Plant', variants: [{ width: 1600, height: 900, path: '/m/hero-1600.webp', format: 'webp' }] }
    const card = await makeShareCard({ file: 'og/company/acme.jpg', media, outDir: out, absUrl })
    assert.equal(card.type, 'image/jpeg')
    assert.equal(card.width, 1200)
    assert.match(card.url, /\/og\/company\/acme\.jpg\?v=[0-9a-f]{8}$/)
    const meta = await sharp(readFileSync(join(out, 'og/company/acme.jpg'))).metadata()
    assert.deepEqual([meta.format, meta.width, meta.height], ['jpeg', 1200, 630])

    const missing = await makeShareCard({ file: 'og/company/x.jpg', media: { variants: [{ width: 1600, path: '/m/nope.webp', format: 'webp' }] }, outDir: out, absUrl })
    assert.equal(missing, null)
  } finally {
    server.close()
    rmSync(out, { recursive: true, force: true })
  }
})

const XML = `<urlset>
  <url><loc>https://site.test/</loc><lastmod>2026-12-10</lastmod></url>
  <url><loc>https://site.test/company/a</loc><lastmod>2026-12-01</lastmod></url>
  <url><loc>https://site.test/company/b</loc><lastmod>2026-12-12</lastmod></url>
  <url><loc>https://site.test/learn</loc></url>
</urlset>`

test('changedUrls: diff with the live sitemap', () => {
  const next = parseSitemap(XML)
  const prev = [
    { loc: 'https://site.test/', lastmod: '2026-12-10' },
    { loc: 'https://site.test/company/a', lastmod: '2026-11-01' },
    { loc: 'https://site.test/learn', lastmod: null },
  ]
  assert.deepEqual(changedUrls(next, prev), ['https://site.test/company/a', 'https://site.test/company/b'])
})

test('changedUrls: recent lastmod when the live sitemap is unknown', () => {
  const next = parseSitemap(XML)
  assert.deepEqual(changedUrls(next, null, { now: new Date('2026-12-13T12:00:00Z') }), ['https://site.test/', 'https://site.test/company/b'])
  assert.equal(changedUrls(next, null, { all: true }).length, 4)
})

test('writeIndexNow writes the key file and keeps only this host', async () => {
  const out = mkdtempSync(join(tmpdir(), 'inx-'))
  try {
    const xml = XML.replace('</urlset>', '<url><loc>https://other.test/x</loc></url></urlset>')
    const r = await writeIndexNow({ key: 'abcdef12', site: 'https://site.test', sitemapXml: xml, outDir: out, privateDir: join(out, 'p'), live: false, all: true })
    assert.equal(readFileSync(join(out, 'abcdef12.txt'), 'utf8'), 'abcdef12')
    const m = JSON.parse(readFileSync(join(out, 'p/indexnow.json'), 'utf8'))
    assert.equal(m.host, 'site.test')
    assert.equal(m.keyLocation, 'https://site.test/abcdef12.txt')
    assert.equal(m.urls.length, 4)
    assert.equal(r.urls.length, 4)
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
})
