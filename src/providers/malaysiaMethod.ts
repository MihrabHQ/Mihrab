/**
 * Malaysia — JAKIM's zone times, as its e-Solat tables are computed.
 *
 * A zone's time is not one town's. Read off the tables for every zone,
 * 2024–2026 (`tools/verify-methods/README.md`), each time is the extreme of
 * the zone: the sun at Fajr 18°, Isha 18°, sunrise and Maghrib at the
 * apparent horizon (−0°50′), Dhuhr at the transit, Asr at the shadow's
 * length plus the noon shadow — computed at a few points of the zone, the
 * latest of them taken (the earliest for sunrise, which ends Fajr), a
 * margin added and the minute rounded up. The points and margins are
 * fitted per zone and prayer (`data/jakimMethodZones.json`); Johor's and
 * Pahang's Asr take the noon shadow from the declination at 00:00 UT of
 * the day, as Kemenag's does.
 *
 * The zones redrawn on 1 January 2027 (Selangor's nine, five of Sarawak's)
 * are fitted on 2027 (`tools/national-tables/fit-jakim.ts`), and so are Kuala
 * Lumpur, which moved with them, and Perlis; fitted on every other day they
 * print 93 to 97 % of the days left out, and the rest a minute off. The others
 * are fitted on 2025–2026 and checked on 2024: the zone's printed minute for
 * most times; some states' Dhuhr and Asr follow a rule not yet read (see
 * the README).
 *
 * Kedah computes one zone, KDH01, and gives each of the other six its times
 * plus whole minutes, set once for each Hijri month: the two places'
 * difference that month, its greatest (or least) day rounded up
 * (`tools/national-tables/fit-kedah.py`). Read off 2024 to 2027, where the difference does not change inside a month but at
 * the equinoxes of 2027. So those zones are written as `of` zone 5 with, for
 * each prayer, either the minutes or [which day, latitude, margin].
 */
import { preciseApparentSun } from './preciseSun';

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;

/** Per zone (its id in `jakim-zones.ts`): per prayer [margin min, points [lat, lon][]], and the Asr rule. */
type ZoneFit = { c: [number, number[][]][]; asr0h?: number };
/** A zone given by another's times and whole minutes a Hijri month. */
type ZoneOf = { of: number; by: ([number] | ['max' | 'min', number, number])[] };
const ZONES = require('./data/jakimMethodZones.json') as Record<string, ZoneFit | ZoneOf>;

export type JakimInstants = { fajr: Date; sunrise: Date; dhuhr: Date; asr: Date; maghrib: Date; isha: Date };

const ALT: Record<number, number> = { 0: -18, 1: -0.833, 4: -0.833, 5: -18 };
const SIGN = [-1, -1, 0, 1, 1, 1];

/** The new moon, lunation k from January 2000, as a Julian day (Meeus, its six largest terms). */
function newMoon(k: number): number {
  const m = (2.5534 + 29.1053567 * k) * RAD, mm = (201.5643 + 385.81693528 * k) * RAD, f = (160.7108 + 390.67050284 * k) * RAD;
  return (
    2451550.09766 + 29.530588861 * k - 0.4072 * Math.sin(mm) + 0.17241 * Math.sin(m) + 0.01608 * Math.sin(2 * mm) + 0.01039 * Math.sin(2 * f) + 0.00739 * Math.sin(mm - m) - 0.00514 * Math.sin(mm + m)
  );
}
/** Days from the new moon to the month: puts 48 of the 49 months from 2024 to 2027 on JAKIM's own first day, the other a day off. */
const MONTH_LAG = 2.02;
const monthStart = (k: number): number => Math.floor(newMoon(k) + 0.5 + MONTH_LAG) - 0.5;

/** The latitude KDH01 is taken at, and the hour (UT) each time is near, for the difference between two places. */
const REFERENCE_LAT = 6.12;
const NEAR_H = [-2.2, -0.8, 0, 8.6, 11.2, 12.4];

