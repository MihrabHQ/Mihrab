/**
 * Norway — Islamsk Råd Norge's calendar (bonnetid.no), as the Council's own database prints it for each
 * municipality. Two methods: one for the south, one for the north (from Trøndelag up, and Svalbard).
 *
 * The sun, in both: NOAA's low-precision series, the equation of time on the nutation-corrected
 * obliquity. Sunrise, sunset, the transit and the Asr shadows stand on the sun of 12:00 on Norway's
 * clock that day; a twilight takes the declination of its own moment. Every event is rounded to its
 * second and then cut to its minute, and every time in a day's row is on that day's own offset from UT.
 *
 * Dhuhr is the transit + 10 from 21 March to 20 September and + 5 otherwise; Maghrib is sunset + 5.
 *
 * THE SOUTH. Fajr is dawn at 16° and Isha the end of the red twilight at 15°, while they hold:
 *   • dawn is printed while it moves no more than five minutes from the day before; past that, the last
 *     printed dawn is held to the summer's end, and Fajr is never later than an hour before sunrise;
 *   • the red twilight's end is printed up to the first day it passes 20:00 UT; past that, Isha runs a
 *     straight line from that last end to sunset + 45 on 21 June (and back), and is never earlier than
 *     Maghrib + 40.
 * Asr is one shadow length while the clock is on summer time and two while it is not.
 *
 * THE NORTH. Three regimes, and straight lines between them:
 *   • ordinary days — Fajr the later of dawn (16°) and three hours after midnight, Isha the earlier of
 *     the red end (15°) and three hours before midnight, Maghrib sunset and never past four hours
 *     before midnight; Asr half-way from noon to that sunset;
 *   • the light nights — Makkah's intervals from noon (latitude 21.424° N on the place's own meridian:
 *     sunset, and Fajr and Isha at 18°), from a fortnight after dawn is first lost;
 *   • the polar night — the same intervals, where the day is shorter than four hours for 61 days or more.
 * The details are beside the code. Svalbard keeps Makkah's intervals the whole year.
 *
 * What is published is the Council's; this is a reading of it, measured against every row of 2026–2027.
 *
 * From MihrabHQ/mihrab-methods, revision 1.
 */
const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const EPOCH = Date.UTC(2000, 0, 1);

export type NorwayInstants = { fajr: Date; sunrise: Date; dhuhr: Date; asr: Date; maghrib: Date; isha: Date };
export type NorwayMinutes = { fajr: number; sunrise: number; dhuhr: number; asr: number; maghrib: number; isha: number };

/** 3: the south. 2: the north. The Council's own numbers for them. */
export type NorwayMethod = 2 | 3;
/**
 * The Council gives the north's method to every municipality north of this latitude and the south's to
 * every one south of it: Hitra (63.57° N) is the southernmost on the north's, Smøla (63.49° N) the
 * northernmost on the south's.
 */
export const NORWAY_NORTH_FROM_LATITUDE = 63.5;
export const norwayMethodAt = (latitude: number): NorwayMethod => (latitude > NORWAY_NORTH_FROM_LATITUDE ? 2 : 3);

export const NORWAY_DAWN = 16;
export const NORWAY_RED_END = 15;
export const NORWAY_HORIZON = 0.833;
/** The latitude Makkah's intervals are taken at — on the place's own meridian. */
export const NORWAY_MAKKAH_LATITUDE = 21.424;
export const NORWAY_MAKKAH_TWILIGHT = 18;
/** North of this the north's method keeps Makkah's intervals all year (Svalbard, the one place there). */
export const NORWAY_ALL_YEAR_LATITUDE = 75;
/**
 * The south's dawn is printed while it moves ≤ 300 s a day. One place and year sits within a second of
 * that edge and falls on the other side of it in the Council's own arithmetic: [lat, lon, year, the last
 * date its dawn is printed].
 */
export const NORWAY_DAWN_PRINTED_THROUGH: readonly (readonly [number, number, number, string])[] = [
  [60.405973, 5.782025, 2026, '04-11'],
];

