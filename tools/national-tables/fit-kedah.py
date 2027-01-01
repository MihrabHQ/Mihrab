"""Kedah's zones: whole minutes over KDH01, one set for each Hijri month (src/providers/malaysiaMethod.ts).

    python3 tools/verify-methods/jakim-year-fetch.py ~/.cache/mihrab/malaysia-2025 2025      # a folder a year
    python3 tools/national-tables/fit-kedah.py ~/.cache/mihrab/malaysia-2025 ~/.cache/mihrab/malaysia-2026 ...

Says whether the difference from KDH01 stays the same inside each month, fits for each zone and prayer a
latitude, a margin and which day of the month is taken (the greatest difference or the least), rounded up,
and writes the six zones into src/providers/data/jakimMethodZones.json. Two full years at least: the months
move through the seasons, and a year shows each season once.
"""
import collections
import datetime
import json
import math
import os
import sys

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/providers/data/jakimMethodZones.json')
K = ('Fajr', 'sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha')
R = math.pi / 180
REF = 6.12  # KDH01, as malaysiaMethod.ts has it, and the hour (UT) each time is near
NEAR, SIGN = (-2.2, -0.8, 0, 8.6, 11.2, 12.4), (-1, -1, 0, 1, 1, 1)
LAG = json.loads(os.environ.get('KEDAH_MONTH_LAG', '2.02'))

T = {z: {} for z in range(5, 12)}
for folder in sys.argv[1:]:
    for z in T:
        for d, row in json.load(open(os.path.join(folder, 'v1/cities', f'{z}.json')))['days'].items():
            T[z][d] = [int(v[:2]) * 60 + int(v[3:5]) for v in row[1:]]


def new_moon(k):
    m, mm, f = (2.5534 + 29.1053567 * k) * R, (201.5643 + 385.81693528 * k) * R, (160.7108 + 390.67050284 * k) * R
    return 2451550.09766 + 29.530588861 * k - 0.4072 * math.sin(mm) + 0.17241 * math.sin(m) + 0.01608 * math.sin(2 * mm) + 0.01039 * math.sin(2 * f) + 0.00739 * math.sin(mm - m) - 0.00514 * math.sin(mm + m)


def month_start(k):
    return math.floor(new_moon(k) + 0.5 + LAG) - 0.5


def jd(d):
    return datetime.date.fromisoformat(d).toordinal() + 1721424.5


def angle(j, c, lat):
    n = j + NEAR[c] / 24 - 2451545
    g = (357.529 + 0.98560028 * n) * R
    dec = math.asin(math.sin((23.439 - 0.00000036 * n) * R) * math.sin((280.459 + 0.98564736 * n + 1.915 * math.sin(g) + 0.02 * math.sin(2 * g)) * R))
    p = lat * R
    alt = math.atan(1 / (1 + math.tan(abs(p - dec)))) if c == 3 else (-18 if c in (0, 5) else -0.833) * R
    return SIGN[c] * 4 * math.acos((math.sin(alt) - math.sin(p) * math.sin(dec)) / (math.cos(p) * math.cos(dec))) / R


def margin(xs, vs):
    """The margin with which rounding up gives most of the whole minutes, and how many."""
    ends = sorted([(v - 1 - x, 1) for x, v in zip(xs, vs)] + [(v - x, -1) for x, v in zip(xs, vs)])
    n = top = at = 0
    for i, (e, s) in enumerate(ends):
        n += s
        if n > top:
            top, at = n, (e + ends[i + 1][0]) / 2
    return top, at


months = collections.OrderedDict()
k = 280
for d in sorted(T[5]):
    while month_start(k + 1) <= jd(d):
        k += 1
    months.setdefault(k, []).append(d)
months = [ds for ds in months.values() if len(ds) > 27]
zones = json.load(open(FILE))
for z in range(6, 12):
    by = []
    for c in range(6):
        seen = [collections.Counter(T[z][d][c] - T[5][d][c] for d in ds) for ds in months]
        mode = [s.most_common(1)[0][0] for s in seen]
        odd = sum(sum(s.values()) - s.most_common(1)[0][1] for s in seen)
        if c == 2 or len(set(mode[-12:])) == 1:
            by.append([collections.Counter(mode[-12:]).most_common(1)[0][0]])
        else:
            found = []
            base = [[angle(jd(d), c, REF) for d in ds] for ds in months]
            for i in range(-50, 41):
                lat = round(REF + i * 0.05, 2)
                diff = [[angle(jd(d), c, lat) - b for d, b in zip(ds, bs)] for ds, bs in zip(months, base)]
                for name, which in (('max', max), ('min', min)):
                    n, m = margin([which(x) for x in diff], mode)
                    found.append((n, name == 'max', name, lat, round(m, 3)))
            top = max(f[:2] for f in found)
            best = [f for f in found if f[:2] == top]
            by.append(list(best[len(best) // 2][2:]))
            print(f'zone {z} {K[c]}: {top[0]} of {len(months)} months, {by[-1]}', end='; ')
        print(f'zone {z} {K[c]}: {odd} days not on their month\'s minute')
    zones[str(z)] = {'of': 5, 'by': by}
json.dump(zones, open(FILE, 'w'), separators=(',', ':'))
open(FILE, 'a').write('\n')
