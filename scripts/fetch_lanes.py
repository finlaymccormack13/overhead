"""Where the world's cargo ships have been over the last week, for the shipping lanes layer.

Free, live positions for every ship in the world don't exist (they come from satellites and
paid providers), so the map shows something complete but slightly delayed instead: Global Fishing
Watch's AIS vessel presence for cargo ships, which combines ground and satellite reception and so
covers the open ocean. It is published about four days behind real time and gives, for each grid
cell (a tenth of a degree), the hours that cargo ships spent there. It does not give individual
ship positions.

This script asks for one week of that data, ending at the latest available day, in a few pieces
(a token may only run one report at a time), adds it up into half-degree cells and writes
site/data/lanes.json. The total hours divided by the hours in the week is the average number of
cargo ships at sea at any moment, which sets how many illustrative ship markers the map draws.

Needs a free Global Fishing Watch API token (non-commercial use) in GFW_TOKEN. Without one it
does nothing, and the site simply shows no lanes.
"""
import datetime as dt
import io
import json
import os
import sys
import time
import zipfile

import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "site", "data", "lanes.json")
API = "https://gateway.api.globalfishingwatch.org/v3/4wings/report"
LAST = "https://gateway.api.globalfishingwatch.org/v3/4wings/last-report"
DATASET = "public-global-presence:latest"
VESSEL_FILTER = "vessel_type = 'cargo'"
DELAY_DAYS = 5          # the data runs about four days behind; a day's margin
DAYS = 7                # one week of presence
CELL = 0.5              # degrees: the grid the site draws (the source is 0.1 degrees)
UA = "Overhead climate outreach site (contactus@whatsoverhead.co.uk)"


def pieces():
    """The world in eight pieces (four bands of longitude, north and south), as GeoJSON polygons."""
    for lon0 in (-180, -90, 0, 90):
        for lat0, lat1 in ((-85, 0), (0, 85)):
            lon1 = lon0 + 90
            yield {"type": "Polygon", "coordinates": [[[lon0, lat0], [lon1, lat0], [lon1, lat1], [lon0, lat1], [lon0, lat0]]]}


def rows(obj):
    """Every record with a position and hours, wherever it sits in the response."""
    if isinstance(obj, dict):
        if "lat" in obj and "lon" in obj and ("hours" in obj or "value" in obj):
            yield obj
        else:
            for v in obj.values():
                yield from rows(v)
    elif isinstance(obj, list):
        for v in obj:
            yield from rows(v)


def unpack(resp):
    """Reports come back zipped (JSON inside); plain JSON is accepted too."""
    data = resp.content
    if data[:2] == b"PK":
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            out = []
            for name in z.namelist():
                if name.endswith(".json"):
                    out.append(json.loads(z.read(name)))
            return out
    return [resp.json()]


def report(session, poly, date_range):
    params = {
        "spatial-resolution": "LOW", "temporal-resolution": "ENTIRE", "group-by": "FLAG",
        "datasets[0]": DATASET, "filters[0]": VESSEL_FILTER, "date-range": date_range, "format": "JSON",
    }
    for attempt in range(4):
        r = session.post(API, params=params, json={"geojson": poly}, timeout=300)
        if r.status_code == 200:
            return unpack(r)
        if r.status_code == 524:
            # Long reports time out at the gateway but keep running: collect it when it is ready
            for _ in range(30):
                time.sleep(20)
                g = session.get(LAST, timeout=120)
                if g.status_code == 200 and g.content[:2] == b"PK":
                    return unpack(g)
            raise RuntimeError("report did not finish")
        if r.status_code == 429:   # another report still running on this token
            time.sleep(30)
            continue
        raise RuntimeError(f"Global Fishing Watch answered {r.status_code}: {r.text[:300]}")
    raise RuntimeError("Global Fishing Watch kept refusing the report")


def main():
    token = os.environ.get("GFW_TOKEN", "").strip()
    if not token:
        print("No GFW_TOKEN: shipping lanes not updated")
        return
    end = dt.date.today() - dt.timedelta(days=DELAY_DAYS)
    start = end - dt.timedelta(days=DAYS)
    date_range = f"{start.isoformat()},{end.isoformat()}"
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {token}", "User-Agent": UA})

    grid = {}
    raw = 0
    for poly in pieces():
        for part in report(s, poly, date_range):
            for row in rows(part):
                h = float(row.get("hours", row.get("value", 0)) or 0)
                if h <= 0:
                    continue
                raw += 1
                key = (int((float(row["lat"]) + 90) // CELL), int((float(row["lon"]) + 180) // CELL))
                grid[key] = grid.get(key, 0) + h
        time.sleep(2)

    if len(grid) < 500:
        sys.exit(f"Only {len(grid)} cells came back; keeping the previous lanes")
    total = sum(grid.values())
    hours_in_range = DAYS * 24
    cells = [[k[0], k[1], round(v, 1)] for k, v in sorted(grid.items())]
    with open(OUT, "w") as fh:
        json.dump({
            "generated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "source": "Global Fishing Watch, AIS vessel presence (cargo vessels)",
            "from": start.isoformat(), "to": end.isoformat(), "cell": CELL,
            "vesselType": "cargo",
            # Average number of cargo ships present in the data at any moment of the week
            "avgAtSea": round(total / hours_in_range),
            "cells": cells,
        }, fh, separators=(",", ":"))
    print(f"Lanes: {len(cells)} cells from {raw} source cells, {date_range}; about {round(total / hours_in_range)} cargo ships at a time")


if __name__ == "__main__":
    main()
