/**
 * The stored prayer times: one slot for each place, source and set of choices
 * (`cacheKey`), all of them in one value of the phone's storage. Reading that
 * value, writing it within its limits, and throwing out the slots an update has
 * made wrong. What goes into a slot, and when, is prayerStorage.ts's.
 */
import { ownTimetableKey } from '../settings/ownTimetable';
import AsyncStorage from '../storage/appStorage';
import { bootMark } from '../boot/bootTimeline';
import { asksAladhan } from '../providers/fetchPrayerTimes';
import { notePlaceZone } from '../providers/placeZone';
import { calculationPreferencesKey } from './calculationPreferences';
import type { PrayerDataProviderId } from '../settings/types';
import type { TimingsMap } from '../types/prayer';
import { formatLocalDate } from '../utils/date';
import { DEVICE_CLOCK } from '../utils/prayerTimes';
import { deviceZone } from '../utils/zoneClock';
import { deviceUtcOffsetMinutes } from '../utils/utcOffset';
import { SWEDEN_METHOD_ID } from '../providers/swedenMethodId';
import { isCoordinateInTurkey } from '../utils/turkeyRegion';
import { autoMethodForCoords } from '../providers/autoMethod';
import { methodAuthorityFor, methodCurrencyReady } from '../providers/methodCurrency';
import { correctionsKey } from '../providers/swedenCorrections';
import { packUseKey } from '../providers/methodPackCompute';
import { quiet } from '../utils/quiet';
import {
  capToSize,
  evictOldestMonth,
  getMonthKey,
  pickStalestCacheKey,
  type CacheEntry,
  type V2Shape,
} from './prayerCacheEviction';
import { sure } from '../utils/sure';

export type StoredPrayerData = {
  provider: PrayerDataProviderId;
  latitude: number;
  longitude: number;
  calculationMethod: number | 'auto';
  school: number;
  months: Record<string, Record<string, TimingsMap>>; // YYYY-MM -> YYYY-MM-DD -> TimingsMap
};

/** A cached or freshly read day, and the clock its times are written on. */
export type PrayerDay = { timings: TimingsMap; clock: string };

/** The clock a stored day is written on. */
function dayClockIn(
  entry: Pick<CacheEntry, 'clock' | 'dayClocks'>,
  dayKey: string,
): string {
  return entry.dayClocks?.[dayKey] ?? entry.clock ?? DEVICE_CLOCK;
}

/**
 * The clock a day is KEPT on: its own, and for a day written on the phone's
 * clock, the zone the phone was in when it was written.
 *
 * "The phone's clock" is not a clock a stored day can be read on later: it
 * is whatever zone the phone is in at the time of reading. A saved New York
 * computed on a phone in Stockholm is written in Stockholm's wall-clock
 * strings; read back on a phone that has since flown to Casablanca, every
 * one of them was an hour off — alerts included — and the timezone-shift
 * invalidation only ever drops the location being loaded. Named, it reads
 * exactly as before while the phone stays in that zone (`readZone` treats
 * the phone's own zone as the phone's clock) and correctly once it leaves.
 */
function keptClock(clock: string | undefined): string {
  if (clock && clock !== DEVICE_CLOCK) return clock;
  return deviceZone() ?? DEVICE_CLOCK;
}

/**
 * The `clock` and `dayClocks` fields for an entry after `writes` (day, clock
 * its times are on), for the days the months still hold. The slot keeps the
 * clock it has; a slot with no days yet takes the first write's; an older
 * slot with days and no clock is on the phone's (and a day written on the
 * phone's clock in the zone it is in now joins it, as before clocks were
 * kept). Spread into the entry.
 */
