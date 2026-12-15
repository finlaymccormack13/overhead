"""Fetch a live snapshot of aircraft from the OpenSky Network and write site/data/flights.json.

Runs in GitHub Actions every ten minutes (see .github/workflows/update.yml). Needs the repository
secrets OPENSKY_CLIENT_ID and OPENSKY_CLIENT_SECRET (an API client from your OpenSky account page;
OpenSky only accepts API clients, not usernames and passwords, since March 2026).

What OpenSky gives: position, speed, heading and callsign for every aircraft it can see. What the
site also needs, and where it comes from:
  - aircraft type and route: looked up per aircraft from adsbdb.com (free, no key), using the
    aircraft's ICAO 24-bit address and its callsign. Answers are cached between runs in
    .cache/lookups.json, so each run only asks about aircraft it has not seen before.
  - which of the site's 16 modelled aircraft it is: real type codes are mapped to the nearest
    modelled one (TYPE_MAP below). Light aircraft, helicopters and unknown types are left out.
  - cargo or passenger: from the airline code at the start of the callsign (CARGO_AIRLINES).

Flights with a known route get a journey CO2 figure on the site. Flights without one (most private
jets, whose callsign is just their registration) are shown with CO2 per hour of flying instead.

If anything fails, the script exits with an error and the workflow keeps the last good data.
"""
import json
import math
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import requests

ROOT = os.path.join(os.path.dirname(__file__), "..")
OUT = os.path.join(ROOT, "site", "data", "flights.json")
CACHE = os.path.join(ROOT, ".cache", "lookups.json")
TOKEN_URL = "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token"
STATES_URL = "https://opensky-network.org/api/states/all"
ADSBDB = "https://api.adsbdb.com/v0/aircraft/{icao24}?callsign={callsign}"
ADSBDB_AIRCRAFT = "https://api.adsbdb.com/v0/aircraft/{icao24}"
ACDB = os.path.join(ROOT, ".acdb-cache", "acdb.json")
UA = {"User-Agent": "Overhead climate outreach site (University of Edinburgh student project)"}

MAX_NEW_LOOKUPS = 5000     # adsbdb lookups per run (in practice the time budget below is the limit)
LOOKUP_WORKERS = 3         # lookups in flight at once: about three a second, still gentle on adsbdb
LOOKUP_BUDGET_S = 270      # and stop looking up after this long, so a run ends well before the next one starts
LOOKUP_GAP_S = 0.12
TRACKS = os.path.join(ROOT, ".cache", "tracks.json")
ESTIMATE_H = 4             # keep showing a flight with a known route for up to this long after its signal is lost
CACHE_DAYS = 14            # forget cached answers after this long, so routes stay current

# Real ICAO type designators -> the nearest of the site's modelled aircraft (js/model.js TYPES).
TYPE_MAP = {}
def _map(target, *codes):
    for c in codes:
        TYPE_MAP[c] = target
_map("AT76", "AT72", "AT75", "AT76", "AT45", "AT46", "DH8D", "DH8C", "DH8B", "SF34", "JS41", "D328", "F50")
_map("E190", "E170", "E175", "E75L", "E75S", "E190", "E195", "E290", "E295", "CRJ2", "CRJ7", "CRJ9", "CRJX",
     "BCS1", "BCS3", "E145", "E135", "F70", "F100", "RJ85", "RJ1H", "SU95", "AR85", "AR1H")
