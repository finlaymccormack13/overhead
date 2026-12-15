"""Where every timetabled train is, for the countries that publish their timetables openly.

Once a day (.github/workflows/trains.yml) this downloads the timetables below, all in the standard
GTFS format, keeps the trains, and writes site/data/trains/:

    index.json       which countries are covered, by which timetables, and the files there are
    <block>.json     every train running during one three-hour block (block = hours since 1970 / 3)

The browser works out each train's position from the clock: between two stops it is the share of the
time between them that has passed, along the track. It is the timetable, not a tracked position.

A country is either covered here, when every feed listed for it loads, or shown with estimated
trains on its real railway lines (scripts/build_trainlines.py), never both. Feeds that fail are
taken from the last good copy in .trains-cache for up to three weeks.

The railway itself is worked out from the timetables too. Every pair of stations with a train running
straight from one to the other is taken, shortest first: if the track already found joins them without
going more than 1.3 times the distance, the train is put on that track (an express runs along the line
through the stations it skips); if not, a new piece of track is drawn between them. So the rails the map
draws (rails.json) are exactly where its trains run. It is the shape of the network, station to station,
not a survey of the line.

To keep the files small, stops are left out where the train is within about 2 km of where an even speed
along the track between the stops that are kept would put it. Each block's "via" says which way the track
goes between them.

    python scripts/fetch_trains.py            download and build
    python scripts/fetch_trains.py --local D  use D/<feed id>.zip instead of downloading (for testing)
"""
import csv
import datetime as dt
import heapq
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

import hand_timetables

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site", "data", "trains")
CACHE = os.path.join(ROOT, ".trains-cache")
UA = {"User-Agent": "Overhead climate outreach site (contactus@whatsoverhead.co.uk)"}
BLOCK_H, AHEAD_H = 3, 39          # three-hour files, for the next day and a half (a late run leaves no gap)
MAX_AGE_D = 21                    # how old a saved copy may be when a download fails
MAX_MB = 700                      # the largest download accepted
BUDGET_S = 40 * 60                # stop downloading after this long; the rest use their saved copies
TOL_KM = 2.0


VICTORIA = "https://opendata.transport.vic.gov.au/dataset/3f4e292e-7f8a-4ffe-831f-1953be0fe448/resource/8af7737c-5c9e-4022-aa98-911aa04370a7/download/gtfs.zip"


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
    ("lu", "LUX", "Luxembourg open data", "https://data.public.lu/en/datasets/r/10d05f8a-40a9-4bf2-bd8d-d7f783145b36"),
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
    ("fr-idf", "FRA", "Île-de-France Mobilités", "https://data.iledefrance-mobilites.fr/explore/dataset/offre-horaires-tc-gtfs-idfm/files/a925e164271e4bca93433756d6a340d1/download/"),
    ("au-nsw", "AUS", "Transport for NSW", "https://opendata.transport.nsw.gov.au/data/dataset/d1f68d4f-b778-44df-9823-cf2fa922e47f/resource/67974f14-01bf-47b7-bfa5-c7f2f8a950ca/download/full_greater_sydney_gtfs_static_0.zip"),
    ("au-vline", "AUS", "Transport Victoria (V/Line)", VICTORIA + "#1/"),
    ("au-melb", "AUS", "Transport Victoria (Melbourne)", VICTORIA + "#2/"),
    ("au-seq", "AUS", "Translink Queensland", "https://gtfsrt.api.translink.com.au/GTFS/SEQ_GTFS.zip"),
    ("au-sa", "AUS", "Adelaide Metro", "https://gtfs.adelaidemetro.com.au/v1/static/latest/google_transit.zip"),
    ("au-wa", "AUS", "Transperth", "http://www.transperth.wa.gov.au/TimetablePDFs/GoogleTransit/Production/google_transit.zip"),
    ("nz-akl", "NZL", "Auckland Transport", "https://gtfs.at.govt.nz/gtfs.zip"),
    ("nz-wlg", "NZL", "Metlink Wellington", "https://static.opendata.metlink.org.nz/v1/gtfs/full.zip"),
    ("il", "ISR", "Israel Ministry of Transport", "https://gtfs.mot.gov.il/gtfsfiles/israel-public-transportation.zip"),
    ("ca-via", "CAN", "VIA Rail", "https://www.viarail.ca/sites/all/files/gtfs/viarail.zip"),
    ("ca-go", "CAN", "GO Transit", "https://assets.metrolinx.com/raw/upload/Documents/Metrolinx/Open%20Data/GO-GTFS.zip"),
    ("ca-exo", "CAN", "Exo", "https://exo.quebec/xdata/trains/google_transit.zip"),
]
# A country counts as covered without these, the small ones of many
OPTIONAL = {"us-lirr", "us-mnr", "us-njt", "us-mbta", "us-metra", "us-septa", "us-marc", "us-caltrain", "us-metrolink",
            "us-brightline", "us-trirail", "us-sunrail", "us-sound", "ca-go", "ca-exo", "italo",
            "fr-idf", "au-vline", "au-melb", "au-seq", "au-sa", "au-wa"}
