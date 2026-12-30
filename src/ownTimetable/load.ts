/**
 * Making the file, and what a file read back would mean: the steps behind
 * Settings › Prayer times › Your mosque's timetable.
 */
import { fetchPrayerTimesUnified } from '../providers/fetchPrayerTimes';
import { getEffectiveDataProvider, publishedProviderFor } from '../settings/effectiveProvider';
import { OWN_KEYS, dateOfKey, dayOfKey, keyOfDay, dayNumber, ownDayAt, ownIndexFor, ownLastDay, type OwnKey, type OwnTimetable } from '../settings/ownTimetable';
import type { PrayerAppSettings } from '../settings/types';
import { DEVICE_CLOCK } from '../utils/prayerTimes';
import { knowsClockAt } from '../providers/placeZone';
import { deviceZone } from '../utils/zoneClock';
import { MOST_ROWS, joinedTo, readTimetable, writeTemplate, type CsvProblem, type OwnCell } from './csv';
import { checkAgainstSun, min, type OwnJump, type SunMisfit } from './sunCheck';

type Place = { latitude: number; longitude: number };
type Rules = Pick<PrayerAppSettings, 'dataProvider' | 'dataProviderAuto' | 'calculationMethod' | 'school'>;
type Times = Record<OwnKey, string>;

const pause = () => new Promise<void>(resolve => setTimeout(() => resolve(), 0));

/** The place's own day by a source, worked out on the phone. */
async function dayBy(provider: PrayerAppSettings['dataProvider'], p: Place, s: Rules, date: Date): Promise<Times> {
  const { timings } = await fetchPrayerTimesUnified({ provider, ...p, date, calculationMethod: s.calculationMethod, school: s.school, offline: true });
  const out = {} as Times;
  for (const k of OWN_KEYS) out[k] = timings[k] ?? '';
  return out;
}

/** The source the app has here without the reader's timetable: the one chosen, or Automatic's. */
const appSource = (p: Place, s: Rules) =>
  s.dataProviderAuto || s.dataProvider === 'own_timetable' ? publishedProviderFor(p, s.calculationMethod === 'auto') : s.dataProvider;

/**
 * The zone the file's times are written in, where the app does not know the
 * country's: the one its source there names, or the phone's.
 */
async function zoneAt(p: Place, s: Rules, now: Date): Promise<string | undefined> {
  if (knowsClockAt(p.latitude, p.longitude)) return undefined;
  const { clock } = await fetchPrayerTimesUnified({ provider: appSource(p, s), ...p, date: now, calculationMethod: s.calculationMethod, school: s.school, offline: true });
  return clock && clock !== DEVICE_CLOCK ? clock : deviceZone();
}

/** Two times of one day this close are the same convention. */
const LIKE_THE_APPS = 25;
const alike = (a: string, b: string): boolean => {
  const off = Math.abs(min(a) - min(b));
  return Math.min(off, 1440 - off) <= LIKE_THE_APPS;
};

/** The year whose file is offered first: this one, and the next from November on. */
export const yearToFill = (now: Date): number => now.getFullYear() + (now.getMonth() >= 10 ? 1 : 0);

/** The file for a year, filled in with the times the app shows for the place. */
export async function templateFor(p: Place, s: Rules, year: number): Promise<string> {
  const provider = getEffectiveDataProvider(s.dataProviderAuto, s.dataProvider, p, s.calculationMethod);
  const days: { key: string; times: Times }[] = [];
  for (let n = dayNumber(year, 1, 1); n < dayNumber(year + 1, 1, 1); n++) {
    const key = keyOfDay(n);
    days.push({ key, times: await dayBy(provider, p, s, dateOfKey(key)) });
    if (days.length % 30 === 0) await pause();
  }
  return writeTemplate(days);
}