export function clockedDays(
  had: Pick<CacheEntry, 'clock' | 'dayClocks' | 'months'> | undefined,
  writes: ReadonlyArray<readonly [string, string | undefined]>,
  months: CacheEntry['months'],
): { clock?: string; dayClocks?: Record<string, string> } {
  const hadDays =
    !!had && Object.values(had.months ?? {}).some(m => Object.keys(m ?? {}).length > 0);
  const slot =
    had?.clock ?? (hadDays ? DEVICE_CLOCK : keptClock(writes[0]?.[1]));
  const out: Record<string, string> = { ...(had?.dayClocks ?? {}) };
  for (const [dayKey, clock] of writes) {
    const c = keptClock(clock);
    if (c === slot || (slot === DEVICE_CLOCK && c === deviceZone())) delete out[dayKey];
    else out[dayKey] = c;
  }
  for (const d of Object.keys(out)) {
    if (!months[d.slice(0, 7)]?.[d]) delete out[d];
  }
  return {
    clock: slot === DEVICE_CLOCK ? undefined : slot,
    dayClocks: Object.keys(out).length > 0 ? out : undefined,
  };
}

const STORAGE_KEY_V2 = 'prayer_times_cache.v2';
const STORAGE_KEY_LEGACY = 'prayer_times_cache';

/** Maximum time to hold the write mutex before forcing release. */
export const MUTEX_TIMEOUT_MS = 10_000;

export function getDayKey(date: Date): string {
  return formatLocalDate(date);
}

/**
 * Stable cache key for a (provider, lat, lng, method, school) tuple.
 *
 * Lat/lng are rounded to 2 decimals (~1.1 km at the equator) so a slightly
 * jittery GPS reading on the same physical location reuses the same slot
 * instead of creating a new one each fetch.
 */
export function cacheKey(p: Omit<StoredPrayerData, 'months'>): string {
  return cacheKeyWith(p, calculationPreferencesKey(p.calculationMethod));
}
/** Tests: the key a slot is stored under. */
export function _cacheKeyForTests(p: Omit<StoredPrayerData, 'months'>): string {
  return cacheKey(p);
}

/**
 * The key with the calculation preferences' part given — the sweep's
 * question is "is this slot's key what it would be today, under the
 * preferences it was stored under", because a slot for another
 * high-latitude rule is a choice the user can come back to, not debris.
 */
function cacheKeyWith(p: Omit<StoredPrayerData, 'months'>, preferencesPart: string): string {
  return [
    p.provider,
    p.latitude.toFixed(2),
    p.longitude.toFixed(2),
    String(p.calculationMethod),
    String(p.school),
    // Empty at the defaults, so nothing cached before these existed is lost.
    preferencesPart,
    // The Congress method's revision, where it answers: a day cached under
    // an earlier one is computed again, not kept.
    ...(computedByCongressMethod(p) ? [`cm=${CONGRESS_METHOD_REVISION}`] : []),
    // Likewise the ministries' methods (Morocco, Algeria, Indonesia).
    ...(computedByMinistryMethod(p) ? [`mm=${MINISTRY_METHOD_REVISION}`] : []),
    // And the correction list in force: days stored under an older one are
    // computed again when a newer list arrives (`methodCurrency.ts`).
    ...correctionListKey(p),
    // AlAdhan on Automatic: the method it is asked for (`autoMethodToAsk`).
    // A day cached when AlAdhan chose its own (Tehran's for Grozny, Qum's
    // for Erbil) is asked again, not kept.
    ...(p.provider === 'aladhan' && p.calculationMethod === 'auto'
      ? [`am=${autoMethodForCoords(p.latitude, p.longitude)}`]
      : []),
  ].join('|');
}

/**
 * What computes a source's times at a place, as far as it can change
 * under a screen that is open: the correction list in force and a method
 * pack in use. '' for a source that is not a computed authority's. The
 * screen showing a day asks again when this is no longer what it was
 * (`usePrayerDay`).
 */
export function computedByKey(p: Pick<StoredPrayerData, 'provider' | 'latitude' | 'longitude' | 'calculationMethod'>): string {
  return correctionListKey(p as Omit<StoredPrayerData, 'months'>).join('|');
}

function correctionListKey(p: Omit<StoredPrayerData, 'months'>): string[] {
  // Another table loaded is another answer for every day under it.
  if (p.provider === 'own_timetable') return [`ot=${ownTimetableKey(p.latitude, p.longitude)}`];
  const a = methodAuthorityFor(p.provider, p.calculationMethod, p.latitude, p.longitude);
  if (!a) return [];
  // A method pack computing this authority's places (`methodPackUse.ts`):
  // days stored under the build's own method are computed again, and again
  // under the build's when the pack goes.
  const pack = packUseKey(a);
  return pack ? [`cl=${correctionsKey(a)}`, `pk=${pack}`] : [`cl=${correctionsKey(a)}`];
}

