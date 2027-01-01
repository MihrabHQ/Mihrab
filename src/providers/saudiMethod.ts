/**
 * Saudi Arabia — the Umm al-Qura calendar's prayer times (King Abdulaziz
 * City for Science and Technology), as its own service computes them for a
 * point.
 *
 * Read off the calendar's times for its 173 cities, 2026 to 2028 (its
 * service answers any latitude and longitude, and the page lists each city
 * with the point it sends):
 *
 *   • the precise apparent sun (`preciseApparentSun`);
 *   • Dhuhr at the transit (the equation of time iterated at it), a second
 *     later;
 *   • Fajr with the sun 18.5° below the horizon and Asr one shadow length
 *     beyond the noon shadow, both from the transit, with the sun's
 *     DECLINATION read at 21 h UT of the date — midnight on the kingdom's
 *     clock at the end of the date — and not at the time itself; a second
 *     later;
 *   • sunrise and Maghrib with the sun's centre 0.8333° below the horizon,
 *     the sun at each time's own moment, iterated; sunrise two seconds
 *     later, Maghrib one;
 *   • every time rounded to the safe side: sunrise down to its minute, the
 *     others up;
 *   • Isha ninety minutes after the Maghrib printed, 120 in Ramadan as the
 *     calendar dates it (SAUDI_RAMADAN; a year it is not listed for has no
 *     Ramadan here);
 *   • on the dates in SAUDI_PREVIOUS_DAY, every time on the day before's sun.
 *
 * From MihrabHQ/mihrab-methods, revision 2.
 */
import { preciseApparentSun } from './preciseSun';

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;

export type SaudiInstants = {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
};

export const SAUDI_FAJR = 18.5;
const HORIZON = 0.8333;
/** The hour UT of the date whose declination Fajr and Asr are computed with. */
export const SAUDI_DECLINATION_HOUR = 21;
/** Minutes added before rounding: a second, two at sunrise. */
const SECOND = 1 / 60;
const MARGIN = { fajr: SECOND, sunrise: 2 * SECOND, dhuhr: SECOND, asr: SECOND, maghrib: SECOND } as const;
const ISHA_AFTER_MAGHRIB = 90;
const ISHA_AFTER_MAGHRIB_RAMADAN = 120;
const ITERATIONS = 4;

/** Ramadan as the Umm al-Qura calendar dates it, first and last day (its own service, 1447–1460 AH). */
export const SAUDI_RAMADAN: readonly (readonly [string, string])[] = [
  ['2026-02-18', '2026-03-19'],
  ['2027-02-08', '2027-03-08'],
  ['2028-01-28', '2028-02-25'],
  ['2029-01-16', '2029-02-13'],
  ['2030-01-05', '2030-02-03'],
  ['2030-12-26', '2031-01-23'],
  ['2031-12-16', '2032-01-13'],
  ['2032-12-04', '2033-01-01'],
  ['2033-11-23', '2033-12-22'],
  ['2034-11-12', '2034-12-11'],
  ['2035-11-01', '2035-11-30'],
  ['2036-10-21', '2036-11-18'],
  ['2037-10-10', '2037-11-07'],
  ['2038-09-30', '2038-10-28'],
];

/**
 * Dates on which the calendar's service computes every time with the sun of
 * the day before — read from its own times for 2026 and 2027, where the day
 * before's computation gives the printed minute in 25,677 of the 25,777 city
 * times that miss on their own date, and for 2028. They come once or twice a lunar month
 * (29 or 30 days apart, two to five days after the new moon, the second to
 * fifth of the Hijri month) but no rule found yet names them, so they are
 * listed, and only for the years read: on a later date like them the method
 * is a minute off, on the side the day's change in the time goes.
 */
