#!/usr/bin/env python3
"""Builds site/data/train_puzzles.json: the train round of the daily game.

Each puzzle is a journey by train between two towns in the same country, read from
site/data/places.json (the towns the journey planner uses). Rail distance is the straight line
times 1.2, as in the journey planner. Only countries with trains are used, and the journey must
be 150 to 900 km by rail, so every trip is one a train really makes.

Run from the repository root:  python3 scripts/build_train_puzzles.py
The output is deterministic (fixed seed), so the same puzzles come out each time.
"""
import json, math, random, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PLACES = ROOT / 'site' / 'data' / 'places.json'
OUT = ROOT / 'site' / 'data' / 'train_puzzles.json'
RAIL_DETOUR = 1.2          # matches RAIL_DETOUR in site/js/model.js
MIN_KM, MAX_KM = 150, 900  # rail distance
ORIGINS = 1200             # the first places (roughly the largest) are the starting points
COUNT = 120

# Lesson templates. {trainFly} is filled in by the site from the train's and the flight's CO2.
LESSONS = [
    'Per passenger, flying this route would emit {trainFly} times the CO₂ of the train.',
    'Rail is one of the lowest-carbon ways to cover land. Per passenger, this trip by air would produce {trainFly} times as much.',
    'Trains are cleanest when they are full. Flying the same route would cost each passenger {trainFly} times the CO₂.',
]


def haversine(a, b):
    la1, lo1, la2, lo2 = map(math.radians, [a[2], a[3], b[2], b[3]])
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def main():
    data = json.loads(PLACES.read_text())
    countries = data['countries']          # [code, name, rail]
    places = data['places']                # [name, country index, lat*100, lon*100, land]
    rail = {i for i, c in enumerate(countries) if c[2]}
    rng = random.Random(20261216)
    # Index every rail-country place, so ids are stable: 'T<index in places.json>'
    eligible = [(i, p) for i, p in enumerate(places) if p[1] in rail]
    origins = [(i, p) for i, p in eligible if i < ORIGINS * 3][:ORIGINS]
    by_country = {}
    for i, p in eligible:
        by_country.setdefault(p[1], []).append((i, p))
    puzzles = []
    used = set()
    tries = 0
    while len(puzzles) < COUNT and tries < 200000:
        tries += 1
        i, a = rng.choice(origins)
        pool = by_country.get(a[1], [])
        if len(pool) < 2:
            continue
        j, b = rng.choice(pool)
        if i == j or (i, j) in used:
            continue
        pa = (a[0], countries[a[1]][1], a[2] / 100, a[3] / 100)
        pb = (b[0], countries[b[1]][1], b[2] / 100, b[3] / 100)
        rail_km = haversine(pa, pb) * RAIL_DETOUR
        if not (MIN_KM <= rail_km <= MAX_KM):
            continue
        used.add((i, j))
        # The kind of train follows the journey: a light railcar for a short hop, a high-speed train for a long one
        band = ['small', 'medium'] if rail_km < 250 else ['medium', 'large'] if rail_km < 450 else ['large', 'xl', 'huge']
        puzzles.append({
            'mode': 'train',
            'from': f'T{i}', 'to': f'T{j}',
            'fromName': a[0], 'toName': b[0],
            'size': rng.choice(band),
            'lesson': LESSONS[len(puzzles) % len(LESSONS)],
        })
    rng.shuffle(puzzles)
    OUT.write_text(json.dumps({'puzzles': puzzles}, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'wrote {len(puzzles)} train puzzles to {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