/**
 * Raised when `congressMethod.ts` changes what it prints. 2: the takdir at
 * midsummer from about 44.4° north, Isha's angle by country, and Türkiye's
 * method (13, and Automatic there) computed as Diyanet's rather than asked
 * of AlAdhan. 3: the places Diyanet lists worldwide, each table on its own
 * clock where it keeps one, and Greenland's Isha at 16°.
 */
const CONGRESS_METHOD_REVISION = 3;
function computedByCongressMethod(p: Omit<StoredPrayerData, 'months'>): boolean {
  if (p.provider === 'diyanet' || p.provider === 'igmg' || p.provider === 'iggo') return true;
  if (p.calculationMethod === SWEDEN_METHOD_ID || p.calculationMethod === 13) return true;
  return p.calculationMethod === 'auto' && isCoordinateInTurkey(p.latitude, p.longitude);
}

/**
 * Raised when the Moroccan, Algerian or Indonesian method changes what it
 * prints. 1: each computed for the nearest listed place with the ministry's
 * correction list (Morocco's horizons and clock refitted; Karawang's
 * afternoon point), and methods 20 and 21 computed on the phone rather than
 * asked of AlAdhan.
 */
const MINISTRY_METHOD_REVISION = 1;
const MINISTRY_METHODS = new Set([19, 20, 21]);
function computedByMinistryMethod(p: Omit<StoredPrayerData, 'months'>): boolean {
  if (p.provider === 'habous' || p.provider === 'marw' || p.provider === 'kemenag') return true;
  const method = p.calculationMethod === 'auto' ? autoMethodForCoords(p.latitude, p.longitude) : p.calculationMethod;
  return MINISTRY_METHODS.has(method);
}

/** Race a promise against a timeout that throws if the promise hangs. */
export function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`prayerStorage: ${label} timed out after ${ms}ms`)),
      ms,
    );
  });
  return Promise.race([p, timeout]).finally(() => {
    if (timer!) clearTimeout(timer);
  }) as Promise<T>;
}

/** Result of a cache write — exposed so callers can react to quota errors. */
export type SaveResult =
  | { ok: true }
  | { ok: false; reason: 'quota'; error: unknown }
  | { ok: false; reason: 'unknown'; error: unknown };

/**
 * Detect whether an error indicates "storage full" / "quota exceeded".
 * AsyncStorage surfaces this as different exception types per platform:
 *   • iOS:     NSError with "Code=4" (NSFileWriteOutOfSpaceError) or
 *              messages containing "disk full" / "no space".
 *   • Android: SQLiteFullException or "database or disk is full".
 *   • Web/PWA: DOMException named QuotaExceededError.
 *
 * Conservative: any of these patterns count as quota.
 */
export function isQuotaError(e: unknown): boolean {
  if (!e) return false;
  const name = (e as { name?: string }).name ?? '';
  const message = (e as { message?: string }).message ?? '';
  const haystack = `${name} ${message}`.toLowerCase();
  return (
    haystack.includes('quotaexceeded') ||
    haystack.includes('quota_exceeded') ||
    haystack.includes('quota exceeded') ||
    haystack.includes('disk full') ||
    haystack.includes('no space') ||
    haystack.includes('database or disk is full') ||
    haystack.includes('sqlitefullexception')
  );
}

/**
 * The raw blob's read, shared by everyone who asks while it is in flight.
 *
 * The cache is one AsyncStorage value of ~170 KB, and a cold start asks
 * for it from several places within the same few milliseconds — the
 * week's seven days, the cache-status check, the widget window. Each was
 * its own round trip through the storage bridge. Only the READ is shared,
 * and only while it is in flight: every caller still gets its own parsed
 * object, because callers mutate what `loadV2` hands them before saving
 * it back, and two callers holding one object would save each other's
 * half-finished edits. Nothing is kept once the read settles, so no
 * caller can ever be handed a blob older than a write that preceded it.
 */
