#!/usr/bin/env python3
"""Append the official Jan–Feb 2027 timetables. Run from the repo root (pdftotext required)."""
import csv
import io
import json
import hashlib
import re
import subprocess
from pathlib import Path

GTFS = Path("gtfs/current/bus")
PDF = Path("gtfs/pdf/bus")
END = "20270228"
HOLIDAYS = ("20270111", "20270211", "20270223")

def read(folder, name):
    f = (folder / (name + ".txt")).read_bytes()
    r = csv.DictReader(io.StringIO(f.decode("utf-8")))
    return r.fieldnames, list(r)

def write(folder, name, fields, rows):
    path = folder / (name + ".txt")
    newline = "\r\n" if b"\r\n" in path.read_bytes() else "\n"
    with path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, lineterminator=newline)
        w.writeheader()
        w.writerows(rows)

def update_provenance(folder, version, documents=()):
    path = folder / "source_info.json"
    if not path.exists():
        return
    data = json.loads(path.read_text())
    data["feedVersion"] = version
    existing = {d["id"]: d for d in data["documents"]}
    for doc_id, title, source_date, url, file in documents:
        existing[doc_id] = dict(id=doc_id, title=title, sourceDate=source_date,
                                url=url, file=str(file), sha256=hashlib.sha256(file.read_bytes()).hexdigest())
    data["documents"] = list(existing.values())
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")

def source(name):
    return subprocess.check_output(["pdftotext", "-layout", str(PDF / name), "-"], text=True)

def extract(text, columns):
    """Read the stop rows by right-aligned time columns in the published PDF."""
    directions = []
    for part in re.split(r"(?m)^\s*バス停\s*$", text)[1:]:
        rows = [[] for _ in columns]
        for line in part.splitlines():
            if re.match(r"^\s*波\s*止\s*線", line):
                break
            id_match = re.match(r"^\s*(\d{1,2})\s+\D", line)
            if id_match:
                stop = int(id_match[1])
            elif re.match(r"^\s*隠\s*岐\s*汽\s*船", line):
                stop = 6  # terminal call after the transport center on the first outbound trip
            else:
                continue
            assigned = set()
            for m in re.finditer(r"([★■])?\s*(\d{1,2}:\d\d)", line):
                idx = min(range(len(columns)), key=lambda i: abs(columns[i] - m.end()))
                assert abs(columns[idx] - m.end()) <= 4 and idx not in assigned, (line, m.group(), m.end(), columns[idx])
                assigned.add(idx)
                h, minute = map(int, m[2].split(":"))
                assert 0 <= h < 24 and 0 <= minute < 60, line
                rows[idx].append((stop, f"{h:02}:{minute:02}:00", m[1] or ""))
        assert all(len(trip) >= 2 for trip in rows)
        assert all(all(a[1] <= b[1] for a, b in zip(trip, trip[1:])) for trip in rows)
        directions.append(rows)
    assert len(directions) == 2
    return directions

