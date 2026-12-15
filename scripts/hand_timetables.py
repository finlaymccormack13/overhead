"""Trains for countries whose timetable is published only as a web page, not as open data.

Read by hand in December 2026 from the pages named below, and used by fetch_trains.py like any other
timetable. Each needs looking at again now and then: nothing here updates itself. Places are good to
about a kilometre. Times are local.

Looked at and left out, because no passenger trains run or none has times that could be relied on:
Albania (suspended for rebuilding), Namibia (suspended since 2021), Uruguay (freight only), Ecuador
(closed 2020), Sudan, North Korea, Angola, DR Congo, Syria, Uganda, Madagascar, Ivory Coast, Burkina
Faso, Ghana, Malawi and Colombia (trains run or have run; no dependable timetable found).
"""
import datetime as dt
from zoneinfo import ZoneInfo

DAILY, WEEKDAYS = range(7), range(5)


def hm(t):
    h, m = t.split(":")
    return int(h) * 60 + int(m)


def every(first, last, gap):
    return range(hm(first), hm(last) + 1, gap)


LAO = {"Boten": (21.155, 101.672), "Nateuy": (21.02, 101.69), "Muang Xai": (20.67, 102.01), "Muang Nga": (20.27, 102.13),
       "Luang Prabang": (19.91, 102.21), "Kasi": (19.22, 102.26), "Vang Vieng": (18.94, 102.43), "Phonhong": (18.49, 102.41), "Vientiane": (18.05, 102.72)}
KHM = {"Phnom Penh": (11.572, 104.916), "Takeo": (10.99, 104.77), "Kep": (10.53, 104.4), "Kampot": (10.615, 104.19), "Sihanoukville": (10.64, 103.52),
       "Pursat": (12.54, 103.91), "Battambang": (13.105, 103.195)}
ARE = {"Abu Dhabi, Mohamed bin Zayed City": (24.34, 54.55), "Dubai, Al Yalayis": (25.01, 55.2), "Al Dhaid": (25.27, 55.87), "Fujairah, Al Hilal City": (25.12, 56.28)}
AUH, DXB, DHD, FUJ = ARE
SEN = [("Dakar", (14.674, -17.432), 0), ("Colobane", (14.693, -17.444), 3), ("Hann", (14.719, -17.433), 7), ("Dalifort", (14.735, -17.417), 10), ("Baux Maraîchers", (14.74, -17.4), 13),
       ("Pikine", (14.747, -17.385), 16), ("Thiaroye", (14.752, -17.366), 19), ("Yeumbeul", (14.755, -17.34), 23), ("Keur Mbaye Fall", (14.744, -17.316), 27), ("PNR", (14.73, -17.295), 31),
       ("Rufisque", (14.718, -17.272), 35), ("Bargny", (14.7, -17.23), 40), ("Diamniadio", (14.72, -17.185), 46), ("Blaise Diagne Airport (AIBD)", (14.675, -17.075), 58)]
CRI = {"San José, Atlántico": (9.9346, -84.0689), "Heredia": (9.995, -84.118), "Alajuela, Hospital": (10.02, -84.213), "Tres Ríos": (9.905, -83.987), "Cartago": (9.866, -83.921),
       "Belén": (9.979, -84.186), "Pavas Centro": (9.949, -84.136), "San José, Pacífico": (9.925, -84.084)}
ZMB = {"Dar es Salaam": (-6.85, 39.24), "Kidatu": (-7.67, 36.98), "Makambako": (-8.85, 34.83), "Mbeya": (-8.93, 33.42), "Tunduma": (-9.3, 32.77), "Nakonde": (-9.34, 32.75),
       "Kasama": (-10.2, 31.2), "Mpika": (-11.83, 31.4), "Kapiri Mposhi": (-13.97, 28.68)}


