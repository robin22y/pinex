"""
fetch_global_breadth.py — daily advances / declines for US and UK stocks.

Writes public.global_breadth (scripts/sql/global_breadth.sql): one row per
market per trading day.

  US_SP500    S&P 500 members        (Wikipedia: List of S&P 500 companies)
  US_NYSE     NYSE common stocks     (Nasdaq Trader symbol directory)
  US_NASDAQ   Nasdaq common stocks   (Nasdaq Trader symbol directory)
  UK_FTSE350  FTSE 100 + FTSE 250    (Wikipedia: FTSE 100 Index, FTSE 250 Index)

NYSE and Nasdaq count common stocks only (ADRs included): ETFs, test issues,
preferred shares, warrants, units, rights and notes are left out, so the
figures differ from exchange totals that count every issue.

Prices are daily closes from yfinance. A member advances when its close is
above the previous trading day's close, declines when below, is unchanged
when equal (compared at 4 decimal places). Members without both closes are
left out of that day's universe, and members yfinance has no prices for at
all (often new or renamed listings) are left out of the coverage check.

New 52-week highs / lows: a stock makes a new high when its intraday high is
above the highest high of the previous 252 sessions, and a new low when its
low is below the lowest low. Stocks with under 240 earlier sessions (recent
listings) are not counted; when most of a day's stocks lack that history (the
early days of a long backfill), both are written as NULL.

Runs nightly at 22:15 UTC (.github/workflows/global_breadth.yml), after the
US close. Safe to re-run: rows are upserted on (market, trade_date). After
each write, rows older than 365 days are deleted, so the table holds one
rolling year.

A backfill uses today's index members, so older days leave out companies
that have since left the index; their counts are slightly off.

Usage:
  python scripts/fetch_global_breadth.py              # latest day, all markets
  python scripts/fetch_global_breadth.py --days 5     # last 5 trading days (max 250)
  python scripts/fetch_global_breadth.py --market US_SP500 --dry-run

Env: SUPABASE_URL (or VITE_SUPABASE_URL) and SUPABASE_SERVICE_KEY,
from the environment or scripts/.env.
"""

from __future__ import annotations

import argparse
import os
import re
import sys
from datetime import date, datetime, time, timedelta, timezone
from io import StringIO
from pathlib import Path

import pandas as pd
import requests
import yfinance as yf
from zoneinfo import ZoneInfo

SCRIPT_DIR = Path(__file__).resolve().parent

# Wikipedia refuses requests without a descriptive User-Agent.
HEADERS = {"User-Agent": "global-breadth-fetch/1.0 (daily index breadth; python-requests)"}

SP500_URL = "https://en.wikipedia.org/wiki/List_of_S%26P_500_companies"
FTSE100_URL = "https://en.wikipedia.org/wiki/FTSE_100_Index"
FTSE250_URL = "https://en.wikipedia.org/wiki/FTSE_250_Index"
SYMDIR = "https://www.nasdaqtrader.com/dynamic/SymDir/"

# A day is written only when at least this share of members has both closes
# (guards against a half-loaded yfinance day or a broken member list).
MIN_COVERAGE = 0.8
MIN_MEMBERS = {"US_SP500": 450, "US_NYSE": 1500, "US_NASDAQ": 2500, "UK_FTSE350": 300}

# The table holds one rolling year: rows older than this are deleted after
# every write. MAX_DAYS (about a trading year) keeps a backfill inside it.
KEEP_DAYS = 365
MAX_DAYS = 250

# A day counts only once its market has closed (plus a margin for late
# prints); before that yfinance's "close" for today is an intraday price.
CLOSED_AFTER = {
    "US_SP500": (ZoneInfo("America/New_York"), time(16, 30)),
    "US_NYSE": (ZoneInfo("America/New_York"), time(16, 30)),
    "US_NASDAQ": (ZoneInfo("America/New_York"), time(16, 30)),
    "UK_FTSE350": (ZoneInfo("Europe/London"), time(17, 0)),
}


def session_closed(market: str, d) -> bool:
    tz, at = CLOSED_AFTER[market]
    now = datetime.now(tz)
    return d < now.date() or (d == now.date() and now.time() >= at)


def log(msg: str) -> None:
    print(f"[global_breadth] {msg}", flush=True)


# ── Members ─────────────────────────────────────────────────────────────


def _tables(url: str) -> list[pd.DataFrame]:
    r = requests.get(url, headers=HEADERS, timeout=30)
    r.raise_for_status()
    return pd.read_html(StringIO(r.text))


def _column(df: pd.DataFrame, names: tuple[str, ...]) -> str | None:
    for col in df.columns:
        label = " ".join(str(c) for c in col) if isinstance(col, tuple) else str(col)
        if label.strip().lower() in names:
            return col
    return None


