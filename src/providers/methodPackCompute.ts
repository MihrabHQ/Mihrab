/**
 * THE TIMES A METHOD PACK GIVES — the part of computing with a pack that
 * the calculation itself reaches (`localAdhan.ts`).
 *
 * Kept apart from `methodPackUse.ts`, which decides what is in use and
 * talks to storage, the feed and the device: this file imports nothing of
 * React Native, because the calculation is also run by tools under Node
 * (tools/compat-feed, tools/verify-methods), where nothing is ever in use
 * and every question here answers "the build's method".
 */
import { quiet } from '../utils/quiet';
import type { CorrectionAuthority, CorrectionsIndex, CorrectionsSummary } from './swedenCorrections';

/** The six, as milliseconds since the epoch. */
export type PackTimes = { fajr: number; sunrise: number; dhuhr: number; asr: number; maghrib: number; isha: number };
export type PackAsr = 'printed' | 'shafii' | 'hanafi';
/** A place as a pack lists it: the point the method computes it at, and what else the method reads of it. */
export type PackPlace = { key: string; id: string; name: string; lat: number; lon: number; tz: string } & Record<string, unknown>;

/** A pack, evaluated: mihrab-methods' `MethodPack` (src/pack.ts there). */
export type MethodPack = {
  v: 1;
  authority: string;
  revision: number;
  places: readonly PackPlace[];
  instants(place: PackPlace, year: number, month: number, day: number, asr?: PackAsr): { times: PackTimes; printedAsr: boolean } | null;
  extra(place: PackPlace, year: number, month: number, day: number): Record<string, number> | null;
  clock(place: PackPlace, year: number, month: number, day: number): number;
  /** A table printed again every year: the year whose entries stand for a date outside the list's span, by day of the year or by month and day. */
  repeats?: { year: number; byMonthDay: boolean };
  /** The columns printed beside the six, held by the authority's second list: 'asr' is the Asr the main table does not print. */
  extraColumns?: readonly string[];
};

type Key = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type PackInstants = Record<Key, Date>;

/** A pack's correction list: the revision it is for, its dates and size, and its entries by point and date. */
export type PackList = { revision: number; summary: CorrectionsSummary; index: CorrectionsIndex };
/** A pack run and ready: with its places by the point each is computed at. */
export type PackReady = { pack: MethodPack; places: Map<string, PackPlace> };
/**
 * A pack in use for an authority: its revision, the Asr the app gives
 * there, and its list — and, where its timetable prints a second Asr
 * (`extraColumns` has 'asr'), that Asr's own list, of the same revision.
 * The pack itself is run when a time is first asked of it (`ready`), not
 * before: null from then on if it could not be run, and the build's method
 * computes.
 */
export type PackUse = { revision: number; sha256: string; asr: 'school' | 'printed'; list: PackList; extra?: PackList; ready: () => PackReady | null };

/** A pack's places, by point. */
export function packPlaces(pack: MethodPack): Map<string, PackPlace> {
  const places = new Map<string, PackPlace>();
  for (const p of pack.places) {
    if (p && typeof p.lat === 'number' && typeof p.lon === 'number') places.set(packPointKey(p.lat, p.lon), p);
  }
  return places;
}

/** What a pack says of a table printed again every year, if it says it soundly. */
export function packRepeats(pack: MethodPack): { year: number; byMonthDay: boolean } | null {
  const r = pack.repeats;
  return r && Number.isInteger(r.year) && r.year >= 1900 && r.year <= 2200 && typeof r.byMonthDay === 'boolean' ? r : null;
}
/** Whether a pack's timetable prints a second Asr with a list of its own: the pack computes only with that list too. */
export function packNeedsExtraList(pack: MethodPack): boolean {
  return Array.isArray(pack.extraColumns) && pack.extraColumns.includes('asr');
}

/**
 * The date a list holds a day's entries under: the day's own inside the
 * list's span; outside it, for a table printed again every year, the same
 * day of the year — or the same month and day — of the year the pack names
 * (`correctionFor` in swedenCorrections.ts does the same for the build's
 * lists, by the build's own table of them).
 */
function listDate(pack: MethodPack, list: PackList, year: number, month: number, day: number): string {
  const date = dateKey(year, month, day);
  const repeats = packRepeats(pack);
  if (!repeats || (date >= list.summary.from && date <= list.summary.to)) return date;
  if (repeats.byMonthDay) return `${String(repeats.year).padStart(4, '0')}${date.slice(4)}`;
  const at = new Date(Date.UTC(year, month, day) + (Date.UTC(repeats.year, 0, 1) - Date.UTC(year, 0, 1)));
  return dateKey(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate());
}