def nishinoshima():
    folder = GTFS / "nishinoshima"
    normal = extract(source("nishinoshima/202605131341213535162e8e5.pdf"),
                     (18, 29, 38, 46, 60, 70, 81, 91, 100, 110, 120, 129, 139))
    special = extract(source("nishinoshima/20260513134051809764dc34f.pdf"), (24, 34, 44, 54, 64))
    cf, calendar = read(folder, "calendar")
    ef, exceptions = read(folder, "calendar_dates")
    tf, trips = read(folder, "trips")
    sf, times = read(folder, "stop_times")
    _, stops = read(folder, "stops")
    names = {int(s["stop_code"]): s["stop_name"] for s in stops}
    calendar = [r for r in calendar if not r["service_id"].startswith("winter27_")]
    exceptions = [r for r in exceptions if not r["service_id"].startswith("winter27_")]
    trips = [r for r in trips if not r["trip_id"].startswith("W27_")]
    times = [r for r in times if not r["trip_id"].startswith("W27_")]

    def calendar_row(key, start, end, days):
        calendar.append(dict(zip(cf, ("winter27_"+key, *days, start, end))))

    calendar_row("new_year", "20270101", "20270103", "1111111")
    calendar_row("daily", "20270104", END, "1111111")
    calendar_row("weekday", "20270104", END, "1111100")
    calendar_row("nonweekday", "20270104", END, "0000011")
    calendar_row("late_weekend", "20270216", END, "0000011")
    for date in HOLIDAYS:
        exceptions.append(dict(zip(ef, ("winter27_weekday", date, "2"))))
        exceptions.append(dict(zip(ef, ("winter27_nonweekday", date, "1"))))
        if date >= "20270216":
            exceptions.append(dict(zip(ef, ("winter27_late_weekend", date, "1"))))

    def add(trip_id, service, route, direction, label, seq):
        if len(seq) < 2:
            return
        trip_id = "W27_" + trip_id
        trips.append(dict(zip(tf, ("NISHINOSHIMA_"+route, "winter27_"+service, trip_id,
                                  names[seq[-1][0]], str(direction), "", label, "", label, trip_id))))
        for i, (stop, time, _) in enumerate(seq, start=1):
            times.append(dict(zip(sf, (trip_id, time, time, f"nishinoshima_{stop:03}", str(i), "", "", "", "1"))))

    labels = ["宇賀線", "1便", "珍崎線・三度線", "2便", "3便", "4便", "5便",
              "珍崎線・三度線", "6便", "7便", "珍崎線・三度線", "8便", "9便"]
    for direction, table in enumerate(normal):
        for col, seq in enumerate(table):
            label = labels[col]
            route = "UGA" if col == 0 else "CHINZAKI_SANDO" if col in (2, 7, 10) else "MAIN"
            code = f"N{direction}_{col+1:02}"
            marks = {mark for _, _, mark in seq}
            if marks == {""}:
                add(code, "daily", route, direction, label, seq)
            else:
                add(code+"_WK", "weekday", route, direction, label, seq)
                if "■" in marks:
                    assert marks == {"★", "■"}
                    add(code+"_LW", "late_weekend", route, direction, label,
                        [s for s in seq if s[2] == "■"])
                else:
                    add(code+"_NW", "nonweekday", route, direction, label,
                        [s for s in seq if s[2] != "★"])
    for direction, table in enumerate(special):
        for col, seq in enumerate(table):
            add(f"NY{direction}_{col+1:02}", "new_year", "MAIN", direction, f"正月臨時 {col+1}便", seq)

    # Normal PDF lower panels: weekday Hato #2 and outbound direct are the
    # same mixed trip. Keep only one entry. No holiday direct service in winter.
    checked = {"H01_HATO_0735", "H02_HATO_1130", "H03_HATO_1533", "D02_DIRECT_WEEKDAY_1210"}
    for r in [t for t in trips if t["trip_id"] in checked]:
        key = r["trip_id"]
        seq = []
        for s in [t for t in times if t["trip_id"] == key]:
            item = (int(s["stop_id"].split("_")[-1]), s["departure_time"], "")
            if not seq or seq[-1] != item:
                seq.append(item)
        route = r["route_id"].removeprefix("NISHINOSHIMA_")
        add(key, "weekday", route, int(r["direction_id"]), r["trip_short_name"], seq)

    ff, info = read(folder, "feed_info")
    info[0].update(feed_end_date=END, feed_version="nishinoshima_2026-2027_winter")
    for n, fields, rows in (("calendar", cf, calendar), ("calendar_dates", ef, exceptions),
                            ("trips", tf, trips), ("stop_times", sf, times), ("feed_info", ff, info)):
        write(folder, n, fields, rows)

    town = "https://www.town.nishinoshima.shimane.jp/files/original/"
    update_provenance(folder, info[0]["feed_version"], [
        (f"nishinoshima-2027-{kind}", title, "2027-01-01", town + file, PDF / "nishinoshima" / file)
        for kind, title, file in [
            ("normal", "西ノ島町営バス時刻表 2027年1月1日～2月28日", "202605131341213535162e8e5.pdf"),
            ("new-year", "西ノ島町営バス時刻表 2027年1月1日～1月3日（正月臨時ダイヤ）", "20260513134051809764dc34f.pdf")
        ]
    ])

def ichibata():
    folder = GTFS / "ichibata_bus_connection"
    # Official PDF r8_0718_kisen_dia.pdf extends the SAME four journeys
    # through Feb 28. Check every stop time before extending the dates.
    _, times = read(folder, "stop_times")
    for key, expected in {
        "ICHIBATA_SHICHIRUI_20261101_OUT_0750_01": "07:50 07:55 08:30",
        "ICHIBATA_SHICHIRUI_20261101_IN_1810_01": "18:10 18:45 18:50",
        "ICHIBATA_SAKAIMINATO_20261201_OUT_1300_01": "13:00 13:05 13:40",
        "ICHIBATA_SAKAIMINATO_20261201_IN_1325_01": "13:25 14:00 14:05",
    }.items():
        assert [s["departure_time"][:5] for s in times if s["trip_id"] == key] == expected.split()
    cf, rows = read(folder, "calendar")
    keys = {"service_shichirui_20261101_20261231", "service_sakaiminato_20261201_20261231"}
    assert {r["service_id"] for r in rows if r["service_id"] in keys} == keys
    for r in rows:
        if r["service_id"] in keys:
            r["end_date"] = END
    write(folder, "calendar", cf, rows)
    ff, info = read(folder, "feed_info")
    info[0].update(feed_end_date=END, feed_version="r8_0718_kisen_dia_20260401-20270228")
    write(folder, "feed_info", ff, info)
    update_provenance(folder, info[0]["feed_version"])

if __name__ == "__main__":
    nishinoshima()
    ichibata()