_map("A20N", "A318", "A319", "A320", "A19N", "A20N")
_map("B738", "B736", "B737", "B738", "B739", "B37M", "B38M", "B39M", "B3XM", "B752", "B753", "MD82", "MD83", "MD88", "MD90", "B712", "C919", "B733", "B734")
_map("A21N", "A321", "A21N")
_map("B789", "B788", "B789", "B78X", "A332", "A333", "A338", "A339", "B762", "B763", "B764", "A306", "A310", "IL96")
_map("A359", "A359", "A35K", "A342", "A343", "A345", "A346")
_map("B77W", "B772", "B773", "B77W", "B77L", "B778", "B779", "MD11")
_map("A388", "A388", "B744", "B748", "B74S")
# Business jets and turboprops (private): light, mid-size, large, ultra-long-range
_map("PC12", "PC12", "TBM7", "TBM8", "TBM9", "BE20", "BE30", "B350", "P180", "PC6T")
_map("C56X", "C25A", "C25B", "C25C", "C25M", "C501", "C510", "C525", "C550", "C560", "C56X", "C650", "C680", "C68A",
     "C700", "C750", "E50P", "E55P", "E545", "E550", "LJ35", "LJ40", "LJ45", "LJ60", "LJ70", "LJ75", "PC24", "HDJT",
     "BE40", "PRM1", "H25B", "H25C", "CL30", "CL35", "G150", "G200", "G280", "ASTR", "SF50")
_map("GLF6", "CL60", "GLF4", "GLF5", "GLF6", "GL5T", "GLEX", "F2TH", "F900", "FA7X", "FA8X", "FA6X", "GA5C", "GA6C", "E135L", "E35L")
_map("GL7T", "GL7T", "GA7C", "GA8C")
PRIVATE_TYPES = {"PC12", "C56X", "GLF6", "GL7T"}
# "Private jets" on the map means jets. Propeller planes (PC-12, King Air, TBM and so on) are mostly
# air ambulances, commuter, survey and military flights, so they are shown as "other" (not drawn)
NOT_JETS = {"PC12"}
# Callsigns of military and government flights, whatever the aircraft
STATE_FLIGHTS = {"PAT", "RCH", "CNV", "QAF"}

# Airline codes (first three letters of the callsign) of cargo operators
CARGO_AIRLINES = {"FDX", "UPS", "GTI", "CLX", "BCS", "DHK", "DHX", "DAE", "ABW", "CKS", "CAO", "CKK", "CSS", "AHK",
                  "BOX", "GEC", "LCO", "MPH", "NCA", "PAC", "QTR_C", "SQC", "TAY", "WGN", "ABX", "ATN", "KYE",
                  "CPA_C", "ICV", "MSX", "CYZ", "RCH_C", "SWN", "BDA", "LAE", "TPA", "CJT", "MNB", "AJT", "NPT", "ABR", "YZR", "HYT"}
CARGO_TYPES = {"B789": "B763F", "B77W": "B77L", "A388": "B744F", "B738": "B763F", "A21N": "B763F", "A20N": "B763F"}


def get_token():
    r = requests.post(TOKEN_URL, data={
        "grant_type": "client_credentials",
        "client_id": os.environ["OPENSKY_CLIENT_ID"],
        "client_secret": os.environ["OPENSKY_CLIENT_SECRET"],
    }, timeout=30)
    r.raise_for_status()
    return r.json()["access_token"]


def get_states():
    headers = dict(UA)
    if os.environ.get("OPENSKY_CLIENT_ID"):
        headers["Authorization"] = f"Bearer {get_token()}"
    else:
        print("No OpenSky credentials: anonymous request with reduced limits", file=sys.stderr)
    r = requests.get(STATES_URL, headers=headers, timeout=90)
    if r.status_code == 429:
        sys.exit(f"OpenSky rate limit reached; retry in {r.headers.get('X-Rate-Limit-Retry-After-Seconds')} s")
    r.raise_for_status()
    return r.json()


def load_cache():
    try:
        with open(CACHE) as f:
            c = json.load(f)
    except (OSError, ValueError):
        c = {}
    cutoff = time.time() - CACHE_DAYS * 86400
    return {k: v for k, v in c.items() if v.get("t", 0) > cutoff}


