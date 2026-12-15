"""Where every timetabled train is, for the countries that publish their timetables openly.

Once a day (.github/workflows/trains.yml) this downloads the timetables below, all in the standard
GTFS format, keeps the trains, and writes site/data/trains/:

    index.json       which countries are covered, by which timetables, and the files there are
    <block>.json     every train running during one three-hour block (block = hours since 1970 / 3)

The browser works out each train's position from the clock: between two stops it is the share of the
time between them that has passed, along a straight line. It is the timetable, not a tracked position.

A country is either covered here, when every feed listed for it loads, or shown with estimated
trains on its real railway lines (scripts/build_trainlines.py), never both. Feeds that fail are
taken from the last good copy in .trains-cache for up to three weeks.

To keep the files small, stops are left out where the train is within about 2 km of where the
straight line between the stops that are kept would put it.

    python scripts/fetch_trains.py            download and build
    python scripts/fetch_trains.py --local D  use D/<feed id>.zip instead of downloading (for testing)
"""
import csv
import datetime as dt
import io
import json
import math
import os
import shutil
import sys
import tempfile
import time
import zipfile
from zoneinfo import ZoneInfo

import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site", "data", "trains")
CACHE = os.path.join(ROOT, ".trains-cache")
UA = {"User-Agent": "Overhead climate outreach site (contactus@whatsoverhead.co.uk)"}
BLOCK_H, AHEAD_H = 3, 39          # three-hour files, for the next day and a half (a late run leaves no gap)
MAX_AGE_D = 21                    # how old a saved copy may be when a download fails
MAX_MB = 400                      # the largest download accepted
BUDGET_S = 40 * 60                # stop downloading after this long; the rest use their saved copies
TOL_KM = 2.0


def swiss():
    """The Swiss timetable's address has the timetable year in it, which starts in mid-December."""
    t = dt.date.today()
    y = t.year + (1 if (t.month, t.day) >= (12, 13) else 0)
    return f"https://data.opentransportdata.swiss/dataset/timetable-{y}-gtfs2020/permalink"


