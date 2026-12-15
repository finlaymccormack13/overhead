"""OpenSky's public aircraft database, as a second way to identify aircraft.

Most aircraft on the map are identified one by one through adsbdb (type and route), but only
about a thousand can be looked up per run, so thousands stay unidentified for hours and are left
off the map. OpenSky publishes a database of aircraft by transponder code (icao24) with each
one's type code and registration. This script downloads it (once a week, cached by the workflow),
keeps only aircraft of types the site has an emissions model for, and writes a compact table that
fetch_flights.py uses whenever adsbdb hasn't identified an aircraft (adsbdb is still used for routes).

The newest monthly snapshot is found by listing OpenSky's public data bucket; the older single
file is tried if that fails. Rows may be quoted with double or single quotes.
"""
import csv
import io
import json
import os
import re
import sys

import requests

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_flights import TYPE_MAP  # noqa: E402  (the type codes the site models)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, ".acdb-cache", "acdb.json")
BUCKET = "https://s3.opensky-network.org/data-samples"
FALLBACKS = [
    "https://opensky-network.org/datasets/metadata/aircraftDatabase.csv",
    f"{BUCKET}/metadata/aircraftDatabase.csv",
]
UA = {"User-Agent": "Overhead climate outreach site (contactus@whatsoverhead.co.uk)"}


def candidates():
    """The newest dated snapshot in the bucket first, then the older fixed file names."""
    try:
        r = requests.get(BUCKET, params={"prefix": "metadata/"}, headers=UA, timeout=60)
        keys = re.findall(r"<Key>(metadata/aircraft-database-complete-\d{4}-\d{2}\.csv)</Key>", r.text)
        for k in sorted(keys, reverse=True)[:2]:
            yield f"{BUCKET}/{k}"
    except requests.RequestException as e:
        print(f"Could not list the OpenSky bucket: {e}")
    yield from FALLBACKS


def clean(v):
    return (v or "").strip().strip("'\"").strip()


def main():
    for url in candidates():
        try:
            r = requests.get(url, headers=UA, timeout=600, stream=True)
            if r.status_code != 200:
                print(f"{url}: HTTP {r.status_code}")
                continue
            text = io.TextIOWrapper(r.raw, encoding="utf-8", errors="replace")
            reader = csv.reader(text, quotechar="'" if "complete" in url else '"')
            head = [clean(h).lower() for h in next(reader)]
            col = {h: i for i, h in enumerate(head)}
            if "icao24" not in col or "typecode" not in col:
                print(f"{url}: unexpected columns {head[:12]}")
                continue
            get = lambda row, k: clean(row[col[k]]) if k in col and col[k] < len(row) else ""
            table, rows = {}, 0
            for row in reader:
                rows += 1
                t = get(row, "typecode").upper()
                if t not in TYPE_MAP:
                    continue
                table[get(row, "icao24").lower()] = [t, get(row, "registration"),
                                                     get(row, "manufacturername"), get(row, "model")]
            if len(table) < 10000:
                print(f"{url}: only {len(table)} usable aircraft from {rows} rows")
                continue
            os.makedirs(os.path.dirname(OUT), exist_ok=True)
            with open(OUT, "w") as fh:
                json.dump(table, fh, separators=(",", ":"))
            print(f"Aircraft database: {len(table)} aircraft of modelled types, from {rows} rows of {url}")
            return
        except (requests.RequestException, csv.Error, StopIteration) as e:
            print(f"{url}: {e}")
    sys.exit("No usable aircraft database found")


if __name__ == "__main__":
    main()
