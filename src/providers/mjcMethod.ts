/**
 * South Africa — the Muslim Judicial Council (MJC)'s salaah times for Cape Town.
 *
 * The MJC's page calculates its times for Cape Town by the Muslim World League's convention, and
 * its arithmetic is the widely copied PrayTimes one:
 *
 *   • the sun of a moment by the low-precision formula (days n from 2000-01-01 12:00 UT: mean
 *     anomaly 357.529° + 0.98560028°·n, mean longitude 280.459° + 0.98564736°·n, ecliptic longitude
 *     q + 1.915° sin g + 0.020° sin 2g, obliquity 23.439° − 3.6·10⁻⁷°·n), at the Julian day of the
 *     date less the longitude's share of a day;
 *   • one pass from fixed first guesses: Fajr's sun at 05:00, sunrise's at 06:00, Dhuhr's at 12:00,
 *     Asr's at 13:00, Maghrib's and Isha's at 18:00, in hours of local mean time;
 *   • Fajr 18° and Isha 17° below the horizon, sunrise and Maghrib 0.833°, Dhuhr at the transit, Asr
 *     where the shadow is one length beyond the noon shadow;
 *   • on UTC+2, each time to the nearest minute.
 *
 * Every time the MJC printed for Cape Town in October and December 2026 is on this minute or one
 * either side; the correction list holds those.
 *
 * From MihrabHQ/mihrab-methods, revision 1.
 */

const R = Math.PI / 180;

export type MjcInstants = { fajr: Date; sunrise: Date; dhuhr: Date; asr: Date; maghrib: Date; isha: Date };

/** South Africa's clock: UTC+2 all year, in minutes. */
export const MJC_CLOCK = 120;
export const MJC_FAJR = 18;
export const MJC_ISHA = 17;
export const MJC_HORIZON = 0.833;

const fix = (a: number, b: number): number => {
  const x = a - b * Math.floor(a / b);
  return x < 0 ? x + b : x;
};

function julian(year: number, month: number, day: number): number {
  if (month <= 2) {
    year -= 1;
    month += 12;
  }
  const A = Math.floor(year / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + B - 1524.5;
}

/** Declination (degrees) and equation of time (hours) at a Julian day. */
function sun(jd: number): { dec: number; eqt: number } {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360);
  const q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * Math.sin(g * R) + 0.02 * Math.sin(2 * g * R), 360);
  const e = 23.439 - 0.00000036 * D;
  const RA = Math.atan2(Math.cos(e * R) * Math.sin(L * R), Math.cos(L * R)) / R / 15;
  return { dec: Math.asin(Math.sin(e * R) * Math.sin(L * R)) / R, eqt: q / 15 - fix(RA, 24) };
}

/** The six times in hours of the clock (UTC+2) for a civil date (month 1-based), before rounding. NaN where a time does not form. */
export function mjcRawHours(lat: number, lon: number, year: number, month: number, day: number, asrShadow = 1): number[] {
  const jdate = julian(year, month, day) - lon / (15 * 24);
  const mid = (t: number): number => fix(12 - sun(jdate + t).eqt, 24);
  const at = (angle: number, t: number, ccw: boolean): number => {
    const dec = sun(jdate + t).dec;
    const noon = mid(t);
    const h = Math.acos((-Math.sin(angle * R) - Math.sin(dec * R) * Math.sin(lat * R)) / (Math.cos(dec * R) * Math.cos(lat * R))) / R / 15;
    return noon + (ccw ? -h : h);
  };
  const asrDec = sun(jdate + 13 / 24).dec;
  const asrAngle = -Math.atan(1 / (asrShadow + Math.tan(Math.abs(lat - asrDec) * R))) / R;
  const raw = [
    at(MJC_FAJR, 5 / 24, true),
    at(MJC_HORIZON, 6 / 24, true),
    mid(12 / 24),
    at(asrAngle, 13 / 24, false),
    at(MJC_HORIZON, 18 / 24, false),
    at(MJC_ISHA, 18 / 24, false),
  ];
  return raw.map(x => x + MJC_CLOCK / 60 - lon / 15);
}

/** Each time on the MJC's minute, as minutes of UT from the date's 00:00 UT. Null where one does not form. */
export function mjcMinutes(lat: number, lon: number, year: number, month: number, day: number, asrShadow = 1): { fajr: number; sunrise: number; dhuhr: number; asr: number; maghrib: number; isha: number } | null {
  const h = mjcRawHours(lat, lon, year, month + 1, day, asrShadow);
  if (!h.every(Number.isFinite)) return null;
  const [fajr, sunrise, dhuhr, asr, maghrib, isha] = h.map(x => Math.floor(x * 60 + 0.5) - MJC_CLOCK);
  return { fajr, sunrise, dhuhr, asr, maghrib, isha };
}

/** The MJC's times for a civil date (month 0-based) at a place's point. */
export function mjcTimes(lat: number, lon: number, year: number, month: number, day: number, asrShadow = 1): MjcInstants | null {
  const r = mjcMinutes(lat, lon, year, month, day, asrShadow);
  if (!r) return null;
  const start = Date.UTC(year, month, day);
  const at = (mn: number): Date => new Date(start + mn * 60_000);
  return { fajr: at(r.fajr), sunrise: at(r.sunrise), dhuhr: at(r.dhuhr), asr: at(r.asr), maghrib: at(r.maghrib), isha: at(r.isha) };
}
