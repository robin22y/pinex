"""generate_screener.py — PineX Screener, rebuilt from scratch.

REPLACES generate_static_quickscanner.py. That script filtered with
generated CSS sibling selectors — roughly 1.47 million combination rules,
which broke twice under editing and could never produce a live match
count. This emits data and behaviour separately instead:

  static_build/screener.json      one minified array, short keys
  static_build/quickscanner.html  layout, styling, one vanilla script

The HTML keeps the quickscanner.html filename so the existing
netlify.toml rewrite (/quickscanner -> /quickscanner.html) and the
publish step in daily.yml keep working untouched. Renaming the route to
/screener is a separate pass.

PUBLISH — daily.yml step (12) copies the HTML into public/ and the JSON
into netlify/data/ (members only: served by netlify/functions/
member-content.js to signed-in users, never as a public file), under the
same guards: refuses on a missing or implausibly small file, snapshots
the previous pair into static_build_prev/, and stages them in one commit.
Stale JSON under fresh HTML is worse than not publishing.

Reads price_data (is_latest) + companies. Writes nothing to the database.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from db import supabase  # noqa: E402
import brand  # noqa: E402  (name / url read from src/brand.js)

OUT_DIR = Path(__file__).resolve().parent.parent / "static_build"
HTML_FILE = OUT_DIR / "quickscanner.html"
JSON_FILE = OUT_DIR / "screener.json"

# ── Site chrome: the same header and mobile tab bar as the static pages ──
# The nav (src/config/nav.js: Companies, Sectors, Insights, About, and
# Screener for a signed-in user) and the tab icons (src/lib/siteNav.js) are
# read from the JS sources with a regex, so the screener cannot drift from
# the rest of the site. The tab bar is Home plus the nav; the desktop links
# are the nav. auth items ship hidden; PAGE_JS shows them when a Supabase
# session is cached.
_SRC = Path(__file__).resolve().parent.parent / "src"
_NAV_JS = (_SRC / "config" / "nav.js").read_text(encoding="utf-8")
_SITE_NAV_JS = (_SRC / "lib" / "siteNav.js").read_text(encoding="utf-8")
_NAV_RE = r"\{\s*key:\s*'([^']+)',\s*label:\s*'([^']+)',\s*path:\s*'([^']+)'([^}]*)\}"


def _nav_items(block):
    return [{"key": k, "label": l, "path": p, "auth": bool(re.search(r"\bauth:\s*true", rest)),
             "short": (re.search(r"\bshort:\s*'([^']+)'", rest) or [None, None])[1]}
            for k, l, p, rest in re.findall(_NAV_RE, block)]


NAV_HOME = _nav_items(_NAV_JS.split("export const NAV_HOME", 1)[1].split("\n", 1)[0])
SITE_NAV = _nav_items(_NAV_JS.split("export const NAV = [", 1)[1].split("]", 1)[0])
BOTTOM_NAV = NAV_HOME + SITE_NAV
NAV_ICON_PATHS = dict(re.findall(r"^\s*(\w+):\s*'(<[^']*)',$", _SITE_NAV_JS, re.M))
if len(NAV_HOME) != 1 or not SITE_NAV or not all(t["key"] in NAV_ICON_PATHS for t in BOTTOM_NAV):
    raise RuntimeError("generate_screener.py: could not read the nav from src/config/nav.js / NAV_ICON_PATHS from src/lib/siteNav.js")


def auth_attr(n):
    return " data-auth hidden" if n.get("auth") else ""


def nav_icon(name, size=20):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" '
            'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
            f"{NAV_ICON_PATHS[name]}</svg>")


# Theme: same key and values as index.html and the study pages —
# 'sepia' = light (the default), 'dark' = dark, unset = follow the OS.
THEME_KEY = f"{brand.STORAGE_PREFIX}-theme"
THEME_HEAD_JS = (
    "(function(){try{var t=localStorage.getItem('" + THEME_KEY + "');"
    "if(t==='dark'||(t!=='sepia'&&window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches))"
    "document.documentElement.removeAttribute('data-theme')}catch(e){}})()"
)
THEME_JS = (
    "(function(){var d=document,r=d.documentElement,K='" + THEME_KEY + "';"
    "function dark(){return r.getAttribute('data-theme')!=='sepia'}"
    "function sync(){d.querySelectorAll('.th').forEach(function(b){b.setAttribute('aria-pressed',dark()?'true':'false')})}"
    "d.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.th');if(!b)return;"
    "var nd=!dark();if(nd)r.removeAttribute('data-theme');else r.setAttribute('data-theme','sepia');"
    "try{localStorage.setItem(K,nd?'dark':'sepia')}catch(_){}sync()});sync();"
    "try{for(var i=0;i<localStorage.length;i++){if(/^sb-.*-auth-token$|^[a-z0-9_]+-auth$/.test(localStorage.key(i))){"
    "var a=d.querySelector('.pf');if(a)a.href='/account';"
    "d.querySelectorAll('[data-auth]').forEach(function(x){x.hidden=false});break}}}catch(_){}"
    # Visit beacon -> netlify/functions/track-visit (admin -> Visits). Same
    # storage keys as src/lib/trackVisit.js and the study pages.
    "try{var ls=localStorage,ss=sessionStorage,TV='/.netlify/functions/track-visit';"
    "if(!navigator.webdriver&&!/^(localhost|127\\.|\\[::1\\])/.test(location.hostname)){"
    "var rid=function(){var a=new Uint8Array(12);crypto.getRandomValues(a);return Array.prototype.map.call(a,function(x){return x.toString(36).padStart(2,'0')}).join('').slice(0,20)},"
    "vid=function(s,k){try{var v=s.getItem(k);if(!v){v=rid();s.setItem(k,v)}return v}catch(_){return null}},tk;"
    "for(var i=0;i<ls.length;i++){if(/^sb-.*-auth-token$|^[a-z0-9_]+-auth$/.test(ls.key(i))){try{tk=JSON.parse(ls.getItem(ls.key(i))).access_token}catch(_){}break}}"
    "var bd=JSON.stringify({p:location.pathname+location.search,r:d.referrer,v:vid(ls,'" + brand.STORAGE_PREFIX + "_vid'),s:vid(ss,'" + brand.STORAGE_PREFIX + "_sid'),t:tk,a:'static'});"
    "if(!(navigator.sendBeacon&&navigator.sendBeacon(TV,new Blob([bd],{type:'text/plain'}))))fetch(TV,{method:'POST',body:bd,keepalive:true}).catch(function(){})}}catch(_){}"
    "})()"
)
THEME_BTN = (
    '<button type="button" class="th" aria-label="Dark mode" aria-pressed="false">'
    '<svg class="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">'
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
    '<svg class="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg></button>'
)


CUR = ' aria-current="page"'


def top_bar(links):
    a = "".join(
        f'<a href="{esc(n["path"])}"{auth_attr(n)}{CUR if n["key"] == "screener" else ""}>{esc(n["label"])}</a>'
        for n in links)
    return (
        '<header class="hd"><nav aria-label="Site">'
        f'<a class="mk" href="/" aria-label="{esc(brand.NAME)} home">{esc(brand.WORDMARK_LEAD)}<span>{esc(brand.WORDMARK_ACCENT)}</span></a>'
        f'<span class="ln">{a}</span><span class="grow"></span><span class="tools">'
        f'<a class="ic" href="/#search" aria-label="Search companies">{nav_icon("search")}</a>'
        f"{THEME_BTN}"
        f'<a class="ic pf" href="/login" aria-label="Your account">{nav_icon("profile")}</a>'
        "</span></nav></header>\n"
    )


def tab_bar():
    return (
        '<nav class="tabs" aria-label="Main">'
        + "".join(
            f'<a href="{t["path"]}"{auth_attr(t)}{CUR if t["key"] == "screener" else ""}>'
            f'{nav_icon(t["key"])}<span>{esc(t["short"] or t["label"])}</span></a>'
            for t in BOTTOM_NAV)
        + "</nav>\n"
    )

# A month is ~21 trading sessions, not 30 — 30 would count days the
# exchange was shut.
SESSIONS_PER_MONTH = 21
PAGE_SIZE = 1000

# Stage codes. -1 is unclassified: 117 of 2,122 rows carry no stage, so
# the four named stages do not sum to the universe. The sheet shows the
# gap as its own row rather than leaving the arithmetic unexplained.
STAGES = [(0, "Basing"), (1, "Advancing"), (2, "Topping"), (3, "Declining")]
STAGE_BY_NAME = {
    "stage 1": 0, "basing": 0,
    "stage 2": 1, "advancing": 1,
    "stage 3": 2, "topping": 2,
    "stage 4": 3, "declining": 3,
}

# Bitmask. One integer per row instead of nine booleans — it is the
# difference between ~48 and ~110 bytes per record.
F_DMA50, F_DMA150, F_DMA200 = 1, 2, 4
F_NEAR_HIGH, F_NEW_HIGH, F_NEW_LOW = 8, 16, 32
F_VOL15, F_VOL20, F_LAKH = 64, 128, 256

# (filter id, label, bit) — the page renders these in order.
PRICE_FILTERS = [
    ("p1", "Above 50 DMA", F_DMA50),
    ("p2", "Above 150 DMA", F_DMA150),
    ("p3", "Above 200 DMA", F_DMA200),
    ("p4", "Within 5% of high", F_NEAR_HIGH),
    ("p5", "New 52-week high", F_NEW_HIGH),
    ("p6", "New 52-week low", F_NEW_LOW),
]
VOLUME_FILTERS = [
    ("v1", "1.5x normal volume", F_VOL15),
    ("v2", "2x normal volume", F_VOL20),
    ("v3", "Over 1L shares a day", F_LAKH),
]


def num(v):
    if v is None:
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if f == f else None  # NaN check


def paginate(build):
    out, start = [], 0
    while True:
        res = build(start, start + PAGE_SIZE - 1).execute()
        batch = res.data or []
        out.extend(batch)
        if len(batch) < PAGE_SIZE:
            return out
        start += PAGE_SIZE


def fetch_symbols() -> dict[str, str]:
    rows = paginate(
        lambda a, b: supabase.table("companies")
        .select("id,symbol,is_suspended,is_index_proxy").order("id").range(a, b)
    )
    # Filtered in Python: PostgREST neq.true drops NULL rows, because
    # NULL <> true is NULL rather than true.
    out = {
        r["id"]: r["symbol"] for r in rows
        if r.get("is_suspended") is not True
        and r.get("is_index_proxy") is not True and r.get("symbol")
    }
    print(f"  {len(rows):,} companies -> {len(out):,} in the screener universe")
    return out


def fetch_latest() -> tuple[dict, str | None]:
    rows = paginate(
        lambda a, b: supabase.table("price_data")
        .select("company_id,date,close,stage,dma_50,dma_150,dma_200,"
                "vol_ratio,high_52w,low_52w,avg_volume_30d")
        .eq("is_latest", True).order("company_id").range(a, b)
    )
    latest, as_of = {}, None
    for r in rows:
        latest[r["company_id"]] = r
        d = r.get("date")
        if d and (as_of is None or d > as_of):
            as_of = d
    print(f"  {len(latest):,} is_latest price_data rows (as of {as_of})")
    return latest, as_of


def build_rows(symbols, latest) -> list[dict]:
    rows = []
    for cid, symbol in symbols.items():
        src = latest.get(cid)
        if not src:
            continue
        close = num(src.get("close"))
        if close is None or close <= 0:
            continue

        raw = (src.get("stage") or "").strip().lower()
        stage = STAGE_BY_NAME.get(raw, -1)

        high = num(src.get("high_52w"))
        low = num(src.get("low_52w"))
        # Percent from the 52-week high, signed. The high is the max close
        # of the window and today is inside it, so this is <= 0 always;
        # 0 means a new high is being set right now.
        dist = None
        if high and high > 0:
            dist = round((close - high) / high * 100.0, 1)

        vr = num(src.get("vol_ratio"))
        adv = num(src.get("avg_volume_30d"))

        f = 0
        for field, bit in (("dma_50", F_DMA50), ("dma_150", F_DMA150),
                           ("dma_200", F_DMA200)):
            ma = num(src.get(field))
            if ma is not None and ma > 0 and close > ma:
                f |= bit
        if dist is not None and dist >= -5.0:
            f |= F_NEAR_HIGH
        if high and high > 0 and close >= high * 0.999:
            f |= F_NEW_HIGH
        if low and low > 0 and close <= low * 1.001:
            f |= F_NEW_LOW
        if vr is not None and vr >= 1.5:
            f |= F_VOL15
        if vr is not None and vr >= 2.0:
            f |= F_VOL20
        if adv is not None and adv > 100_000:
            f |= F_LAKH

        rows.append({
            "t": symbol,
            "s": stage,
            "d": dist,
            # Average monthly SHARES. Stored as an int — the page formats it.
            "v": None if adv is None else int(adv * SESSIONS_PER_MONTH),
            "f": f,
        })

    # Alphabetical by ticker. Sorting by distance-from-high put ~1,100
    # consecutive Advancing rows at the top, which reads as a broken page.
    rows.sort(key=lambda r: r["t"])
    return rows


def counts(rows) -> dict[str, int]:
    c = {f"st{code}": 0 for code, _ in STAGES}
    c["stU"] = 0
    for fid, _label, _bit in PRICE_FILTERS + VOLUME_FILTERS:
        c[fid] = 0
    for r in rows:
        c["stU" if r["s"] == -1 else f"st{r['s']}"] += 1
        for fid, _label, bit in PRICE_FILTERS + VOLUME_FILTERS:
            if r["f"] & bit:
                c[fid] += 1
    return c


# ── Page ────────────────────────────────────────────────────────────────
# Colour direction: the DATA is the brightest thing. Near-white tickers
# and numbers, mid-grey labels; the contrast between those two carries the
# hierarchy, not colour or weight. Accent is a desaturated green used only
# on selected filter ticks — never on a large button.
#
# Stage hues are four muted tones of similar saturation. Deliberately NOT
# red-for-declining / green-for-advancing: that reads as a verdict, and
# the page is a classification, not advice.
CSS = """*{margin:0;padding:0;box-sizing:border-box}
:root{
 /* Light (default) — mirrors src/theme.css [data-theme="sepia"]: navy
    ink on white, the brand accent from src/brand.js (BRAND_ACCENT). */
 --bg:#F9FAFB;--surface:#FFFFFF;--raised:#F2F4F7;--line:#E4E7EC;--line-soft:#EEF0F3;
 --ink:#141B34;--ink-2:#363D55;--ink-3:#545B70;
 --accent:%(accent_light)s;--on-accent:%(on_light)s;
 --header:rgba(249,250,251,.85);
 --s0:#2A5A88;--s1:#1D7348;--s2:#855600;--s3:#B23A2E;--sU:#5F6679;
 --sans:"Inter",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
 --mono:ui-monospace,"SF Mono","Cascadia Mono",Menlo,Consolas,monospace;
 color-scheme:light}
