/**
 * A MOSQUE'S OWN TIMETABLE, loaded by the reader.
 *
 * Some cities pray by times no method gives: Oshnavieh's Dhuhr is eighteen
 * minutes after the sun is highest and its Maghrib thirteen after sunset
 * (discussion #184). The reader loads the table from a file
 * (`src/ownTimetable/csv.ts`), for the place the app is on, and Automatic
 * takes it there before any other source.
 *
 * It is kept with the coordinates in the encrypted store and travels with
 * them (`secureStorage.ts`; the Location part of a backup or a sync): a list
 * of prayer times says where somebody lives nearly as well as the coordinates.
 *
 * The sources are asked in places that hold no settings, so the one in force
 * is noted here whenever the settings are read or written
 * (`noteOwnTimetable`); `ownTimetableKey` is what a day computed under one
 * table and not another is told apart by.
 */
import { formatLocalDate } from '../utils/date';

export type OwnTimetable = {
  /** The mosque or the city, as the reader named it. */
  name: string;
  latitude: number;
  longitude: number;
  /**
   * The zone its times are written in, where the app does not know the
   * country's by itself (`placeZone.ts`): what the phone was on, or what the
   * source there said, when it was loaded.
   */
  zone?: string;
  /** The first day, `YYYY-MM-DD`; the rest follow it without a gap. */
  from: string;
  /** Each day in 24 digits: Fajr, sunrise, Dhuhr, Asr, Maghrib, Isha as `HHMM`. Empty: it was removed. */
  days: string;
  /** The same times every year, for a table of a whole year. */
  repeats: boolean;
  /** When it was loaded or changed, in ms: the newer of two devices' wins. */
  loadedAt: number;
};

export const OWN_KEYS = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
export type OwnKey = (typeof OWN_KEYS)[number];
const DAY_CHARS = 24;
/** Two years and a day: more than any timetable, and what the store can hold without a thought. */
export const OWN_MAX_DAYS = 732;
/** How far from the place it was loaded for the table is the reader's. */
export const OWN_TIMETABLE_KM = 30;
/** Said on Today this many days before the last one. */
const ENDING_DAYS = 14;
/** A table of this many days may be the same every year. */
export const WHOLE_YEAR = 365;

const DAY_MS = 86_400_000;
/** A date as a count of days: no clock, no zone. */
export const dayNumber = (y: number, m: number, d: number): number => Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
export const dayOfKey = (key: string): number => {
  const [y = NaN, m = NaN, d = NaN] = key.split('-').map(Number);
  return dayNumber(y, m, d);
};
export function keyOfDay(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

export const ownDayCount = (t: Pick<OwnTimetable, 'days'>): number => t.days.length / DAY_CHARS;
export const ownLastDay = (t: OwnTimetable): string => keyOfDay(dayOfKey(t.from) + ownDayCount(t) - 1);

/** The six times of the n-th day, `HH:MM`. */
export function ownDayAt(t: Pick<OwnTimetable, 'days'>, n: number): Record<OwnKey, string> | null {
  const row = n >= 0 ? t.days.slice(n * DAY_CHARS, (n + 1) * DAY_CHARS) : '';
  if (row.length !== DAY_CHARS) return null;
  const out = {} as Record<OwnKey, string>;
  OWN_KEYS.forEach((k, i) => {
    out[k] = `${row.slice(i * 4, i * 4 + 2)}:${row.slice(i * 4 + 2, i * 4 + 4)}`;
  });
  return out;
}

/** The day of the table that stands for a date: itself, or the same day of another year where it repeats. */
export function ownIndexFor(t: OwnTimetable, y: number, m: number, d: number): number | null {
  const first = dayOfKey(t.from);
  const count = ownDayCount(t);
  const inside = (n: number) => (n >= 0 && n < count ? n : null);
  const own = inside(dayNumber(y, m, d) - first);
  if (own !== null || !t.repeats || count < WHOLE_YEAR) return own;
  const firstYear = Number(t.from.slice(0, 4));
  for (let year = firstYear + 2; year >= firstYear; year--) {
    // 29 February, in a table of a year without one, is the 28th's.
    const leap = new Date(Date.UTC(year, 1, 29)).getUTCMonth() === 1;
    const n = inside(dayNumber(year, m, m === 2 && d === 29 && !leap ? 28 : d) - first);
    if (n !== null) return n;
  }
  return null;
}

const DAYS = /^(?:(?:[01]\d|2[0-3])[0-5]\d){6,}$/;
/** A stored or received table, or undefined for anything that is not one. */
export function coerceOwnTimetable(v: unknown): OwnTimetable | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const t = v as Partial<OwnTimetable>;
  if (typeof t.latitude !== 'number' || typeof t.longitude !== 'number' || !Number.isFinite(t.latitude) || !Number.isFinite(t.longitude)) return undefined;
  if (typeof t.loadedAt !== 'number' || !Number.isFinite(t.loadedAt)) return undefined;
  if (typeof t.from !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t.from) || !Number.isFinite(dayOfKey(t.from))) return undefined;
  if (typeof t.days !== 'string') return undefined;
  if (t.days !== '' && (t.days.length % DAY_CHARS !== 0 || t.days.length > OWN_MAX_DAYS * DAY_CHARS || !DAYS.test(t.days))) return undefined;
  return {
    name: typeof t.name === 'string' ? t.name.slice(0, 80) : '',
    latitude: t.latitude,
    longitude: t.longitude,
    ...(typeof t.zone === 'string' && /^[A-Za-z][\w+/-]{1,60}$/.test(t.zone) ? { zone: t.zone } : {}),
    from: t.from,
    days: t.days,
    repeats: t.repeats === true && t.days.length >= WHOLE_YEAR * DAY_CHARS,
    loadedAt: t.loadedAt,
  };
}

