/**
 * Oman — the Ministry of Endowments and Religious Affairs' prayer times.
 *
 * The Ministry publishes a month of times for each of 86 places, and its own app computes the same
 * times on the phone. The arithmetic is the app's, line for line:
 *
 *   • the sun of the day at 0h UT: days from 2000-01-01 12:00 UT by the integer calendar count
 *     (367·y − ⌊(y + ⌊(m + 9)/12⌋)·1.75⌋ + ⌊275·m/9⌋ + d − 730531.5), mean longitude
 *     280.461° + 0.9856474°·n, mean anomaly 357.528° + 0.9856003°·n, ecliptic longitude
 *     L + 1.915° sin g + 0.02° sin 2g, obliquity 23.439° − 4·10⁻⁷°·n, sidereal time at 0h
 *     100.46° + 0.985647352°·n; one declination and one transit for the whole day;
 *   • Dhuhr five minutes after the transit, Maghrib five minutes after sunset, sunrise and sunset
 *     with the sun 5/6° below the horizon, Fajr and Isha with the sun 18° below it (no margin);
 *   • Asr where the shadow is one length beyond the noon shadow, five minutes after it;
 *   • at the place's own point, in whole minutes of arc (`Place.lat`, `Place.lon`), on UTC+4;
 *   • each time to the nearest whole second, then to the minute, up from 30 seconds.
 *
 * Every time the Ministry published for the 86 places is on the minute this gives.
 *
 * From MihrabHQ/mihrab-methods, revision 1.
 */

const R = Math.PI / 180;

export type OmanInstants = {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
};

/** The country's clock: UTC+4, all year, in minutes. */
export const OMAN_CLOCK = 240;
/** Degrees below the horizon. */
export const OMAN_TWILIGHT = 18;
export const OMAN_HORIZON = 5 / 6;
/** The two depressions in radians, as the app writes them (−5/6° and −18°). */
const HORIZON_RAD = -0.01454441043328608;
const TWILIGHT_RAD = -0.3141592653589793;
/** Minutes after the computed moment: Dhuhr, Asr and Maghrib. */
export const OMAN_MARGIN = 5;

/**
 * The six times in hours of the clock (UTC+4) for a civil date (month 1-based), before rounding,
 * exactly as the Ministry's app computes them. NaN where a time does not form.
 */
export function omanRawHours(latitude: number, longitude: number, year: number, month: number, day: number, asrShadow = 1): number[] {
  const it = Math.trunc;
  const fl = Math.floor;
  const n = 367 * year - it((year + it((month + 9) / 12)) * 1.75) + it((month / 9) * 275) + day - 730531.5;
  const meanLon = (0.9856474 * n + 280.461) % 360;
  const anomaly = (n * 0.9856003 + 357.528) % 360;
  const lambda = meanLon + Math.sin(anomaly * R) * 1.915 + Math.sin(anomaly * 2 * R) * 0.02;
  const obliquity = 23.439 - n * 4e-7;
  const a = Math.atan(Math.cos(obliquity * R) * Math.tan(lambda * R)) / R;
  const a360 = a - fl(a / 360) * 360;
  const alpha = a360 + (fl(lambda / 90) - fl(a360 / 90)) * 90;
  const g = n * 0.985647352 + 100.46;
  const sidereal = g - fl(g / 360) * 360;
  const dec = Math.asin(Math.sin(obliquity * R) * Math.sin(lambda * R)) / R;
  const h = alpha - sidereal - fl((alpha - sidereal) / 360) * 360;
  const transit = (h - longitude) / 15 + OMAN_CLOCK / 60;
  const noonAltitude = Math.asin(Math.sin(latitude * R) * Math.sin(dec * R) + Math.cos(latitude * R) * Math.cos(dec * R)) / R;
  const asrZenith = 90 - Math.atan(1 / (1 / Math.tan(noonAltitude * R) + asrShadow)) / R;
  const cosH = (alt: number) => (Math.sin(alt) - Math.sin(dec * R) * Math.sin(latitude * R)) / (Math.cos(dec * R) * Math.cos(latitude * R));
  const asr = Math.acos(cosH((90 - asrZenith) * R)) / R / 15;
  const rise = Math.acos(cosH(HORIZON_RAD)) / R / 15;
  const twilight = Math.acos(cosH(TWILIGHT_RAD)) / R / 15;
  const m = OMAN_MARGIN / 60;
  return [transit - twilight, transit - rise, transit + m, transit + m + asr, transit + rise + m, transit + twilight];
}

/** Each time on the minute the Ministry prints, as minutes of UT from the date's 00:00 UT. Null where one does not form. */
export function omanMinutes(
  latitude: number,
  longitude: number,
  year: number,
  month: number,
  day: number,
  asrShadow = 1,
): { fajr: number; sunrise: number; dhuhr: number; asr: number; maghrib: number; isha: number } | null {
  const h = omanRawHours(latitude, longitude, year, month + 1, day, asrShadow);
  if (!h.every(Number.isFinite)) return null;
  const minute = (x: number): number => {
    const s = Math.round(x * 3600);
    return Math.floor(s / 60) + (s % 60 >= 30 ? 1 : 0) - OMAN_CLOCK;
  };
  const [fajr, sunrise, dhuhr, asr, maghrib, isha] = h.map(minute);
  return { fajr, sunrise, dhuhr, asr, maghrib, isha };
}

/** The Ministry's times for a civil date (month 0-based) at a place's point. */
export function omanTimes(latitude: number, longitude: number, year: number, month: number, day: number, asrShadow = 1): OmanInstants | null {
  const r = omanMinutes(latitude, longitude, year, month, day, asrShadow);
  if (!r) return null;
  const start = Date.UTC(year, month, day);
  const at = (mn: number): Date => new Date(start + mn * 60_000);
  return { fajr: at(r.fajr), sunrise: at(r.sunrise), dhuhr: at(r.dhuhr), asr: at(r.asr), maghrib: at(r.maghrib), isha: at(r.isha) };
}