:root:not([data-theme="sepia"]){
 /* Dark — mirrors src/theme.css :root. */
 --bg:#0E0F12;--surface:#15171B;--raised:#1B1E23;--line:#25282E;--line-soft:#1D2025;
 --ink:#ECEBE6;--ink-2:#B8B6AF;--ink-3:#9C9A92;
 --accent:%(accent_dark)s;--on-accent:%(on_dark)s;
 --header:rgba(14,15,18,.8);
 --s0:#7FAEDC;--s1:#5CB88A;--s2:#D8A64E;--s3:#E58078;--sU:#8A8F98;
 color-scheme:dark}
@font-face{font-family:"Inter";font-style:normal;font-weight:100 900;
 font-display:swap;src:url(/fonts/inter-latin-wght-normal.woff2) format("woff2");
 unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
/* SITE CHROME — the same header and mobile tab bar as the homepage and
   study pages (.px-bar / .px-tabs in src/styles/study.css): wordmark,
   site.nav links from 768px, search / theme / profile icons; under 768px
   the five tabs from src/lib/siteNav.js. */
.hd{position:sticky;top:0;z-index:40;background:var(--header);
 -webkit-backdrop-filter:saturate(180%) blur(12px);backdrop-filter:saturate(180%) blur(12px);
 border-bottom:1px solid var(--line)}
.hd nav{max-width:1200px;margin:0 auto;height:52px;padding:0 16px;display:flex;
 align-items:center;gap:8px}
.hd .mk{flex:none;display:inline-flex;align-items:center;min-height:44px;
 font:700 19px/1 var(--sans);letter-spacing:-.03em;color:var(--ink);text-decoration:none}
.hd .mk span{color:var(--accent)}
.hd .ln{display:none}
.hd .grow{flex:1}
.hd .tools{display:flex;align-items:center;gap:2px;margin-right:-6px}
.ic,.th{flex:none;width:44px;height:44px;display:inline-flex;align-items:center;
 justify-content:center;border:0;border-radius:8px;background:transparent;
 color:var(--ink-2);cursor:pointer;text-decoration:none}
.ic:hover,.th:hover{background:var(--raised);color:var(--ink)}
.ic svg{width:20px;height:20px}.th svg{width:18px;height:18px}
.th .i-moon{display:none}
:root:not([data-theme="sepia"]) .th .i-sun{display:none}
:root:not([data-theme="sepia"]) .th .i-moon{display:block}
.hd a:focus-visible,.th:focus-visible,.tabs a:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.tabs{position:fixed;bottom:0;left:0;right:0;z-index:45;display:flex;
 height:calc(64px + env(safe-area-inset-bottom));padding-bottom:env(safe-area-inset-bottom);
 background:var(--header);-webkit-backdrop-filter:saturate(180%) blur(12px);
 backdrop-filter:saturate(180%) blur(12px);border-top:1px solid var(--line)}
.tabs a{flex:1;position:relative;display:flex;flex-direction:column;align-items:center;
 justify-content:center;gap:4px;min-height:44px;font:500 11px/1 var(--sans);
 color:var(--ink-3);text-decoration:none}
.tabs a svg{width:22px;height:22px}
.tabs a[aria-current="page"]{color:var(--accent);font-weight:600}
.ln a[hidden],.tabs a[hidden]{display:none!important}
.tabs a[aria-current="page"]::before{content:'';position:absolute;top:0;left:50%;
 width:28px;height:2px;margin-left:-14px;border-radius:0 0 2px 2px;background:var(--accent)}
/* Clears the fixed tab bar so nothing sits under it. */
body{padding-bottom:calc(72px + env(safe-area-inset-bottom))}
@media(min-width:768px){
 .tabs{display:none}
 body{padding-bottom:0}
 .hd nav{height:56px;padding:0 32px;gap:24px}
 .hd .ln{display:flex;align-items:center;gap:2px;min-width:0;overflow-x:auto;scrollbar-width:none}
 .hd .ln a{display:inline-flex;align-items:center;height:36px;padding:0 12px;border-radius:8px;
  font:500 14px/1 var(--sans);color:var(--ink-2);text-decoration:none;white-space:nowrap}
 .hd .ln a:hover{color:var(--ink);background:var(--raised)}
 .hd .ln a[aria-current="page"]{color:var(--ink);background:var(--raised);font-weight:600}
 .hd .grow{display:none}
 .ic,.th{width:40px;height:40px}
}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
body{background:var(--bg);color:var(--ink);font:15px/1.5 var(--sans);
 -webkit-font-smoothing:antialiased;font-variant-numeric:tabular-nums}
/* Same skip link and visually-hidden helper as the study pages. */
.skip{position:absolute;left:-9999px;top:8px;z-index:100;padding:8px 12px;
 border-radius:8px;background:var(--accent);color:var(--on-accent)}
.skip:focus{left:8px}
.sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;
 clip:rect(0,0,0,0);white-space:nowrap;border:0}
