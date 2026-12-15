"""The world's railway lines, with an estimate of how many passenger trains are running on them.

Writes site/data/trainlines.json, used for every country whose timetable is not openly published
(see fetch_trains.py for those that are). Run by hand when the figures change:

    python scripts/build_trainlines.py <folder with Natural Earth's ne_10m_railroads.geojson
                                        and ne_10m_admin_0_countries.geojson>

Lines: Natural Earth, 1:10m (public domain).

Trains running at an average moment = passenger-km a year / (8,760 hours x passengers per train x
average speed). Passenger-km are published for most countries (PKM below). Passengers per train and
average speed including stops are assumptions, by region (LOAD, SPEED). In Europe
the count comes instead from a curve fitted to the real timetables of 17 countries (December 2026:
36.7 x (billion passenger-km) ^ 0.786 trains at an average moment; 15 of the 17 are within 1.7 times
of it), because small networks run many lightly loaded trains. Elsewhere the sum above came within
1.35 times of the real timetables of India, Morocco and the USA. HOURS is how the number running varies
through the day, local time, averaged over the same three timetables. Countries below about one
train at a time get one, if they have a railway in regular use.
"""
import json
import math
import os
import sys

from shapely.geometry import LineString, Point, shape
from shapely.strtree import STRtree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site", "data", "trainlines.json")

# Billion passenger-km a year. Large networks: latest national and UIC figures, 2015 to 2025, via
# Wikipedia's list of countries by rail usage; the rest: UIC and OECD via the World Bank and Our
# World in Data (the latest year each has, which for some is a pandemic year and so on the low side).
PKM = {
    "CHN": 1640, "IND": 1133, "JPN": 420, "RUS": 142.3, "DEU": 112, "FRA": 96.6, "KOR": 93.5, "GBR": 63.8, "ITA": 54,
    "USA": 45.6, "POL": 30.7, "ESP": 29.8, "UKR": 28.4, "PAK": 23.1, "CHE": 22.8, "TUR": 21.2, "TWN": 19.8, "IDN": 18.5,
    "KAZ": 18.5, "NLD": 17.3, "IRN": 16.3, "AUT": 15.1, "AUS": 15, "HUN": 15,
    "EGY": 40.8, "BRA": 16.5, "BGD": 10.0, "ARG": 8.36, "SWE": 8.0, "LKA": 7.4, "BEL": 6.97, "CZE": 6.82, "DNK": 6.56,
    "THA": 6.02, "ROU": 5.9, "BLR": 4.49, "MAR": 4.46, "MMR": 4.16, "ZAF": 3.5, "UZB": 3.13, "FIN": 2.9, "PRT": 2.9,
    "TKM": 2.34, "SVK": 2.05, "ISR": 1.96, "NOR": 1.78, "VNM": 1.52, "CUB": 1.28, "BGR": 1.2, "MYS": 0.93, "IRL": 0.87,
    "NZL": 0.8, "CHL": 0.74, "GRC": 0.65, "TUN": 0.63, "SVN": 0.54, "HRV": 0.54, "CAN": 0.54, "TZA": 0.48, "MEX": 0.47,
    "PHL": 0.38, "LVA": 0.36, "DZA": 0.35, "LTU": 0.33, "LUX": 0.3, "EST": 0.29, "GEO": 0.27, "COG": 0.27, "MOZ": 0.25,
    "CMR": 0.23, "SRB": 0.19, "NGA": 0.17, "SAU": 0.13, "KEN": 0.11, "AZE": 0.1, "IRQ": 0.1, "MNG": 0.09, "GAB": 0.09, "PER": 0.13,
    "ARM": 0.06, "MNE": 0.03, "MKD": 0.03, "MDA": 0.02, "KGZ": 0.02, "TJK": 0.02, "BIH": 0.02, "ZWE": 0.02, "BOL": 0.01, "ETH": 0.05,
}
EUROPE = "DEU FRA GBR ITA POL ESP CHE NLD AUT HUN SWE BEL CZE DNK ROU FIN PRT SVK NOR BGR IRL GRC SVN HRV LVA LTU LUX EST SRB MNE MKD MDA BIH UKR BLR".split()
# Passengers on an average train, and average speed in km/h with stops
LOAD = {"CHN": 585, "IND": 1200, "JPN": 320, "RUS": 450, "KOR": 400, "PAK": 800, "BGD": 1000, "EGY": 900, "IDN": 500, "LKA": 500, **{c: 130 for c in EUROPE}}
SPEED = {"CHN": 110, "IND": 45, "JPN": 50, "RUS": 55, "KOR": 60, "TWN": 60, **{c: 60 for c in EUROPE}}
FIT = (36.7, 0.786)
HOURS = [0.56, 0.42, 0.38, 0.37, 0.4, 0.61, 0.94, 1.25, 1.32, 1.27, 1.15, 1.08, 1.08, 1.17, 1.21, 1.22, 1.28, 1.32, 1.36, 1.4, 1.33, 1.2, 0.94, 0.75]
TOL = 0.025      # degrees: how far the drawn line may stray from the original
MIN_KM = 12      # leave out fragments shorter than this


