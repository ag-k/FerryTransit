#!/usr/bin/env python3
"""Check the generated search data at the holiday and season boundaries."""
import json
from datetime import date
from pathlib import Path

root = Path("gtfs/public-data/data/bus-search")
def load(feed):
    return json.loads((root / (feed + ".json")).read_text())

def active(feed, day):
    week = date.fromisoformat(day).isoweekday() % 7
    def includes(s):
        return day not in s["removedDates"] and (day in s["addedDates"] or (
            s["startDate"] <= day <= s["endDate"] and week in s["activeDays"]))
    return [t for t in feed["trips"] if includes(feed["services"][t["serviceId"]])]

nishi = load("nishinoshima")
beppu, urago = ("BUS_NISHINOSHIMA_nishinoshima_" + c for c in ("006", "020"))
assert active(nishi, "2026-12-31") and all(not t["tripId"].startswith("W27_") for t in active(nishi, "2026-12-31"))
for day in ("2027-01-01", "2027-01-02", "2027-01-03"):
    trips = active(nishi, day)
    assert len(trips) == 10
    assert all(int(s[0][-3:]) not in {1, 2, 3, 4, 5, 22, 24, 25, 26} for t in trips for s in t["stops"])
    out = [t for t in trips if t["stops"][0][0] == beppu]
    assert [t["stops"][0][2] for t in out] == ["10:19", "12:19", "14:00", "15:35", "17:25"]
    assert next(s[1] for s in out[2]["stops"] if s[0] == urago) == "14:25"
normal = active(nishi, "2027-01-04")
assert any(t["tripId"] == "W27_N1_09" and (beppu, "13:50", "13:50") in map(tuple, t["stops"]) for t in normal)
assert any(t["routeId"] == "NISHINOSHIMA_HATO" for t in normal)
assert not any("_WK" in t["tripId"] or "HATO" in t["tripId"] for t in active(nishi, "2027-01-11"))
assert not any(t["tripId"].endswith("_LW") for t in active(nishi, "2027-02-14"))
assert any(t["tripId"].endswith("_LW") for t in active(nishi, "2027-02-21"))
assert any(t["tripId"].endswith("_LW") for t in active(nishi, "2027-02-23"))
assert active(nishi, "2027-02-28") and not active(nishi, "2027-03-01")

ichibata = load("ichibata_bus_connection")
for day in ("2026-12-31", "2027-01-01", "2027-02-28"):
    assert sorted(t["stops"][0][2] for t in active(ichibata, day)) == ["07:50","13:00","13:25","18:10"]
assert not active(ichibata, "2027-03-01")
print("Winter boundary checks passed: New Year, restrictions, holidays, and validity through Feb 28")