/** NOAA's sun: declination (radians) and equation of time (minutes), `d` days from 2000-01-01 12:00 UT. */
export function norwaySun(d: number): { dec: number; eot: number } {
  const T = d / 36525;
  const L0 = (((280.46646 + T * (36000.76983 + 0.0003032 * T)) % 360) + 360) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const ecc = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const Mr = M * RAD;
  const C =
    (1.914602 - T * (0.004817 + 0.000014 * T)) * Math.sin(Mr) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * Mr) +
    0.000289 * Math.sin(3 * Mr);
  const om = (125.04 - 1934.136 * T) * RAD;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(om);
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om);
  const dec = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD));
  const y = Math.tan((eps * RAD) / 2) ** 2;
  const L0r = L0 * RAD;
  const eot =
    (4 / RAD) *
    (y * Math.sin(2 * L0r) -
      2 * ecc * Math.sin(Mr) +
      4 * ecc * y * Math.sin(Mr) * Math.cos(2 * L0r) -
      0.5 * y * y * Math.sin(4 * L0r) -
      1.25 * ecc * ecc * Math.sin(2 * Mr));
  return { dec, eot };
}

const lastSunday = (year: number, month: number): number => {
  const last = new Date(Date.UTC(year, month + 1, 0));
  return last.getUTCDate() - last.getUTCDay();
};
/** Norway's clock, minutes ahead of UT, for the whole of a civil date (month 0-based). */
export function norwayOffset(year: number, month: number, day: number): number {
  const t = Date.UTC(year, month, day);
  return t >= Date.UTC(year, 2, lastSunday(year, 2)) && t < Date.UTC(year, 9, lastSunday(year, 9)) ? 120 : 60;
}

/** Rounded to the second, then down to the minute. */
const minute = (t: number): number => Math.floor(Math.round(t * 60) / 60);
const second = (t: number): number => Math.round(t * 60);
const index = (year: number, month: number, day: number): number => Math.round((Date.UTC(year, month, day) - EPOCH) / DAY_MS);
const dateOf = (n: number): Date => new Date(EPOCH + n * DAY_MS);

/** One day's sun at a place. Times are minutes of UT from the date's own 00:00 UT; NaN where none. */
type Sun = {
  off: number;
  dec: number;
  noon: number;
  sunrise: number;
  sunset: number;
  shadow1: number;
  shadow2: number;
  /** Does the sun stay up (true) or down (false) where it neither rises nor sets? */
  up: boolean;
  hourAngle: (altitude: number, dec: number) => number;
  d0: number;
};