/** A point as the correction lists key it. */
export const packPointKey = (lat: number, lon: number) => `${lat.toFixed(3)},${lon.toFixed(3)}`;
const dateKey = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** What computes now (`methodPackUse.ts` decides). Empty for nearly everyone, nearly always. */
let active: ReadonlyMap<CorrectionAuthority, PackUse> = new Map();

/** Put in use exactly these (`methodPackUse.ts`). */
export function setPackUse(next: ReadonlyMap<CorrectionAuthority, PackUse>): void {
  active = next;
}
/** What is in use. */
export function packUse(): ReadonlyMap<CorrectionAuthority, PackUse> {
  return active;
}

/** The revision of the pack that computes an authority's listed places, or null: the build's method does. */
export function packRevisionInUse(authority: CorrectionAuthority): number | null {
  return active.get(authority)?.revision ?? null;
}

/** The dates the pack's list covers, where a pack computes. */
export function packListInUse(authority: CorrectionAuthority): CorrectionsSummary | null {
  return active.get(authority)?.list.summary ?? null;
}

/** Whether the pack in use says its table is printed again every year (then its list stands for every year). */
export function packRepeatsInUse(authority: CorrectionAuthority): boolean {
  const pack = active.get(authority)?.ready()?.pack;
  return !!pack && packRepeats(pack) !== null;
}

/** What a pack in use adds to the stored times' key ('' where none computes): times stored under the build's method are computed again. */
export function packUseKey(authority: CorrectionAuthority): string {
  const u = active.get(authority);
  if (!u) return '';
  const main = `r${u.revision}:${u.list.summary.to}#${u.list.summary.entries}`;
  return u.extra ? `${main}+${u.extra.summary.to}#${u.extra.summary.entries}` : main;
}

/**
 * The day's six at a point, by the pack: its method at the place whose
 * point this is, then its list's minute — the Asr's on the Asr the main
 * table prints, and the second list's on the other where the timetable
 * prints that one too. Null — the build's method computes — where no pack is
 * in use for the authority, the point is not one of the pack's places, or
 * the pack gives no day.
 *
 * `month` is 0-based; `school` is the app's (1: Hanafi).
 */
export function packInstants(
  authority: CorrectionAuthority,
  lat: number,
  lon: number,
  year: number,
  month: number,
  day: number,
  school: number | undefined,
): PackInstants | null {
  if (active.size === 0) return null;
  const use = active.get(authority);
  if (!use) return null;
  const key = packPointKey(lat, lon);
  try {
    const ready = use.ready();
    const place = ready?.places.get(key);
    if (!ready || !place) return null;
    const pack = ready.pack;
    const r = pack.instants(place, year, month, day, use.asr === 'printed' ? 'printed' : school === 1 ? 'hanafi' : 'shafii');
    if (!r) return null;
    const t = r.times;
    // What passed the pack's test was its answers on the test's days. On
    // any other day they still have to be times of that day (not in the
    // day's order: Norway's north prints Fajr after sunrise in the light
    // nights) — or the build's method computes it.
    const noon = Date.UTC(year, month, day, 12);
    if (![t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha].every(x => Number.isFinite(x) && Math.abs(x - noon) <= 2 * 86_400_000)) return null;
    const c = use.list.index.get(key)?.get(listDate(pack, use.list, year, month, day));
    const at = (k: Key, moved: boolean) => new Date(t[k] + (moved ? c?.[k] ?? 0 : 0) * 60_000);
    const printedAsr = r.printedAsr === true;
    // The Asr the main table does not print: the second list's minute, where there is one.
    const otherAsr = printedAsr || !use.extra ? 0 : use.extra.index.get(key)?.get(listDate(pack, use.extra, year, month, day))?.asr ?? 0;
    return {
      fajr: at('fajr', true),
      sunrise: at('sunrise', true),
      dhuhr: at('dhuhr', true),
      asr: printedAsr ? at('asr', true) : new Date(t.asr + otherAsr * 60_000),
      maghrib: at('maghrib', true),
      isha: at('isha', true),
    };
  } catch (e) {
    quiet('providers/methodPackCompute', e);
    return null;
  }
}