/** Minutes from noon to the time at a latitude; the sun of a low-precision formula, enough for a difference. */
function hourAngle(c: number, jd: number, lat: number, asrShadow: number): number {
  const n = jd + NEAR_H[c]! / 24 - 2451545;
  const g = (357.529 + 0.98560028 * n) * RAD;
  const lambda = (280.459 + 0.98564736 * n + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const dec = Math.asin(Math.sin((23.439 - 0.00000036 * n) * RAD) * Math.sin(lambda));
  const p = lat * RAD;
  const alt = c === 3 ? Math.atan(1 / (asrShadow + Math.tan(Math.abs(p - dec)))) : ALT[c]! * RAD;
  return (SIGN[c]! * 4 * Math.acos((Math.sin(alt) - Math.sin(p) * Math.sin(dec)) / (Math.cos(p) * Math.cos(dec)))) / RAD;
}

const monthMinutes = new WeakMap<ZoneOf, Map<string, number[]>>();
/** The whole minutes a zone is given over the one it follows, in the Hijri month of a day. */
function minutesOver(z: ZoneOf, year: number, month: number, day: number, asrShadow: number): number[] {
  const jd = Date.UTC(year, month, day) / DAY_MS + 2440587.5;
  let k = Math.floor((jd - 2451550.1) / 29.530588861) - 2;
  while (monthStart(k + 1) <= jd) k++;
  const key = `${k}/${asrShadow}`;
  const kept = monthMinutes.get(z) ?? new Map<string, number[]>();
  monthMinutes.set(z, kept);
  let out = kept.get(key);
  if (!out) {
    const from = monthStart(k), days = monthStart(k + 1) - from;
    out = z.by.map((b, c) => {
      if (b.length === 1) return b[0];
      const [which, lat, margin] = b;
      const diffs = Array.from({ length: days }, (_, i) => hourAngle(c, from + i, lat, asrShadow) - hourAngle(c, from + i, REFERENCE_LAT, asrShadow));
      return Math.ceil((which === 'max' ? Math.max(...diffs) : Math.min(...diffs)) + margin - 1e-9);
    });
    kept.set(key, out);
  }
  return out;
}

/** Exact zone times with the margins, minutes past 00:00 UT of the civil date (month 0-based), before rounding. */
export function jakimRawMinutes(zone: number, year: number, month: number, day: number, asrShadow = 1): number[] | null {
  const fit = ZONES[String(zone)];
  if (!fit) return null;
  if ('of' in fit) {
    const base = jakimRawMinutes(fit.of, year, month, day, asrShadow);
    const over = minutesOver(fit, year, month, day, asrShadow);
    return base && base.map((m, c) => Math.ceil(m - 1e-9) + over[c]!);
  }
  const d0 = (Date.UTC(year, month, day) - Date.UTC(2000, 0, 1)) / DAY_MS - 0.5;
  const at = (t: number) => preciseApparentSun(d0 + t / 1440);
  const dec0h = at(0).dec;
  const time = (c: number, lat: number, lon: number): number => {
    let noon = 720 - 4 * lon - at(720 - 4 * lon).eot;
    noon = 720 - 4 * lon - at(noon).eot;
    if (c === 2) return noon;
    const sp = Math.sin(lat * RAD), cp = Math.cos(lat * RAD);
    let t = noon + SIGN[c] * 360;
    for (let i = 0; i < 3; i++) {
      const { dec, eot } = at(t);
      const shadowDec = c === 3 && fit.asr0h ? dec0h : dec;
      const alt = c === 3 ? Math.atan(1 / (asrShadow + Math.tan(Math.abs(lat * RAD - shadowDec)))) / RAD : ALT[c];
      const x = (Math.sin(alt * RAD) - sp * Math.sin(dec)) / (cp * Math.cos(dec));
      t = 720 - 4 * lon - eot + (SIGN[c] * 4 * Math.acos(Math.max(-1, Math.min(1, x)))) / RAD;
    }
    return t;
  };
  return fit.c.map(([margin, points], c) => {
    const ts = points.map(([lat, lon]) => time(c, lat, lon));
    return (c === 1 ? Math.min(...ts) : Math.max(...ts)) + margin;
  });
}

/** JAKIM's times for a zone and civil date (month 0-based), on the minute; null for a zone with no fit. */
export function jakimTimes(zone: number, year: number, month: number, day: number, asrShadow = 1): JakimInstants | null {
  const r = jakimRawMinutes(zone, year, month, day, asrShadow);
  if (!r || !r.every(Number.isFinite)) return null;
  const start = Date.UTC(year, month, day);
  const at = (m: number) => new Date(start + Math.ceil(m - 1e-9) * 60_000);
  return { fajr: at(r[0]), sunrise: at(r[1]), dhuhr: at(r[2]), asr: at(r[3]), maghrib: at(r[4]), isha: at(r[5]) };
}
