/**
 * Maldives — the Ministry of Islamic Affairs' prayer times.
 *
 * The Ministry keeps one table of 366 rows for each of 42 island groups and prints it again every
 * year, row for row by the month and the day. The table is computed, but not to the minute by any
 * one rule found: what reproduces it best is
 *
 *   • the precise apparent sun (`preciseApparentSun`) of 1970 (MALDIVES_SUN_YEAR) on the same month
 *     and day, its declination and equation of time both taken at 07:00 UT — noon on the islands'
 *     clock — for every time of the day (29 February takes 1 March's sun);
 *   • Dhuhr at the transit; Fajr with the sun 19.2° below the horizon, sunrise 1.6°, Maghrib 1.8°,
 *     Isha 19.6°; Asr where the shadow is one length beyond the noon shadow;
 *   • at the island group's own point (`Place.lat`, `Place.lon`), with the group's own minutes added
 *     to each time (`Place.prayerMinutes`: Fajr, sunrise, Dhuhr, Asr, Maghrib, Isha), and every time
 *     rounded to the nearest minute on UTC+5.
 *
 * On the minute for nine times in ten; the rest are a minute either side, and the correction list
 * has them (a list of one year, MALDIVES_LIST_YEAR, which stands for every year as the table does).
 *
 * From MihrabHQ/mihrab-methods, revision 1.
 */
import { preciseApparentSun } from './preciseSun';

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;

export type MaldivesInstants = {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
};

/** The year whose sun the table stands on, the same month and day. */
export const MALDIVES_SUN_YEAR = 1970;
/** The year the correction list is written for; a leap year, so that it has 29 February. */
export const MALDIVES_LIST_YEAR = 2028;
/** The islands' clock: UTC+5, all year. */
export const MALDIVES_CLOCK = 300;
/** Degrees below the horizon. */
export const MALDIVES_FAJR = 19.2;
export const MALDIVES_SUNRISE = 1.6;
export const MALDIVES_MAGHRIB = 1.8;
export const MALDIVES_ISHA = 19.6;

/**
 * The six times in minutes of UT from the date's 00:00 UT (month 0-based), before rounding: the
 * year is not used — the table is the same every year — except that 29 February is in it only in a
 * leap year. `minutes`: the group's own minutes for Fajr, sunrise, Dhuhr, Asr, Maghrib and Isha.
 */
export function maldivesRawMinutes(
  latitude: number,
  longitude: number,
  month: number,
  day: number,
  minutes: readonly number[],
  asrShadow = 1,
): { fajr: number; sunrise: number; dhuhr: number; asr: number; maghrib: number; isha: number } {
  // 07:00 UT of the month and day in MALDIVES_SUN_YEAR (days from 2000-01-01 12:00 UT)
  const days = (Date.UTC(MALDIVES_SUN_YEAR, month, day) - Date.UTC(2000, 0, 1)) / DAY_MS;
  const { dec, eot } = preciseApparentSun(days - 5 / 24);
  const sp = Math.sin(latitude * RAD);
  const cp = Math.cos(latitude * RAD);
  const hourAngle = (altitude: number): number => {
    const c = (Math.sin(altitude * RAD) - sp * Math.sin(dec)) / (cp * Math.cos(dec));
    return Math.abs(c) <= 1 ? (4 * Math.acos(c)) / RAD : NaN;
  };
  const transit = 720 - 4 * longitude - eot;
  const asrAltitude = Math.atan(1 / (asrShadow + Math.tan(Math.abs(latitude * RAD - dec)))) / RAD;
  return {
    fajr: transit - hourAngle(-MALDIVES_FAJR) + minutes[0],
    sunrise: transit - hourAngle(-MALDIVES_SUNRISE) + minutes[1],
    dhuhr: transit + minutes[2],
    asr: transit + hourAngle(asrAltitude) + minutes[3],
    maghrib: transit + hourAngle(-MALDIVES_MAGHRIB) + minutes[4],
    isha: transit + hourAngle(-MALDIVES_ISHA) + minutes[5],
  };
}

/** Each time on the minute the table prints (the nearest), as minutes of UT. Null where one does not form. */
export function maldivesMinutes(
  latitude: number,
  longitude: number,
  month: number,
  day: number,
  minutes: readonly number[],
  asrShadow = 1,
): { fajr: number; sunrise: number; dhuhr: number; asr: number; maghrib: number; isha: number } | null {
  const r = maldivesRawMinutes(latitude, longitude, month, day, minutes, asrShadow);
  if (![r.fajr, r.sunrise, r.dhuhr, r.asr, r.maghrib, r.isha].every(Number.isFinite)) return null;
  // on UTC+5, a whole number of minutes from UT, the nearest minute is the same either way
  const near = (m: number): number => Math.floor(m + 0.5);
  return { fajr: near(r.fajr), sunrise: near(r.sunrise), dhuhr: near(r.dhuhr), asr: near(r.asr), maghrib: near(r.maghrib), isha: near(r.isha) };
}

/** The table's times for a civil date (month 0-based) at an island group's point. */
export function maldivesTimes(
  latitude: number,
  longitude: number,
  year: number,
  month: number,
  day: number,
  minutes: readonly number[],
  asrShadow = 1,
): MaldivesInstants | null {
  const r = maldivesMinutes(latitude, longitude, month, day, minutes, asrShadow);
  if (!r) return null;
  const start = Date.UTC(year, month, day);
  const at = (m: number): Date => new Date(start + m * 60_000);
  return { fajr: at(r.fajr), sunrise: at(r.sunrise), dhuhr: at(r.dhuhr), asr: at(r.asr), maghrib: at(r.maghrib), isha: at(r.isha) };
}
