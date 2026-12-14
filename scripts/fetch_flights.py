"""Fetch a live snapshot of aircraft from the OpenSky Network and save it for the site.

STARTING POINT ONLY: check the endpoints and token URL against the current OpenSky API docs.

Needs environment variables OPENSKY_CLIENT_ID and OPENSKY_CLIENT_SECRET
(create an API client on your OpenSky account page). In GitHub Actions these
come from repository secrets.

Known gap: state vectors give position, speed and heading, but not the aircraft
type or the destination. The CO2 model needs both:
  - type: join icao24 against OpenSky's aircraft database (a downloadable CSV)
  - destination: not in live data. Options are to show CO2 per hour of flight
    instead of per journey, or to look up routes by callsign from another source.
"""
import json
import os
import sys
import time

import requests

TOKEN_URL = "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token"
STATES_URL = "https://opensky-network.org/api/states/all"
OUT = os.path.join(os.path.dirname(__file__), "..", "site", "data", "flights-live.json")


def get_token():
    r = requests.post(TOKEN_URL, data={
        "grant_type": "client_credentials",
        "client_id": os.environ["OPENSKY_CLIENT_ID"],
        "client_secret": os.environ["OPENSKY_CLIENT_SECRET"],
    }, timeout=30)
    r.raise_for_status()
    return r.json()["access_token"]


def main():
    headers = {}
    if os.environ.get("OPENSKY_CLIENT_ID"):
        headers["Authorization"] = f"Bearer {get_token()}"
    else:
        print("No credentials: anonymous request with reduced rate limits", file=sys.stderr)
    r = requests.get(STATES_URL, headers=headers, timeout=60)
    r.raise_for_status()
    data = r.json()
    # State vector fields: 0 icao24, 1 callsign, 2 origin_country, 5 lon, 6 lat,
    # 8 on_ground, 9 velocity (m/s), 10 true_track (deg)
    aircraft = [
        {"icao24": s[0], "callsign": (s[1] or "").strip(), "country": s[2],
         "lon": s[5], "lat": s[6], "speed_ms": s[9], "heading": s[10]}
        for s in data.get("states") or []
        if s[5] is not None and s[6] is not None and not s[8]
    ]
    with open(OUT, "w") as f:
        json.dump({"sample": False, "generated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(data["time"])),
                   "aircraft": aircraft}, f, separators=(",", ":"))
    print(f"Saved {len(aircraft)} airborne aircraft to {OUT}")


if __name__ == "__main__":
    main()
