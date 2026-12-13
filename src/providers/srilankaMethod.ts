/**
 * Sri Lanka — the All Ceylon Jamiyyathul Ulama's (ACJU) prayer times.
 *
 * ACJU keeps one table of 366 rows for each of 13 zones and prints it again every year, row for row by
 * the month and the day. The table is computed, but not to the minute by any one rule found: what
 * reproduces it best is
 *
 *   • the precise apparent sun (`preciseApparentSun`) of 1972 (SRILANKA_SUN_YEAR) on the same month and
 *     day, its declination and equation of time both taken at 12:00 UT, for every time of the day;
 *   • Dhuhr at the transit; Fajr with the sun 20.1° below the horizon, sunrise 1.55°, Maghrib 1.5°,
 *     Isha 18.25°; Asr where the shadow is one length beyond the noon shadow (the Shafi'i Asr), or two
 *     (the Hanafi Asr, which the table prints beside it);
 *   • at the zone's own point (`Place.lat`, `Place.lon`), with the zone's own minutes added to each time
 *     (`Place.prayerMinutes`: Fajr, sunrise, Dhuhr, Shafi'i Asr, Maghrib, Isha, Hanafi Asr), and every
 *     time rounded to the nearest minute on UTC+5:30.
 *
 * On the minute for seven times in eight; the rest are a minute either side, and the correction list
 * has them (a list of one year, SRILANKA_LIST_YEAR, which stands for every year as the table does).
 *
 * From MihrabHQ/mihrab-methods, revision 1.
 */
import { preciseApparentSun } from './preciseSun';

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;

export type SrilankaInstants = {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
};

/** The year whose sun the table stands on, the same month and day. */
export const SRILANKA_SUN_YEAR = 1972;
/** The year the correction list is written for; a leap year, so that it has 29 February. */
export const SRILANKA_LIST_YEAR = 2028;
/** The island's clock: UTC+5:30, all year. */
export const SRILANKA_CLOCK = 330;
/** Degrees below the horizon. */
export const SRILANKA_FAJR = 20.1;
export const SRILANKA_SUNRISE = 1.55;
export const SRILANKA_MAGHRIB = 1.5;
export const SRILANKA_ISHA = 18.25;

/**
 * The six times in minutes of UT from the date's 00:00 UT (month 0-based), before rounding: the
 * year is not used — the table is the same every year. `minutes`: the zone's own minutes for Fajr,
 * sunrise, Dhuhr, Shafi'i Asr, Maghrib, Isha and Hanafi Asr; Asr takes the Hanafi minute when
 * `asrShadow` is 2.
 */
export function srilankaRawMinutes(
  latitude: number,
  longitude: number,
  month: number,
  day: number,
  minutes: readonly number[],
  asrShadow = 1,
): { fajr: number; sunrise: number; dhuhr: number; asr: number; maghrib: number; isha: number } {
  // 12:00 UT of the month and day in SRILANKA_SUN_YEAR (days from 2000-01-01 12:00 UT)
  const days = (Date.UTC(SRILANKA_SUN_YEAR, month, day) - Date.UTC(2000, 0, 1)) / DAY_MS;
  const { dec, eot } = preciseApparentSun(days);
  const sp = Math.sin(latitude * RAD);
  const cp = Math.cos(latitude * RAD);
  const hourAngle = (altitude: number): number => {
    const c = (Math.sin(altitude * RAD) - sp * Math.sin(dec)) / (cp * Math.cos(dec));
    return Math.abs(c) <= 1 ? (4 * Math.acos(c)) / RAD : NaN;
  };
  const transit = 720 - 4 * longitude - eot;
  const asrAltitude = Math.atan(1 / (asrShadow + Math.tan(Math.abs(latitude * RAD - dec)))) / RAD;
  const asrMinute = asrShadow === 2 ? (minutes[6] ?? minutes[3]) : minutes[3];
  return {
    fajr: transit - hourAngle(-SRILANKA_FAJR) + minutes[0],
    sunrise: transit - hourAngle(-SRILANKA_SUNRISE) + minutes[1],
    dhuhr: transit + minutes[2],
    asr: transit + hourAngle(asrAltitude) + asrMinute,
    maghrib: transit + hourAngle(-SRILANKA_MAGHRIB) + minutes[4],
    isha: transit + hourAngle(-SRILANKA_ISHA) + minutes[5],
  };
}

/** Each time on the minute the table prints (the nearest), as minutes of UT. Null where one does not form. */
export function srilankaMinutes(
  latitude: number,
  longitude: number,
  month: number,
  day: number,
  minutes: readonly number[],
  asrShadow = 1,
): { fajr: number; sunrise: number; dhuhr: number; asr: number; maghrib: number; isha: number } | null {
  const r = srilankaRawMinutes(latitude, longitude, month, day, minutes, asrShadow);
  if (![r.fajr, r.sunrise, r.dhuhr, r.asr, r.maghrib, r.isha].every(Number.isFinite)) return null;
  // on UTC+5:30, a whole number of minutes from UT, the nearest minute is the same either way
  const near = (m: number): number => Math.floor(m + 0.5);
  return { fajr: near(r.fajr), sunrise: near(r.sunrise), dhuhr: near(r.dhuhr), asr: near(r.asr), maghrib: near(r.maghrib), isha: near(r.isha) };
}

/** The table's times for a civil date (month 0-based) at a zone's point. */
export function srilankaTimes(
  latitude: number,
  longitude: number,
  year: number,
  month: number,
  day: number,
  minutes: readonly number[],
  asrShadow = 1,
): SrilankaInstants | null {
  const r = srilankaMinutes(latitude, longitude, month, day, minutes, asrShadow);
  if (!r) return null;
  const start = Date.UTC(year, month, day);
  const at = (m: number): Date => new Date(start + m * 60_000);
  return { fajr: at(r.fajr), sunrise: at(r.sunrise), dhuhr: at(r.dhuhr), asr: at(r.asr), maghrib: at(r.maghrib), isha: at(r.isha) };
}