def sp500_members() -> list[str]:
    for df in _tables(SP500_URL):
        col = _column(df, ("symbol", "ticker"))
        if col is not None and len(df) >= 400:
            # yfinance writes class shares with a dash: BRK.B → BRK-B.
            return sorted({str(s).strip().replace(".", "-") for s in df[col].dropna() if str(s).strip()})
    raise RuntimeError("S&P 500 member table not found on Wikipedia")


def _ftse_members(url: str, at_least: int) -> list[str]:
    for df in _tables(url):
        col = _column(df, ("ticker", "epic", "ticker symbol"))
        if col is not None and len(df) >= at_least:
            out = set()
            for s in df[col].dropna():
                t = str(s).strip().upper().rstrip(".")
                if not t or t == "NAN":
                    continue
                # London tickers on yfinance: BT.A → BT-A.L, RR → RR.L
                out.add(f"{t.replace('.', '-')}.L")
            return sorted(out)
    raise RuntimeError(f"member table not found: {url}")


def ftse350_members() -> list[str]:
    return sorted(set(_ftse_members(FTSE100_URL, 90)) | set(_ftse_members(FTSE250_URL, 200)))


# Security names that are not common stock. Whole words, so names such as
# "United" or "Bright" are safe; "depositary shares, each" is the wording of
# fractional preferred shares (plain ADRs stay in).
NOT_COMMON = re.compile(
    r"\b(warrants?|units?|rights?|preferred|preference|notes?|debentures?|subordinated|etns?|perpetual|"
    r"exchange[- ]traded)\b|%|depositary shares?,? each",
    re.I,
)


def _symdir(fname: str) -> list[dict]:
    """A Nasdaq Trader pipe-delimited symbol file; the last line is a timestamp."""
    r = requests.get(SYMDIR + fname, headers=HEADERS, timeout=60)
    r.raise_for_status()
    lines = [l for l in r.text.splitlines() if l.strip() and not l.startswith("File Creation Time")]
    head = lines[0].split("|")
    return [dict(zip(head, l.split("|"))) for l in lines[1:]]


def _common(row: dict) -> bool:
    return row.get("Test Issue") == "N" and row.get("ETF") == "N" and not NOT_COMMON.search(row.get("Security Name", ""))


def nasdaq_members() -> list[str]:
    rows = _symdir("nasdaqlisted.txt")
    return sorted({r["Symbol"].strip() for r in rows if _common(r) and r.get("NextShares", "N") == "N"})


def nyse_members() -> list[str]:
    rows = _symdir("otherlisted.txt")  # Exchange N = NYSE
    return sorted(
        {
            r["ACT Symbol"].strip().replace(".", "-")  # BRK.A → BRK-A
            for r in rows
            if r.get("Exchange") == "N" and "$" not in r["ACT Symbol"] and _common(r)
        }
    )


# ── Breadth ─────────────────────────────────────────────────────────────


# A new 52-week high: today's intraday high is above the highest high of the
# previous LOOKBACK sessions (low: below the lowest low). A stock needs
# MIN_HISTORY earlier sessions to be counted (leaves out recent listings).
LOOKBACK = 252
MIN_HISTORY = 240


def prices(tickers: list[str]) -> dict[str, pd.DataFrame]:
    """Daily Close, High and Low: one column per ticker, rows = dates (oldest
    first). Always two years, so a 52-week window sits behind each of the
    last MAX_DAYS sessions. Downloaded in batches: NYSE and Nasdaq run to
    thousands of tickers."""
    parts: dict[str, list[pd.DataFrame]] = {"Close": [], "High": [], "Low": []}
    for i in range(0, len(tickers), 500):
        batch = tickers[i : i + 500]
        data = yf.download(
            batch,
            period="2y",
            interval="1d",
            auto_adjust=False,
            group_by="column",
            threads=True,
            progress=False,
        )
        if data is None or data.empty:
            continue
        for f in parts:
            x = data[f] if isinstance(data.columns, pd.MultiIndex) else data[[f]].set_axis(batch[:1], axis=1)
            parts[f].append(x)
    out = {}
    for f, frames in parts.items():
        if not frames:
            return {}
        x = pd.concat(frames, axis=1).sort_index()
        x.index = pd.to_datetime(x.index).date
        out[f] = x.round(4)
    return out