def km(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[1], a[0], b[1], b[0]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 12742 * math.asin(min(1, math.sqrt(h)))


def main(src):
    polys, isos, names = [], [], {}
    for f in json.load(open(os.path.join(src, "ne_10m_admin_0_countries.geojson")))["features"]:
        iso = f["properties"]["ADM0_A3"]
        names[iso] = f["properties"]["NAME_EN"] or f["properties"]["ADMIN"]
        g = shape(f["geometry"])
        for p in getattr(g, "geoms", [g]):
            polys.append(p.buffer(0.05)); isos.append(iso)
    tree = STRtree(polys)
    out = {}
    for f in json.load(open(os.path.join(src, "ne_10m_railroads.geojson")))["features"]:
        g = f["geometry"]
        if not g:
            continue
        for line in (g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]):
            if len(line) < 2:
                continue
            ls = LineString(line)
            hits = tree.query(ls.interpolate(0.5, normalized=True), predicate="within")
            iso = isos[hits[0]] if len(hits) else None
            if iso not in PKM:
                continue
            pts = list(ls.simplify(TOL).coords)
            length = sum(km(a, b) for a, b in zip(pts, pts[1:]))
            if length >= MIN_KM:
                out.setdefault(iso, []).append((length, pts))
    towns = {}
    pl = json.load(open(os.path.join(os.path.dirname(OUT), "places.json")))
    for nm, c, la, lo, _ in pl["places"]:
        hits = tree.query(Point(lo / 100, la / 100), predicate="within")
        if len(hits):
            towns.setdefault(isos[hits[0]], []).append((lo / 100, la / 100, nm))
    res, total = {}, 0
    for iso, lines in sorted(out.items()):
        speed = SPEED.get(iso, 50)
        n = FIT[0] * PKM[iso] ** FIT[1] if iso in EUROPE else PKM[iso] * 1e9 / (8760 * LOAD.get(iso, 350) * speed)
        n = max(1, round(n))
        total += n
        # Coordinates in hundredths of a degree, each point as the difference from the one before
        enc = []
        for _, pts in lines:
            q, last = [], (0, 0)
            for x, y in pts:
                p = (round(x * 100), round(y * 100)); q += [p[0] - last[0], p[1] - last[1]]; last = p
            enc.append(q)
        # Towns within 4 km of the line stand in for its stations
        tl = STRtree([LineString(p) for _, p in lines])
        st = [[round(x * 100), round(y * 100), nm] for x, y, nm in towns.get(iso, []) if len(tl.query(Point(x, y).buffer(0.04), predicate="intersects"))]
        res[iso] = {"name": names[iso], "n": n, "v": speed, "l": enc, "s": st}
    with open(OUT, "w") as fh:
        json.dump({"lines": "Natural Earth 1:10m railroads", "hours": HOURS, "countries": res}, fh, separators=(",", ":"))
    print(f"{len(res)} countries, {total} trains at an average moment, {os.path.getsize(OUT) // 1024} KB; no lines for {sorted(set(PKM) - set(res))}")
    print({k: v["n"] for k, v in sorted(res.items(), key=lambda z: -z[1]["n"])[:30]})


if __name__ == "__main__":
    main(sys.argv[1])