/* PAGE — mirrors the homepage (src/styles/home.css): eyebrow + 28px
   heading + lede, white cards with hairlines and 16px corners, pill
   chips, badge rows. */
.wrap{max-width:1200px;margin:0 auto;padding:0 16px}
.ph{padding:24px 0 16px}
.eyebrow{margin:0 0 6px;font:600 12px/1.3 var(--sans);letter-spacing:.06em;
 text-transform:uppercase;color:var(--accent)}
.ph h1{font:650 28px/1.15 var(--sans);letter-spacing:-.025em;text-wrap:balance}
.lede{margin-top:8px;font-size:15px;line-height:1.55;color:var(--ink-2);max-width:62ch}
.asof{display:inline-flex;align-items:center;height:28px;margin-top:12px;padding:0 10px;
 border-radius:999px;border:1px solid var(--line);background:var(--surface);
 font-size:13px;color:var(--ink-2)}
.card{background:var(--surface);border:1px solid var(--line);border-radius:16px}
/* The live count stays on screen while you tick. */
.bar{position:sticky;top:52px;z-index:20;display:flex;align-items:center;gap:12px;
 min-height:52px;padding:4px 8px 4px 16px;border-radius:12px;
 background:var(--header);-webkit-backdrop-filter:saturate(180%) blur(12px);
 backdrop-filter:saturate(180%) blur(12px);border:1px solid var(--line)}