def breadth_rows(market: str, members: list[str], days: int) -> list[dict]:
    px = prices(members)
    if not px:
        log(f"{market}: no price data")
        return []
    close, high, low = px["Close"], px["High"], px["Low"]
    # Members with no prices at all are not counted (often new or renamed
    # listings). Too many of them means something is wrong: stop.
    keep = close.columns[close.notna().any()]
    close, high, low = close[keep], high[keep], low[keep]
    priced = len(keep)
    if priced < len(members):
        log(f"{market}: {len(members) - priced} of {len(members)} members have no prices, left out")
    if priced < MIN_MEMBERS[market]:
        raise RuntimeError(f"only {priced} members have prices (expected at least {MIN_MEMBERS[market]})")

    # Trading days only: a date needs at least MIN_COVERAGE of the usual
    # (median) number of closes. Drops holidays and half-loaded days.
    counts = close.notna().sum(axis=1)
    valid = counts >= MIN_COVERAGE * counts.median()
    if not valid.iloc[-1]:
        d = close.index[-1]
        log(f"{market}: {d} skipped (only {int(counts[d])} closes, usually {int(counts.median())})")
    close, high, low = close[valid], high[valid], low[valid]
    if len(close) < 2:
        log(f"{market}: not enough price history")
        return []

    # Highest high / lowest low of the previous LOOKBACK sessions (today excluded).
    prior_hi = high.shift(1).rolling(LOOKBACK, min_periods=MIN_HISTORY).max()
    prior_lo = low.shift(1).rolling(LOOKBACK, min_periods=MIN_HISTORY).min()

    rows = []
    for i in range(len(close.index) - 1, 0, -1):
        if len(rows) >= days:
            break
        d, prev = close.index[i], close.index[i - 1]
        if not session_closed(market, d):
            log(f"{market}: {d} skipped (market not closed yet)")
            continue
        today, before = close.loc[d], close.loc[prev]
        both = today.notna() & before.notna()
        universe = int(both.sum())
        if universe < MIN_COVERAGE * priced:
            log(f"{market}: {d} skipped (universe {universe} of {priced})")
            continue
        adv = int((today[both] > before[both]).sum())
        dec = int((today[both] < before[both]).sum())
        # 52-week counts only when most of the day's stocks have a full
        # window behind them (early days of a long backfill do not): NULL then.
        eligible = int((prior_hi.loc[d].notna() & high.loc[d].notna()).sum())
        enough = eligible >= MIN_COVERAGE * universe
        rows.append(
            {
                "market": market,
                "trade_date": d.isoformat(),
                "universe": universe,
                "advances": adv,
                "declines": dec,
                "unchanged": universe - adv - dec,
                "ad_ratio": round(adv / dec, 2) if dec > 0 else None,
                "new_52w_highs": int((high.loc[d] > prior_hi.loc[d]).sum()) if enough else None,
                "new_52w_lows": int((low.loc[d] < prior_lo.loc[d]).sum()) if enough else None,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        )
    return rows


# ── Main ────────────────────────────────────────────────────────────────


def supabase_client():
    from dotenv import load_dotenv
    from supabase import create_client

    load_dotenv(SCRIPT_DIR / ".env")
    url = os.environ.get("SUPABASE_URL") or os.environ.get("VITE_SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_KEY") or os.environ.get("SUPABASE_KEY")
    if not url or not key:
        sys.exit("SUPABASE_URL and SUPABASE_SERVICE_KEY must be set (environment or scripts/.env)")
    return create_client(url, key)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--market", choices=list(MIN_MEMBERS), help="one market only (default: all)")
    ap.add_argument("--days", type=int, default=1, help=f"trading days to write, newest first (default 1, max {MAX_DAYS})")
    ap.add_argument("--dry-run", action="store_true", help="print the rows, write nothing, delete nothing")
    args = ap.parse_args()
    days = max(1, min(MAX_DAYS, args.days))

    sources = {
        "US_SP500": sp500_members,
        "US_NYSE": nyse_members,
        "US_NASDAQ": nasdaq_members,
        "UK_FTSE350": ftse350_members,
    }
    markets = [args.market] if args.market else list(sources)

    all_rows: list[dict] = []
    failed = []
    for m in markets:
        try:
            members = sources[m]()
            log(f"{m}: {len(members)} members")
            if len(members) < MIN_MEMBERS[m]:
                raise RuntimeError(f"only {len(members)} members parsed (expected at least {MIN_MEMBERS[m]})")
            rows = breadth_rows(m, members, days)
            for r in rows:
                ratio = "—" if r["ad_ratio"] is None else f"{r['ad_ratio']:.2f}"
                hl = "—" if r["new_52w_highs"] is None else f"{r['new_52w_highs']} / {r['new_52w_lows']}"
                log(f"{m} {r['trade_date']}: universe {r['universe']}, {r['advances']} up / {r['declines']} down / {r['unchanged']} unchanged, ratio {ratio}, 52-week highs / lows {hl}")
            all_rows += rows
        except Exception as e:  # one market failing must not stop the others
            failed.append(m)
            log(f"{m}: FAILED — {e}")

    if args.dry_run:
        log(f"dry run: {len(all_rows)} row(s) not written, nothing deleted")
    else:
        sb = supabase_client()
        if all_rows:
            for i in range(0, len(all_rows), 500):
                sb.table("global_breadth").upsert(all_rows[i : i + 500], on_conflict="market,trade_date").execute()
            log(f"upserted {len(all_rows)} row(s)")
        else:
            log("nothing to write")
        cutoff = (date.today() - timedelta(days=KEEP_DAYS)).isoformat()
        sb.table("global_breadth").delete().lt("trade_date", cutoff).execute()
        log(f"deleted rows dated before {cutoff}")

    # Fail the job when a market failed, so the workflow shows it.
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
