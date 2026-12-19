// useStudyContext — the study (if any) a ?next= path points at, for the
// Log in / Register pages. Starts with a name made from the slug, then
// swaps in what the study page's <head> says (lib/studyContext.js).
import { useEffect, useState } from 'react'
import { fetchStudyContext, nameFromSlug, parseStudyPath } from '../lib/studyContext'

/** The study (if any) the visitor came from: { path, name, description, image }. */
export default function useStudyContext(next) {
  const study = parseStudyPath(next)
  const path = study?.path || null
  const [loaded, setLoaded] = useState(null)
  useEffect(() => {
    if (!path) return undefined
    const ctl = new AbortController()
    fetchStudyContext(path, { signal: ctl.signal }).then((c) => {
      if (!ctl.signal.aborted) setLoaded(c ? { ...c, path } : null)
    })
    return () => ctl.abort()
  }, [path])
  if (!study) return null
  if (loaded && loaded.path === path) return loaded
  return { path, name: nameFromSlug(study.slug), description: '', image: '' }
}
