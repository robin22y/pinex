/**
 * results-alerts-scheduled — every hour (netlify.toml), email readers who
 * follow a company when its study gets a new results note.
 *
 * Off until the env var RESULTS_ALERTS=on is set: before that it only logs
 * what it would send (a dry run, visible in the function log).
 *
 *   1. study_period_notes created 2 hours to 4 days ago (2 hours: the
 *      batched rebuild has put the note on the live page), on published
 *      studies.
 *   2. Followers: reader_studies rows for that slug with follow_at set
 *      before the note was added (my_studies_v1.sql).
 *   3. Skips readers already sent that note (reader_alerts_sent,
 *      results_alerts_v1.sql) and readers with
 *      profiles.email_notifications = false.
 *   4. One email per reader listing their companies; the row goes into
 *      reader_alerts_sent before sending, so a retry never sends twice.
 *
 * Every email links to the study, to My studies (to unfollow) and to the
 * existing one-click unsubscribe (profiles.unsubscribe_token), which stops
 * all PineX emails. No figures are restated in the email: it points to the
 * study, where every figure is sourced.
 *
 * Env: SUPABASE_URL (or VITE_SUPABASE_URL), SUPABASE_SERVICE_KEY,
 *      RESEND_API_KEY, RESULTS_ALERTS ('on' to send)
 */
const { BRAND } = require('../../src/brand.js')

const HOUR = 3600000
const MAX_EMAILS = 40 // per run (a scheduled function has 30 s); the rest go next hour

const escHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const inList = (ids) => `in.(${ids.map((x) => `"${String(x).replace(/"/g, '')}"`).join(',')})`

