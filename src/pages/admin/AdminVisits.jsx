// AdminVisits — who visited which page, when. Reads public.page_visits
// (scripts/sql/page_visits.sql; admins only via RLS), written by
// netlify/functions/track-visit from every static page and the app.
// Signed-in visitors show their email (profiles.email); everyone else
// is "Guest" with a short visitor id.
import { useEffect, useMemo, useState } from 'react'
import Card from '../../components/ui/Card'
import SectionLabel from '../../components/ui/SectionLabel'
import { hasSupabaseEnv, supabase } from '../../lib/supabase'
import { C } from '../../styles/tokens'

const RANGES = [
  { key: '1', label: 'Today', days: 1 },
  { key: '7', label: '7 days', days: 7 },
  { key: '30', label: '30 days', days: 30 },
]
const PAGE = 1000
const MAX_ROWS = 5000

const fmtInt = (n) => Number(n || 0).toLocaleString('en-IN')
const fmtTime = (iso) =>
  new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function since(days) {
  const d = new Date()
  if (days === 1) d.setHours(0, 0, 0, 0)
  else d.setDate(d.getDate() - days)
  return d.toISOString()
}

function countBy(rows, key) {
  const m = new Map()
  for (const r of rows) {
    const k = key(r)
    if (k) m.set(k, (m.get(k) || 0) + 1)
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}

async function fetchVisits(range) {
  try {
    const from = since(RANGES.find((r) => r.key === range).days)
    const rows = []
    for (let start = 0; start < MAX_ROWS; start += PAGE) {
      const { data, error } = await supabase
        .from('page_visits')
        .select('id,visited_at,path,referrer_host,user_id,visitor_id,session_id,country,device,browser,surface')
        .gte('visited_at', from)
        .order('visited_at', { ascending: false })
        .range(start, start + PAGE - 1)
      if (error) throw error
      rows.push(...(data || []))
      if (!data || data.length < PAGE) break
    }
    let emails = {}
    const ids = [...new Set(rows.map((r) => r.user_id).filter(Boolean))]
    if (ids.length) {
      const { data: profs } = await supabase.from('profiles').select('id,email').in('id', ids.slice(0, 500))
      emails = Object.fromEntries((profs || []).map((p) => [p.id, p.email]))
    }
    return { rows, emails, error: null }
  } catch (e) {
    const msg = String(e?.message || e)
    const missing = /page_visits/.test(msg) && /does not exist|not find|schema cache/i.test(msg)
    return {
      rows: [],
      emails: {},
      error: missing ? 'The page_visits table is missing. Run scripts/sql/page_visits.sql in Supabase, then reload.' : msg,
    }
  }
}

function Stat({ label, value }) {
  return (
    <Card>
      <p className="text-xs" style={{ color: C.textMuted }}>
        {label}
      </p>
      <p className="text-2xl font-semibold" style={{ color: C.text, fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </p>
    </Card>
  )
}

function TopList({ title, items }) {
  return (
    <Card>
      <SectionLabel text={title} />
      {items.length === 0 ? (
        <p className="text-sm" style={{ color: C.textMuted }}>
          Nothing yet.
        </p>
      ) : (
        <ol className="text-sm" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {items.slice(0, 8).map(([k, n]) => (
            <li key={k} className="flex justify-between gap-3 py-1" style={{ color: C.text, borderBottom: `1px solid ${C.border}` }}>
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k}</span>
              <span style={{ color: C.textMuted, fontVariantNumeric: 'tabular-nums' }}>{fmtInt(n)}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  )
}

export default function AdminVisits() {
  const [range, setRange] = useState('7')
  const [nonce, setNonce] = useState(0) // Refresh
  const [result, setResult] = useState({ key: null, rows: [], emails: {}, error: null })
  const [who, setWho] = useState('all') // all | signed_in | guests
  const [q, setQ] = useState('')
  const key = `${range}:${nonce}`
  const loading = hasSupabaseEnv && result.key !== key
  const { rows, emails, error } = result

  useEffect(() => {
    if (!hasSupabaseEnv) return
    let live = true
    fetchVisits(range).then((r) => live && setResult({ key, ...r }))
    return () => {
      live = false
    }
  }, [range, key])

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return rows.filter((r) => {
      if (who === 'signed_in' && !r.user_id) return false
      if (who === 'guests' && r.user_id) return false
      if (!needle) return true
      const email = (r.user_id && emails[r.user_id]) || ''
      return r.path.toLowerCase().includes(needle) || email.toLowerCase().includes(needle) || (r.referrer_host || '').includes(needle)
    })
  }, [rows, who, q, emails])

  const stats = useMemo(() => {
    const visitors = new Set(rows.map((r) => r.user_id || r.visitor_id).filter(Boolean))
    const users = new Set(rows.map((r) => r.user_id).filter(Boolean))
    const sessions = new Set(rows.map((r) => r.session_id).filter(Boolean))
    return { views: rows.length, visitors: visitors.size, users: users.size, sessions: sessions.size }
  }, [rows])

  const topPages = useMemo(() => countBy(rows, (r) => r.path), [rows])
  const topRefs = useMemo(() => countBy(rows, (r) => r.referrer_host), [rows])
  const topCountries = useMemo(() => countBy(rows, (r) => r.country), [rows])

  const btn = (active) => ({
    padding: '6px 12px',
    borderRadius: 8,
    fontSize: 13,
    border: `1px solid ${active ? C.accent : C.border}`,
    background: active ? C.accentBg : 'transparent',
    color: active ? C.text : C.textMuted,
    cursor: 'pointer',
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold" style={{ color: C.text }}>
            Visits
          </h2>
          <p className="text-xs" style={{ color: C.textMuted }}>
            Page views on the homepage, studies, screener and app. Bots are not counted; no IP addresses are stored.
          </p>
        </div>
        <div className="flex gap-2">
          {RANGES.map((r) => (
            <button key={r.key} type="button" style={btn(range === r.key)} onClick={() => setRange(r.key)}>
              {r.label}
            </button>
          ))}
          <button type="button" style={btn(false)} onClick={() => setNonce((n) => n + 1)} disabled={loading}>
            {loading ? 'Loading…' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <Card highlight={C.red}>
          <p className="text-sm" style={{ color: C.text }}>
            {error}
          </p>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Page views" value={fmtInt(stats.views)} />
        <Stat label="Visitors (approx.)" value={fmtInt(stats.visitors)} />
        <Stat label="Signed-in users" value={fmtInt(stats.users)} />
        <Stat label="Sessions" value={fmtInt(stats.sessions)} />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <TopList title="Top pages" items={topPages} />
        <TopList title="Referrers" items={topRefs} />
        <TopList title="Countries" items={topCountries} />
      </div>

      <Card>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {[
            ['all', 'Everyone'],
            ['signed_in', 'Signed in'],
            ['guests', 'Guests'],
          ].map(([k, l]) => (
            <button key={k} type="button" style={btn(who === k)} onClick={() => setWho(k)}>
              {l}
            </button>
          ))}
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by page, email or referrer"
            aria-label="Filter visits"
            className="ml-auto text-sm"
            style={{ minWidth: 220, padding: '6px 10px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.text }}
          />
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="w-full text-sm" style={{ borderCollapse: 'collapse', color: C.text }}>
            <thead>
              <tr style={{ color: C.textMuted, textAlign: 'left' }}>
                {['When', 'Who', 'Page', 'From', 'Country', 'Device', 'Where'].map((h) => (
                  <th key={h} className="py-2 pr-3 font-medium" style={{ borderBottom: `1px solid ${C.border}`, whiteSpace: 'nowrap' }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, 500).map((r) => (
                <tr key={r.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                  <td className="py-2 pr-3" style={{ whiteSpace: 'nowrap', color: C.textMuted }}>
                    {fmtTime(r.visited_at)}
                  </td>
                  <td className="py-2 pr-3" style={{ whiteSpace: 'nowrap' }}>
                    {r.user_id ? emails[r.user_id] || 'Signed-in user' : <span style={{ color: C.textMuted }}>Guest{r.visitor_id ? ` · ${r.visitor_id.slice(0, 6)}` : ''}</span>}
                  </td>
                  <td className="py-2 pr-3" style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <a href={r.path} target="_blank" rel="noreferrer" style={{ color: C.accent }}>
                      {r.path}
                    </a>
                  </td>
                  <td className="py-2 pr-3" style={{ color: C.textMuted }}>
                    {r.referrer_host || '—'}
                  </td>
                  <td className="py-2 pr-3">{r.country || '—'}</td>
                  <td className="py-2 pr-3" style={{ whiteSpace: 'nowrap' }}>
                    {[r.device, r.browser].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="py-2 pr-3" style={{ color: C.textMuted }}>
                    {r.surface === 'app' ? 'App' : 'Static'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && !error && shown.length === 0 && (
            <p className="py-6 text-center text-sm" style={{ color: C.textMuted }}>
              No visits in this range yet.
            </p>
          )}
          {shown.length > 500 && (
            <p className="pt-3 text-xs" style={{ color: C.textMuted }}>
              Showing the latest 500 of {fmtInt(shown.length)}. Narrow the filter to see more.
            </p>
          )}
        </div>
      </Card>
    </div>
  )
}
