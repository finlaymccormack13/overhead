"""Lakes and rivers for the map (site/data/water.json), for the whole world.

Source: Natural Earth 10m lakes and river centrelines (public domain), e.g.

    python scripts/build_water.py <folder with ne_10m_lakes.geojson and
                                    ne_10m_rivers_lake_centerlines.geojson>

Every lake and river in the source is kept (the source's own scalerank says how big each is,
and drawWater shows the big ones from afar and the small ones as you zoom in). Shapes are
simplified a little and stored as whole thousandths of a degree, each point as the change from
the one before, so the file stays small.

The file is { "lakes": [[rank, ring, ...], ...], "rivers": [[rank, x0, y0, dx, dy, ...], ...] }.
Each ring is a flat list: the first pair is absolute, the rest are changes, in thousandths of a degree.
"""
import json
import os
import sys

from shapely.geometry import shape
from shapely import simplify

LAKE_TOL = 0.01    # degrees (about 1 km) - lake outlines
RIVER_TOL = 0.02   # degrees (about 2 km) - river centrelines, which are already rough


def encode(coords):
    """Flat list of thousandths of a degree: the first point absolute, then changes. None if too small."""
    pts = []
    for lon, lat in coords:
        p = (round(lon * 1000), round(lat * 1000))
        if not pts or pts[-1] != p:
            pts.append(p)
    if len(pts) < 3:
        return None
    flat = [pts[0][0], pts[0][1]]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        flat += [x1 - x0, y1 - y0]
    return flat


def rings_of(geom):
    """Every ring (outer and holes) of a polygon or multipolygon, as coordinate lists."""
    polys = geom.geoms if geom.geom_type == 'MultiPolygon' else [geom]
    out = []
    for poly in polys:
        out.append(list(poly.exterior.coords))
        out += [list(h.coords) for h in poly.interiors]
    return out


def lakes(src):
    data = json.load(open(os.path.join(src, 'ne_10m_lakes.geojson')))
    out = []
    for f in data['features']:
        if not f.get('geometry'):
            continue
        rank = int(f['properties'].get('scalerank') or 9)
        geom = simplify(shape(f['geometry']), LAKE_TOL)
        if geom.is_empty:
            continue
        rings = [encode(r) for r in rings_of(geom)]
        rings = [r for r in rings if r]
        if rings:
            out.append([min(rank, 9)] + rings)
    out.sort(key=lambda l: l[0])   # biggest first, so drawWater can stop at the rank it shows
    return out


def rivers(src):
    data = json.load(open(os.path.join(src, 'ne_10m_rivers_lake_centerlines.geojson')))
    out = []
    for f in data['features']:
        if not f.get('geometry'):
            continue
        rank = int(f['properties'].get('scalerank') or 9)
        geom = simplify(shape(f['geometry']), RIVER_TOL)
        lines = geom.geoms if geom.geom_type == 'MultiLineString' else [geom]
        for line in lines:
            flat = encode(list(line.coords))
            if flat:
                out.append([min(rank, 9)] + flat)
    out.sort(key=lambda r: r[0])
    return out


def main():
    src = sys.argv[1]
    dst = os.path.join(os.path.dirname(__file__), '..', 'site', 'data', 'water.json')
    data = {'lakes': lakes(src), 'rivers': rivers(src)}
    with open(dst, 'w') as f:
        json.dump(data, f, separators=(',', ':'))
    print(f"lakes {len(data['lakes'])}, river stretches {len(data['rivers'])}, "
          f"{os.path.getsize(dst) // 1024} KB -> {os.path.normpath(dst)}")


if __name__ == '__main__':
    main()