function emailFor(items, unsubscribeUrl) {
  const site = BRAND.url.replace(/\/$/, '')
  const one = items.length === 1
  const subject = one ? `New results in the ${items[0].name} study` : `New results in ${items.length} studies you follow`
  const rows = items
    .map((it) => {
      const href = `${site}/company/${encodeURIComponent(it.slug)}/`
      const what = it.label ? `Results for ${it.label} added` : 'New results added'
      return `<tr><td style="padding:12px 0;border-top:1px solid #e5e7eb"><a href="${href}" style="font:600 17px Georgia,serif;color:#1f2937;text-decoration:none">${escHtml(it.name)}</a><div style="font:14px system-ui,sans-serif;color:#6b7280;margin-top:2px">${escHtml(what)}</div></td></tr>`
    })
    .join('')
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f8fafc"><table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:24px"><tr><td>
<p style="font:600 12px system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:#4f46e5;margin:0 0 8px">${escHtml(BRAND.name)} · Results alert</p>
<h1 style="font:500 24px Georgia,serif;color:#111827;margin:0 0 8px">${escHtml(subject)}</h1>
<p style="font:15px/1.6 system-ui,sans-serif;color:#374151;margin:0 0 8px">You follow ${one ? 'this company' : 'these companies'}. ${one ? 'The study now includes' : 'The studies now include'} the latest results, with every figure sourced to the filing.</p>
<table role="presentation" width="100%">${rows}</table>
<p style="font:13px/1.6 system-ui,sans-serif;color:#6b7280;margin:20px 0 0">Research, not recommendations. ${escHtml(BRAND.name)} gives no tips or price targets.<br>
<a href="${site}/my-studies" style="color:#4f46e5">Change what you follow</a> · <a href="${escHtml(unsubscribeUrl)}" style="color:#4f46e5">Stop all emails from ${escHtml(BRAND.name)}</a></p>
</td></tr></table></body></html>`
  const text = `${subject}\n\n${items.map((it) => `${it.name}: ${it.label ? `results for ${it.label} added` : 'new results added'}\n${site}/company/${encodeURIComponent(it.slug)}/`).join('\n\n')}\n\nChange what you follow: ${site}/my-studies\nStop all emails: ${unsubscribeUrl}\n`
  return { subject, html, text }
}

exports.handler = async () => {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
  const key = process.env.SUPABASE_SERVICE_KEY || ''
  const live = process.env.RESULTS_ALERTS === 'on'
  if (!url || !key) {
    console.error('[alerts] SUPABASE_URL / SUPABASE_SERVICE_KEY missing')
    return { statusCode: 501 }
  }
  if (live && !process.env.RESEND_API_KEY) {
    console.error('[alerts] RESEND_API_KEY missing')
    return { statusCode: 501 }
  }
  const h = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
  const get = async (path) => {
    const r = await fetch(`${url}/rest/v1/${path}`, { headers: h })
    if (!r.ok) throw new Error(`${path.split('?')[0]}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`)
    return r.json()
  }

  try {
    const now = Date.now()
    const notes = await get(
      `study_period_notes?select=id,study_company_id,fiscal_label,created_at&created_at=gte.${new Date(now - 96 * HOUR).toISOString()}&created_at=lte.${new Date(now - 2 * HOUR).toISOString()}&order=created_at.asc`,
    )
    if (!notes.length) return { statusCode: 200, body: 'no new results notes' }
    const cos = await get(`study_companies?select=id,slug,name&status=eq.published&id=${inList([...new Set(notes.map((n) => n.study_company_id))])}`)
    const coById = new Map(cos.filter((c) => c.slug).map((c) => [c.id, c]))
    const live_notes = notes.filter((n) => coById.has(n.study_company_id))
    if (!live_notes.length) return { statusCode: 200, body: 'no notes on published studies' }

    const slugs = [...new Set(live_notes.map((n) => coById.get(n.study_company_id).slug))]
    const follows = await get(`reader_studies?select=user_id,slug,follow_at&follow_at=not.is.null&slug=${inList(slugs)}`)
    const sent = await get(`reader_alerts_sent?select=user_id,period_note_id&period_note_id=${inList(live_notes.map((n) => n.id))}`)
    const done = new Set(sent.map((s) => `${s.user_id}|${s.period_note_id}`))

    // user → [{ note, company }]
    const byUser = new Map()
    for (const n of live_notes) {
      const c = coById.get(n.study_company_id)
      for (const f of follows) {
        if (f.slug !== c.slug || new Date(f.follow_at) >= new Date(n.created_at) || done.has(`${f.user_id}|${n.id}`)) continue
        if (!byUser.has(f.user_id)) byUser.set(f.user_id, [])
        byUser.get(f.user_id).push({ note: n, company: c })
      }
    }
    if (!byUser.size) return { statusCode: 200, body: 'nobody to alert' }

    const users = [...byUser.keys()].slice(0, MAX_EMAILS)
    const profiles = await get(`profiles?select=id,email,email_notifications,unsubscribe_token&id=${inList(users)}`)
    let sentCount = 0
    let skipped = 0
    for (const p of profiles) {
      const list = byUser.get(p.id) || []
      if (!list.length || !p.email || p.email_notifications === false || !p.unsubscribe_token) {
        skipped++
        continue
      }
      // One line per company (its newest note).
      const seen = new Map()
      for (const x of list) seen.set(x.company.slug, { slug: x.company.slug, name: x.company.name, label: x.note.fiscal_label || null })
      const mail = emailFor([...seen.values()], `${BRAND.url.replace(/\/$/, '')}/unsubscribe?token=${encodeURIComponent(p.unsubscribe_token)}`)
      if (!live) {
        console.log(`[alerts] dry run: would email user ${p.id}: ${mail.subject}`)
        continue
      }
      // Record first, then send: a failed send is not retried (no double emails).
      const rec = await fetch(`${url}/rest/v1/reader_alerts_sent?on_conflict=user_id,period_note_id`, {
        method: 'POST',
        headers: { ...h, Prefer: 'resolution=ignore-duplicates,return=representation' },
        body: JSON.stringify(list.map((x) => ({ user_id: p.id, period_note_id: x.note.id, slug: x.company.slug }))),
      })
      if (!rec.ok || !(await rec.json()).length) {
        skipped++
        continue
      }
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: `${BRAND.name} <${BRAND.email.noreply}>`, to: [p.email], subject: mail.subject, html: mail.html, text: mail.text }),
      })
      if (r.ok) sentCount++
      else console.error(`[alerts] send failed for user ${p.id}: HTTP ${r.status}`)
      await new Promise((res) => setTimeout(res, 550)) // Resend free tier: 2 requests a second
    }
    const msg = live ? `sent ${sentCount}, skipped ${skipped}` : `dry run (RESULTS_ALERTS is not 'on'): ${byUser.size} reader(s) would be emailed`
    console.log(`[alerts] ${msg}`)
    return { statusCode: 200, body: msg }
  } catch (e) {
    console.error('[alerts]', e.message)
    return { statusCode: 500, body: e.message }
  }
}

exports._emailFor = emailFor
