/**
 * StudiesStrip — "Company studies" on the app's /home: the 3 newest
 * published studies (featured first) as the same image cards the /company
 * directory uses (DirCard), plus an "All studies →" link.
 *
 * Data (anon-readable; RLS unchanged):
 *   study_companies         status = published, featured desc, updated_at desc, limit 3
 *   study_media             their card_image_id / hero_image_id rows
 *   study_dials,
 *   study_financials_latest → studyDials(), so each card's figure is the
 *                             first dial the study page shows
 *   site_content_published  'home.sections'.studies_strip { title, more_label, visible }
 *                           and 'site.labels' (read time / Updated)
 *
 * While loading it shows three card-shaped skeletons; it renders nothing
 * on any error, with no studies, or when studies_strip.visible === false —
 * it never blocks the page.
 * Links are plain <a href>: /company is static, outside the SPA.
 */
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { hasText } from '../study/data.js'
import { withMediaBase } from '../study/media.js'
import { studyDials } from '../study/charts/dials.js'
import DirCard from '../study/DirCard.jsx'
import { SkeletonCard } from '../ui/Skeleton'
import '../../styles/study.css'

const MEDIA_BASE = `${String(import.meta.env.VITE_SUPABASE_URL || '').replace(/\/$/, '')}/storage/v1/object/public/study-media/`
const DEFAULTS = { title: 'Company studies', more_label: 'All studies' }
const COLS =
  'id, slug, name, ticker, exchange, sector, industry, headline, card_title, card_summary, story_hook, read_time_minutes, featured, updated_at, reviewed_at, published_at, reporting_currency, reporting_unit, card_image_id, hero_image_id'

/** The study's first dial, or null (a card simply shows no figure line). */
function firstDial(study) {
  try {
    return studyDials(study)[0] || null
  } catch {
    return null
  }
}

async function loadStrip() {
  const [co, sc] = await Promise.all([
    supabase.from('study_companies').select(COLS).eq('status', 'published').order('featured', { ascending: false }).order('updated_at', { ascending: false }).limit(3),
    supabase.rpc('site_content_published', { p_keys: ['home.sections', 'site.labels'] }),
  ])
  if (co.error || !co.data?.length) return null
  const companies = co.data
  const ids = companies.map((c) => c.id)
  const mediaIds = [...new Set(companies.flatMap((c) => [c.card_image_id, c.hero_image_id]).filter(Boolean))]
  const [me, di, fp] = await Promise.all([
    mediaIds.length ? supabase.from('study_media').select('*').in('id', mediaIds) : Promise.resolve({ data: [] }),
    supabase.from('study_dials').select('*').in('study_company_id', ids).order('sort_order'),
    supabase.from('study_financials_latest').select('*').in('study_company_id', ids).order('period_end'),
  ])
  const media = new Map((me.data || []).map((m) => [m.id, withMediaBase(m, MEDIA_BASE)]))
  const site = Object.fromEntries((sc.data || []).map((r) => [r.key, r.value]))
  const strip = { ...DEFAULTS, ...(site['home.sections']?.studies_strip || {}) }
  if (strip.visible === false) return null
  const cards = companies.map((c) => {
    const company = { ...c, card_image: media.get(c.card_image_id) || null, hero_image: media.get(c.hero_image_id) || null }
    const study = {
      company,
      dials: (di.data || []).filter((d) => d.study_company_id === c.id),
      financial_periods: (fp.data || []).filter((r) => r.study_company_id === c.id),
    }
    return { company, dial: firstDial(study) }
  })
  return { strip, cards, labels: site['site.labels'] || undefined }
}

export default function StudiesStrip() {
  // undefined = loading, null = nothing to show
  const [data, setData] = useState(undefined)

  useEffect(() => {
    let live = true
    loadStrip()
      .then((d) => live && setData(d))
      .catch(() => live && setData(null))
    return () => {
      live = false
    }
  }, [])

  if (data === undefined) {
    return (
      <section className="study-surface home-studies" aria-busy="true" aria-label={DEFAULTS.title}>
        <div className="hs-head">
          <span className="ui-skel" style={{ height: 14, width: 140 }} />
        </div>
        <ul className="hs-row" role="list">
          {[0, 1, 2].map((i) => (
            <li key={i}>
              <SkeletonCard />
            </li>
          ))}
        </ul>
      </section>
    )
  }
  if (!data) return null
  const { strip, cards, labels } = data
  return (
    <section className="study-surface home-studies" aria-labelledby="home-studies-h">
      <div className="hs-head">
        {hasText(strip.title) && <h2 id="home-studies-h">{strip.title}</h2>}
        {hasText(strip.more_label) && (
          <a className="hs-more" href="/company">
            {strip.more_label} →
          </a>
        )}
      </div>
      <ul className="hs-row" role="list">
        {cards.map(({ company, dial }) => (
          <li key={company.slug}>
            <DirCard company={company} dial={dial} labels={labels} sizes="(min-width: 1040px) 30vw, 80vw" />
          </li>
        ))}
      </ul>
    </section>
  )
}
