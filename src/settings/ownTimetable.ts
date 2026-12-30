/**
 * A MOSQUE'S OWN TIMETABLE, loaded by the reader.
 *
 * Some cities pray by times no method gives: Oshnavieh's Dhuhr is eighteen
 * minutes after the sun is highest and its Maghrib thirteen after sunset
 * (discussion #184). The reader loads the table from a file
 * (`src/ownTimetable/csv.ts`), for the place the app is on, and Automatic
 * takes it there before any other source. A table belongs to its place and is
 * no place of its own: each place may have one, the reader moves between
 * places as ever, and switched off (`off`) it is kept and not used.
 *
 * It is kept with the coordinates in the encrypted store and travels with
 * them (`secureStorage.ts`; the Location part of a backup or a sync): a list
 * of prayer times says where somebody lives nearly as well as the coordinates.
 *
 * The sources are asked in places that hold no settings, so those there are
 * are noted here whenever the settings are read or written
 * (`noteOwnTimetables`); `ownTimetableKey` is what a day computed under one
 * table and not another is told apart by.
 */
import { formatLocalDate } from '../utils/date';

export type OwnTimetable = {
  id: string;
  /** The mosque or the city, as the reader named it. */
  name: string;
  /** The place it was loaded for, as the app named it then. */
  place: string;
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
  /** Kept, and not used: the place has the app's own times. */
  off?: boolean;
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
/** Loaded this near to a table, a file is that table's place's: it goes on from it or takes its place. */
export const SAME_PLACE_KM = 10;
/** Tables kept at once; what was removed is remembered beside them, for a sync. */
export const MOST_TABLES = 8;
const MOST_REMOVED = 12;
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
  if (typeof t.id !== 'string' || !/^[\w-]{1,40}$/.test(t.id)) return undefined;
  if (typeof t.loadedAt !== 'number' || !Number.isFinite(t.loadedAt)) return undefined;
  if (typeof t.from !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t.from) || !Number.isFinite(dayOfKey(t.from))) return undefined;
  if (typeof t.days !== 'string') return undefined;
  if (t.days !== '' && (t.days.length % DAY_CHARS !== 0 || t.days.length > OWN_MAX_DAYS * DAY_CHARS || !DAYS.test(t.days))) return undefined;
  return {
    id: t.id,
    name: typeof t.name === 'string' ? t.name.slice(0, 80) : '',
    place: typeof t.place === 'string' ? t.place.slice(0, 80) : '',
    latitude: t.latitude,
    longitude: t.longitude,
    ...(typeof t.zone === 'string' && /^[A-Za-z][\w+/-]{1,60}$/.test(t.zone) ? { zone: t.zone } : {}),
    from: t.from,
    days: t.days,
    repeats: t.repeats === true && t.days.length >= WHOLE_YEAR * DAY_CHARS,
    ...(t.off === true ? { off: true } : {}),
    loadedAt: t.loadedAt,
  };
}

const newestFirst = (a: OwnTimetable, b: OwnTimetable): number => b.loadedAt - a.loadedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** The stored or received tables that are ones, each once, in an order of their own; undefined for none. */
export function coerceOwnTimetables(v: unknown): OwnTimetable[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const byId = new Map<string, OwnTimetable>();
  for (const t of v.map(coerceOwnTimetable)) {
    if (!t) continue;
    const had = byId.get(t.id);
    // The same instant on both: the text decides, so either way round gives one answer.
    if (!had || t.loadedAt > had.loadedAt || (t.loadedAt === had.loadedAt && JSON.stringify(t) > JSON.stringify(had))) byId.set(t.id, t);
  }
  const all = [...byId.values()].sort(newestFirst);
  const kept = [...all.filter(t => t.days).slice(0, MOST_TABLES), ...all.filter(t => !t.days).slice(0, MOST_REMOVED)];
  return kept.length > 0 ? kept.sort((a, b) => (a.id < b.id ? -1 : 1)) : undefined;
}

/**
 * Two devices' tables: of each, the copy changed last (a removal too), and of
 * two loaded apart for one place, the one loaded last.
 */
