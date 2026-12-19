// /my-studies — the studies a reader follows or saved (Follow / Save on
// the study pages and directory cards). Kept in the browser for guests,
// and in the account once signed in (src/lib/myStudies.js syncs both
// ways). A followed study shows "Updated since you followed" when its
// update date is after the follow. Renders inside the app shell.
import { useEffect, useMemo, useState } from 'react'
import { Helmet } from 'react-helmet-async'
import { Link } from 'react-router-dom'
import { BRAND } from '../brand.js'
import { useAuth } from '../context'
import { readInProgress, readMyStudies, setMyStudy, syncMyStudies } from '../lib/myStudies'
import '../styles/auth.css'

const fmt = (msOrIso) => new Date(msOrIso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

function Item({ slug, it, info, k, onRemove }) {
  const href = info?.u || `/company/${encodeURIComponent(slug)}`
  const since = k === 'f' && info?.up && new Date(info.up).getTime() > it.f + 86400000
  return (
    <li className="my-item">
      <div className="my-main">
        {info?.s && <p className="my-sec">{info.s}</p>}
        <a className="my-name" href={href}>
          {info?.n || it.n || slug}
        </a>
        {info?.d && <p className="my-d">{info.d}</p>}
        <p className="my-meta">
          {since && <span className="my-new">Updated since you followed</span>}
          {info?.up && <span>Updated {fmt(info.up)}</span>}
          <span>{k === 'f' ? 'Followed' : 'Saved'} {fmt(it[k])}</span>
        </p>
        {!info && <p className="my-d">This study is not in the library right now.</p>}
      </div>
      <button type="button" className="my-rm" onClick={() => onRemove(slug, it.n, k)} aria-label={`${k === 'f' ? 'Unfollow' : 'Remove'} ${info?.n || it.n || slug}`}>
        {k === 'f' ? 'Unfollow' : 'Remove'}
      </button>
    </li>
  )
}

export default function MyStudies() {
  const { user, loading } = useAuth()
  const [list, setList] = useState(() => readMyStudies())
  const [index, setIndex] = useState(null)
  const [synced, setSynced] = useState(false)
  const [reading] = useState(() => readInProgress().slice(0, 3))

  useEffect(() => {
    let live = true
    fetch('/studies-index.json')
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => [])
      .then((rows) => {
        if (live) setIndex(new Map(rows.map((x) => [decodeURIComponent(String(x.u || '').split('/').pop() || ''), x])))
      })
    return () => {
      live = false
    }
  }, [])

  useEffect(() => {
    if (loading || !user) return
    let live = true
    syncMyStudies().then((j) => {
      if (!live) return
      if (j) setList(j)
      setSynced(Boolean(j))
    })
    return () => {
      live = false
    }
  }, [user, loading])

  const remove = (slug, name, k) => {
    setList(setMyStudy(slug, name, k, false))
    if (user) syncMyStudies().then((j) => j && setList(j))
  }

  const [following, saved] = useMemo(() => {
    const rows = Object.entries(list.items)
    const by = (k) => rows.filter(([, it]) => it[k]).sort((a, b) => b[1][k] - a[1][k])
    return [by('f'), by('s')]
  }, [list])
  const empty = !following.length && !saved.length && !reading.length

  return (
    <>
      <Helmet>
        <title>{`My studies | ${BRAND.name}`}</title>
        <meta name="robots" content="noindex" />
      </Helmet>
      <div className="auth-page" style={{ minHeight: 0 }}>
        <div className="my-body">
          <p className="auth-eyebrow">Your reading</p>
          <h1 className="auth-title">My studies</h1>
          {!loading && !user && (
            <p className="my-note">
              These are kept in this browser only. <Link to="/register?next=/my-studies">Create a free account</Link> to keep them on every device, or{' '}
              <Link to="/login?next=/my-studies">log in</Link>.
            </p>
          )}
          {user && synced && <p className="my-note my-ok">Saved to your account, so they show on every device where you log in. We email you when a company you follow has new results.</p>}
          {empty ? (
            <div className="my-empty">
              <p>Nothing here yet. On any study, tap Follow to keep an eye on the company, or Save to read it later.</p>
              <a className="auth-btn auth-btn-primary" href="/company">
                Browse the studies
              </a>
            </div>
          ) : (
            <>
              {reading.length > 0 && (
                <section aria-labelledby="my-r">
                  <h2 id="my-r">Continue reading</h2>
                  <ul className="my-list">
                    {reading.map((x) => (
                      <li className="my-item" key={x.slug}>
                        <div className="my-main">
                          <a className="my-name" href={x.h ? `${x.u}#${encodeURIComponent(x.h)}` : x.u}>
                            {index?.get(x.slug)?.n || x.n || x.slug}
                          </a>
                          {x.t && <p className="my-d">You were at: {x.t}</p>}
                          <div className="my-bar" role="img" aria-label={`${x.p}% read`}>
                            <span style={{ width: `${x.p}%` }} />
                          </div>
                          <p className="my-meta">
                            <span>{x.p}% read</span>
                            <span>Last read {fmt(x.at)}</span>
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {following.length > 0 && (
                <section aria-labelledby="my-f">
                  <h2 id="my-f">Following</h2>
                  <ul className="my-list">
                    {following.map(([slug, it]) => (
                      <Item key={slug} slug={slug} it={it} info={index?.get(slug)} k="f" onRemove={remove} />
                    ))}
                  </ul>
                </section>
              )}
              {saved.length > 0 && (
                <section aria-labelledby="my-s">
                  <h2 id="my-s">Saved to read</h2>
                  <ul className="my-list">
                    {saved.map(([slug, it]) => (
                      <Item key={slug} slug={slug} it={it} info={index?.get(slug)} k="s" onRemove={remove} />
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      </div>
      <style>{`
        .my-body { width: 100%; max-width: 760px; margin: 0 auto; padding: 48px 20px 64px; box-sizing: border-box; }
        .my-body h2 { margin: 32px 0 12px; font-family: 'Newsreader', Georgia, serif; font-weight: 500; font-size: 24px; }
        .my-note { margin: 8px 0 0; padding: 12px 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-surface); color: var(--text-secondary); }
        .my-note a { color: var(--accent); font-weight: 600; }
        .my-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
        .my-item { display: flex; gap: 16px; align-items: flex-start; padding: 16px; border: 1px solid var(--border); border-radius: 12px; background: var(--bg-surface); }
        .my-main { flex: 1; min-width: 0; }
        .my-sec { margin: 0 0 2px; font-size: 12px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--accent); }
        .my-name { font-family: 'Newsreader', Georgia, serif; font-size: 20px; color: var(--text-primary); text-decoration: none; }
        .my-name:hover { text-decoration: underline; }
        .my-d { margin: 4px 0 0; color: var(--text-secondary); font-size: 15px; }
        .my-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: 8px 0 0; font-size: 13px; color: var(--text-muted); }
        .my-new { color: var(--accent); font-weight: 600; }
        .my-rm { flex: none; min-height: 40px; padding: 0 12px; border: 1px solid var(--border); border-radius: 8px; background: transparent; color: var(--text-primary); font: inherit; font-size: 14px; cursor: pointer; }
        .my-bar { height: 4px; margin: 10px 0 0; border-radius: 999px; background: var(--border); overflow: hidden; }
        .my-bar span { display: block; height: 100%; background: var(--accent); }
        .my-empty { margin-top: 24px; display: grid; gap: 16px; justify-items: start; }
        .my-empty .auth-btn { width: auto; padding: 0 20px; text-decoration: none; }
      `}</style>
    </>
  )
}
