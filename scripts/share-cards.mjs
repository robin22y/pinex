// scripts/share-cards.mjs
//
// Social preview images for the static study pages (og:image /
// twitter:image). Study media is stored as WebP (+ AVIF), which Facebook,
// LinkedIn and WhatsApp do not reliably show as a link preview. So the
// prerender makes one 1200×630 JPEG per study from its hero (or card) image:
//
//   dist/og/company/<slug>.jpg   served as <site>/og/company/<slug>.jpg?v=<hash>
//   dist/og/home.jpg             the homepage hero, when it has an image
//
// ?v= changes when the source image changes, so Facebook's and LinkedIn's
// caches (keyed on the image URL) pick up a new picture.
//
// Never fatal: when the source cannot be fetched or decoded, the caller
// falls back to the original WebP (shareImage) and the build goes on.
// sharp is a devDependency, installed in the Netlify build.

import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

export const SHARE_W = 1200
export const SHARE_H = 630

/** The variant to crop from: the smallest non-AVIF one at least 1200 wide, else the widest. */
export function sourceVariant(media) {
  const vs = (media?.variants || []).filter((v) => v?.path && v.format !== 'avif')
  if (!vs.length) return null
  const wide = vs.filter((v) => Number(v.width) >= SHARE_W).sort((a, b) => a.width - b.width)
  return wide[0] || vs.slice().sort((a, b) => (b.width || 0) - (a.width || 0))[0]
}

let sharpMod
async function loadSharp() {
  if (sharpMod === undefined) {
    try {
      sharpMod = (await import('sharp')).default
    } catch {
      sharpMod = null
    }
  }
  return sharpMod
}

/**
 * Make <outDir>/<file> (e.g. og/company/<slug>.jpg) from a media row.
 * absUrl: turns a stored path into a full URL (prerender's absUrl).
 * Returns an og image { url, width, height, type, alt } or null.
 */
export async function makeShareCard({ file, media, outDir, absUrl, timeoutMs = 20000, log = () => {} }) {
  const v = sourceVariant(media)
  if (!v || !file) return null
  const sharp = await loadSharp()
  if (!sharp) {
    log(`${file}: sharp is not installed, using the original image for og:image`)
    return null
  }
  const src = absUrl(v.path)
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const input = Buffer.from(await res.arrayBuffer())
    const jpg = await sharp(input)
      .rotate()
      .resize(SHARE_W, SHARE_H, { fit: 'cover', position: 'attention' })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 82, mozjpeg: true, progressive: true })
      .toBuffer()
    const out = resolve(outDir, file)
    mkdirSync(dirname(out), { recursive: true })
    writeFileSync(out, jpg)
    const v8 = createHash('sha1').update(src).digest('hex').slice(0, 8)
    return {
      url: absUrl(`/${file.split('/').map(encodeURIComponent).join('/')}?v=${v8}`),
      width: SHARE_W,
      height: SHARE_H,
      type: 'image/jpeg',
      alt: media.alt_text || null,
    }
  } catch (e) {
    log(`${file}: share image not made from ${src} (${e?.message || e}), using the original image`)
    return null
  }
}