export type PreviewDay = { key: string; own: Times; app: Times };
/** `after`: the table of this place it goes on from; `instead`: the one it takes the place of. */
export type Preview = { table: OwnTimetable; days: PreviewDay[]; jumps: OwnJump[]; after?: OwnTimetable; instead?: OwnTimetable };
export type LoadResult =
  | { ok: true; preview: Preview }
  | { ok: false; problem: CsvProblem }
  | { ok: false; misfits: SunMisfit[] };

/** Today and tomorrow where the table has them, and four days across the rest of it. */
export function daysToShow(t: OwnTimetable, now: Date): string[] {
  const first = dateOfKey(t.from);
  const last = dateOfKey(ownLastDay(t));
  const numberOf = (d: Date) => dayNumber(d.getFullYear(), d.getMonth() + 1, d.getDate());
  const [a, z, today] = [numberOf(first), numberOf(last), numberOf(now)];
  const from = Math.min(Math.max(a, today), z);
  const across = [0, 1].map(n => from + n).concat([1, 2, 3, 4].map(n => Math.round(from + ((z - from) * n) / 4)));
  return [...new Set(across.filter(n => n >= a && n <= z))].sort((x, y) => x - y).map(keyOfDay);
}

/** Read a file for a place: what it would put in use, or why it cannot be. */
export async function readFor(text: string, p: Place, s: Rules, place: string, old: OwnTimetable | null, now: Date = new Date()): Promise<LoadResult> {
  const read = readTimetable(text);
  if (!read.ok) return read;
  const source = appSource(p, s);
  const ownOn = (key: string, t: Pick<OwnTimetable, 'from' | 'days'>) => ownDayAt(t, dayOfKey(key) - dayOfKey(t.from));
  // Out of order is a slip — unless the app's own times for that day are so too (Tromsø's April).
  const disorder: OwnCell[] = [];
  for (const cell of read.disorder) {
    const own = cell.date && cell.key ? ownOn(cell.date, read.value) : null;
    const app = own && cell.date ? await dayBy(source, p, s, dateOfKey(cell.date)) : null;
    const before = OWN_KEYS[OWN_KEYS.indexOf(cell.key ?? 'Fajr') - 1];
    if (!own || !app || !cell.key || !before || !alike(own[cell.key], app[cell.key]) || !alike(own[before], app[before])) disorder.push({ row: cell.row, key: cell.key });
    if (disorder.length === MOST_ROWS) break;
  }
  if (disorder.length > 0) return { ok: false, problem: { code: 'order', rows: disorder } };
  const zone = await zoneAt(p, s, now);
  const joined = joinedTo(old && !old.repeats ? old : null, read.value);
  const goesOn = !!old && joined !== read.value;
  const table: OwnTimetable = {
    // A table that goes on stays where it was loaded.
    ...(old && goesOn ? { latitude: old.latitude, longitude: old.longitude } : p),
    ...(zone ? { zone } : {}),
    ...joined,
    id: old?.id ?? `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    // The mosque's, for the reader to give; without one it is "your mosque's timetable", not the city again.
    name: old?.name ?? '',
    place: old?.place || place,
    repeats: false,
    loadedAt: now.getTime(),
  };
  const { misfits: offTheSun, jumps } = await checkAgainstSun(table);
  const misfits: SunMisfit[] = [];
  for (const m of offTheSun) {
    if (!alike(m.time, (await dayBy(source, p, s, dateOfKey(m.date)))[m.key])) misfits.push(m);
  }
  if (misfits.length > 0) return { ok: false, misfits };
  const days: PreviewDay[] = [];
  for (const key of daysToShow(table, now)) {
    const date = dateOfKey(key);
    const n = ownIndexFor(table, date.getFullYear(), date.getMonth() + 1, date.getDate());
    const own = n === null ? null : ownDayAt(table, n);
    if (own) days.push({ key, own, app: await dayBy(source, p, s, date) });
  }
  return { ok: true, preview: { table, days, jumps, ...(old ? (goesOn ? { after: old } : { instead: old }) : {}) } };
}