def lookup(icao24, callsign):
    """Type, registration and route for one aircraft from adsbdb (values may be None).
    The registered owner's name is deliberately not kept: showing a named owner next to a live
    position would amount to tracking a person, and many private jets belong to individuals."""
    empty = {"type": None, "from": None, "to": None, "reg": None, "maker": None, "model": None, "regCountry": None,
             "unknown": True}
    url = ADSBDB.format(icao24=icao24, callsign=callsign) if callsign else ADSBDB_AIRCRAFT.format(icao24=icao24)
    r = requests.get(url, headers=UA, timeout=20)
    if r.status_code in (400, 404) and callsign:
        # adsbdb answers "not found" for the whole request when it knows the aircraft but not the
        # callsign (private flights, light aircraft, new routes), and "bad request" for callsigns it
        # can't read (OpenSky sometimes gives just "8" or "WP5"): ask again for the aircraft alone
        time.sleep(LOOKUP_GAP_S)
        r = requests.get(ADSBDB_AIRCRAFT.format(icao24=icao24), headers=UA, timeout=20)
    if r.status_code == 404:
        return empty
    r.raise_for_status()
    resp = (r.json() or {}).get("response") or {}
    if not isinstance(resp, dict):
        return empty
    ac = resp.get("aircraft") or {}
    route = resp.get("flightroute") or {}
    org, dst = route.get("origin") or {}, route.get("destination") or {}
    return {"type": ac.get("icao_type"), "from": org.get("iata_code"), "to": dst.get("iata_code"),
            "reg": ac.get("registration"), "maker": ac.get("manufacturer"), "model": ac.get("type"),
            "regCountry": ac.get("registered_owner_country_name")}