# (feed id, country, publisher as credited on the site, address). Found through the Mobility Database.
# None needs an account. Countries missing here publish nothing open, or only with an account.
FEEDS = [
    ("gb", "GBR", "National Rail, via Planar Network", "https://planarnetwork.github.io/gb-transit/gtfs.zip"),
    ("de-fv", "DEU", "gtfs.de (DELFI), long distance", "https://download.gtfs.de/germany/fv_free/latest.zip"),
    ("de-rv", "DEU", "gtfs.de (DELFI), regional", "https://download.gtfs.de/germany/rv_free/latest.zip"),
    ("fr", "FRA", "SNCF", "https://eu.ftp.opendatasoft.com/sncf/plandata/Export_OpenData_SNCF_GTFS_NewTripId.zip"),
    ("it", "ITA", "Trenitalia, via deryclem", "https://raw.githubusercontent.com/deryclem/trenitalia-gtfs/refs/heads/main/gtfs-trenitalia.zip"),
    ("italo", "ITA", "Italo, via deryclem", "https://raw.githubusercontent.com/deryclem/italo-gtfs/refs/heads/main/gtfs-italo.zip"),
    ("es-ld", "ESP", "Renfe, long distance and regional", "https://ssl.renfe.com/gtransit/Fichero_AV_LD/google_transit.zip"),
    ("es-cer", "ESP", "Renfe, Cercanías", "https://ssl.renfe.com/ftransit/Fichero_CER_FOMENTO/fomento_transit.zip"),
    ("pt", "PRT", "CP", "https://publico.cp.pt/gtfs/gtfs.zip"),
    ("ch", "CHE", "Open data platform mobility Switzerland", swiss),
    ("nl", "NLD", "OVapi", "http://gtfs.ovapi.nl/gtfs-nl.zip"),
    ("be", "BEL", "SNCB/NMBS, via gtfs.be", "https://data.gtfs.be/sncb/gtfs/be-sncb-gtfs.zip"),
    ("lu", "LUX", "OpenOV Luxembourg", "http://openov.lu/data/gtfs/gtfs-openov-lu.zip"),
    ("dk", "DNK", "Rejseplanen", "https://www.rejseplanen.info/labs/GTFS.zip"),
    ("no", "NOR", "Entur", "https://storage.googleapis.com/marduk-production/outbound/gtfs/rb_norway-aggregated-gtfs.zip"),
    ("fi", "FIN", "Fintraffic Digitraffic", "https://rata.digitraffic.fi/api/v1/trains/gtfs-passenger.zip"),
    ("pl", "POL", "Polish Trains, via Mikołaj Kuranowski", "https://mkuran.pl/gtfs/polish_trains.zip"),
    ("sk", "SVK", "ZSSK", "https://www.zsr.sk/files/pre-cestujucich/cestovny-poriadok/gtfs/gtfs.zip"),
    ("hr", "HRV", "HŽ Passenger Transport", "https://www.hzpp.hr/GTFS_files.zip"),
    ("ro", "ROU", "Romanian railway operators, via jbb.ghsq.de", "https://jbb.ghsq.de/gtfs/ro-railway.gtfs.zip"),
    ("bg", "BGR", "BDZ", "https://sipbg.gov.bg/bgnap/portal/api/catalog/files/d954c83b-f17d-42e1-9cca-b19a318766d8/download"),
    ("mk", "MKD", "North Macedonia Railways, via deryclem", "https://github.com/deryclem/gtfs-north-macedonia/raw/main/gtfs-north-macedonia.zip"),
    ("ee", "EST", "Elron", "https://eu-gtfs.remix.com/elron.zip"),
    ("lv", "LVA", "Vivi", "https://vivi.lv/uploads/GTFS.zip"),
    ("lt", "LTU", "LTG Link, via jbb.ghsq.de", "https://jbb.ghsq.de/gtfs/lt-ltglink.gtfs.zip"),
    ("ie", "IRL", "Irish Rail, via Transport for Ireland", "https://www.transportforireland.ie/transitData/Data/GTFS_Irish_Rail.zip"),
    ("ge", "GEO", "Georgian Railway, via jbb.ghsq.de", "https://jbb.ghsq.de/gtfs/ge-georgian-railway.gtfs.zip"),
    ("in", "IND", "Indian Railways (unofficial), via Neo2308", "https://github.com/Neo2308/indianrailways-gtfs/raw/refs/heads/main/gtfs/gtfs.zip"),
    ("ma", "MAR", "ONCF (unofficial), via orhazal", "https://github.com/orhazal/oncf-gtfs-unofficial/raw/refs/heads/master/oncf-gtfs.zip"),
    ("us-amtrak", "USA", "Amtrak", "https://content.amtrak.com/content/gtfs/GTFS.zip"),
    ("us-lirr", "USA", "Long Island Rail Road", "http://web.mta.info/developers/data/lirr/google_transit.zip"),
    ("us-mnr", "USA", "Metro-North", "http://web.mta.info/developers/data/mnr/google_transit.zip"),
    ("us-njt", "USA", "NJ Transit", "https://www.njtransit.com/rail_data.zip"),
    ("us-mbta", "USA", "MBTA", "https://cdn.mbta.com/MBTA_GTFS.zip"),
    ("us-metra", "USA", "Metra", "https://schedules.metrarail.com/gtfs/schedule.zip"),
    ("us-septa", "USA", "SEPTA", "https://www3.septa.org/developer/google_rail.zip"),
    ("us-marc", "USA", "MARC", "https://mdotmta-gtfs.s3.amazonaws.com/mdotmta_gtfs_marc.zip"),
    ("us-caltrain", "USA", "Caltrain", "http://data.trilliumtransit.com/gtfs/caltrain-ca-us/caltrain-ca-us.zip"),
    ("us-metrolink", "USA", "Metrolink", "https://metrolinktrains.com/globalassets/about/gtfs/gtfs.zip"),
    ("us-brightline", "USA", "Brightline", "http://feed.gobrightline.com/bl_gtfs.zip"),
    ("us-trirail", "USA", "Tri-Rail", "https://gtfs.tri-rail.com/gtfs.zip"),
    ("us-sunrail", "USA", "SunRail", "https://corporate.sunrail.com/gtfs/google_transit.zip"),
    ("us-sound", "USA", "Sound Transit", "https://feeds.soundtransit.org/schedule.zip"),
    ("ca-via", "CAN", "VIA Rail", "https://www.viarail.ca/sites/all/files/gtfs/viarail.zip"),
    ("ca-go", "CAN", "GO Transit", "https://assets.metrolinx.com/raw/upload/Documents/Metrolinx/Open%20Data/GO-GTFS.zip"),
    ("ca-exo", "CAN", "Exo", "https://exo.quebec/xdata/trains/google_transit.zip"),
]
# A country counts as covered without these, the small ones of many
OPTIONAL = {"us-lirr", "us-mnr", "us-njt", "us-mbta", "us-metra", "us-septa", "us-marc", "us-caltrain", "us-metrolink",
            "us-brightline", "us-trirail", "us-sunrail", "us-sound", "ca-go", "ca-exo", "italo"}


