"""Lakes and rivers for the map (site/data/water.json), for the whole world.

Source: Natural Earth 10m lakes and river centrelines (public domain), e.g.

    python scripts/build_water.py <folder with ne_10m_lakes.geojson and
                                    ne_10m_rivers_lake_centerlines.geojson> scripts/named_lakes.geojson

The optional second file holds named lakes that Natural Earth leaves out, such as the Lake District's.
scripts/named_lakes.geojson was extracted from OpenStreetMap (Overpass API, 'out geom', by lake name).
Data: OpenStreetMap contributors, available under the ODbL.

Every lake and river in the source is kept (the source's own scalerank says how big each is,
and drawWater shows the big ones from afar and the small ones as you zoom in). Shapes are
simplified a little and stored as whole thousandths of a degree, each point as the change from
the one before, so the file stays small.

The file is { "lakes": [[rank, ring, ...], ...], "rivers": [[rank, x0, y0, dx, dy, ...], ...] }.
Each ring is a flat list: the first pair is absolute, the rest are changes, in thousandths of a degree.
"""
import json
import math
import os
import sys

from shapely.geometry import LineString, Polygon, shape
from shapely.ops import linemerge, polygonize, unary_union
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


def osm_named_lakes(path):
    """Named lakes from an OpenStreetMap extract (Overpass JSON with 'out geom'), as polygons with their names.
    Relations are rebuilt from their outer and inner rings. Data: OpenStreetMap contributors (ODbL)."""
    data = json.load(open(path))
    out = []
    # A relation's outline comes back as its own ways too: those pieces are skipped, the whole relation kept
    in_relation = {m['ref'] for e in data['elements'] if e['type'] == 'relation' for m in e.get('members', []) if m.get('type') == 'way'}
    for e in data['elements']:
        name = e.get('tags', {}).get('name')
        if not name or (e['type'] == 'way' and e['id'] in in_relation):
            continue
        if e['type'] == 'way':
            pts = [(n['lon'], n['lat']) for n in e.get('geometry', [])]
            if len(pts) < 4:
                continue
            geom = Polygon(pts).buffer(0)
        elif e['type'] == 'relation':
            outer, inner = [], []
            for m in e.get('members', []):
                pts = [(n['lon'], n['lat']) for n in m.get('geometry', [])]
                if len(pts) < 2:
                    continue
                (inner if m.get('role') == 'inner' else outer).append(LineString(pts))
            polys = list(polygonize(linemerge(outer))) if outer else []
            if not polys:
                continue
            geom = unary_union(polys)
            holes = list(polygonize(linemerge(inner))) if inner else []
            if holes:
                geom = geom.difference(unary_union(holes))
        else:
            continue
        if not geom.is_empty and km2(geom) >= 0.5:
            out.append((name, geom))
    return out


def km2(geom):
    """Area in square kilometres, from degrees (a fair estimate for a lake's size)."""
    lat = geom.centroid.y
    return geom.area * (111.32 ** 2) * math.cos(math.radians(lat))


def lake_rank(area_km2):
    """Natural Earth's scalerank for a lake, from its area: 0 for the largest, 9 for the smallest shown."""
    if area_km2 >= 20000: return 0
    if area_km2 >= 5000: return 1
    if area_km2 >= 1500: return 2
    if area_km2 >= 500: return 3
    if area_km2 >= 150: return 4
    if area_km2 >= 50: return 5
    if area_km2 >= 15: return 6
    if area_km2 >= 3: return 7
    if area_km2 >= 0.5: return 8
    return 9


def merge_osm(ne_lakes_geoms, named):
    """Lakes from OpenStreetMap that Natural Earth doesn't already have (matched by overlap)."""
    out = []
    for name, geom in named:
        geom = simplify(geom, LAKE_TOL)
        if geom.is_empty:
            continue
        dup = any(geom.intersection(g).area > 0.3 * min(geom.area, g.area) for g in ne_lakes_geoms if g.intersects(geom))
        if dup:
            continue
        rings = [encode(r) for r in rings_of(geom)]
        rings = [r for r in rings if r]
        if rings:
            out.append([lake_rank(km2(geom))] + rings)
            print(f"  + {name} ({km2(geom):.0f} km2, rank {lake_rank(km2(geom))})")
    return out


def main():
    src = sys.argv[1]
    osm = sys.argv[2] if len(sys.argv) > 2 else None
    dst = os.path.join(os.path.dirname(__file__), '..', 'site', 'data', 'water.json')
    data = {'lakes': lakes(src), 'rivers': rivers(src)}
    if osm:
        ne = [shape(f['geometry']) for f in json.load(open(os.path.join(src, 'ne_10m_lakes.geojson')))['features'] if f.get('geometry')]
        extra = osm_named_lakes(osm) if osm.endswith('.json') else [(f['properties']['name'], shape(f['geometry'])) for f in json.load(open(osm))['features']]
        data['lakes'] += merge_osm(ne, extra)
        data['lakes'].sort(key=lambda l: l[0])
    with open(dst, 'w') as f:
        json.dump(data, f, separators=(',', ':'))
    print(f"lakes {len(data['lakes'])}, river stretches {len(data['rivers'])}, "
          f"{os.path.getsize(dst) // 1024} KB -> {os.path.normpath(dst)}")


if __name__ == '__main__':
    main()