def gc_km(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371 * math.asin(min(1, math.sqrt(h)))


def gc_step(a, b, km):
    """The point km along the great circle from a towards b (both (lat, lon)), and the bearing there."""
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    d = gc_km(a, b) / 6371
    t = min(1.0, km / 6371 / d) if d > 0 else 1.0
    A, B = math.sin((1 - t) * d) / math.sin(d), math.sin(t * d) / math.sin(d)
    x = A * math.cos(la1) * math.cos(lo1) + B * math.cos(la2) * math.cos(lo2)
    y = A * math.cos(la1) * math.sin(lo1) + B * math.cos(la2) * math.sin(lo2)
    z = A * math.sin(la1) + B * math.sin(la2)
    la, lo = math.atan2(z, math.hypot(x, y)), math.atan2(y, x)
    brg = math.degrees(math.atan2(math.sin(lo2 - lo) * math.cos(la2),
                                  math.cos(la) * math.sin(la2) - math.sin(la) * math.cos(la2) * math.cos(lo2 - lo)))
    return (math.degrees(la), math.degrees(lo)), brg % 360


def estimate_lost(flights, all_ids, now, airports):
    """Flights with a known route that were seen in an earlier run but not in this one.

    Large parts of the world (most of Africa, the oceans) have no volunteer receivers, so a plane
    flying from Europe to Lagos disappears from OpenSky soon after leaving the Mediterranean. As
    Flightradar24 does, such a plane is kept on the map at an estimated position: from where and when
    it was last received, moved along the great circle to its destination at its last speed, for up
    to ESTIMATE_H hours, and never past the point where it should have arrived. It is marked "est"
    with the minutes since it was last received. Planes last seen close to their destination are
    taken to have landed, and planes seen this run (even on the ground) are never estimated.
    """
    try:
        with open(TRACKS) as fh:
            tracks = json.load(fh)
    except (OSError, ValueError):
        tracks = {}
    # Remember every live flight that has a route
    for f in flights:
        if "to" in f:
            tracks[f["id"]] = {"t": now, "f": f}
    added = []
    for icao, tr in list(tracks.items()):
        if icao in all_ids and tr["t"] != now:
            del tracks[icao]                      # seen this run without a route (or on the ground): not lost
            continue
        if tr["t"] == now:
            continue
        f, age_h = tr["f"], (now - tr["t"]) / 3600
        dest = airports.get(f["to"])
        last = (f["lat"], f["lon"])
        if not dest or age_h > ESTIMATE_H or gc_km(last, dest) < 80:
            del tracks[icao]
            continue
        kmh = min(950, max(450, f.get("kmh") or 800))
        left = gc_km(last, dest) - kmh * age_h
        if left < 30:                             # should have landed by now
            del tracks[icao]
            continue
        pos, brg = gc_step(last, dest, kmh * age_h)
        added.append({**f, "lat": round(pos[0], 4), "lon": round(pos[1], 4), "heading": round(brg, 1),
                      "kmh": kmh, "est": round(age_h * 60)})
    with open(TRACKS, "w") as fh:
        json.dump(tracks, fh, separators=(",", ":"))
    return added


def main():
    with open(os.path.join(ROOT, "site", "data", "airports.js")) as f:
        txt = f.read()
    start = txt.index("const D = ") + len("const D = ")
    airports = {a[0]: (a[3], a[4]) for a in json.loads(txt[start:txt.index("};", start) + 1])["airports"]}

    data = get_states()
    # State vector fields: 0 icao24, 1 callsign, 2 origin_country, 5 lon, 6 lat, 8 on_ground,
    # 9 velocity (m/s), 10 true_track (degrees clockwise from north)
    live = [s for s in (data.get("states") or []) if s[5] is not None and s[6] is not None and not s[8] and s[9]]
    print(f"OpenSky: {len(live)} airborne aircraft")

    cache = load_cache()
    new, started = 0, time.time()
    flights = []
    # What each aircraft needs: 0 never looked up (its type is unknown, so it is shown unidentified),
    # 1 known but now flying under a new callsign (its route needs refreshing), 2 nothing. Aircraft
    # adsbdb doesn't know are not asked about again until they drop out of the cache.
    def need(s_):
        info = cache.get(s_[0])
        if info is None:
            return 0
        if info.get("unknown") or info.get("callsign") == (s_[1] or "").strip():
            return 2
        return 1
    live.sort(key=need)
    # Every airborne aircraft goes on the map. Only so many can be looked up (type and route) in
    # one run, so the order of lookups is spread across the world: it is cut into 10-degree
    # squares, and each square's aircraft come first up to a share in proportion to the square
    # root of its traffic. Otherwise Europe and North America, listed first by OpenSky, would use
    # up every lookup. Aircraft not yet looked up are still shown, as unidentified.
    def cell(s):
        return (int((s[6] + 90) // 10), int((s[5] + 180) // 10))
    # Within each square, aircraft keep their order (already-known ones first). Across squares
    # they are interleaved: the r-th aircraft of a square with n aircraft is placed at r / sqrt(n),
    # so a busy square comes up more often than a quiet one, but every square gets its turn early.
    seen_in = {}
    counts = {}
    for s_ in live:
        counts[cell(s_)] = counts.get(cell(s_), 0) + 1
    def priority(s_):
        c = cell(s_)
        r = seen_in[c] = seen_in.get(c, -1) + 1
        return r / math.sqrt(counts[c])
    keyed = [(priority(s_), n, s_) for n, s_ in enumerate(live)]
    live = [s_ for _, _, s_ in sorted(keyed, key=lambda x: (x[0], x[1]))]

    # Look up what needs looking up, a few at a time, in the order above, until the time budget
    # runs out. Each worker waits a moment between its own requests.
    todo = [s_ for s_ in live if need(s_) < 2][:MAX_NEW_LOOKUPS]
    def fetch(s_):
        if time.time() - started > LOOKUP_BUDGET_S:
            return s_, None
        callsign = (s_[1] or "").strip()
        try:
            fresh = lookup(s_[0], callsign)
            fresh.update(callsign=callsign, t=time.time())
        except requests.RequestException as e:
            print(f"adsbdb lookup failed for {s_[0]}: {e}", file=sys.stderr)
            fresh = None
        time.sleep(LOOKUP_GAP_S)
        return s_, fresh
    with ThreadPoolExecutor(max_workers=LOOKUP_WORKERS) as pool:
        for s_, fresh in pool.map(fetch, todo):
            if fresh is not None:
                cache[s_[0]] = fresh
                new += 1

    # OpenSky's aircraft database (scripts/fetch_aircraft_db.py, refreshed weekly): identifies the
    # type of aircraft adsbdb hasn't (yet), so they can go on the map with an emissions estimate
    try:
        with open(ACDB) as fh:
            acdb = json.load(fh)
    except (OSError, ValueError):
        acdb = {}
    from_db = 0

    def build(s):
        """The map entry for one aircraft, or None if it can't be shown."""
        nonlocal from_db
        icao24, callsign = s[0], (s[1] or "").strip()
        info = cache.get(icao24)
        if info is not None and info.get("callsign") != callsign and not info.get("unknown"):
            # The aircraft is known but is now on another flight: keep what it is, drop the old route
            info = {**info, "from": None, "to": None}
        if (info is None or not TYPE_MAP.get(info.get("type") or "")) and icao24 in acdb:
            t, reg, maker, model = acdb[icao24]
            info = {**(info or {}), "type": t, "reg": reg or None, "maker": maker or None, "model": model or None}
            info.setdefault("from", None); info.setdefault("to", None)
            from_db += 1
        base = {"id": icao24, "callsign": callsign or icao24.upper(), "lat": round(s[6], 4), "lon": round(s[5], 4),
                "heading": round(s[10] or 0, 1), "kmh": round(s[9] * 3.6)}
        if info is None:
            return {**base, "cat": "other"}     # not looked up yet: shown, with no emissions estimate
        model = TYPE_MAP.get(info.get("type") or "")
        if not model or model in NOT_JETS or callsign[:3] in STATE_FLIGHTS:
            # Light aircraft, helicopters, military and other types the site has no emissions model for
            f = {**base, "cat": "other"}
            for k in ("maker", "model", "regCountry"):
                if info.get(k):
                    f[k] = info[k]
            return f
        cat = "private" if model in PRIVATE_TYPES else "airline"
        if cat == "airline" and callsign[:3] in CARGO_AIRLINES:
            cat, model = "cargo", CARGO_TYPES.get(model, "B763F")
        f = {"id": icao24, "callsign": callsign or icao24.upper(), "cat": cat, "type": model, "icao": info["type"],
             "lat": round(s[6], 4), "lon": round(s[5], 4), "heading": round(s[10] or 0, 1),
             "kmh": round(s[9] * 3.6)}
        # What is shown about the aircraft itself (registration, exact model, country of registration)
        for k in ("reg", "maker", "model", "regCountry"):
            if info.get(k):
                f[k] = info[k]
        a, b = airports.get(info.get("from")), airports.get(info.get("to"))
        if a and b and info["from"] != info["to"]:
            # Keep the route only if the plane is plausibly on it (not far off the great circle)
            pos = (s[6], s[5])
            total, done, left = gc_km(a, b), gc_km(a, pos), gc_km(pos, b)
            if done + left < total * 1.25 + 150:
                f.update({"from": info["from"], "to": info["to"]})
        return f

    for s_ in live:
        f = build(s_)
        if f:
            flights.append(f)

    # Flights with a known route whose signal has been lost: kept at an estimated position
    os.makedirs(os.path.dirname(TRACKS), exist_ok=True)
    all_ids = {s_[0] for s_ in (data.get("states") or [])}
    estimated = estimate_lost(flights, all_ids, data["time"], airports)
    flights += estimated

    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    with open(CACHE, "w") as fh:
        json.dump(cache, fh, separators=(",", ":"))
    if sum(1 for f in flights if f["cat"] != "other") < 50:
        sys.exit(f"Only {len(flights)} usable flights; keeping the previous data")
    with open(OUT, "w") as fh:
        json.dump({"sample": False, "source": "OpenSky Network, with types and routes from adsbdb.com",
                   "generated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(data["time"])),
                   "flights": flights}, fh, separators=(",", ":"))
    routed = sum(1 for f in flights if "from" in f)
    other = sum(1 for f in flights if f["cat"] == "other")
    print(f"Saved {len(flights)} aircraft ({routed} with routes, {other} unidentified or unmodelled, {len(estimated)} estimated, {from_db} typed from the OpenSky database); {new} new lookups, cache {len(cache)}")


if __name__ == "__main__":
    main()
