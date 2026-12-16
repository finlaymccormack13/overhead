"""Example lorry routes for the live map, covering the whole globe.

Lorries are illustrative (nobody publishes where real ones are), so each route joins two towns in
the same country by road: a straight line between them made about a fifth longer, with a gentle bend,
the way roads wind. Towns come from site/data/places.json, so every country with towns gets routes.
Fixed seed, so the file only changes when this script or the places do.

Writes site/data/lorries.json: {"routes": [{"a": "Town, CC", "b": "Town, CC", "pts": [[lon, lat], ...]}]}
"""
import json
import math
import os
import random

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLACES = os.path.join(ROOT, "site", "data", "places.json")
OUT = os.path.join(ROOT, "site", "data", "lorries.json")
SEED = 20261216
MIN_KM, MAX_KM = 120, 900      # a day's drive or less, so every route is a real journey
ROAD_FACTOR = 1.2              # roads wind: about a fifth further than the straight line
PER_TOWNS = 2                  # about one route per two towns, so bigger countries get more
MAX_ROUTES = 700


def haversine(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[1], a[0], b[1], b[0]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def main():
    d = json.load(open(PLACES))
    countries = d["countries"]
    by_country = {}
    for name, ci, lat100, lon100, _ in d["places"]:
        by_country.setdefault(countries[ci][0], []).append((name, (lon100 / 100, lat100 / 100)))
    rng = random.Random(SEED)
    cand = []
    for code in sorted(by_country):
        towns = by_country[code]
        if len(towns) < 2:
            continue
        pairs = []
        for i in range(len(towns)):
            for j in range(i + 1, len(towns)):
                km = haversine(towns[i][1], towns[j][1])
                if MIN_KM <= km <= MAX_KM:
                    pairs.append((towns[i], towns[j], km))
        rng.shuffle(pairs)
        for a, b, km in pairs[: max(1, len(towns) // PER_TOWNS)]:
            cand.append((code, a, b, km))
    rng.shuffle(cand)
    routes = []
    for code, (an, ap), (bn, bp), km in cand[:MAX_ROUTES]:
        # a bend near the middle, a few per cent of the length, so roads are not ruler-straight
        mx, my = (ap[0] + bp[0]) / 2, (ap[1] + bp[1]) / 2
        dx, dy = bp[0] - ap[0], bp[1] - ap[1]
        off = rng.uniform(-0.06, 0.06)
        mid = [round(mx - dy * off, 3), round(my + dx * off, 3)]
        routes.append({"a": f"{an}, {code}", "b": f"{bn}, {code}", "km": round(km * ROAD_FACTOR),
                       "pts": [[round(ap[0], 3), round(ap[1], 3)], mid, [round(bp[0], 3), round(bp[1], 3)]]})
    with open(OUT, "w") as fh:
        json.dump({"routes": routes}, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(routes)} routes across {len({r['a'].split(', ')[-1] for r in routes})} countries, "
          f"{sum(r['km'] for r in routes):,} km of road")


if __name__ == "__main__":
    main()