def run(places, label, days, text):
    """One train a day: 'Boten 08:00, Nateuy 08:14'. A name with no time is only passed through."""
    stops = []
    for part in text.split("; "):
        name, _, t = part.rpartition(" ")
        stops.append((part, places[part], None) if ":" not in t else (name, places[name], hm(t)))
    for i, (n, p, t) in enumerate(stops):              # past midnight
        if t is not None and i and t < max(x[2] for x in stops[:i] if x[2] is not None):
            stops[i] = (n, p, t + 1440 * (1 + max(x[2] for x in stops[:i] if x[2] is not None) // 1440 - (t > max(x[2] for x in stops[:i] if x[2] is not None) % 1440)))
    return label, days, stops


def shuttle(line, label, days, starts):
    return [(label, days, [(n, p, s + m) for n, p, m in line]) for s in starts]


def back(line):
    end = line[-1][2]
    return [(n, p, end - m) for n, p, m in reversed(line)]


def laos():
    r = lambda label, days, text: run(LAO, label, days, text)  # noqa: E731
    return [
        r("D88", DAILY, "Vientiane 08:00; Phonhong; Vang Vieng 08:55; Kasi; Luang Prabang 09:50; Muang Nga; Muang Xai 10:44; Nateuy; Boten 11:15"),
        r("K12", range(4), "Vientiane 08:25; Phonhong; Vang Vieng 09:49; Kasi; Luang Prabang 11:15; Muang Nga; Muang Xai 12:28; Nateuy 13:13; Boten 13:24"),
        r("C92", DAILY, "Vientiane 09:20; Phonhong; Vang Vieng 10:16; Kasi; Luang Prabang 11:38"),
        r("D84", DAILY, "Vientiane 11:25; Phonhong; Vang Vieng 12:20; Kasi; Luang Prabang 13:15; Muang Nga; Muang Xai; Nateuy; Boten 14:31"),
        r("C96", (0, 3, 4, 5, 6), "Vientiane 14:05; Phonhong; Vang Vieng 15:15; Kasi; Luang Prabang 16:52; Muang Nga; Muang Xai 17:53; Nateuy 18:25; Boten 18:35"),
        r("C86", DAILY, "Vientiane 15:15; Phonhong; Vang Vieng 16:30; Kasi; Luang Prabang 17:26"),
        r("C95", (0, 1, 4, 5, 6), "Boten 08:00; Nateuy 08:14; Muang Xai 08:48; Muang Nga; Luang Prabang 09:48; Kasi; Vang Vieng 10:46; Phonhong; Vientiane 11:47"),
        r("C91", DAILY, "Luang Prabang 12:28; Kasi; Vang Vieng 13:38; Phonhong; Vientiane 14:31"),
        r("D87", DAILY, "Boten 13:27; Nateuy; Muang Xai 14:04; Muang Nga; Luang Prabang 14:58; Kasi; Vang Vieng 15:52; Phonhong; Vientiane 16:44"),
        r("K11", range(4), "Boten 14:10; Nateuy 14:26; Muang Xai 15:13; Muang Nga 15:45; Luang Prabang 16:31; Kasi 17:31; Vang Vieng 18:06; Phonhong 18:44; Vientiane 19:25"),
        r("D83", DAILY, "Boten 16:44; Nateuy; Muang Xai 17:18; Muang Nga; Luang Prabang 18:11; Kasi; Vang Vieng 19:06; Phonhong; Vientiane 19:59"),
        r("C85", DAILY, "Luang Prabang 18:35; Kasi; Vang Vieng 19:35; Phonhong; Vientiane 20:28")]


def cambodia():
    return [run(KHM, "", DAILY, t) for t in (
        "Phnom Penh 07:00; Takeo 08:40; Kep 10:20; Kampot 10:40; Sihanoukville 13:00", "Sihanoukville 14:00; Kampot 16:00; Kep 16:20; Takeo 18:00; Phnom Penh 20:00",
        "Phnom Penh 06:40; Pursat 10:40; Battambang 13:00", "Battambang 15:00; Pursat 17:30; Phnom Penh 22:00")]


def emirates():
    r = lambda days, text: run(ARE, "", days, text)  # noqa: E731
    there = [r(WEEKDAYS, f"{AUH} {a}; {DXB} {b}") for a, b in (("06:43", "07:47"), ("07:43", "08:47"), ("16:43", "17:47"), ("17:43", "18:47"))]
    here = [r(WEEKDAYS, f"{DXB} {a}; {AUH} {b}") for a, b in (("06:14", "07:18"), ("07:14", "08:18"), ("17:14", "18:18"), ("18:14", "19:18"))]
    return there + here + [
        r(DAILY, f"{AUH} 08:15; {DHD} 09:41; {FUJ} 10:06"), r(DAILY, f"{AUH} 12:43; {DXB} 13:57; {DHD} 14:40; {FUJ} 15:05"), r(DAILY, f"{AUH} 18:25; {DHD} 19:51; {FUJ} 20:16"),
        r(DAILY, f"{FUJ} 06:05; {DHD} 06:32; {AUH} 07:56"), r(DAILY, f"{FUJ} 11:54; {DHD} 12:21; {DXB} 13:14; {AUH} 14:18"), r(DAILY, f"{FUJ} 17:17; {DHD} 17:44; {AUH} 19:08")]


def senegal():
    """Every 8 minutes to Diamniadio, one in three going on to the airport; every 20 late and on Sundays."""
    out = []
    for days, starts in ((range(6), [*every("05:30", "21:00", 8), *every("21:15", "22:00", 20)]), ((6,), every("06:30", "22:00", 20))):
        for i, s in enumerate(starts):
            line = SEN if i % 3 == 0 else SEN[:-1]
            out += shuttle(line, "TER", days, [s]) + shuttle(back(line), "TER", days, [s])
    return out


def costa_rica():
    a, h, j = "San José, Atlántico", "Heredia", "Alajuela, Hospital"
    out = []
    # Departures from the Atlántico station; the first and last to Heredia and Alajuela give the running times
    for i, t in enumerate("04:50 05:30 05:40 06:05 06:25 06:39 06:55 07:25 07:35 07:55 08:15 09:05 15:30 15:50 16:30 17:05 17:20 17:35 18:01 18:20 18:35 19:05 19:30".split()):
        line = [(a, CRI[a], 0), (h, CRI[h], 22), (j, CRI[j], 48)]
        out += shuttle(line if i % 2 == 0 and hm(t) < hm("17:50") else line[:2], "", WEEKDAYS, [hm(t)])
    for i, t in enumerate("06:23 06:33 06:46 07:02 07:22 07:42 08:13 08:33 08:49 09:02 09:24 09:53 16:40 17:14 17:28 17:57 18:12 18:58 19:12 19:24 19:39 19:53 20:23".split()):
        line = [(j, CRI[j], -38), (h, CRI[h], -22), (a, CRI[a], 0)]
        out += shuttle(line if i % 2 == 0 and hm(t) < hm("19:20") else line[1:], "", WEEKDAYS, [hm(t)])
    c, t3 = "Cartago", "Tres Ríos"
    for t in "06:01 06:35 07:20 08:05 15:01 15:35 16:10 16:45 17:01 17:35 18:05 18:45 19:15 19:40".split():
        out += shuttle([(a, CRI[a], 0), (t3, CRI[t3], 23), (c, CRI[c], 43)], "", WEEKDAYS, [hm(t)])
    b, p, q = "Belén", "Pavas Centro", "San José, Pacífico"
    for t, whole in zip("05:34 06:54 07:14 07:34 15:37 15:47 16:22 16:38 17:47 18:12".split(), (1, 1, 1, 0, 1, 0, 1, 0, 1, 0)):
        line = [(q, CRI[q], -20), (p, CRI[p], 0), (b, CRI[b], 25)]
        out += shuttle(line if whole else line[:2], "", WEEKDAYS, [hm(t)])
    return out


def zambia():
    return [run(ZMB, "Mukuba", (4,), "Dar es Salaam 15:50; Kidatu; Makambako; Mbeya 13:08; Tunduma 17:02; Nakonde 17:46; Kasama; Mpika; Kapiri Mposhi 10:26"),
            run(ZMB, "Mukuba", (1,), "Kapiri Mposhi 15:00; Mpika; Kasama; Nakonde 09:39; Tunduma 10:14; Mbeya 14:13; Makambako; Kidatu; Dar es Salaam 12:10")]


HAND = [  # country, its name, operator, where the times were read, time zone, trains
    ("LAO", "Laos", "Laos–China Railway", "times from fabionodariphoto.com", "Asia/Vientiane", laos),
    ("KHM", "Cambodia", "Royal Railway Cambodia", "times from travelfish.org", "Asia/Phnom_Penh", cambodia),
    ("ARE", "United Arab Emirates", "Etihad Rail", "times from khaleejtimes.com", "Asia/Dubai", emirates),
    ("SEN", "Senegal", "TER Dakar", "frequency from senego.com", "Africa/Dakar", senegal),
    ("CRI", "Costa Rica", "Incofer", "times from trencostarica.com", "America/Costa_Rica", costa_rica),
    ("ZMB", "Zambia", "TAZARA", "times from seat61.com", "Africa/Dar_es_Salaam", zambia),     # Zambian times above moved on an hour to match
]


def found(start, end):
    """{country: (name, operator, source, [(operator, label, zero, points)])}, as fetch_trains.trains_of gives them."""
    out = {}
    for iso, name, op, src, tz, trains in HAND:
        tz, rows = ZoneInfo(tz), []
        first = dt.datetime.fromtimestamp(start * 60, tz).date() - dt.timedelta(days=3)
        for label, days, stops in trains():
            # Places passed without a time get one by distance, between the timed stops either side
            at = [i for i, s in enumerate(stops) if s[2] is not None]
            pts = []
            for i, j in zip(at, at[1:]):
                leg = stops[i:j + 1]
                d = [0.0]
                for a, b in zip(leg, leg[1:]):
                    d.append(d[-1] + ((a[1][0] - b[1][0]) ** 2 + (a[1][1] - b[1][1]) ** 2) ** 0.5)
                pts += [(leg[0][2] + (leg[-1][2] - leg[0][2]) * x / (d[-1] or 1), s[0], s[1]) for s, x in zip(leg, d)][0 if not pts else 1:]
            for n in range((end - start) // 1440 + 6):
                day = first + dt.timedelta(days=n)
                if day.weekday() not in days:
                    continue
                zero = int(dt.datetime(day.year, day.month, day.day, tzinfo=tz).timestamp()) // 60
                if zero + pts[-1][0] > start and zero + pts[0][0] < end:
                    rows.append((op, label, zero, pts))
        out[iso] = (name, op, src, rows)
    return out


if __name__ == "__main__":
    import time
    now = int(time.time() // 60)
    for k, v in found(now, now + 1440).items():
        print(k, v[0], len(v[3]), "trains;", v[3][0][1], [(round(p[0]), p[1]) for p in v[3][0][3]])