let rawV2Inflight: Promise<string | null> | null = null;
/**
 * The cache the launch sweep read, for the one load that follows it: the
 * sweep read and parsed the whole cache, and `loadV2` then read it again
 * — two trips through the storage bridge for the same bytes, the second
 * queued behind the first launch's other reads (2.35) — and then parsed
 * it again, 7 ms of the JS thread under the first frame (a Pixel 10 Pro,
 * sampled). Handed over once, parsed, and dropped by any write in
 * between, as `rawV2Inflight` is. `null`: the sweep found no cache.
 */
let sweptRaw: V2Shape | null | undefined;

function readRawV2(): Promise<string | null> {
  if (rawV2Inflight) return rawV2Inflight;
  const p = AsyncStorage.getItem(STORAGE_KEY_V2).finally(() => {
    if (rawV2Inflight === p) rawV2Inflight = null;
  });
  rawV2Inflight = p;
  return p;
}

/**
 * THE CACHE'S SCHEMA — raised when what is stored, or where, changes in a
 * way that leaves something behind for the launch sweep to clear.
 * 1: the sweep itself (2.33): slots under keys no longer built (2.31's,
 * without the preferences part; any under a superseded correction list or
 * method revision) and the per-city files of the Swedish, Moroccan and
 * Algerian datasets, which those countries' calculation replaced.
 */
export const CACHE_SCHEMA_VERSION = 1;
const SCHEMA_KEY = 'prayer_times_cache.schema';
/** Where the retired datasets kept a downloaded city's file. */
const RETIRED_DATASET_PREFIXES = [
  'ifis.dataset.v1.city.',
  'habous.dataset.v1.city.',
  'marw.dataset.v1.city.',
];

/** Is a stored slot under the key the app would build for it today? */
function isCurrentSlot(storedKey: string, entry: CacheEntry): boolean {
  if (
    !entry ||
    typeof entry !== 'object' ||
    typeof entry.latitude !== 'number' ||
    typeof entry.longitude !== 'number' ||
    !entry.months ||
    typeof entry.months !== 'object'
  ) {
    return false;
  }
  const parts = storedKey.split('|');
  // 2.31 and earlier: provider|lat|lng|method|school, no preferences part.
  const preferences = parts[5];
  if (preferences === undefined) return false;
  try {
    return cacheKeyWith(entry, preferences) === storedKey;
  } catch (quietError) {
    quiet('prayer/prayerStorage', quietError);
    return false;
  }
}

/**
 * Once per launch, before the first read: drop what can no longer be read.
 *
 * A slot is found by the key built from its parameters, and that key has
 * grown (the preferences part in 2.32, the method revisions, the correction
 * list in force). A slot under a key no longer built is never read again,
 * but it was carried in every read and write of the blob, for ever — a
 * year a location, after an update, or after each new correction list.
 * The retired datasets' city files are the same, outside the blob.
 *
 * Only once the downloaded correction lists are read: before that the key
 * this would compare against is the bundled list's, and a year stored under
 * the downloaded one would look stale.
 */
let slotSweep: Promise<void> | null = null;
let retiredSweep: Promise<void> | null = null;
function sweepOnce(listsRead: boolean): Promise<void> {
  // Decided by the first read of the launch. When the lists were not read
  // in time the slots are left for the next launch: sweeping them later
  // would race the reads and writes already under way.
  slotSweep ??= listsRead ? sweepSlots() : Promise.resolve();
  retiredSweep ??= sweepRetiredDatasets();
  return Promise.all([slotSweep, retiredSweep]).then(() => undefined);
}

/** Tests: a fresh launch. */
export function _resetCacheSweepForTests(): void {
  slotSweep = null;
  retiredSweep = null;
  sweptRaw = undefined;
}