.bar .chain{flex:1;min-width:0;font-size:14px;color:var(--ink-2);
 overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bar .n{flex:none;font-weight:600;font-size:14px;color:var(--ink)}
.clear{flex:none;min-height:44px;padding:0 12px;border:0;border-radius:8px;background:none;
 color:var(--accent);font:600 14px/1 var(--sans);cursor:pointer}
.clear:hover{background:var(--raised)}
.clear[hidden]{display:none}
.filters{margin-top:12px;padding:0 16px 16px}
fieldset{border:0;margin:0;padding:0;min-width:0}
legend{padding:16px 0 10px;font:600 12px/1.3 var(--sans);letter-spacing:.06em;
 text-transform:uppercase;color:var(--ink-3)}
.chips{display:flex;flex-wrap:wrap;gap:8px}
/* Each condition is a pill; the checkbox fills it (transparent), so the
   whole pill is the control for mouse, touch, keyboard and screen
   readers. Ticked: accent fill AND a check mark, not colour alone. */
.chip{position:relative;display:inline-flex;align-items:center;gap:6px;min-height:44px;
 padding:0 14px;border:1px solid var(--line);border-radius:999px;background:var(--surface);
 font:500 14px/1 var(--sans);color:var(--ink);white-space:nowrap;user-select:none}
.chip:hover{border-color:var(--accent)}
.chip input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:pointer}
.chip em{font-style:normal;font-size:12px;color:var(--ink-3)}
.chip:has(input:checked){background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.chip:has(input:checked)::before{content:"\\2713";font-weight:700}
.chip:has(input:checked) em{color:var(--on-accent)}
.chip:has(input:focus-visible){outline:2px solid var(--accent);outline-offset:2px}
.note{padding-top:14px;font-size:13px;line-height:1.6;color:var(--ink-3)}
.results{margin-top:16px;overflow:hidden}
#list{list-style:none}
#list li+li{border-top:1px solid var(--line)}
.row{display:flex;flex-direction:column;gap:4px;min-height:60px;padding:12px 16px;
 color:var(--ink);text-decoration:none}
.row:hover{background:var(--raised)}
.row:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.r1,.r2{display:flex;justify-content:space-between;align-items:center;gap:12px}
.r1 b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
 font-weight:600;font-size:15px}