def is_train(route_type):
    """Trains between places: plain rail (2) and the extended types for it. Not metros or trams."""
    t = int(route_type or -1)
    return t == 2 or 100 <= t <= 109 or t in (116, 117)


def rows(z, name):
    """The rows of one file in a feed (some zips hold the files inside a folder); nothing if it isn't there."""
    hit = next((n for n in z.namelist() if n.split("/")[-1] == name), None)
    if hit is None:
        return
    with z.open(hit) as fh:
        for r in csv.DictReader(io.TextIOWrapper(fh, "utf-8-sig", errors="replace"), skipinitialspace=True):
            yield {(k or "").strip(): (v or "").strip() if isinstance(v, str) else "" for k, v in r.items()}


def strip(src, dst):
    """Copy a feed keeping only what its trains need, so a national bus timetable becomes a small file."""
    with zipfile.ZipFile(src) as z:
        routes = {r["route_id"]: r for r in rows(z, "routes.txt") if is_train(r.get("route_type"))}
        trips = {t["trip_id"]: t for t in rows(z, "trips.txt") if t["route_id"] in routes}
        if not trips:
            raise ValueError("no trains in it")
        services = {t["service_id"] for t in trips.values()}
        used = set()

        def times():
            for s in rows(z, "stop_times.txt"):
                if s["trip_id"] in trips:
                    used.add(s["stop_id"])
                    yield s
        with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as out:
            def put(name, cols, data):
                with out.open(name, "w", force_zip64=True) as raw:
                    fh = io.TextIOWrapper(raw, "utf-8", newline="")
                    w = csv.writer(fh)
                    w.writerow(cols)
                    for d in data:
                        w.writerow([d.get(c, "") for c in cols])
                    fh.flush()
            put("agency.txt", ["agency_id", "agency_name", "agency_timezone"], rows(z, "agency.txt"))
            put("routes.txt", ["route_id", "agency_id", "route_short_name", "route_long_name", "route_type"], routes.values())
            put("trips.txt", ["trip_id", "route_id", "service_id", "trip_short_name"], trips.values())
            put("stop_times.txt", ["trip_id", "arrival_time", "departure_time", "stop_id", "stop_sequence"], times())
            put("stops.txt", ["stop_id", "stop_name", "stop_lat", "stop_lon", "parent_station"],
                [s for s in rows(z, "stops.txt") if s["stop_id"] in used or s.get("location_type") == "1"])
            days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
            put("calendar.txt", ["service_id", *days, "start_date", "end_date"], (c for c in rows(z, "calendar.txt") if c["service_id"] in services))
            put("calendar_dates.txt", ["service_id", "date", "exception_type"], (c for c in rows(z, "calendar_dates.txt") if c["service_id"] in services))


def download(fid, url, deadline):
    """The path of a fresh stripped copy of a feed, or of the saved one if it can't be had now."""
    saved = os.path.join(CACHE, fid + ".zip")
    try:
        if time.time() > deadline:
            raise RuntimeError("out of time for downloads")
        with tempfile.TemporaryDirectory() as tmp:
            raw, size = os.path.join(tmp, "raw.zip"), 0
            with requests.get(url() if callable(url) else url, headers=UA, timeout=(20, 120), stream=True) as r:
                r.raise_for_status()
                with open(raw, "wb") as fh:
                    for chunk in r.iter_content(1 << 20):
                        size += len(chunk)
                        if size > MAX_MB << 20:
                            raise RuntimeError("too large")
                        fh.write(chunk)
            small = os.path.join(tmp, "small.zip")
            strip(raw, small)
            shutil.move(small, saved)
            print(f"{fid}: {size >> 20} MB downloaded, {os.path.getsize(saved) >> 10} KB of trains")
    except Exception as e:  # noqa: BLE001  any one feed may fail in any way; the others go on
        print(f"{fid}: {type(e).__name__}: {str(e)[:160]}")
    if os.path.exists(saved) and time.time() - os.path.getmtime(saved) < MAX_AGE_D * 86400:
        return saved
    return None


