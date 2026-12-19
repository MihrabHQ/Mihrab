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
};

type Key = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type PackInstants = Record<Key, Date>;

/** A pack's correction list: the revision it is for, its dates and size, and its entries by point and date. */
export type PackList = { revision: number; summary: CorrectionsSummary; index: CorrectionsIndex };
/** A pack in use for an authority: with its places by point, the Asr the app gives there, and its list. */
export type PackUse = { pack: MethodPack; asr: 'school' | 'printed'; places: Map<string, PackPlace>; list: PackList };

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
  return active.get(authority)?.pack.revision ?? null;
}

/** The dates the pack's list covers, where a pack computes. */
export function packListInUse(authority: CorrectionAuthority): CorrectionsSummary | null {
  return active.get(authority)?.list.summary ?? null;
}

/** What a pack in use adds to the stored times' key ('' where none computes): times stored under the build's method are computed again. */
export function packUseKey(authority: CorrectionAuthority): string {
  const u = active.get(authority);
  return u ? `r${u.pack.revision}:${u.list.summary.to}#${u.list.summary.entries}` : '';
}

/**
 * The day's six at a point, by the pack: its method at the place whose
 * point this is, then its list's minute (the Asr's only on the Asr the
 * timetable prints). Null — the build's method computes — where no pack is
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
  const place = use.places.get(key);
  if (!place) return null;
  try {
    const r = use.pack.instants(place, year, month, day, use.asr === 'printed' ? 'printed' : school === 1 ? 'hanafi' : 'shafii');
    if (!r) return null;
    const t = r.times;
    // What passed the pack's test was its answers on the test's days. On
    // any other day they still have to be times of that day (not in the
    // day's order: Norway's north prints Fajr after sunrise in the light
    // nights) — or the build's method computes it.
    const noon = Date.UTC(year, month, day, 12);
    if (![t.fajr, t.sunrise, t.dhuhr, t.asr, t.maghrib, t.isha].every(x => Number.isFinite(x) && Math.abs(x - noon) <= 2 * 86_400_000)) return null;
    const c = use.list.index.get(key)?.get(dateKey(year, month, day));
    const at = (k: Key, moved: boolean) => new Date(t[k] + (moved ? c?.[k] ?? 0 : 0) * 60_000);
    return {
      fajr: at('fajr', true),
      sunrise: at('sunrise', true),
      dhuhr: at('dhuhr', true),
      asr: at('asr', r.printedAsr === true),
      maghrib: at('maghrib', true),
      isha: at('isha', true),
    };
  } catch (e) {
    quiet('providers/methodPackCompute', e);
    return null;
  }
}