.r2{font-size:13px;color:var(--ink-2)}
.r2 span+span{color:var(--ink-3)}
.st{flex:none;display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:999px;
 font:600 12px/1 var(--sans);background:color-mix(in srgb,currentColor 10%,transparent)}
.s0{color:var(--s0)}.s1{color:var(--s1)}.s2{color:var(--s2)}.s3{color:var(--s3)}.sU{color:var(--sU)}
#msg,.empty{padding:24px 16px;font-size:14px;line-height:1.6;color:var(--ink-2)}
#msg[hidden],.empty[hidden]{display:none}
footer{max-width:1200px;margin:24px auto 0;padding:20px 16px 32px;border-top:1px solid var(--line);
 font-size:12px;line-height:1.7;color:var(--ink-3)}
footer p+p{margin-top:8px}
@media(min-width:768px){
 .wrap{padding:0 32px}
 footer{padding:20px 32px 40px}
 .ph{padding:32px 0 20px}
 .ph h1{font-size:34px}
 .lede{font-size:16px}
 .bar{top:56px}
 .filters{padding:0 20px 20px}
 #list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
 #list li+li{border-top:0}
 #list li{border-bottom:1px solid var(--line)}
 #list li:nth-child(odd){border-right:1px solid var(--line)}
}
@media(min-width:1024px){
 #list{grid-template-columns:repeat(3,minmax(0,1fr))}
 #list li:nth-child(odd){border-right:0}
 #list li:not(:nth-child(3n)){border-right:1px solid var(--line)}
}"""

DISCLAIMER = [
    f"{brand.NAME} displays historical market behaviour and market-structure "
    "observations. It does not provide investment advice, recommendations, "
    "or trade instructions.",
    "Always independently verify all data at nseindia.com before making "
    f"any financial decision. {brand.NAME} is not a SEBI-registered Investment "
    "Adviser.",
]


# One script block. Vanilla, no libraries, no build step. ~95 lines of
# logic, inside the 150-line budget.
#
# Filtering is a single .filter()-style pass over 2,122 objects and ONE
# innerHTML write. No virtual scroller, no pagination — the whole render
# is well under a frame at this size.
# NOTE: this template is applied with Python's % operator, so every
# literal percent sign inside it must be doubled. There is exactly one,
# in pct().
# scripts/static/member-session.js (window.pxMember), shared with the study
# pages; inlined without its comment lines.
MEMBER_JS = "\n".join(
    ln.strip() for ln in (Path(__file__).resolve().parent / "static" / "member-session.js")
    .read_text(encoding="utf-8").splitlines()
    if ln.strip() and not ln.strip().startswith("//"))

# scripts/static/signup-reminder.js, shared with the study pages: a guest
# gets a "create a free account" card every 2 minutes.
SIGNUP_JS = "\n".join(
    ln.strip() for ln in (Path(__file__).resolve().parent / "static" / "signup-reminder.js")
    .read_text(encoding="utf-8").splitlines()
    if ln.strip() and not ln.strip().startswith("//")
).replace("__PX_SIGNUP_KEY__", f"{brand.STORAGE_PREFIX}-signup-next")

# scripts/static/cookie-banner.js, shared with the study pages: the
# "Accept all" / "Necessary only" choice (same key as the app's banner).
COOKIE_JS = "\n".join(
    ln.strip() for ln in (Path(__file__).resolve().parent / "static" / "cookie-banner.js")
    .read_text(encoding="utf-8").splitlines()
    if ln.strip() and not ln.strip().startswith("//")
).replace("__PX_COOKIE_KEY__", f"{brand.STORAGE_PREFIX}_cookies_accepted")

JS = """(function(){
var $=function(i){return document.getElementById(i)};
var list=$('list'),msg=$('msg'),bar=$('n'),chain=$('chain'),
    clr=$('clear'),filters=$('filters'),results=$('results'),empty=$('empty');
function esc(t){return String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;')}
var DATA=[],ST={},LBL=%(labels)s,MASK=%(masks)s;
var SNAME=['Basing','Advancing','Topping','Declining'];

function fmt(n){
  if(n==null)return '\\u2014';
  var a=[[1e9,'B'],[1e6,'M'],[1e3,'K']],i;
  for(i=0;i<a.length;i++)if(n>=a[i][0])return (n/a[i][0]).toFixed(1)+a[i][1];
  return String(n);
}
function pct(d){
  if(d==null)return '\\u2014';
  return d>=-0.05?'at high':d.toFixed(1)+'%% from high';
}
function scls(s){return s<0?'sU':'s'+s}
function stxt(s){return s<0?'Unclassified':SNAME[s]}
function sname(s){return s<0?'Unclassified':SNAME[s]}

// STAGE is OR; everything else is AND, within a heading and across.
//
// The distinction is whether two ticks CAN hold at once. A stock has
// exactly one stage, so Basing + Advancing under AND returns nothing --
// ticking a second stage has to widen. A stock can sit above its 50, 150
// and 200 DMA simultaneously, so those must narrow: three ticks means all
// three, not any one.
function match(r){
  if(ST.stage.length && ST.stage.indexOf(r.s)<0) return false;
  for(var g in MASK){
    var sel=ST[g];
    for(var i=0;i<sel.length;i++) if(!(r.f & MASK[g][sel[i]])) return false;
  }
  return true;
}

function render(){
  var names=[],i2,g;
  for(i2=0;i2<ST.stage.length;i2++) names.push(sname(ST.stage[i2]));
  for(g in MASK) for(i2=0;i2<ST[g].length;i2++) names.push(LBL[ST[g][i2]]);
  chain.textContent=names.join(' \u00b7 ');
  clr.hidden=!names.length;

  // NO TICKERS UNTIL A FILTER IS SET. The bar still reports the size of
  // the universe and the sheet still carries a live count against every
  // condition, so the page is not silent about what it holds — it
  // just does not list names unasked.
  if(!names.length){
    list.innerHTML='';
    results.hidden=false;
    empty.hidden=false;
    empty.innerHTML='Pick a condition above to list stocks.<br>Each number'
      +' is how many stocks meet that condition on its own.';
    bar.textContent=DATA.length.toLocaleString('en-IN')+' stocks';
    return;
  }

  var out=[],n=0,i,r;
  for(i=0;i<DATA.length;i++){
    r=DATA[i];
    if(!match(r)) continue;
    n++;
    out.push('<li><a class="row" href="/stock/'+encodeURIComponent(r.t)+'">'
      +'<span class="r1"><b>'+esc(r.t)+'</b> '
      +'<span class="st '+scls(r.s)+'">'+stxt(r.s)+'</span></span> '
      +'<span class="r2"><span>'+pct(r.d)+'</span> '
      +'<span>Vol '+fmt(r.v)+'<span class="sr"> shares</span>/month</span></span></a></li>');
  }
  list.innerHTML=out.join('');
  empty.hidden=n>0;
  if(!n) empty.textContent='No stock meets all of these conditions. Untick one to widen the list.';
  bar.textContent=n.toLocaleString('en-IN')+' stock'+(n===1?'':'s');
}

function readFilters(){
  ST={stage:[]};
  for(var g in MASK) ST[g]=[];
  var boxes=filters.querySelectorAll('input[type=checkbox]'),i,b;
  for(i=0;i<boxes.length;i++){
    b=boxes[i];
    if(!b.checked) continue;
    if(b.getAttribute('data-g')==='stage')
      ST.stage.push(parseInt(b.getAttribute('data-v'),10));
    else ST[b.getAttribute('data-g')].push(b.id);
  }
  render();
}

clr.onclick=function(){
  var boxes=filters.querySelectorAll('input[type=checkbox]'),i;
  for(i=0;i<boxes.length;i++) boxes[i].checked=false;
  readFilters();
};
filters.addEventListener('change',readFilters);

// Members only: the rows come from member-content with the visitor's
// Supabase session (member-session.js); a guest gets a log-in prompt.
var gate=function(){
  msg.hidden=false;
  msg.innerHTML='The screener is for registered members. '
    +'<a href="/register?next=%%2Fquickscanner">Create a free account</a>'
    +' or <a href="/login?next=%%2Fquickscanner">log in</a> to use it.';
  bar.textContent='\\u2014';
};
(window.pxMember?pxMember('what=screener'):Promise.resolve(null)).then(function(r){
  if(!r) return null;
  if(!r.ok) throw new Error(r.status);
  return r.json();
}).then(function(d){
  if(!d){gate();return}
  DATA=d; msg.hidden=true; results.hidden=false;
  ST={stage:[]}; for(var g in MASK) ST[g]=[];
  render();
}).catch(function(){
  msg.hidden=false;
  msg.textContent='The stock list could not be loaded. Reload the page,'
    +' or check back shortly.';
  bar.textContent='\\u2014';
});
})();"""


def esc(s):
    return (str(s).replace("&", "&amp;").replace("<", "&lt;")
            .replace(">", "&gt;"))


def build_html(as_of, c):
    def box(fid, label, group, value, count):
        return (f'<label class="chip"><input type="checkbox" id="{fid}" '
                f'data-g="{group}" data-v="{value}">'
                f'<span>{esc(label)}</span> <em>{count:,}<span class="sr"> stocks</span></em></label>')

    stage_boxes = "".join(
        box(f"st{code}", name, "stage", code, c[f"st{code}"])
        for code, name in STAGES
    ) + box("stU", "Unclassified", "stage", -1, c["stU"])
    price_boxes = "".join(
        box(fid, lbl, "price", "", c[fid]) for fid, lbl, _b in PRICE_FILTERS)
    vol_boxes = "".join(
        box(fid, lbl, "vol", "", c[fid]) for fid, lbl, _b in VOLUME_FILTERS)

    script = JS % {
        "labels": json.dumps(
            {fid: lbl for fid, lbl, _b in PRICE_FILTERS + VOLUME_FILTERS},
            separators=(",", ":")),
        "masks": json.dumps({
            "price": {fid: bit for fid, _l, bit in PRICE_FILTERS},
            "vol": {fid: bit for fid, _l, bit in VOLUME_FILTERS},
        }, separators=(",", ":")),
    }

    date_txt = ""
    if as_of:
        y, m, d = as_of[:10].split("-")
        months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
        date_txt = f"{int(d)} {months[int(m) - 1]} {y}"

    disclaimer = "".join(f"<p>{esc(p)}</p>" for p in DISCLAIMER)
    # Placeholders swapped by hand, not %: the CSS is full of literal %.
    css = CSS
    for k, v in {"accent_light": brand.ACCENT_LIGHT, "on_light": brand.ACCENT_ON_LIGHT,
                 "accent_dark": brand.ACCENT_DARK, "on_dark": brand.ACCENT_ON_DARK}.items():
        css = css.replace(f"%({k})s", v)

    return (
        '<!doctype html>\n<html lang="en" data-theme="sepia">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width,initial-scale=1">\n'
        f"<script>{THEME_HEAD_JS}</script>\n"
        f'<meta name="theme-color" content="{esc(brand.THEME_COLOR)}">\n'
        f'<link rel="canonical" href="{esc(brand.URL)}/quickscanner">\n'
        f"<title>Screener · Market Tools · {esc(brand.NAME)}</title>\n"
        '<meta name="description" content="Filter every NSE-listed stock by market-cycle stage, '
        'price against its moving averages and 52-week range, and trading volume.">\n'
        '<link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>\n'
        f"<style>{css}</style>\n</head>\n<body>\n"
        '<a class="skip" href="#main">Skip to content</a>\n'
        f"{top_bar(SITE_NAV)}"
        '<main class="wrap" id="main">\n'
        '<header class="ph"><p class="eyebrow">Screens</p><h1>Stock screener</h1>'
        '<p class="lede">Filter every NSE-listed stock by market-cycle stage, '
        'where the price sits against its averages and 52-week range, and '
        'trading volume.</p>'
        + (f'<p class="asof">Data as of&nbsp;<time datetime="{esc(as_of[:10])}">{esc(date_txt)}</time></p>' if as_of else '')
        + "</header>\n"
        # The live count stays visible (sticky) while ticking; role=status
        # announces it to screen readers after each change.
        '<div class="bar">'
        '<span class="chain" id="chain"></span>'
        '<span class="n" id="n" role="status" aria-live="polite">—</span>'
        '<button class="clear" id="clear" type="button" hidden>Clear all</button>'
        "</div>\n"
        # Filters inline and always on screen, one fieldset per group.
        '<form class="card filters" id="filters" aria-label="Screen conditions" onsubmit="return false">'
        f'<fieldset><legend>Stage</legend><div class="chips">{stage_boxes}</div></fieldset>'
        f'<fieldset><legend>Price</legend><div class="chips">{price_boxes}</div></fieldset>'
        f'<fieldset><legend>Volume</legend><div class="chips">{vol_boxes}</div></fieldset>'
        '<p class="note">Ticking two stages shows stocks in either. '
        "Every other condition must all be true.</p>"
        "</form>\n"
        # Never a spinner or a skeleton — real rows or a sentence.
        '<p id="msg" role="status">Loading the stock list…</p>\n'
        '<section class="card results" id="results" aria-label="Matching stocks" hidden>'
        '<ul id="list"></ul><p class="empty" id="empty" hidden></p></section>\n'
        "</main>\n"
        f"<footer>{disclaimer}</footer>\n"
        f"{tab_bar()}"
        f"<script>{MEMBER_JS}</script>\n<script>{script}</script>\n<script>{THEME_JS}</script>\n<script>{SIGNUP_JS}</script>\n<script>{COOKIE_JS}</script>\n</body>\n</html>\n"
    )


def main():
    print("=" * 62)
    print("PINEX SCREENER — data + page")
    print("=" * 62)
    symbols = fetch_symbols()
    latest, as_of = fetch_latest()
    rows = build_rows(symbols, latest)
    c = counts(rows)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(rows, separators=(",", ":"), ensure_ascii=False)
    JSON_FILE.write_text(payload, encoding="utf-8")
    html = build_html(as_of, c)
    HTML_FILE.write_text(html, encoding="utf-8")

    print(f"\n  universe {len(rows):,} rows   as of {as_of}")
    print("  stage: " + ", ".join(
        f"{name} {c[f'st{code}']:,}" for code, name in STAGES)
        + f", Unclassified {c['stU']:,}")
    for fid, lbl, _b in PRICE_FILTERS + VOLUME_FILTERS:
        print(f"    {lbl:<24}{c[fid]:>7,}")
    jb, hb = len(payload.encode()), len(html.encode())
    print(f"\n  screener.json      {jb:>8,} B  ({jb / 1024:.1f} KB)")
    print(f"  quickscanner.html  {hb:>8,} B  ({hb / 1024:.1f} KB)")
    print(f"  total              {jb + hb:>8,} B  ({(jb + hb) / 1024:.1f} KB)")
    if jb > 200 * 1024:
        print("  !! screener.json is over the 200 KB budget")
    return 0


if __name__ == "__main__":
    sys.exit(main())