async function sweepSlots(): Promise<void> {
  {
    try {
      const raw = await readRawV2();
      const parsed = raw ? (JSON.parse(raw) as V2Shape) : null;
      let handed: V2Shape | null = null;
      if (parsed && typeof parsed === 'object' && parsed.caches && typeof parsed.caches === 'object') {
        const caches: Record<string, CacheEntry> = {};
        let dropped = 0;
        for (const [k, entry] of Object.entries(parsed.caches)) {
          if (isCurrentSlot(k, entry)) caches[k] = entry;
          else dropped += 1;
        }
        handed = parsed;
        if (dropped > 0) {
          const swept: V2Shape = { ...parsed, caches };
          const saved = await saveV2Once(swept, JSON.stringify(swept));
          handed = saved.ok ? swept : null;
        }
      }
      sweptRaw = handed;
    } catch (quietError) {
      quiet('prayer/prayerStorage', quietError);
      /* the cache stands as it is; the next launch tries again */
    }
  }
}

async function sweepRetiredDatasets(): Promise<void> {
  try {
    if ((await AsyncStorage.getItem(SCHEMA_KEY)) === String(CACHE_SCHEMA_VERSION)) return;
    const keys: readonly string[] =
      typeof AsyncStorage.getAllKeys === 'function' ? await AsyncStorage.getAllKeys() : [];
    const retired = keys.filter(k => RETIRED_DATASET_PREFIXES.some(prefix => k.startsWith(prefix)));
    if (retired.length > 0) {
      if (typeof AsyncStorage.multiRemove === 'function') await AsyncStorage.multiRemove(retired);
      else for (const k of retired) await AsyncStorage.removeItem(k);
    }
    await AsyncStorage.setItem(SCHEMA_KEY, String(CACHE_SCHEMA_VERSION));
  } catch (quietError) {
    quiet('prayer/prayerStorage', quietError);
    /* the next launch tries again */
  }
}

/**
 * How long a cache read waits for the downloaded correction lists before
 * going ahead under the ones in memory. Storage answers in milliseconds; a
 * hung bridge must not take the times with it.
 */
const METHOD_CURRENCY_WAIT_MS = 3000;

/**
 * The correction list in force is part of `cacheKey`. Settings start the
 * read of the downloaded lists without waiting for it, so a cache read in
 * the first moments of a cold start asked under the BUNDLED list's key and
 * missed a year stored under the downloaded one — the widget's window came
 * back empty, a fill fetched again what was on the phone. Every read and
 * write of the cache waits for that read first; once it has settled this is
 * a resolved promise. True when it settled, false when it timed out.
 */