# Feeds that file their suburban trains under "urban railway", which elsewhere means a metro
URBAN = {"au-nsw", "au-vline", "au-melb"}


def is_train(route_type, urban=False):
    """Trains between places: plain rail (2) and the extended types for it. Not metros or trams."""
    t = int(route_type or -1)
    return urban and t == 400 or t == 2 or 100 <= t <= 109 or t in (116, 117)


def rows(z, name):
    """The rows of one file in a feed (some zips hold the files inside a folder); nothing if it isn't there."""
    hit = next((n for n in z.namelist() if n.split("/")[-1] == name), None)
    if hit is None:
        return
    with z.open(hit) as fh:
        for r in csv.DictReader(io.TextIOWrapper(fh, "utf-8-sig", errors="replace"), skipinitialspace=True):
            yield {(k or "").strip(): (v or "").strip() if isinstance(v, str) else "" for k, v in r.items()}


def strip(src, dst, urban=False):
    """Copy a feed keeping only what its trains need, so a national bus timetable becomes a small file."""
    with zipfile.ZipFile(src) as z:
        routes = {r["route_id"]: r for r in rows(z, "routes.txt") if is_train(r.get("route_type"), urban)}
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
            url, _, inner = (url() if callable(url) else url).partition("#")
            with requests.get(url, headers=UA, timeout=(20, 120), stream=True) as r:
                r.raise_for_status()
                with open(raw, "wb") as fh:
                    for chunk in r.iter_content(1 << 20):
                        size += len(chunk)
                        if size > MAX_MB << 20:
                            raise RuntimeError("too large")
                        fh.write(chunk)
            small = os.path.join(tmp, "small.zip")
            if inner:       # several feeds in one zip, each a zip in its own folder
                with zipfile.ZipFile(raw) as z:
                    part = os.path.join(tmp, "part.zip")
                    with z.open(next(n for n in z.namelist() if n.startswith(inner) and n.endswith(".zip"))) as a, open(part, "wb") as b:
                        shutil.copyfileobj(a, b)
                raw = part
            strip(raw, small, fid in URBAN)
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
    """The points (minute, stop, km along the track) to keep so that an even speed between them is
    never more than TOL_KM from where the full timetable puts the train."""
    keep, stack = {0, len(pts) - 1}, [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        worst, at = TOL_KM, None
        (t0, _, a), (t1, _, b) = pts[i], pts[j]
        for n in range(i + 1, j):
            t, _, p = pts[n]
            d = abs(p - (a + (b - a) * ((t - t0) / (t1 - t0) if t1 > t0 else 0)))
            if d > worst:
                worst, at = d, n
        if at is not None:
            keep.add(at)
            stack += [(i, at), (at, j)]
    return sorted(keep)


class Track:
    """The railway, as stations joined by track: see the note at the top."""
    DETOUR, NEAR_KM = 1.3, 0.45

    def __init__(self):
        self.at, self.grid, self.known, self.joins, self.paths = [], {}, {}, [], {}

    def node(self, place):
        """The station at a place. Platforms, and the same station in two timetables, become one."""
        if place in self.known:
            return self.known[place]
        gy, gx = int(place[0] // 0.005), int(place[1] // 0.01)
        best, near = None, self.NEAR_KM
        for y in range(gy - 1, gy + 2):
            for x in range(gx - 1, gx + 2):
                for n in self.grid.get((y, x), ()):
                    d = km(place, self.at[n])
                    if d < near:
                        best, near = n, d
        if best is None:
            best = len(self.at)
            self.at.append(place)
            self.joins.append({})
            self.grid.setdefault((gy, gx), []).append(best)
        self.known[place] = best
        return best

    def way(self, a, b, most):
        """The shortest way along the track from a to b, if there is one no longer than most km."""
        goal, at, joins = self.at[b], self.at, self.joins
        gone, came, heap = {a: 0.0}, {}, [(km(at[a], goal), a)]
        while heap:
            _, n = heapq.heappop(heap)
            if n == b:
                out = [b]
                while out[-1] != a:
                    out.append(came[out[-1]])
                return out[::-1]
            g = gone[n]
            for m, d in joins[n].items():
                h = g + d
                if h < gone.get(m, 1e9):
                    f = h + km(at[m], goal)
                    if f <= most:
                        gone[m], came[m] = h, n
                        heapq.heappush(heap, (f, m))
        return None

    def build(self, pairs):
        for d, a, b in sorted((km(self.at[a], self.at[b]), a, b) for a, b in pairs):
            p = self.way(a, b, max(d * self.DETOUR, d + 0.3))
            if p is None:
                p, self.joins[a][b], self.joins[b][a] = [a, b], d, d
            self.paths[a, b] = p

    def path(self, a, b):
        return self.paths[a, b] if a < b else self.paths[b, a][::-1]

    def lines(self, used):
        """The joins in use, strung together into lines: [[lon, lat, then differences]] in 1/1000 degree."""
        left = {}
        for a, b in used:
            left.setdefault(a, set()).add(b)
            left.setdefault(b, set()).add(a)
        out = []
        for start in sorted(left, key=lambda n: len(left[n]) == 2):      # from ends and junctions first
            while left[start]:
                run, n = [start], start
                while left[n]:
                    m = min(left[n])
                    left[n].discard(m)
                    left[m].discard(n)
                    run.append(m)
                    n = m
                    if len(left[n]) != 1:
                        break
                enc, px, py = [], 0, 0
                for n in run:
                    y, x = (round(v * 1e3) for v in self.at[n])
                    enc += [x - px, y - py]
                    px, py = x, y
                out.append(enc)
        return out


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
        t = trips[tid]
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
            yield agencies.get(r.get("agency_id", ""), ""), label[:40], zero[d], pts


def main():
    local = sys.argv[sys.argv.index("--local") + 1] if "--local" in sys.argv else None
    os.makedirs(CACHE, exist_ok=True)
    now = int(time.time() // 60)
    start = now - now % (BLOCK_H * 60)
    end = start + AHEAD_H * 60
    deadline = time.time() + BUDGET_S
    blocks = {b: {"op": {}, "st": {}, "tr": [], "via": {}} for b in range(start // (BLOCK_H * 60), end // (BLOCK_H * 60))}
    got, failed = {}, set()
    for fid, iso, who, url in FEEDS:
        path = os.path.join(local, fid + ".zip") if local else download(fid, url, deadline)
        n = 0
        try:
            if not path or not os.path.exists(path):
                raise ValueError("no copy of it")
            if local:
                small = os.path.join(tempfile.gettempdir(), f"strip-{fid}.zip")
                strip(path, small, fid in URBAN)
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
    # Countries with no timetable to download, read from web pages by hand
    by_hand = {}
    for iso, (name, op, src, rows) in hand_timetables.found(start, end).items():
        got["hand-" + iso] = (iso, f"{op} ({src})", rows)
        by_hand[iso] = name
        print(f"hand-{iso}: {len(rows)} trains")
    # SNCF's own regional trains are in the Paris region's timetable as well
    if "fr-idf" in got and "fr" in got:
        iso, who, found = got["fr-idf"]
        got["fr-idf"] = (iso, who, [f for f in found if "TER" not in f[0].upper().split()])
    covered, track, pairs = {}, Track(), set()
    got = {fid: g for fid, g in got.items() if g[0] not in failed}     # else part of the country would be missing
    for iso, who, found in got.values():
        covered.setdefault(iso, []).append(who)
        for _, _, _, pts in found:
            for p, q in zip(pts, pts[1:]):
                a, b = track.node(p[2]), track.node(q[2])
                if a != b:
                    pairs.add((min(a, b), max(a, b)))
    print(f"{len(track.at)} stations, {len(pairs)} pairs of them with a train between")
    began = time.time()
    track.build(pairs)
    used, laid, day = set(), {}, {}
    names, calls = {}, {}                  # of each station: what it is called, and how often a train calls
    print(f"track worked out in {time.time() - began:.0f} s")
    for iso, who, found in got.values():
        for op, label, zero, pts in found:
            # The same stops at the same times on another day need working out only once
            nodes = [track.node(p[2]) for p in pts]
            for n, p in zip(nodes, pts):
                names.setdefault(n, {}).setdefault(p[1], 0)
                names[n][p[1]] += 1
                calls[n] = calls.get(n, 0) + 1
            key = (id(pts),)
            if key not in laid:
                at, along = 0.0, [0.0]
                for a, b in zip(nodes, nodes[1:]):
                    if a != b:
                        p = track.path(a, b)
                        at += sum(km(track.at[x], track.at[y]) for x, y in zip(p, p[1:]))
                        used.update((min(x, y), max(x, y)) for x, y in zip(p, p[1:]))
                    along.append(at)
                kept = thin([(p[0], None, d) for p, d in zip(pts, along)])
                legs = []
                for i, j in zip(kept, kept[1:]):
                    w = [nodes[i]]
                    for a, b in zip(nodes[i:j], nodes[i + 1:j + 1]):
                        if a != b:
                            w += track.path(a, b)[1:]
                    legs.append(w)
                laid[key] = (kept, legs, round(at))
            kept, legs, dist = laid[key]
            if len(kept) < 2 or dist < 1:
                continue
            dep, arr = zero + pts[0][0], zero + pts[-1][0]
            for b in range(int(max(dep, start) // 60), int(min(arr, start + 1440) // 60)):
                day.setdefault(iso, [0] * 24)[b - start // 60] += 1 if b - start // 60 < 24 else 0
            for b in range(max(min(blocks), int(dep // (BLOCK_H * 60))), min(max(blocks), int(arr // (BLOCK_H * 60))) + 1):
                B, t0 = blocks[b], b * BLOCK_H * 60

                def st(node, name=""):
                    i = B["st"].setdefault(node, [len(B["st"]), ""])
                    if name:
                        i[1] = name
                    return i[0]
                row = [B["op"].setdefault((op or who, iso), len(B["op"])), label, dist, round(dep - t0)]
                for n, i in enumerate(kept):
                    row += [round(pts[i][0] - pts[0][0]), st(nodes[i], pts[i][1] if i in (0, len(pts) - 1) else "")]
                # The way between two kept stops, said once for every train in this file that makes the
                # same hop (where two go by different lines, the first one's way is used for both)
                for w in legs:
                    if len(w) > 2 and (w[0], w[-1]) not in B["via"] and (w[-1], w[0]) not in B["via"]:
                        B["via"][w[0], w[-1]] = [st(x) for x in w]
                B["tr"].append(row)
    if not covered:
        sys.exit("No timetable could be used; keeping the last files")
    shutil.rmtree(OUT, ignore_errors=True)
    os.makedirs(OUT)
    size = 0
    for b, B in blocks.items():
        with open(os.path.join(OUT, f"{b}.json"), "w") as fh:
            json.dump({"t0": b * BLOCK_H * 60, "op": [list(k) for k in B["op"]],
                       "st": [[round(c * 1e3) for c in track.at[k]] + ([v[1]] if v[1] else []) for k, v in B["st"].items()],
                       "via": list(B["via"].values()), "tr": B["tr"]},
                      fh, separators=(",", ":"), ensure_ascii=False)
            size += fh.tell()
    with open(os.path.join(OUT, "rails.json"), "w") as fh:
        json.dump({"lines": track.lines(used)}, fh, separators=(",", ":"))
        print(f"rails.json: {fh.tell() >> 10} KB, {len(used)} joins")
    # Every station, the busiest first: [lon, lat in 1/1000 degree, name]
    with open(os.path.join(OUT, "stations.json"), "w") as fh:
        rows = [[round(track.at[n][1] * 1e3), round(track.at[n][0] * 1e3), max(names[n], key=names[n].get)] for n in sorted(calls, key=lambda n: -calls[n])]
        json.dump({"stations": rows}, fh, separators=(",", ":"), ensure_ascii=False)
        print(f"stations.json: {fh.tell() >> 10} KB, {len(rows)} stations")
    print("average running at once, next 24 h:", {c: round(sum(h) / 24) for c, h in day.items()})
    running = {}
    B = blocks[min(blocks)]
    for r in B["tr"]:
        t = now - min(blocks) * BLOCK_H * 60 - r[3]
        if 0 <= t <= r[-2]:
            c = list(B["op"])[r[0]][1]
            running[c] = running.get(c, 0) + 1
    with open(os.path.join(OUT, "index.json"), "w") as fh:
        json.dump({"generated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "blockHours": BLOCK_H,
                   "first": min(blocks), "last": max(blocks), "countries": covered, "names": by_hand}, fh, ensure_ascii=False, indent=1)
    print(f"{len(covered)} countries by timetable, {sum(running.values())} trains running now {running}; {size >> 20} MB in {len(blocks)} files; estimated instead: {sorted(failed)}")


if __name__ == "__main__":
    main()