export function mergeOwnTimetables(a: unknown, b: unknown): OwnTimetable[] | undefined {
  const all = coerceOwnTimetables([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]);
  if (!all) return undefined;
  const kept: OwnTimetable[] = [];
  const out = [...all].sort(newestFirst).map(t => {
    if (!t.days) return t;
    if (kept.some(k => kmBetween(k, t) <= SAME_PLACE_KM)) return removedTable(t, t.loadedAt);
    kept.push(t);
    return t;
  });
  return coerceOwnTimetables(out);
}

/** Its id and when, and nothing of what it was: another device in the sync hears that it is gone. */
export const removedTable = (t: OwnTimetable, at: number): OwnTimetable => ({ id: t.id, name: '', place: '', latitude: 0, longitude: 0, from: '2000-01-01', days: '', repeats: false, loadedAt: at });

/** The tables with one put in (its place's old one is the same id). */
export const withTable = (all: readonly OwnTimetable[] | undefined, t: OwnTimetable): OwnTimetable[] => [...(all ?? []).filter(o => o.id !== t.id), t];

/** The tables there are, without the removed ones. */
export const liveTables = (all: readonly OwnTimetable[] | undefined): OwnTimetable[] => (all ?? []).filter(t => t.days);

type Point = { latitude: number; longitude: number };
const isOver = (t: OwnTimetable, today: string): boolean => !t.repeats && today > ownLastDay(t);

/**
 * The table of a point: its own place's, else the nearest within reach — one
 * that is not over before one that is.
 */
export function tableAt(all: readonly OwnTimetable[] | undefined, p: Point, now: Date = new Date()): OwnTimetable | null {
  const today = formatLocalDate(now);
  let best: { t: OwnTimetable; rank: number[] } | null = null;
  for (const t of liveTables(all)) {
    const km = kmBetween(t, p);
    if (!(km <= OWN_TIMETABLE_KM)) continue;
    const rank = [km <= SAME_PLACE_KM ? 0 : 1, isOver(t, today) ? 1 : 0, km, -t.loadedAt];
    const by = best ? rank.map((v, i) => v - (best?.rank[i] ?? 0)).find(d => d !== 0) ?? 0 : -1;
    if (by < 0) best = { t, rank };
  }
  return best?.t ?? null;
}

/** The table a file loaded at a point goes on from, or takes the place of. */
export function tableOfPlace(all: readonly OwnTimetable[] | undefined, p: Point): OwnTimetable | null {
  const t = tableAt(all, p);
  return t && kmBetween(t, p) <= SAME_PLACE_KM ? t : null;
}

let noted: readonly OwnTimetable[] = [];
const listeners = new Set<() => void>();

/** Told when the tables have changed (`methodCurrency.ts` passes it on as its own). */
export function onOwnTimetableChange(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

const keyOf = (t: OwnTimetable): string => `${t.id}:${t.loadedAt}:${t.days.length}`;

/** The settings' tables, for whoever asks for a day. Told at every read and write of them. */
export function noteOwnTimetables(all: readonly OwnTimetable[] | undefined | null): void {
  const was = noted.map(keyOf).join();
  noted = liveTables(all ?? []);
  if (noted.map(keyOf).join() !== was) listeners.forEach(l => l());
}

/**
 * The table in force at a point, or null: none there, one switched off, or
 * one whose last day has passed — the sources answer as before it. One still
 * to begin is in force already, because alerts are set days ahead.
 */
export function ownTimetableAt(latitude: number, longitude: number): OwnTimetable | null {
  if (noted.length === 0) return null;
  const t = tableAt(noted, { latitude, longitude });
  return t && !t.off && !isOver(t, formatLocalDate(new Date())) ? t : null;
}
export const ownTimetableCovers = (latitude: number, longitude: number): boolean => ownTimetableAt(latitude, longitude) !== null;
/** What a day computed under one table and not another is told apart by. */
export function ownTimetableKey(latitude: number, longitude: number): string {
  const t = ownTimetableAt(latitude, longitude);
  return t ? keyOf(t) : '';
}

export function kmBetween(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Whether a table has all the days of a month (0–11), some, or none. */
export function ownTimetableMonth(t: OwnTimetable | null, year: number, month: number): 'all' | 'some' | 'none' {
  if (!t) return 'none';
  const last = new Date(year, month + 1, 0).getDate();
  let has = 0;
  for (let d = 1; d <= last; d++) if (ownIndexFor(t, year, month + 1, d) !== null) has += 1;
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
