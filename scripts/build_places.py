"""Towns and cities for the journey planner on the Start page (site/data/places.json).

From Natural Earth's 1:10m populated places (public domain; github.com/nvkelso/natural-earth-vector).
UK towns and villages come live from postcodes.io instead, as Natural Earth has only a few dozen.
Each place has the landmass it is on, so the planner only offers trains, coaches and cars where
there is a way by land. Land within about 3 km counts as joined, and so does land joined by a
tunnel or bridge longer than that (JOINED).

    python scripts/build_places.py <folder with the three .geojson files>

Output: {"countries": [[ISO letters, name, has passenger trains 0/1]], "places": [[name, country, lat, lon, landmass]]},
largest first, coordinates in hundredths of a degree.
"""
import json
import os
import sys

from shapely.geometry import Point, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

OUT = os.path.join(os.path.dirname(__file__), "..", "site", "data", "places.json")
LINES = os.path.join(os.path.dirname(__file__), "..", "site", "data", "trainlines.json")
# Pairs of places (lon, lat) on land joined by a long tunnel or bridge: Channel Tunnel, Storebaelt
# and Oresund, and Japan's Seikan Tunnel, Kanmon Tunnel and Seto Bridge
JOINED = [((-0.12, 51.5), (2.35, 48.85)), ((12.3, 55.6), (9.5, 55.5)), ((139.7, 35.75), (141.35, 43.0)),
          ((139.7, 35.75), (130.5, 33.5)), ((139.7, 35.75), (133.55, 33.6)), ((10.4, 55.35), (9.5, 55.5)), ((31.0, 30.0), (36.3, 33.5))]


def main(src):
    land = unary_union([shape(f["geometry"]).buffer(0.015) for f in json.load(open(os.path.join(src, "ne_10m_land.geojson")))["features"]])
    parts = sorted(land.geoms, key=lambda g: -g.area)
    tree = STRtree(parts)
    boss = list(range(len(parts)))

    def top(i):
        while boss[i] != i:
            i = boss[i]
        return i

    def on(lon, lat):
        i = int(tree.nearest(Point(lon, lat)))
        # There is no road or railway through the Darien Gap, so South America is on its own
        return "S" if top(i) == on.america and (lat < 7.2 or (lat < 12.6 and lon > -77.3)) else str(top(i))
    on.america = -1
    for a, b in JOINED:
        i, j = top(int(tree.nearest(Point(a)))), top(int(tree.nearest(Point(b))))
        boss[max(i, j)] = min(i, j)
    on.america = top(int(tree.nearest(Point(-100, 40))))
    rail = set(json.load(open(LINES))["countries"])
    countries, rows, seen = {}, [], set()
    # The English name, where the full version of the file gives another one (København, Copenhagen)
    full = json.load(open(os.path.join(src, "ne_10m_populated_places.geojson")))["features"]
    english = {(f["properties"]["NAME"], round(f["geometry"]["coordinates"][1], 1)): f["properties"].get("NAME_EN") for f in full}
    for f in json.load(open(os.path.join(src, "ne_10m_populated_places_simple.geojson")))["features"]:
        p = f["properties"]
        lon, lat = p["longitude"], p["latitude"]
        name, iso = p["name"], p["iso_a2"] if len(str(p["iso_a2"])) == 2 and p["iso_a2"] != "-9" else ""
        if p["adm0name"] not in ("United States of America", "United Kingdom"):
            name = english.get((name, round(lat, 1))) or name
        key = (name, p["adm0name"], round(lat), round(lon))
        if key in seen or lat < -60:
            continue
        seen.add(key)
        c = countries.setdefault(p["adm0name"], [len(countries), iso, int(p["adm0_a3"] in rail)])
        rows.append((p["pop_max"] or 0, [name, c[0], round(lat * 100), round(lon * 100), on(lon, lat)]))
    rows.sort(key=lambda r: -r[0])
    ids = {}
    for _, r in rows:
        r[4] = ids.setdefault(r[4], len(ids))
    with open(OUT, "w") as fh:
        json.dump({"source": "Natural Earth 1:10m populated places", "countries": [[v[1], k, v[2]] for k, v in countries.items()],
                   "places": [r for _, r in rows]}, fh, separators=(",", ":"), ensure_ascii=False)
        print(len(rows), "places,", len(ids), "landmasses,", fh.tell() >> 10, "KB")
    by = {r[0]: r[4] for _, r in reversed(rows)}
    print({n: by.get(n) for n in ["London", "Edinburgh", "Paris", "Cairo", "Dublin", "Belfast", "Copenhagen", "Stockholm", "New York", "Panama City", "Bogota", "Lima", "Sapporo", "Tokyo", "Fukuoka", "Istanbul", "Palermo", "Singapore", "Sydney", "Hobart", "Reykjavik", "Cape Town", "Beijing", "Montréal", "Vancouver", "Victoria"]})


if __name__ == "__main__":
    main(sys.argv[1])
