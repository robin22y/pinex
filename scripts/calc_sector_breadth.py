"""Write today's per-sector Stage 2 breadth row into `sectors`.

Split out of calc_swing_conditions.py when the swing score was retired
(Dec 2026). That script used to write one `sectors` row per sector per
trading day as a side effect, and the Home Sector Pulse, Sectors view,
SectorDetail and generate_descriptions all read those dated rows. With
the swing step disabled from 7 Sep 2026 they went stale; this keeps them
fresh without the rest of the swing calculation.

Same row shape and same UNIQUE (name, date) upsert as before:
  name, date, stage2_count, total_companies, stage2_pct, health, updated_at

Counts every company with a price_data row for today, bucketed by the
live companies.sector (blank -> "Unknown"). Stage 2 = price_data.stage
normalised to "stage2".

Usage:
  python scripts/calc_sector_breadth.py              # today
  python scripts/calc_sector_breadth.py --date 2026-12-11
"""
from __future__ import annotations

import argparse
import sys
from datetime import date, datetime
from typing import Any

from db import log_event, supabase, upsert
from nse_holidays import is_nse_holiday

SECTORS_TABLE = "sectors"
PAGE = 1000  # PostgREST max-rows cap


def _health_label(pct: float) -> str:
    if pct >= 60:
        return "strong"
    if pct >= 35:
        return "moderate"
    return "weak"


def _is_stage2(stage: Any) -> bool:
    return str(stage or "").strip().lower().replace(" ", "") == "stage2"


def _company_sectors() -> dict[str, str]:
    out: dict[str, str] = {}
    start = 0
    while True:
        res = (
            supabase.table("companies")
            .select("id,sector")
            .range(start, start + PAGE - 1)
            .execute()
        )
        rows = getattr(res, "data", None) or []
        for r in rows:
            cid = str(r.get("id") or "").strip()
            if cid:
                out[cid] = str(r.get("sector") or "").strip() or "Unknown"
        if len(rows) < PAGE:
            break
        start += PAGE
    return out


def _price_rows(day: str) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    start = 0
    while True:
        res = (
            supabase.table("price_data")
            .select("company_id,stage")
            .eq("date", day)
            .range(start, start + PAGE - 1)
            .execute()
        )
        rows = getattr(res, "data", None) or []
        out.extend(rows)
        if len(rows) < PAGE:
            break
        start += PAGE
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--date", default=None, help="YYYY-MM-DD (default: today)")
    args = parser.parse_args()
    day = args.date or date.today().isoformat()

    d = datetime.fromisoformat(day).date()
    if not args.date and (d.weekday() >= 5 or is_nse_holiday(day)):
        print(f"{day} is not a trading day. Skipping.")
        return 0

    sectors = _company_sectors()
    rows = _price_rows(day)
    if not rows:
        print(f"No price_data rows for {day}. Nothing to write.")
        log_event("calc_sector_breadth_no_data", {"date": day})
        return 0

    totals: dict[str, int] = {}
    stage2: dict[str, int] = {}
    for r in rows:
        sector = sectors.get(str(r.get("company_id") or ""))
        if not sector:
            continue
        totals[sector] = totals.get(sector, 0) + 1
        if _is_stage2(r.get("stage")):
            stage2[sector] = stage2.get(sector, 0) + 1

    now = datetime.utcnow().isoformat()
    for sector, total in totals.items():
        s2 = stage2.get(sector, 0)
        pct = (s2 / total * 100.0) if total else 0.0
        upsert(
            SECTORS_TABLE,
            {
                "name": sector,
                "date": day,
                "stage2_count": s2,
                "total_companies": total,
                "stage2_pct": pct,
                "health": _health_label(pct),
                "updated_at": now,
            },
            "name,date",
        )

    print(f"sector breadth done: date={day} sectors={len(totals)} rows={len(rows)}")
    log_event("calc_sector_breadth_finished", {
        "date": day,
        "sectors": len(totals),
        "price_rows": len(rows),
    })
    return 0


if __name__ == "__main__":
    sys.exit(main())