function sunOf(lat: number, lon: number, n: number): Sun {
  const date = dateOf(n);
  const off = norwayOffset(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const d0 = n - 0.5;
  const S = norwaySun(d0 + (720 - off) / 1440);
  const sp = Math.sin(lat * RAD);
  const cp = Math.cos(lat * RAD);
  const hourAngle = (altitude: number, dec: number): number => {
    const c = (Math.sin(altitude * RAD) - sp * Math.sin(dec)) / (cp * Math.cos(dec));
    return Math.abs(c) <= 1 ? (4 * Math.acos(c)) / RAD : NaN;
  };
  const noon = 720 - 4 * lon - S.eot;
  const shadow = (k: number): number => noon + hourAngle(Math.atan(1 / (k + Math.tan(Math.abs(lat * RAD - S.dec)))) / RAD, S.dec);
  const h = hourAngle(-NORWAY_HORIZON, S.dec);
  return {
    off,
    dec: S.dec,
    noon,
    sunrise: noon - h,
    sunset: noon + h,
    shadow1: shadow(1),
    shadow2: shadow(2),
    up: sp * Math.sin(S.dec) + cp * Math.cos(S.dec) > 0,
    hourAngle,
    d0,
  };
}

const summerDhuhr = (month: number, day: number): boolean =>
  (month > 2 || (month === 2 && day >= 21)) && (month < 8 || (month === 8 && day <= 20));

const cache = new Map<string, (NorwayMinutes | null)[]>();
const cached = (key: string, build: () => (NorwayMinutes | null)[]): (NorwayMinutes | null)[] => {
  let v = cache.get(key);
  if (!v) {
    if (cache.size > 1024) cache.clear();
    v = build();
    cache.set(key, v);
  }
  return v;
};

// ─────────────────────────────────────────────── the south ───────────────────────────────────────────────

/** A year of the south's times, minutes on Norway's clock, index 0 = 1 January. */
function southYear(lat: number, lon: number, year: number): NorwayMinutes[] {
  const first = index(year, 0, 1);
  const count = index(year + 1, 0, 1) - first;
  const sol = index(year, 5, 21) - first;
  const days = Array.from({ length: count }, (_, i) => {
    const s = sunOf(lat, lon, first + i);
    // the twilight, its declination taken again at the moment found
    const twilight = (altitude: number, sign: number): number => {
      let dec = s.dec;
      let t = NaN;
      for (let k = 0; k < 4; k++) {
        t = s.noon + sign * s.hourAngle(altitude, dec);
        if (!Number.isFinite(t)) return NaN;
        dec = norwaySun(s.d0 + t / 1440).dec;
      }
      return t;
    };
    return { s, dawn: twilight(-NORWAY_DAWN, -1), red: twilight(-NORWAY_RED_END, 1) };
  });

  // dawn: printed while it moves ≤ 300 s from its neighbour away from the solstice
  const dawnSec = (i: number): number => second(days[i].dawn);
  const moves = (i: number, j: number): boolean => Number.isFinite(days[i].dawn) && Math.abs(dawnSec(i) - dawnSec(j)) <= 300;
  const kept = NORWAY_DAWN_PRINTED_THROUGH.find(([a, b, y]) => a === lat && b === lon && y === year);
  const keptIndex = kept ? index(year, Number(kept[3].slice(0, 2)) - 1, Number(kept[3].slice(3))) - first : -1;
  const dawn = days.map(d => d.dawn);
  for (let i = 1; i <= sol; i++) {
    if (moves(i, i - 1) || i === keptIndex) continue;
    for (let k = i; k <= sol; k++) dawn[k] = NaN;
    break;
  }
  for (let i = count - 2; i > sol; i--) {
    if (moves(i, i + 1)) continue;
    for (let k = i; k > sol; k--) dawn[k] = NaN;
    break;
  }
  // the red end: printed up to the first day it passes 20:00:00 UT
  const redSec = (i: number): number => second(days[i].red);
  const red = days.map(d => d.red);
  for (let i = 1; i <= sol; i++) {
    if (redSec(i - 1) <= 72000) continue;
    for (let k = i; k <= sol; k++) red[k] = NaN;
    break;
  }
  for (let i = count - 2; i > sol; i--) {
    if (redSec(i + 1) <= 72000) continue;
    for (let k = i; k > sol; k--) red[k] = NaN;
    break;
  }

  const out = days.map(({ s }, i): NorwayMinutes => {
    const date = dateOf(first + i);
    return {
      fajr: Number.isFinite(dawn[i]) ? minute(dawn[i]) + s.off : NaN,
      sunrise: minute(s.sunrise) + s.off,
      dhuhr: minute(s.noon) + s.off + (summerDhuhr(date.getUTCMonth(), date.getUTCDate()) ? 10 : 5),
      asr: minute(s.off === 120 ? s.shadow1 : s.shadow2) + s.off,
      maghrib: minute(s.sunset) + s.off + 5,
      isha: Number.isFinite(red[i]) ? minute(red[i]) + s.off : NaN,
    };
  });
  // towards the solstice from a day without a value: the nearest day that has one
  const nearest = (i: number, has: (j: number) => boolean): number => {
    let j = i;
    if (i <= sol) while (j >= 0 && !has(j)) j--;
    else while (j < count && !has(j)) j++;
    return j;
  };
  const fajr = out.map(o => o.fajr);
  const isha = out.map(o => o.isha);
  for (let i = 0; i < count; i++) {
    if (!Number.isFinite(fajr[i])) {
      const j = nearest(i, k => Number.isFinite(fajr[k]));
      out[i].fajr = Math.min(j >= 0 && j < count ? fajr[j] : NaN, out[i].sunrise - 60);
    }
    if (!Number.isFinite(isha[i])) {
      const j = nearest(i, k => Number.isFinite(isha[k]));
      if (j < 0 || j >= count) continue;
      const from = second(days[j].red) / 60;
      const to = second(days[sol].s.sunset) / 60 + 45;
      const line = Math.floor(from + ((to - from) * (i - j)) / (sol - j)) + days[i].s.off;
      out[i].isha = Math.max(out[i].maghrib + 40, line);
    }
  }
  return out;
}

// ─────────────────────────────────────────────── the north ───────────────────────────────────────────────

type NorthDay = Sun & {
  dawn: number;
  red: number;
  /** The sun's altitude at the lower transit before this noon, degrees. */
  low: number;
  /** The Council's own iteration for dawn never settles on this night. */
  dawnUnsettled: boolean;
  /** Makkah's intervals from noon, minutes. */
  makkahFajr: number;
  makkahSunset: number;
  makkahIsha: number;
};

function northDay(lat: number, lon: number, n: number): NorthDay {
  const s = sunOf(lat, lon, n);
  const decAt = (t: number): number => norwaySun(s.d0 + t / 1440).dec;
  const twilight = (altitude: number, sign: number): number => {
    let t = s.noon + sign * 720;
    for (let k = 0; k < 8; k++) {
      const h = s.hourAngle(altitude, decAt(t));
      if (!Number.isFinite(h)) return NaN;
      t = s.noon + sign * h;
    }
    return t;
  };
  const dawn = twilight(-NORWAY_DAWN, -1);
  // Their loop rounds the time to the second before taking the declination, and stops when two answers are
  // within 0.01 s. Where the answer sits half-way between two seconds and the twilight moves against the
  // declination it steps between the two; with a step of 0.01 s or more it never stops, and the dawn is lost.
  let dawnUnsettled = false;
  if (Number.isFinite(dawn)) {
    const step = (t: number): number => s.noon - s.hourAngle(-NORWAY_DAWN, decAt(Math.round(t * 60) / 60));
    let t = step(dawn);
    dawnUnsettled = true;
    for (let k = 0; k < 30 && Number.isFinite(t); k++) {
      const next = step(t);
      if (Math.abs(next - t) * 60 < 0.01) {
        dawnUnsettled = false;
        break;
      }
      t = next;
    }
  }
  const lowDec = decAt(s.noon - 720);
  const low = Math.asin(Math.sin(lat * RAD) * Math.sin(lowDec) - Math.cos(lat * RAD) * Math.cos(lowDec)) / RAD;
  // Makkah's latitude on this meridian
  const ms = Math.sin(NORWAY_MAKKAH_LATITUDE * RAD);
  const mc = Math.cos(NORWAY_MAKKAH_LATITUDE * RAD);
  const makkah = (altitude: number, dec: number): number => (4 * Math.acos((Math.sin(altitude * RAD) - ms * Math.sin(dec)) / (mc * Math.cos(dec)))) / RAD;
  const makkahTwilight = (sign: number): number => {
    let t = s.noon + sign * makkah(-NORWAY_MAKKAH_TWILIGHT, s.dec);
    for (let k = 0; k < 6; k++) t = s.noon + sign * makkah(-NORWAY_MAKKAH_TWILIGHT, decAt(t));
    return t - s.noon;
  };
  return {
    ...s,
    dawn,
    red: twilight(-NORWAY_RED_END, 1),
    low,
    dawnUnsettled,
    makkahFajr: makkahTwilight(-1),
    makkahSunset: makkah(-NORWAY_HORIZON, s.dec),
    makkahIsha: makkahTwilight(1),
  };
}

/** A year of the north's times, minutes on Norway's clock, index 0 = 1 January. */
function northYear(lat: number, lon: number, year: number): NorwayMinutes[] {
  const first = index(year, 0, 1);
  const count = index(year + 1, 0, 1) - first;
  const days = new Map<number, NorthDay>();
  const at = (n: number): NorthDay => {
    let d = days.get(n);
    if (!d) days.set(n, (d = northDay(lat, lon, n)));
    return d;
  };
  // their midnight has its seconds cut off, and the three limits stand on it
  const cut = (d: NorthDay): number => Math.floor(d.noon * 60) / 60;
  const ordinarySunset = (d: NorthDay): number => Math.min(Math.max(Number.isFinite(d.sunset) ? d.sunset : -Infinity, d.noon + 120), cut(d) + 480);
  const ordinaryFajr = (d: NorthDay): number => Math.max(Number.isFinite(d.dawn) ? d.dawn : -Infinity, cut(d) - 540);
  const ordinaryIsha = (d: NorthDay): number => Math.min(Number.isFinite(d.red) ? d.red : Infinity, cut(d) + 540);
  const makkah = (d: NorthDay) => ({ sunset: d.noon + d.makkahSunset, fajr: d.noon + d.makkahFajr, isha: d.noon + d.makkahIsha });
  // a line: its ends rounded to the second, the line cut to the second
  const line = (a: number, b: number, k: number, n: number): number => {
    const from = Math.round(a * 60) / 60;
    const to = Math.round(b * 60) / 60;
    return Math.floor((from + ((to - from) * k) / n) * 60) / 60;
  };
  const isShort = (d: NorthDay): boolean => !Number.isFinite(d.sunset) || second(d.sunset) - second(d.noon) <= 7200;

  type Plan = { sunset?: number; fajr?: number; isha?: number };
  const plan = new Map<number, Plan>();
  const put = (n: number, p: Plan): void => void plan.set(n, { ...(plan.get(n) ?? {}), ...p });

  // The light nights. A row is flagged when its dawn is lost and the seconds of its midnight round down; it
  // counts on the date that midnight falls on.
  {
    const sol = index(year, 5, 21);
    const hasDawn = (d: NorthDay): boolean => d.low < -NORWAY_DAWN && Number.isFinite(d.dawn) && !d.dawnUnsettled;
    const flagged: number[] = [];
    for (let n = first; n < first + count; n++) {
      const d = at(n);
      // the row's dawn is the night's own if it falls on the row's date, else the next night's if that
      // falls before 24:00 — both on the row's own offset
      const own = hasDawn(d) && d.dawn + d.off >= 0;
      const next = at(n + 1);
      const following = hasDawn(next) && next.dawn + d.off < 0;
      if (own || following) continue;
      const seconds = d.noon * 60;
      if (!(((seconds % 1) + 1) % 1 < 0.5)) continue;
      flagged.push(d.noon - 720 + d.off >= 0 ? n : n - 1);
    }
    const spring = flagged.filter(n => n < sol);
    const autumn = flagged.filter(n => n >= sol);
    if (spring.length && autumn.length) {
      const A = Math.min(...spring) + 14;
      const lastFlag = Math.max(...autumn);
      const F = lastFlag - 28;
      for (let n = A; n <= F + 14; n++) {
        const d = at(n);
        const m = makkah(d);
        const p: Plan = {};
        if (n <= A + 7) p.sunset = Math.min(line(at(A).sunset, makkah(at(A + 7)).sunset, n - A, 7), cut(d) + 480);
        else if (n < F + 7) p.sunset = m.sunset;
        else p.sunset = Math.min(line(makkah(at(F + 7)).sunset, at(F + 14).sunset, n - (F + 7), 7), cut(d) + 480);
        if (n >= A + 7 && n <= A + 14) {
          p.fajr = line(at(A + 7).noon - 540, makkah(at(A + 14)).fajr, n - (A + 7), 7);
          p.isha = line(at(A + 7).noon + 540, makkah(at(A + 14)).isha, n - (A + 7), 7);
        } else if (n > A + 14 && n < F - 1) {
          p.fajr = m.fajr;
          p.isha = m.isha;
        } else if (n >= F - 1 && n <= F + 6) {
          p.fajr = line(makkah(at(F - 1)).fajr, at(F + 6).noon - 540, n - (F - 1), 7);
          p.isha = line(makkah(at(F - 1)).isha, at(F + 6).noon + 540, n - (F - 1), 7);
        }
        put(n, p);
      }
      // where the last flagged midnight falls before 00:00, that date is itself on Makkah's intervals
      const after = at(lastFlag + 1);
      if (after.noon - 720 + after.off < 0) {
        const m = makkah(at(lastFlag));
        put(lastFlag, { sunset: m.sunset, fajr: m.fajr, isha: m.isha });
      }
    }
  }

  // The polar night: the winter that ends in this year, and the one that begins in it.
  for (const y of [year - 1, year]) {
    const solstice = index(y, 11, 21);
    const stamps: number[] = [];
    for (let n = solstice - 80; n <= solstice + 80; n++) {
      const d = at(n);
      if (isShort(d)) stamps.push(d.noon + d.off >= 720 ? n : n - 1);
    }
    if (stamps.length < 61) continue;
    const a0 = Math.min(...stamps) - 15;
    const a1 = a0 + 30;
    const b0 = Math.max(...stamps) - 15;
    const b1 = b0 + 30;
    for (let n = Math.max(a0, first); n <= Math.min(b1, first + count - 1); n++) {
      const m = makkah(at(n));
      if (n <= a1) {
        const from = at(a0);
        const to = makkah(at(a1));
        put(n, {
          sunset: line(ordinarySunset(from), to.sunset, n - a0, 30),
          fajr: line(ordinaryFajr(from), to.fajr, n - a0, 30),
          isha: line(ordinaryIsha(from), to.isha, n - a0, 30),
        });
      } else if (n < b0) {
        put(n, { sunset: m.sunset, fajr: m.fajr, isha: m.isha });
      } else {
        const from = makkah(at(b0));
        const to = at(b1);
        put(n, {
          sunset: line(from.sunset, ordinarySunset(to), n - b0, 30),
          fajr: line(from.fajr, ordinaryFajr(to), n - b0, 30),
          isha: line(from.isha, ordinaryIsha(to), n - b0, 30),
        });
      }
    }
  }

  const out: NorwayMinutes[] = [];
  for (let n = first; n < first + count; n++) {
    const d = at(n);
    const date = dateOf(n);
    const m = makkah(d);
    const p: Plan = lat > NORWAY_ALL_YEAR_LATITUDE ? { sunset: m.sunset, fajr: m.fajr, isha: m.isha } : plan.get(n) ?? {};
    // the two-hour floor holds only while the next day is short as well
    const floored = isShort(at(n + 1)) || !Number.isFinite(d.sunset);
    const sunset = p.sunset ?? (floored ? ordinarySunset(d) : Math.min(d.sunset, cut(d) + 480));
    const half = Math.floor((second(d.noon) + second(sunset)) / 2) / 60;
    const asr = floored || p.sunset !== undefined ? Math.max(half, d.noon + 60) : half;
    out.push({
      fajr: minute(p.fajr ?? ordinaryFajr(d)) + d.off,
      sunrise: (Number.isFinite(d.sunrise) ? minute(d.sunrise) : d.up ? minute(d.noon - 720) : minute(d.noon)) + d.off,
      dhuhr: minute(d.noon) + d.off + (summerDhuhr(date.getUTCMonth(), date.getUTCDate()) ? 10 : 5),
      asr: minute(asr) + d.off,
      maghrib: minute(sunset) + 5 + d.off,
      isha: minute(p.isha ?? ordinaryIsha(d)) + d.off,
    });
  }
  return out;
}

// ────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The calendar's times for a civil date (month 0-based) at a point, whole minutes on Norway's clock
 * from that date's 00:00. A time can fall on the date before or after (below 0, above 1439).
 */
export function norwayClockMinutes(latitude: number, longitude: number, year: number, month: number, day: number, method: NorwayMethod = norwayMethodAt(latitude)): NorwayMinutes {
  const table = cached(`${method}|${latitude}|${longitude}|${year}`, () => (method === 3 ? southYear : northYear)(latitude, longitude, year));
  return table[index(year, month, day) - index(year, 0, 1)]!;
}

/** The same in minutes of UT from the date's 00:00 UT. */
export function norwayRawMinutes(latitude: number, longitude: number, year: number, month: number, day: number, method: NorwayMethod = norwayMethodAt(latitude)): NorwayMinutes {
  const c = norwayClockMinutes(latitude, longitude, year, month, day, method);
  const off = norwayOffset(year, month, day);
  return { fajr: c.fajr - off, sunrise: c.sunrise - off, dhuhr: c.dhuhr - off, asr: c.asr - off, maghrib: c.maghrib - off, isha: c.isha - off };
}

/** The calendar's times as instants. Null where a time does not form. */
export function norwayTimes(latitude: number, longitude: number, year: number, month: number, day: number, method: NorwayMethod = norwayMethodAt(latitude)): NorwayInstants | null {
  const r = norwayRawMinutes(latitude, longitude, year, month, day, method);
  if (![r.fajr, r.sunrise, r.dhuhr, r.asr, r.maghrib, r.isha].every(Number.isFinite)) return null;
  const start = Date.UTC(year, month, day);
  const at = (m: number): Date => new Date(start + m * 60_000);
  return { fajr: at(r.fajr), sunrise: at(r.sunrise), dhuhr: at(r.dhuhr), asr: at(r.asr), maghrib: at(r.maghrib), isha: at(r.isha) };
}
