/**
 * Qatar — the Qatar Calendar House's method, as the times it prints for
 * Doha are computed.
 *
 * The House's times are one table, computed once and kept: Fajr, sunrise
 * and Maghrib are the same minute on the same date every year (its own
 * server's years 2025–2028, 1,461 days, differ only in Ramadan), and the
 * sun they are computed with is one year's, not each year's. Read off the
 * House's 2026 year and its monthly calendars from 1448 AH (revision 2):
 *
 *   • Meeus's apparent sun (Morocco's) of the same month and day of
 *     QATAR_SUN_YEAR (2009), 6.7 hours before the date begins by Universal
 *     Time — as near as a year of the table tells the sun it was computed
 *     with (the years around it fit within a few times of each other) — at
 *     each time's own moment, its declination and equation of time
 *     iterated, at 25°17′ N, 51°32′ E (Doha's point);
 *   • Fajr with the sun 18° below the horizon, a minute earlier; sunrise
 *     with the sun's centre 0.8333° below the horizon; Dhuhr a minute after
 *     the transit; Asr one shadow length beyond the noon shadow — the
 *     shadow from noon's declination — a minute later; Maghrib at sunset (the
 *     same 0.8333°) two minutes later, three in Ramadan; each to the nearest
 *     minute;
 *   • Isha ninety minutes after the Maghrib printed.
 *
 * Dhuhr and Asr took their minute with the year 1448 (16 June 2026): the
 * calendar says so in a note, and the House's earlier times have none.
 * Ramadan is the House's own, as its calendar dates it (QATAR_RAMADAN); a
 * year it has not dated has no Ramadan minute here. Two runs of September
 * days carry a Maghrib minute set by hand, the same every year
 * (QATAR_KEPT_MAGHRIB).
 *
 * From MihrabHQ/mihrab-methods, revision 3.
 */
import { meeusApparentSun } from './moroccoMethod';

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;

export type QatarInstants = {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
};

const FAJR = 18;
/** The sun's centre below the horizon at sunrise and sunset, degrees. */
const HORIZON = 0.8333;
/** Minutes on each computed time before rounding. */
const MARGIN = { fajr: -1, sunrise: 0, dhuhr: 1, asr: 1, maghrib: 2 } as const;
/** Isha after the printed Maghrib, minutes. */
const ISHA_AFTER_MAGHRIB = 90;
const ITERATIONS = 4;
/** The year whose sun the kept table is computed with, and how far into its date (days). */
export const QATAR_SUN_YEAR = 2009;
export const QATAR_SUN_AT = -0.28;
/** The first day of 1448 AH, from which Dhuhr and Asr carry their minute. */
export const QATAR_NEW_TIMES_FROM = '2026-06-16';
/** Ramadan as the House's calendar dates it, first and last day: its Maghrib is a minute later. */
export const QATAR_RAMADAN: readonly (readonly [string, string])[] = [
  ['2025-03-01', '2025-03-29'],
  ['2026-02-18', '2026-03-19'],
  ['2027-02-08', '2027-03-08'],
  ['2028-01-28', '2028-02-25'],
];

/**
 * Minutes the kept table carries on its own, by month and day, every year: Maghrib a minute later on
 * 13–16 and 25–27 September (the House's server for 2025–2028 and its printed calendars of 1445 and 1448
 * alike) — set by hand, not computed.
 */
export const QATAR_KEPT_MAGHRIB: readonly (readonly [string, string])[] = [
  ['09-13', '09-16'],
  ['09-25', '09-27'],
];

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/**
 * The times before rounding, minutes past 00:00 UT of the civil date (month
 * 0-based). Isha is already whole: ninety minutes on the rounded Maghrib.
 */
export function qatarRawMinutes(
  latitude: number,
  longitude: number,
  year: number,
  month: number,
  day: number,
  asrShadow = 1,
): { fajr: number; sunrise: number; dhuhr: number; asr: number; maghrib: number; isha: number } {
  // the kept table's sun: the same month and day of QATAR_SUN_YEAR (29 February is its 1 March)
  const d0 = (Date.UTC(QATAR_SUN_YEAR, month, day) - Date.UTC(2000, 0, 1)) / DAY_MS - 0.5 + QATAR_SUN_AT;
  const at = (t: number) => meeusApparentSun(d0 + t / 1440);
  const sp = Math.sin(latitude * RAD);
  const cp = Math.cos(latitude * RAD);
  let noonDec = 0;
  {
    let t = 720 - 4 * longitude;
    for (let i = 0; i < ITERATIONS; i++) {
      const s = at(t);
      t = 720 - 4 * longitude - s.eot;
      noonDec = s.dec;
    }
  }
  /** sign 0: the transit; altitude null: Asr's, from noon's declination. */
  const event = (altitude: number | null, sign: number): number => {
    let t = 720 - 4 * longitude;
    for (let i = 0; i < ITERATIONS; i++) {
      const s = at(t);
      const transit = 720 - 4 * longitude - s.eot;
      if (sign === 0) {
        t = transit;
        continue;
      }
      const a = altitude ?? Math.atan(1 / (asrShadow + Math.tan(Math.abs(latitude * RAD - noonDec)))) / RAD;
      const c = (Math.sin(a * RAD) - sp * Math.sin(s.dec)) / (cp * Math.cos(s.dec));
      if (!(Math.abs(c) <= 1)) return NaN;
      t = transit + (sign * 4 * Math.acos(c)) / RAD;
    }
    return t;
  };
  const date = iso(year, month, day);
  const late = date >= QATAR_NEW_TIMES_FROM ? 1 : 0;
  const ramadan = QATAR_RAMADAN.some(([a, b]) => date >= a && date <= b) ? 1 : 0;
  const kept = QATAR_KEPT_MAGHRIB.some(([a, b]) => date.slice(5) >= a && date.slice(5) <= b) ? 1 : 0;
  const maghrib = event(-HORIZON, 1) + MARGIN.maghrib + ramadan + kept;
  return {
    fajr: event(-FAJR, -1) + MARGIN.fajr,
    sunrise: event(-HORIZON, -1) + MARGIN.sunrise,
    dhuhr: event(0, 0) + MARGIN.dhuhr * late,
    asr: event(null, 1) + MARGIN.asr * late,
    maghrib,
    isha: Math.floor(maghrib + 0.5) + ISHA_AFTER_MAGHRIB,
  };
}

/**
 * The House's times for the civil date (month 0-based) at the point, each
 * on the minute it prints. Null where a time does not form.
 */
export function qatarTimes(latitude: number, longitude: number, year: number, month: number, day: number, asrShadow = 1): QatarInstants | null {
  const r = qatarRawMinutes(latitude, longitude, year, month, day, asrShadow);
  const all = [r.fajr, r.sunrise, r.dhuhr, r.asr, r.maghrib, r.isha];
  if (!all.every(Number.isFinite)) return null;
  const start = Date.UTC(year, month, day);
  const at = (m: number) => new Date(start + Math.floor(m + 0.5) * 60_000);
  return { fajr: at(r.fajr), sunrise: at(r.sunrise), dhuhr: at(r.dhuhr), asr: at(r.asr), maghrib: at(r.maghrib), isha: at(r.isha) };
}