export const SAUDI_PREVIOUS_DAY: readonly string[] = [
  '2026-01-23', '2026-02-21', '2026-02-22', '2026-03-23', '2026-04-21', '2026-05-20', '2026-05-21', '2026-06-19',
  '2026-07-18', '2026-07-19', '2026-08-17', '2026-09-15', '2026-09-16', '2026-10-15', '2026-11-13', '2026-11-14',
  '2026-12-12', '2026-12-13', '2027-01-11', '2027-02-09', '2027-02-10', '2027-03-11', '2027-04-09', '2027-04-10',
  '2027-05-09', '2027-06-07', '2027-06-08', '2027-07-06', '2027-07-07', '2027-08-05', '2027-09-03', '2027-09-04',
  '2027-10-03', '2027-11-01', '2027-11-02', '2027-12-01', '2027-12-30', '2027-12-31',
  '2028-01-28', '2028-01-29', '2028-02-27', '2028-03-27', '2028-03-28', '2028-04-26',
  '2028-05-25', '2028-05-26', '2028-06-24', '2028-07-23', '2028-07-24', '2028-08-21',
  '2028-08-22', '2028-09-20', '2028-10-19', '2028-10-20', '2028-11-18', '2028-12-17',
  '2028-12-18',
];

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/**
 * The times before rounding, minutes past 00:00 UT of the civil date (month
 * 0-based); Isha is already whole. NaN where a time does not form.
 */
export function saudiRawMinutes(
  latitude: number,
  longitude: number,
  year: number,
  month: number,
  day: number,
  asrShadow = 1,
): { fajr: number; sunrise: number; dhuhr: number; asr: number; maghrib: number; isha: number } {
  const date = iso(year, month, day);
  // On the dates the service computes with the day before's sun (SAUDI_PREVIOUS_DAY), that day's.
  const sunDay = SAUDI_PREVIOUS_DAY.includes(date) ? day - 1 : day;
  const d0 = (Date.UTC(year, month, sunDay) - Date.UTC(2000, 0, 1)) / DAY_MS - 0.5;
  const at = (t: number) => preciseApparentSun(d0 + t / 1440);
  const sp = Math.sin(latitude * RAD);
  const cp = Math.cos(latitude * RAD);
  const hourAngle = (altitude: number, dec: number): number => {
    const c = (Math.sin(altitude * RAD) - sp * Math.sin(dec)) / (cp * Math.cos(dec));
    return Math.abs(c) <= 1 ? (4 * Math.acos(c)) / RAD : NaN;
  };
  let transit = 720 - 4 * longitude;
  for (let i = 0; i < ITERATIONS; i++) transit = 720 - 4 * longitude - at(transit).eot;
  const dayDec = at(SAUDI_DECLINATION_HOUR * 60).dec;
  const asrAltitude = Math.atan(1 / (asrShadow + Math.tan(Math.abs(latitude * RAD - dayDec)))) / RAD;
  const atEvent = (altitude: number, sign: number): number => {
    let t = transit + sign * 360;
    for (let i = 0; i < ITERATIONS; i++) {
      const s = at(t);
      t = 720 - 4 * longitude - s.eot + sign * hourAngle(altitude, s.dec);
    }
    return t;
  };
  const ramadan = SAUDI_RAMADAN.some(([a, b]) => date >= a && date <= b);
  const maghrib = atEvent(-HORIZON, 1) + MARGIN.maghrib;
  return {
    fajr: transit - hourAngle(-SAUDI_FAJR, dayDec) + MARGIN.fajr,
    sunrise: atEvent(-HORIZON, -1) + MARGIN.sunrise,
    dhuhr: transit + MARGIN.dhuhr,
    asr: transit + hourAngle(asrAltitude, dayDec) + MARGIN.asr,
    maghrib,
    isha: Math.ceil(maghrib) + (ramadan ? ISHA_AFTER_MAGHRIB_RAMADAN : ISHA_AFTER_MAGHRIB),
  };
}

/**
 * The calendar's times for the civil date (month 0-based) at the point, each
 * on the minute it prints. Null where a time does not form.
 */
export function saudiTimes(latitude: number, longitude: number, year: number, month: number, day: number, asrShadow = 1): SaudiInstants | null {
  const r = saudiRawMinutes(latitude, longitude, year, month, day, asrShadow);
  if (![r.fajr, r.sunrise, r.dhuhr, r.asr, r.maghrib, r.isha].every(Number.isFinite)) return null;
  const start = Date.UTC(year, month, day);
  const at = (m: number) => new Date(start + m * 60_000);
  return {
    fajr: at(Math.ceil(r.fajr)),
    sunrise: at(Math.floor(r.sunrise)),
    dhuhr: at(Math.ceil(r.dhuhr)),
    asr: at(Math.ceil(r.asr)),
    maghrib: at(Math.ceil(r.maghrib)),
    isha: at(r.isha),
  };
}