def hms(s):
    h, m, sec = s.split(":")
    return int(h) * 60 + int(m) + int(sec) / 60


def km(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 12742 * math.asin(min(1, math.sqrt(h)))


def thin(pts):
    """The points (minute, stop, place) to keep so that going straight between them, by the clock,
    is never more than TOL_KM from where the full timetable puts the train."""
    keep, stack = {0, len(pts) - 1}, [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        worst, at = TOL_KM, None
        (t0, _, a), (t1, _, b) = pts[i], pts[j]
        for n in range(i + 1, j):
            t, _, p = pts[n]
            f = (t - t0) / (t1 - t0) if t1 > t0 else 0
            d = km(p, (a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
            if d > worst:
                worst, at = d, n
        if at is not None:
            keep.add(at)
            stack += [(i, at), (at, j)]
    return [pts[n] for n in sorted(keep)]


def trains_of(path, start, end):
    """Every train of a feed running at some time between two moments (in minutes since 1970)."""
    with zipfile.ZipFile(path) as z:
        tz = ZoneInfo(next(rows(z, "agency.txt"))["agency_timezone"])
        agencies = {a.get("agency_id", ""): a["agency_name"] for a in rows(z, "agency.txt")}
        routes = {r["route_id"]: r for r in rows(z, "routes.txt")}
        # The service days that could matter: a train listed for one day may run until 2 or 3 days later
        first = dt.datetime.fromtimestamp(start * 60, tz).date() - dt.timedelta(days=3)
        days = [first + dt.timedelta(days=n) for n in range((end - start) // 1440 + 6)]
        runs = {}
        names = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
        for c in rows(z, "calendar.txt"):
            on = {d for d in days if c["start_date"] <= d.strftime("%Y%m%d") <= c["end_date"] and c[names[d.weekday()]] == "1"}
            if on:
                runs.setdefault(c["service_id"], set()).update(on)
        by = {d.strftime("%Y%m%d"): d for d in days}
        for c in rows(z, "calendar_dates.txt"):
            d = by.get(c["date"])
            if d:
                s = runs.setdefault(c["service_id"], set())
                s.add(d) if c["exception_type"] == "1" else s.discard(d)
        trips = {t["trip_id"]: t for t in rows(z, "trips.txt") if runs.get(t["service_id"])}
        if not trips:
            raise ValueError("no trains run on these days: the timetable is out of date")
        raw_stops = {s["stop_id"]: s for s in rows(z, "stops.txt")}

        def stop(i):
            s = raw_stops[i]
            p = raw_stops.get(s.get("parent_station") or "", s)
            return (p["stop_name"] or s["stop_name"]), (float(s["stop_lat"]), float(s["stop_lon"]))
        calls = {}
        for s in rows(z, "stop_times.txt"):
            if s["trip_id"] in trips and (s["arrival_time"] or s["departure_time"]):
                a, d = s["arrival_time"] or s["departure_time"], s["departure_time"] or s["arrival_time"]
                calls.setdefault(s["trip_id"], []).append((int(s["stop_sequence"]), hms(a), hms(d), s["stop_id"]))
    # A day's times count from twelve hours before its noon, which allows for the clocks changing
    zero = {d: int(dt.datetime(d.year, d.month, d.day, 12, tzinfo=tz).timestamp()) // 60 - 720 for d in days}
    seen, cache = set(), {}
    for tid, cs in calls.items():
        cs.sort()
        pts = []
        for _, a, d, sid in cs:
            if sid not in cache:
                try:
                    cache[sid] = stop(sid)
                except (KeyError, ValueError):
                    cache[sid] = None
            if cache[sid] is None or cache[sid][1] == (0.0, 0.0):
                continue
            name, place = cache[sid]
            a = max(a, pts[-1][0]) if pts else a
            pts.append((a, name, place))
            if d - a >= 2:
                pts.append((d, name, place))
        if len(pts) < 2 or pts[-1][0] - pts[0][0] < 3:
            continue
        dist = sum(km(p[2], q[2]) for p, q in zip(pts, pts[1:]))
        if dist < 5 or dist / ((pts[-1][0] - pts[0][0]) / 60) > 400:      # a stub, or a mistake in the data
            continue
        t, thinned = trips[tid], None
        r = routes[t["route_id"]]
        label = t.get("trip_short_name") or r.get("route_short_name") or r.get("route_long_name") or ""
        short = r.get("route_short_name") or ""
        if t.get("trip_short_name") and short and not label.startswith(short) and len(short) <= 8:
            label = f"{short} {label}"
        for d in runs[t["service_id"]]:
            dep, arr = zero[d] + pts[0][0], zero[d] + pts[-1][0]
            if arr <= start or dep >= end:
                continue
            key = (round(dep), round(arr), pts[0][2], pts[-1][2], label)     # the same train listed twice
            if key in seen:
                continue
            seen.add(key)
            thinned = thinned or thin(pts)
            yield agencies.get(r.get("agency_id", ""), ""), label[:40], round(dist), zero[d], thinned


def main():
    local = sys.argv[sys.argv.index("--local") + 1] if "--local" in sys.argv else None
    os.makedirs(CACHE, exist_ok=True)
    now = int(time.time() // 60)
    start = now - now % (BLOCK_H * 60)
    end = start + AHEAD_H * 60
    deadline = time.time() + BUDGET_S
    blocks = {b: {"op": {}, "st": {}, "tr": []} for b in range(start // (BLOCK_H * 60), end // (BLOCK_H * 60))}
    got, failed = {}, set()
    for fid, iso, who, url in FEEDS:
        path = os.path.join(local, fid + ".zip") if local else download(fid, url, deadline)
        n = 0
        try:
            if not path or not os.path.exists(path):
                raise ValueError("no copy of it")
            if local:
                small = os.path.join(tempfile.gettempdir(), f"strip-{fid}.zip")
                strip(path, small)
                path = small
            found = list(trains_of(path, start, end))
            if not found:
                raise ValueError("no trains found")
            got[fid] = (iso, who, found)
            n = len(found)
        except Exception as e:  # noqa: BLE001
            print(f"{fid}: not used ({type(e).__name__}: {str(e)[:120]})")
            if fid not in OPTIONAL:
                failed.add(iso)
        if n:
            print(f"{fid}: {n} trains")
    covered = {}
    for fid, (iso, who, found) in got.items():
        if iso in failed:
            continue         # part of the country would be missing: it is shown with estimates instead
        covered.setdefault(iso, []).append(who)
        for op, label, dist, zero, pts in found:
            dep, arr = zero + pts[0][0], zero + pts[-1][0]
            for b in range(max(min(blocks), int(dep // (BLOCK_H * 60))), min(max(blocks), int(arr // (BLOCK_H * 60))) + 1):
                B, t0 = blocks[b], b * BLOCK_H * 60

                def st(name, place, named):
                    k = (round(place[0] * 1e3), round(place[1] * 1e3))
                    i = B["st"].setdefault(k, [len(B["st"]), ""])
                    if named:
                        i[1] = name
                    return i[0]
                row = [B["op"].setdefault((op or who, iso), len(B["op"])), label, dist, round(dep - t0)]
                for j, (t, name, place) in enumerate(pts):
                    row += [round(t - pts[0][0]), st(name, place, j in (0, len(pts) - 1))]
                B["tr"].append(row)
    if not covered:
        sys.exit("No timetable could be used; keeping the last files")
    shutil.rmtree(OUT, ignore_errors=True)
    os.makedirs(OUT)
    size = 0
    for b, B in blocks.items():
        with open(os.path.join(OUT, f"{b}.json"), "w") as fh:
            json.dump({"t0": b * BLOCK_H * 60, "op": [list(k) for k in B["op"]],
                       "st": [[k[0], k[1], v[1]] if v[1] else [k[0], k[1]] for k, v in B["st"].items()], "tr": B["tr"]},
                      fh, separators=(",", ":"), ensure_ascii=False)
            size += fh.tell()
    running = {}
    B = blocks[min(blocks)]
    for r in B["tr"]:
        t = now - min(blocks) * BLOCK_H * 60 - r[3]
        if 0 <= t <= r[-2]:
            c = list(B["op"])[r[0]][1]
            running[c] = running.get(c, 0) + 1
    with open(os.path.join(OUT, "index.json"), "w") as fh:
        json.dump({"generated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "blockHours": BLOCK_H,
                   "first": min(blocks), "last": max(blocks), "countries": covered}, fh, ensure_ascii=False, indent=1)
    print(f"{len(covered)} countries by timetable, {sum(running.values())} trains running now {running}; {size >> 20} MB in {len(blocks)} files; estimated instead: {sorted(failed)}")


if __name__ == "__main__":
    main()