export async function awaitMethodCurrency(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<false>(resolve => {
    timer = setTimeout(() => resolve(false), METHOD_CURRENCY_WAIT_MS);
  });
  try {
    return await Promise.race([
      methodCurrencyReady().then(
        () => true,
        () => true,
      ),
      timedOut,
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function loadV2(): Promise<V2Shape> {
  bootMark('v2');
  const listsRead = await awaitMethodCurrency();
  bootMark('v2-lists');
  await sweepOnce(listsRead);
  bootMark('v2-swept');
  // Try the v2 shape first.
  try {
    // What the sweep just read and parsed, the once; every later load
    // reads afresh.
    if (sweptRaw !== undefined) {
      const handed = sweptRaw;
      sweptRaw = undefined;
      bootMark('v2-read');
      bootMark('v2-parsed');
      if (handed) return handed;
    } else {
      const raw = await readRawV2();
      bootMark('v2-read');
      if (raw) {
        const parsed = JSON.parse(raw) as V2Shape;
        bootMark('v2-parsed');
        if (parsed && typeof parsed === 'object' && parsed.caches) {
          return parsed;
        }
      }
    }
  } catch (quietError) {
    quiet('prayer/prayerStorage', quietError);
    // fall through to legacy migration
  }

  // Migration: read the pre-v2 single-cache shape and convert.
  try {
    const legacyRaw = await AsyncStorage.getItem(STORAGE_KEY_LEGACY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw) as StoredPrayerData;
      if (legacy && typeof legacy === 'object' && legacy.months) {
        const k = cacheKey(legacy);
        const v2: V2Shape = {
          caches: {
            [k]: { ...legacy, lastAccessedAt: new Date().toISOString() },
          },
        };
        // Best-effort: write the new shape and drop the legacy key.
        try {
          rawV2Inflight = null;
          sweptRaw = undefined;
          await AsyncStorage.setItem(STORAGE_KEY_V2, JSON.stringify(v2));
          await AsyncStorage.removeItem(STORAGE_KEY_LEGACY);
        } catch (quietError) {
          quiet('prayer/prayerStorage', quietError);
          // ignore — next call will retry
        }
        return v2;
      }
    }
  } catch (quietError) {
    quiet('prayer/prayerStorage', quietError);
    // ignore — start fresh
  }

  return { caches: {} };
}

export async function saveV2Once(v2: V2Shape, json: string = JSON.stringify(v2)): Promise<SaveResult> {
  // A read that is still in flight would answer with the blob from before
  // this write; nobody who asks from here on may be handed it.
  rawV2Inflight = null;
  sweptRaw = undefined;
  try {
    await AsyncStorage.setItem(STORAGE_KEY_V2, json);
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: isQuotaError(e) ? 'quota' : 'unknown', error: e };
  }
}

export async function saveV2(full: V2Shape, activeKey: string): Promise<SaveResult> {
  const { shape: v2, json } = capToSize(full, activeKey);
  let attempt = await saveV2Once(v2, json);
  if (attempt.ok) return attempt;

  // Quota pressure — evict oldest month from the active cache first.
  if (attempt.reason === 'quota') {
    const active = v2.caches[activeKey];
    if (active) {
      const slim = evictOldestMonth(active);
      if (slim) {
        const next: V2Shape = {
          ...v2,
          caches: { ...v2.caches, [activeKey]: slim },
        };
        attempt = await saveV2Once(next);
        if (attempt.ok) {
          console.warn(
            'prayerStorage: quota exceeded, evicted oldest month from active cache',
          );
          return attempt;
        }
      }
    }

    // Still over quota — evict the entire stalest non-active cache and retry.
    const stale = pickStalestCacheKey(v2, activeKey);
    if (stale) {
      const trimmed: V2Shape = { caches: { ...v2.caches } };
      delete trimmed.caches[stale];
      attempt = await saveV2Once(trimmed);
      if (attempt.ok) {
        console.warn(
          `prayerStorage: quota exceeded, evicted stale cache "${stale}"`,
        );
        return attempt;
      }
    }
  }

  console.error('prayerStorage: cache write failed', attempt);
  return attempt;
}

/**
 * Backward-compat helper kept for the legacy test harness — task #145.
 * Writes the given single-cache shape into the v2 multi-cache under that
 * params'\'' computed cacheKey. Production code paths use
 * `getOrFetchPrayerTimes` / `refreshPrayerDataCache` instead and never call
 * this directly.
 */
export async function saveStoredPrayerData(
  data: StoredPrayerData,
): Promise<SaveResult> {
  const v2 = await loadV2();
  const k = cacheKey(data);
  const next: V2Shape = {
    caches: {
      ...v2.caches,
      [k]: {
        ...data,
        lastAccessedAt: new Date().toISOString(),
        // The rule these rows are in. Every path that writes timings
        // records it, or a table written before a country changed its
        // clocks is indistinguishable from one written after — same
        // strings, same age, an hour apart (issue #56).
        utcOffsetMinutes: deviceUtcOffsetMinutes(),
      },
    },
  };
  return saveV2(next, k);
}

/** Backward-compat helper for callers that want "the single active cache".
 *  Returns the most-recently-accessed entry, or null if the cache is empty. */
export async function getStoredPrayerData(): Promise<StoredPrayerData | null> {
  const v2 = await loadV2();
  const keys = Object.keys(v2.caches);
  if (keys.length === 0) return null;
  const newest = keys.reduce((a, b) => {
    const ta = Date.parse(v2.caches[a]?.lastAccessedAt ?? '') || 0;
    const tb = Date.parse(v2.caches[b]?.lastAccessedAt ?? '') || 0;
    return ta >= tb ? a : b;
  });
  // Strip lastAccessedAt to keep the public StoredPrayerData shape stable.
  const { lastAccessedAt: _ts, fallbackDays: _marks, clock: _clock, dayClocks: _dayClocks, ...rest } = sure(v2.caches[newest], 'the newest place kept');
  return rest;
}

export async function clearStoredPrayerData(): Promise<void> {
  rawV2Inflight = null;
  sweptRaw = undefined;
  try {
    await AsyncStorage.removeItem(STORAGE_KEY_V2);
    // Legacy too, in case migration hadn'\''t run yet.
    await AsyncStorage.removeItem(STORAGE_KEY_LEGACY);
  } catch (e) {
    console.error('Failed to clear prayer data cache', e);
  }
}

export async function getCachedPrayerTimes(
  params: Omit<StoredPrayerData, 'months'> & { date: Date },
): Promise<TimingsMap | null> {
  const [day] = await getCachedPrayerTimesMany(params, [params.date]);
  return day ?? null;
}

/**
 * Several days from the cache for ONE parse of it.
 *
 * `getCachedPrayerTimes` loads and parses the whole ~170 KB blob to
 * answer for one day, which is fine for one day. The widget's window
 * asked for it twenty-three times in a row, and the days behind today
 * seven more, each a fresh round trip and a fresh parse of the same
 * bytes — 209 ms of a cold start, measured, spent re-reading a value
 * that had not changed between one iteration and the next. A caller
 * with a run of dates asks once here and gets them all.
 *
 * Positional: `result[i]` answers `dates[i]`, null where the cache has
 * no such day, so a caller that wants "consecutive days until the first
 * gap" can stop at the first null without a second read.
 */
export async function getCachedPrayerTimesMany(
  params: Omit<StoredPrayerData, 'months'>,
  dates: readonly Date[],
): Promise<Array<TimingsMap | null>> {
  const days = await getCachedPrayerDaysMany(params, dates);
  return days.map(d => (d ? d.timings : null));
}

/** `getCachedPrayerTimesMany`, each day with the clock it is written on. */
export async function getCachedPrayerDaysMany(
  params: Omit<StoredPrayerData, 'months'>,
  dates: readonly Date[],
): Promise<Array<PrayerDay | null>> {
  if (dates.length === 0) return [];
  const v2 = await loadV2();
  const entry = v2.caches[cacheKey(params)];
  if (!entry) return dates.map(() => null);
  noteAladhanZone(params, entry);
  return dates.map(date => {
    const month = entry.months[getMonthKey(date)];
    const dayKey = getDayKey(date);
    const day = month ? month[dayKey] : undefined;
    return day && isReadableDay(day)
      ? { timings: day, clock: dayClockIn(entry, dayKey) }
      : null;
  });
}

/**
 * Tell `placeZone.ts` the zone AlAdhan named for a slot's coordinates: the
 * clock of a day AlAdhan answered (`meta.timezone`), not of one the phone
 * computed when it missed (`fallbackDays`). What a calculation for the same
 * place, by another source, writes its day on.
 */
function noteAladhanZone(
  params: Omit<StoredPrayerData, 'months'>,
  entry: CacheEntry,
): void {
  // A hint: never the reason a read fails.
  try {
    if (!entry.clock || !asksAladhan(params)) return;
    const fallback = new Set(entry.fallbackDays ?? []);
    for (const month of Object.values(entry.months ?? {})) {
      for (const dayKey of Object.keys(month ?? {})) {
        if (fallback.has(dayKey)) continue;
        const clock = dayClockIn(entry, dayKey);
        if (clock !== DEVICE_CLOCK) {
          notePlaceZone(params.latitude, params.longitude, clock);
        }
        return;
      }
    }
  } catch (quietError) {
    quiet('prayer/prayerStorage', quietError);
    /* no hint */
  }
}

/**
 * A cached day the screens can read. Version 2.27.2 and earlier could
 * store a polar day as "NaN:NaN" (issue #61), and the Today card throws on
 * a time it cannot parse — so a phone that had cached one closed on every
 * launch. Such a day is a miss here: it is fetched again, by the fixed
 * calculation, and overwritten.
 */
function isReadableDay(day: TimingsMap): boolean {
  return !Object.values(day).some(v => typeof v === 'string' && v.includes('NaN'));
}