/** Of two devices' tables, the one loaded (or removed) last. */
export function newerOwnTimetable(a: unknown, b: unknown): OwnTimetable | undefined {
  const x = coerceOwnTimetable(a);
  const y = coerceOwnTimetable(b);
  if (!x || !y) return x ?? y;
  return y.loadedAt > x.loadedAt ? y : x;
}

let inForce: OwnTimetable | null = null;
const listeners = new Set<() => void>();

/** Told when the table in force has changed (`methodCurrency.ts` passes it on as its own). */
export function onOwnTimetableChange(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Put the settings' table in force. Asked at every read and write of them. */
export function noteOwnTimetable(t: OwnTimetable | undefined | null): void {
  const next = t && t.days ? t : null;
  const was = ownTimetableKey();
  inForce = next;
  if (ownTimetableKey() !== was) listeners.forEach(l => l());
}

export const ownTimetable = (): OwnTimetable | null => inForce;
export const ownTimetableKey = (): string => (inForce ? `${inForce.loadedAt}:${inForce.from}:${inForce.days.length}` : '');

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Is there a table in force, and is this its place? One whose last day has
 * passed is over: the sources answer as before it. One still to begin is in
 * force already, because alerts are set days ahead.
 */
export function ownTimetableCovers(latitude: number, longitude: number): boolean {
  if (!inForce || (!inForce.repeats && formatLocalDate(new Date()) > ownLastDay(inForce))) return false;
  return distanceKm(latitude, longitude, inForce.latitude, inForce.longitude) <= OWN_TIMETABLE_KM;
}

/** Whether the table in force has all the days of a month (0–11), some, or none. */
export function ownTimetableMonth(year: number, month: number): 'all' | 'some' | 'none' {
  if (!inForce) return 'none';
  const last = new Date(year, month + 1, 0).getDate();
  let has = 0;
  for (let d = 1; d <= last; d++) if (ownIndexFor(inForce, year, month + 1, d) !== null) has += 1;
  return has === 0 ? 'none' : has === last ? 'all' : 'some';
}

/** A date key as the phone's day. */
export const dateOfKey = (key: string): Date => {
  const [y = NaN, m = NaN, d = NaN] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Where the table in use stands today: still to begin, over, or its last weeks. */
export function standingOf(t: OwnTimetable, now: Date): { state: 'before' | 'over' | 'ending' | 'in'; from: string; to: string } {
  const today = formatLocalDate(now);
  const to = ownLastDay(t);
  const at = { from: t.from, to };
  if (!t.repeats && today > to) return { state: 'over', ...at };
  if (!t.repeats && today < t.from) return { state: 'before', ...at };
  const left = Math.round((dateOfKey(to).getTime() - dateOfKey(today).getTime()) / 86_400_000);
  return { state: !t.repeats && left <= ENDING_DAYS ? 'ending' : 'in', ...at };
}
