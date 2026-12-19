// studyContext.js — what the visitor was reading before Log in / Register.
//
// Study pages send guests to /register?next=/company/<slug> (or
// /ml/company/<slug>). The auth pages use that path to say "carry on with
// <Company>" instead of a generic pitch. The study pages are static files on
// the same site, so their <head> already holds the company name
// (og:title "<Name> — Company Study"), a description and the share image:
// fetch the page and read those. No Supabase query, nothing new to keep in
// step.

const STUDY_PATH = /^\/(?:([a-z]{2})\/)?company\/([a-z0-9][a-z0-9-]{0,80})\/?(?:[?#].*)?$/

/** { slug, lang, path } for a study path, or null for anything else. */
export function parseStudyPath(next) {
  if (typeof next !== 'string') return null
  const m = next.match(STUDY_PATH)
  if (!m) return null
  const lang = m[1] || 'en'
  const slug = m[2]
  return { slug, lang, path: `${m[1] ? `/${m[1]}` : ''}/company/${slug}/` }
}

/** "meta-platforms" -> "Meta Platforms" (used until the real name loads). */
export function nameFromSlug(slug) {
  return String(slug || '')
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

/** Add a full stop unless the text already ends a sentence ("Inc."). */
export const sentence = (s) => (/[.!?]$/.test(s) ? s : `${s}.`)

const TITLE_SUFFIX = /\s*[—–-]\s*Company Study\s*$/i

/**
 * Read name, description and share image from the study page's <head>.
 * Resolves to null on any failure; callers fall back to nameFromSlug().
 */
export async function fetchStudyContext(path, { signal } = {}) {
  try {
    const res = await fetch(path, { signal, credentials: 'same-origin', headers: { Accept: 'text/html' } })
    if (!res.ok) return null
    const html = await res.text()
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const meta = (sel) => doc.querySelector(sel)?.getAttribute('content')?.trim() || ''
    const ogTitle = meta('meta[property="og:title"]')
    const h1 = doc.querySelector('.st-header h1')?.textContent?.trim() || ''
    const name = h1 || ogTitle.replace(TITLE_SUFFIX, '')
    if (!name) return null
    let image = meta('meta[property="og:image"]')
    // Only show images served by this site.
    try {
      const u = new URL(image, window.location.origin)
      image = u.origin === window.location.origin ? u.pathname : ''
    } catch {
      image = ''
    }
    return {
      name: name.slice(0, 80),
      description: meta('meta[name="description"]').slice(0, 240),
      image,
    }
  } catch {
    return null
  }
}
