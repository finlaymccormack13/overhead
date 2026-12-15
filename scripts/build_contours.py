"""Contour lines for every country, spaced to suit its own terrain (site/data/contours.json).

Heights: NOAA's ETOPO 2022 global relief model, 60 arc-second surface version (public domain),
averaged to 4 arc-minutes (about 7 km) and lightly smoothed. Borders: Natural Earth 1:10m.
Run by .github/workflows/contours.yml, which downloads the model; it only needs doing once.

One spacing for the whole world would leave the Netherlands blank and the Himalaya solid, so each
country gets its own: the difference between its high and low ground (leaving out the most extreme
2% at each end) divided by about eight, rounded to a spacing people use on maps.

    python scripts/build_contours.py ETOPO_2022_v1_60s_N90W180_surface.nc <folder with ne_10m_admin_0_countries.geojson>
    (an etopo10_ice_g_i2.bin file works too, for trying it out)

It also writes site/data/terrain.webp: how steep the ground is, as a grey picture of the whole world
(equirectangular, 4096 x 2048). Steepness is the slope between neighbouring points of the full model,
about 1.9 km apart, averaged over each pixel (about 10 km); 0 is flat and 255 is 15 degrees or more, with
the square root taken so that gentle hills show. The site shades the land with it.

Output: {"countries": {ISO: [name, spacing in m, highest line, short name]}, "lines": [[country index, height, lon, lat, then
differences], ...]}, coordinates in hundredths of a degree, longest lines first.
"""
import json
import math
import os
import sys

import contourpy
import numpy as np
from scipy.ndimage import gaussian_filter
from shapely import contains_xy
from shapely.geometry import LineString, shape
from shapely.prepared import prep

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "site", "data", "contours.json")
STEPS = [20, 25, 50, 100, 200, 250, 500, 1000]
WANT, TOL, MIN_KM = 8, 0.03, 45


def load(path):
    """Heights, with the longitude of each column and the latitude of each row, both rising."""
    if path.endswith(".bin"):
        z = np.fromfile(path, "<i2").reshape(1081, 2161)[::-1].astype("f4")
        return z, np.linspace(-180, 180, 2161), np.linspace(-90, 90, 1081), 0.5
    import h5py
    with h5py.File(path) as f:
        z = np.asarray(f["z"], dtype="f4")
        if f["lat"][0] > f["lat"][-1]:
            z = z[::-1]
    n = 4
    z = z.reshape(z.shape[0] // n, n, z.shape[1] // n, n).mean(axis=(1, 3))
    h, w = z.shape
    z = np.hstack([z, z[:, :1]])           # round to the date line
    return z, -180 + (np.arange(w + 1) + 0.5) * 360 / w, -90 + (np.arange(h) + 0.5) * 180 / h, 0.9


def steepness(path, out):
    from PIL import Image
    if path.endswith(".bin"):
        z, exaggerate = np.fromfile(path, "<i2").reshape(1081, 2161)[:-1, :-1].astype("f4"), 4
    else:
        import h5py
        with h5py.File(path) as f:
            z, exaggerate = np.asarray(f["z"], dtype="f4"), 1
            if f["lat"][0] < f["lat"][-1]:
                z = z[::-1]
    land = z > 0
    z = np.maximum(z, 0)
    h, w = z.shape
    dy = 111200 * 180 / h
    lat = np.radians(90 - (np.arange(h) + 0.5) * 180 / h)
    gy = np.gradient(z, axis=0) / dy
    gx = (np.roll(z, -1, 1) - np.roll(z, 1, 1)) / 2 / (dy * np.maximum(0.05, np.cos(lat)))[:, None]
    slope = np.degrees(np.arctan(np.hypot(gx, gy) * exaggerate)) * land
    im = np.asarray(Image.fromarray(slope.astype("f4")).resize((4096, 2048), Image.BOX))
    Image.fromarray((255 * np.sqrt(np.clip(im / 15, 0, 1))).astype("u1")).convert("RGB").save(out, quality=72, method=6)
    print(f"terrain.webp {os.path.getsize(out) >> 10} KB; steepest pixel {im.max():.1f} degrees, half the land under {np.median(slope[land]):.2f}")


def km(line):
    return sum(111.2 * math.hypot((b[0] - a[0]) * math.cos(math.radians(a[1])), b[1] - a[1]) for a, b in zip(line, line[1:]))


def main(dem, src):
    steepness(dem, os.path.join(os.path.dirname(OUT), "terrain.webp"))
    z, X, Y, blur = load(dem)
    z = gaussian_filter(np.maximum(z, -50), blur)
    names, lines = {}, []
    for f in json.load(open(os.path.join(src, "ne_10m_admin_0_countries.geojson")))["features"]:
        p, g = f["properties"], shape(f["geometry"])
        iso = p["ADM0_A3"]
        if iso == "ATA":
            continue
        parts = [q for q in getattr(g, "geoms", [g]) if q.area > 0.05]
        windows, heights = [], []
        for q in parts:
            x0, y0, x1, y1 = q.bounds
            i0, i1 = max(0, np.searchsorted(X, x0) - 2), min(len(X), np.searchsorted(X, x1) + 2)
            j0, j1 = max(0, np.searchsorted(Y, y0) - 2), min(len(Y), np.searchsorted(Y, y1) + 2)
            if i1 - i0 < 3 or j1 - j0 < 3:
                continue
            gx, gy = np.meshgrid(X[i0:i1], Y[j0:j1])
            inside = contains_xy(q, gx, gy)
            windows.append((q, X[i0:i1], Y[j0:j1], z[j0:j1, i0:i1]))
            heights.append(z[j0:j1, i0:i1][inside])
        hs = np.concatenate(heights) if heights else np.array([])
        if len(hs) < 8:
            continue
        low, high = np.percentile(hs, [2, 98])
        step = min(STEPS, key=lambda s: abs(math.log(max(high - low, 1) / WANT / s)))
        top = 0
        for q, xs, ys, part in windows:
            gen = contourpy.contour_generator(xs, ys, part)
            keep = prep(q)
            for level in range(step, int(part.max()) + step, step):
                for c in gen.lines(level):
                    if len(c) < 4:
                        continue
                    ls = LineString(c)
                    if not keep.intersects(ls):
                        continue
                    cut = ls if keep.contains(ls) else ls.intersection(q)
                    for piece in getattr(cut, "geoms", [cut]):
                        if piece.geom_type != "LineString" or km(list(piece.coords)) < MIN_KM:
                            continue
                        pts = list(piece.simplify(TOL).coords)
                        lines.append((km(pts), iso, level, pts))
                        top = max(top, level)
        if top:
            names[iso] = [p["NAME_EN"] or p["ADMIN"], step, top, p["NAME"]]
    lines.sort(key=lambda r: -r[0])
    order, out, n = {k: i for i, k in enumerate(names)}, [], 0
    for _, iso, level, pts in lines:
        enc, px, py = [order[iso], level], 0, 0
        for x, y in pts:
            x, y = round(x * 100), round(y * 100)
            if (x, y) != (px, py) or len(enc) == 2:
                enc += [x - px, y - py]
                px, py = x, y
                n += 1
        out.append(enc)
    with open(OUT, "w") as fh:
        json.dump({"source": "NOAA ETOPO 2022", "countries": names, "lines": out}, fh, separators=(",", ":"), ensure_ascii=False)
        print(f"{len(names)} countries, {len(out)} lines, {n} points, {fh.tell() >> 10} KB")
    print({k: names[k][1:3] for k in ("GBR", "NLD", "CHE", "NPL", "USA", "FRA", "DNK", "IND", "AUS", "LAO") if k in names})


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
