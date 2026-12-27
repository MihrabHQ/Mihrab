import { asksAladhan, fetchAladhanMonth, fetchPrayerTimesUnified } from '../providers/fetchPrayerTimes';
import { computeLocalAdhanTimes } from '../providers/localAdhan';
import { placeCivilDay } from '../providers/locationClock';
import type { PrayerTimesResult } from '../providers/types';
import { recordDataSource } from './dataStatus';
import type { TimingsMap } from '../types/prayer';
import { formatLocalDate } from '../utils/date';
import { DEVICE_CLOCK } from '../utils/prayerTimes';
import { deviceUtcOffsetMinutes } from '../utils/utcOffset';
import { AppState } from 'react-native';
import { quiet } from '../utils/quiet';
import { CACHE_MAX_CHARS, getMonthKey, type CacheEntry, type V2Shape } from './prayerCacheEviction';
import {
  MUTEX_TIMEOUT_MS,
  type PrayerDay,
  type StoredPrayerData,
  awaitMethodCurrency,
  cacheKey,
  clockedDays,
  getCachedPrayerDaysMany,
  getCachedPrayerTimes,
  getDayKey,
  loadV2,
  saveV2,
  saveV2Once,
  withTimeout,
} from './prayerCacheSlots';
import { datasetTimesFor, getDatasetPrayerTimesOrNull, hasPreparedDataset } from './preparedTimetables';

// Moved to files of their own; their readers find them here as before.
export {
  type StoredPrayerData,
  type PrayerDay,
  _cacheKeyForTests,
  computedByKey,
  type SaveResult,
  isQuotaError,
  CACHE_SCHEMA_VERSION,
  _resetCacheSweepForTests,
  saveStoredPrayerData,
  getStoredPrayerData,
  clearStoredPrayerData,
  getCachedPrayerTimes,
  getCachedPrayerTimesMany,
  getCachedPrayerDaysMany,
} from './prayerCacheSlots';
export {
  isTableProvider,
  getDatasetPrayerTimesOrNull,
  getDatasetPrayerDayOrNull,
} from './preparedTimetables';

// The cap, where its readers have always found it.
export { CACHE_MAX_CHARS };

/**
 * The stored-days floor: however a fill is interrupted, a location keeps at
 * least this many days from today onwards.
 *
 * 31 rather than 30 so "a month" is a month at the long end too — a fill
 * started on 1 March still covers every day of March.
 */
export const MIN_GUARANTEED_DAYS = 31;

// Serialises all cache writes so that concurrent fetches (e.g. month scroll)
// don't clobber each other.  Each write waits for the previous one to finish
// before reading-and-updating the cache. Wrapped in a 10s timeout so a hung
// inner operation can never block all subsequent writes (task #5).
let _writeMutex: Promise<void> = Promise.resolve();

/**
 * The provider chain with a rung that cannot fail underneath it.
 *
 * Every network provider can miss: offline, rate-limited, or simply past the
 * horizon a dataset publishes (Morocco's ministry serves one Hijri month at
 * a time, so "no entry for that date" is ORDINARY there, not a fault). When
 * that happened the day was simply not stored, which is how a month table
 * could come back empty and how a location could sit below a month of
 * coverage indefinitely.
 *
 * `computeLocalAdhanTimes` is pure arithmetic on the device — no network, no
 * failure mode — and for both dataset countries its parameters now sit
 * within a minute of the published table. So a miss costs a minute of
 * precision on a far-future day instead of costing the day.
 *
 * The entry is still cached, and is still upgraded later: the dataset-first
 * read at the top of `getOrFetchPrayerTimes` overtakes a cached fallback the
 * moment the published window reaches that date.
 */
type LastResortResult = PrayerTimesResult & {
  /** The provider missed and this is the phone's stand-in (see `fallbackDays`). */
  fellBack?: boolean;
};

async function fetchWithLocalLastResort(
  params: Omit<StoredPrayerData, 'months'> & { date: Date },
): Promise<LastResortResult> {
  try {
    return await fetchPrayerTimesUnified({
      provider: params.provider,
      latitude: params.latitude,
      longitude: params.longitude,
      date: params.date,
      calculationMethod: params.calculationMethod,
      school: params.school,
    });
  } catch (e) {
    // 'local_adhan' IS the last resort; if it threw, something is wrong with
    // the inputs and swallowing it would hide a real bug.
    if (params.provider === 'local_adhan') throw e;
    console.warn(
      `Provider "${params.provider}" missed ${formatLocalDate(params.date)} — ` +
        'computing on device.',
      e,
    );
    // The PROVIDER's answer from the phone where it has one — Morocco's
    // listed city on the ministry's clock, Diyanet's method, a national
    // table's place — and only then the bare calculation.
    try {
      const offline = await fetchPrayerTimesUnified({
        provider: params.provider,
        latitude: params.latitude,
        longitude: params.longitude,
        date: params.date,
        calculationMethod: params.calculationMethod,
        school: params.school,
        offline: true,
      });
      return { ...offline, fellBack: true };
    } catch (quietError) {
      quiet('prayer/prayerStorage', quietError);
      /* the bare calculation below */
    }
    return {
      ...computeLocalAdhanTimes({
        latitude: params.latitude,
        longitude: params.longitude,
        date: params.date,
        calculationMethod: params.calculationMethod,
        school: params.school,
      }),
      source: 'local',
      fellBack: true,
    };
  }
}

/**
 * A day's times from what is ALREADY ON THE DEVICE, or null — never a fetch.
 *
 * The same first two rungs as `getOrFetchPrayerTimes` — the prepared
 * dataset where the provider has one, then the cache — and nothing after
 * them. This exists because the two dataset providers are never written
 * to the cache (the dataset is read first and is the authority, so caching
 * its answer would only let it go stale), which meant a cache-only reader
 * saw NOTHING for a Swedish or Moroccan user — the Today card could not
 * turn back a single day for exactly the people the datasets serve.
 * The dataset lookup answers from its own on-device copy and seed and
 * never waits on the network, so this stays a read.
 */
export async function getStoredPrayerTimes(
  params: Omit<StoredPrayerData, 'months'> & { date: Date },
): Promise<TimingsMap | null> {
  const ds = await getDatasetPrayerTimesOrNull(params);
  if (ds) return ds;
  return getCachedPrayerTimes(params);
}

export async function getOrFetchPrayerTimes(
  params: Omit<StoredPrayerData, 'months'> & { date: Date },
): Promise<TimingsMap> {
  return (await getOrFetchPrayerDay(params)).timings;
}

/** `getOrFetchPrayerTimes`, with the clock the day is written on. */
export async function getOrFetchPrayerDay(
  params: Omit<StoredPrayerData, 'months'> & { date: Date },
): Promise<PrayerDay> {
  // For Sweden, consult the calculation BEFORE the local cache: it is
  // Islamiska Förbundet's times for the nearest listed city, computed on
  // the phone, so a day cached earlier from another source is answered
  // afresh with no cache rewrite. A miss (beyond the listed cities' reach)
  // falls through to the cache and the normal fetch chain.
  //
  // Morocco is the same arrangement and gets the same treatment: the
  // ministry publishes one Hijri month at a time, so a day fetched today
  // beyond that window necessarily came from a fallback, and the dataset
  // will cover it in a week or two. Reading the dataset first is what turns
  // that into an upgrade instead of a stale cache entry.
  if (hasPreparedDataset(params.provider)) {
    try {
      const ds = await datasetTimesFor(params.provider, params);
      if (ds.source) void recordDataSource(ds.source);
      return { timings: ds.timings, clock: ds.clock ?? DEVICE_CLOCK };
    } catch (quietError) {
      quiet('prayer/prayerStorage', quietError);
      /* dataset miss — use the cache / fetch chain below */
    }
  }

  const [cached] = await getCachedPrayerDaysMany(params, [params.date]);
  if (cached) return cached;

  const res = await fetchWithLocalLastResort(params);
  // Record which source answered (for the Settings → data-stats panel).
  if (res.source) void recordDataSource(res.source);

  // Save under the cacheKey, preserving every other location'\''s entry.
  // The mutex guards against concurrent month-scroll writes; the timeout
  // releases it if AsyncStorage hangs.
  _writeMutex = _writeMutex.then(async () => {
    try {
      await withTimeout(
        (async () => {
          const v2 = await loadV2();
          const k = cacheKey(params);
          const existing = v2.caches[k];
          const monthKey = getMonthKey(params.date);
          const dayKey = getDayKey(params.date);
          const months = { ...(existing?.months ?? {}) };
          months[monthKey] = { ...(months[monthKey] ?? {}) };
          months[monthKey][dayKey] = res.timings;
          const next: V2Shape = {
            caches: {
              ...v2.caches,
              [k]: {
                provider: params.provider,
                latitude: params.latitude,
                longitude: params.longitude,
                calculationMethod: params.calculationMethod,
                school: params.school,
                months,
                lastAccessedAt: new Date().toISOString(),
                lastFetchedAt: new Date().toISOString(),
                utcOffsetMinutes: deviceUtcOffsetMinutes(),
                ...markedDays(existing?.fallbackDays, res.fellBack ? [dayKey] : [], res.fellBack ? [] : [dayKey], months),
                ...clockedDays(existing, [[dayKey, res.clock]], months),
              },
            },
          };
          await saveV2(next, k);
        })(),
        MUTEX_TIMEOUT_MS,
        'cache write',
      );
    } catch (e) {
      console.error('Failed to update prayer cache after fetch', e);
    }
  });

  return { timings: res.timings, clock: res.clock ?? DEVICE_CLOCK };
}

/**
 * Returns cache health for the given params and a count of contiguous
 * fully-stored months from now forward.
 */
export async function getCacheStatus(
  params: Omit<StoredPrayerData, 'months'>,
  now: Date = new Date(),
): Promise<{
  monthsStored: number;
  isExpired: boolean;
  daysMissingThisMonth: number;
  totalDaysCached: number;
  /** When fresh timings last landed from a provider, or null if unknown
   *  (pre-v2.7.30 entries / empty cache). */
  lastFetchedAt: string | null;
}> {
  const v2 = await loadV2();
  const k = cacheKey(params);
  const entry = v2.caches[k];

  const dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  if (!entry) {
    return {
      monthsStored: 0,
      isExpired: true,
      daysMissingThisMonth: dim,
      totalDaysCached: 0,
      lastFetchedAt: null,
    };
  }

  const currentMonthKey = getMonthKey(now);
  const currentMonthData = entry.months[currentMonthKey] ?? {};
  const daysPresentThisMonth = Object.keys(currentMonthData).length;
  const daysMissingThisMonth = Math.max(0, dim - daysPresentThisMonth);
  const isExpired = daysMissingThisMonth > 0;

  let totalDaysCached = 0;
  for (const days of Object.values(entry.months)) {
    totalDaysCached += Object.keys(days).length;
  }

  // Count consecutive fully-stored months from `now` forward.
  let count = 0;
  const d = new Date(now.getFullYear(), now.getMonth(), 1);
  for (let i = 0; i < 12; i++) {
    const mk = getMonthKey(d);
    const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    if (entry.months[mk] && Object.keys(entry.months[mk]).length >= daysInMonth) {
      count++;
    } else {
      break;
    }
    d.setMonth(d.getMonth() + 1);
  }

  return {
    monthsStored: count,
    isExpired,
    daysMissingThisMonth,
    totalDaysCached,
    lastFetchedAt: entry.lastFetchedAt ?? null,
  };
}

/**
 * Pre-fetch (and cache) the next `monthsAhead` calendar months for a given
 * (provider, lat, lng, method, school) tuple. Existing months are left intact;
 * only missing days are fetched. Other locations'\'' caches are untouched.
 *
 * Used both for the on-demand "fill the active location's cache" path AND
 * for the "warm a newly-saved location preset" path so switching presets is
 * instant.
 */
export async function refreshPrayerDataCache(
  params: Omit<StoredPrayerData, 'months'>,
  monthsAhead: number = 12,
  onProgress?: (progress: number, total: number) => void,
  /**
   * Asked between batches. Return false and the fill stops early, KEEPING
   * everything fetched so far — the write below is reached either way, so a
   * stop costs nothing and the next call picks up the days still missing.
   *
   * This exists because a full year is ~90 network rounds at four at a time,
   * and it used to run to completion whatever the user did: they connect to
   * Wi-Fi, put the phone down, and it keeps fetching in their pocket
   * (docs/design/background-power.md).
   */
  shouldContinue?: () => boolean,
): Promise<void> {
  const now = new Date();

  const v2 = await loadV2();
  const k = cacheKey(params);
  const existing: CacheEntry = v2.caches[k] ?? {
    provider: params.provider,
    latitude: params.latitude,
    longitude: params.longitude,
    calculationMethod: params.calculationMethod,
    school: params.school,
    months: {},
    lastAccessedAt: new Date().toISOString(),
  };

  /**
   * Order: TODAY FORWARD FIRST, then the earlier days of the current month.
   *
   * The naive order — day 1 of the current month onwards — spends the first
   * batches on days that have already been prayed. On the 30th of a month
   * that is 29 network rounds before the fill reaches tomorrow, and it is
   * exactly the window in which the user is looking at the "N days stored"
   * line. Worse, for a dataset provider whose published window starts today
   * (Morocco: the ministry serves one Hijri month at a time), every one of
   * those 29 misses the dataset and falls to the network rung, so the slow
   * part of the fill is also the part nobody will read.
   *
   * The past days are still fetched — the month table shows them — just
   * last.
   */
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const forward: Date[] = [];
  const backfill: Date[] = [];
  for (let i = 0; i < monthsAhead; i++) {
    const year = now.getFullYear();
    const month = now.getMonth() + i;
    const dim = new Date(year, month + 1, 0).getDate();
    for (let d = 1; d <= dim; d++) {
      const date = new Date(year, month, d);
      const monthKey = getMonthKey(date);
      const dayKey = getDayKey(date);
      if (existing.months[monthKey]?.[dayKey]) continue;
      (date < startOfToday ? backfill : forward).push(date);
    }
  }
  const datesToFetch: Date[] = [...forward, ...backfill];

  /**
   * The floor: a month of times, always.
   *
   * `shouldContinue` exists so an opportunistic year-long fill does not run
   * in someone's pocket — but it used to be able to stop after a single
   * batch, which is how a freshly-switched location could sit at "2 days
   * stored". A month ahead is not opportunistic, it is the app working
   * offline tomorrow, so the first `MIN_GUARANTEED_DAYS` are not
   * interruptible. They are a PREFIX of `datesToFetch` by construction
   * (forward days come first, ascending), so honouring the floor is just a
   * matter of not asking until we are past it.
   */
  const floorEnd = new Date(startOfToday);
  floorEnd.setDate(floorEnd.getDate() + MIN_GUARANTEED_DAYS - 1);

  if (datesToFetch.length === 0) {
    if (onProgress) onProgress(1, 1);
    return;
  }

  const concurrency = 4;
  let completed = 0;
  const months = { ...existing.months };
  const fellBack: string[] = [];
  const answered: string[] = [];
  const clocks: Array<[string, string | undefined]> = [];

  /**
   * AlAdhan answers a whole month in one request (its calendar), so where
   * the days would be asked of AlAdhan a month is asked at once: a year's
   * fill is twelve requests instead of ~365. Each day is checked as a single
   * day's answer is, and one that fails is not stored but left to the
   * day-by-day loop below, as is everything after a month that does not
   * come (offline, rate-limited). A month with a single day missing is
   * asked as that day.
   */
  let remaining = datesToFetch;
  let stopped = false;
  if (
    typeof asksAladhan === 'function' &&
    typeof fetchAladhanMonth === 'function' &&
    asksAladhan(params)
  ) {
    const byMonth = new Map<string, Date[]>();
    for (const d of datesToFetch) {
      const mk = getMonthKey(d);
      byMonth.set(mk, [...(byMonth.get(mk) ?? []), d]);
    }
    const done = new Set<string>();
    for (const mk of [...byMonth.keys()].sort()) {
      const dates = byMonth.get(mk)!;
      if (dates.length < 2) continue;
      const [y = NaN, m = NaN] = mk.split('-').map(Number);
      // Past the floor, a month is opportunistic and may be stopped.
      if (new Date(y, m - 1, 1) > floorEnd && shouldContinue && !shouldContinue()) {
        stopped = true;
        break;
      }
      let answer: Map<string, PrayerTimesResult>;
      try {
        answer = await fetchAladhanMonth(params, y, m);
      } catch (e) {
        console.warn(`AlAdhan's calendar for ${mk} did not come; filling day by day`, e);
        break;
      }
      for (const date of dates) {
        const dayKey = getDayKey(date);
        // The place's own day for the phone's (`placeCivilDay`): the same
        // date unless the date line is between them, as a single day's
        // request asks it (`aladhanDay`).
        const zone = answer.values().next().value?.timezone;
        const civil = zone ? placeCivilDay(date, { zone }) : null;
        const day = answer.get(
          civil ? getDayKey(new Date(civil.y, civil.m, civil.d)) : dayKey,
        );
        if (!day) continue;
        months[mk] = { ...(months[mk] ?? {}), [dayKey]: day.timings };
        answered.push(dayKey);
        clocks.push([dayKey, day.clock]);
        done.add(dayKey);
        completed += 1;
      }
      if (onProgress) onProgress(completed, datesToFetch.length);
      await new Promise(resolve => setTimeout(() => resolve(undefined), 100));
    }
    remaining = datesToFetch.filter(d => !done.has(getDayKey(d)));
    // Stopped by the caller: only what the floor still lacks.
    if (stopped) remaining = remaining.filter(d => d >= startOfToday && d <= floorEnd);
  }
  const floorPrefix = remaining.filter(d => d >= startOfToday && d <= floorEnd).length;

  for (let i = 0; i < remaining.length; i += concurrency) {
    const batch = remaining.slice(i, i + concurrency);
    const batchResult = await Promise.all(
      batch.map(async date => {
        try {
          const res = await fetchWithLocalLastResort({
            provider: params.provider,
            latitude: params.latitude,
            longitude: params.longitude,
            date,
            calculationMethod: params.calculationMethod,
            school: params.school,
          });
          return { date, timings: res.timings, fellBack: res.fellBack === true, clock: res.clock };
        } catch (e) {
          // Background fill failures are best-effort. warn (not error) so
          // dev builds don'\''t flash a red LogBox banner over the UI for a
          // recoverable network blip (#137).
          console.warn('Failed to fetch for date', date, e);
          return null;
        }
      }),
    );

    for (const item of batchResult) {
      if (item) {
        const monthKey = getMonthKey(item.date);
        const dayKey = getDayKey(item.date);
        if (!months[monthKey]) months[monthKey] = {};
        months[monthKey][dayKey] = item.timings;
        (item.fellBack ? fellBack : answered).push(dayKey);
        clocks.push([dayKey, item.clock]);
      }
    }

    completed += batch.length;
    if (onProgress) onProgress(completed, datesToFetch.length);

    // Between batches is the only safe place to stop: a batch is four
    // in-flight requests, and abandoning those would throw away work already
    // paid for. `break` rather than `return` — the single write below is what
    // keeps the days fetched so far, so stopping is resumable by
    // construction and nothing is lost.
    if (i + concurrency >= floorPrefix && (stopped || (shouldContinue && !shouldContinue()))) {
      break;
    }

    // Small delay to avoid hammering APIs.
    await new Promise(resolve => setTimeout(() => resolve(undefined), 100));
  }

  // Single write at the end so concurrent month-scroll writes don'\''t race.
  const v2After = await loadV2();
  const next: V2Shape = {
    caches: {
      ...v2After.caches,
      [k]: {
        provider: params.provider,
        latitude: params.latitude,
        longitude: params.longitude,
        calculationMethod: params.calculationMethod,
        school: params.school,
        months,
        lastAccessedAt: new Date().toISOString(),
        lastFetchedAt: new Date().toISOString(),
        utcOffsetMinutes: deviceUtcOffsetMinutes(),
        ...markedDays(existing.fallbackDays, fellBack, answered, months),
        // The days written since `existing` was read are in `months` (read
        // from it) or written by others under their own clocks; the slot's
        // own marks are the latest read's.
        ...clockedDays(v2After.caches[k] ?? existing, clocks, months),
      },
    },
  };
  await saveV2(next, k);
}

/**
 * The `fallbackDays` field for an entry: the marks it had, plus `add`,
 * less `clear`, and only for days the months still hold. Spread into the
 * entry — absent when nothing is marked, so an entry with no stand-ins
 * looks exactly as it did before marks existed.
 */
function markedDays(
  had: readonly string[] | undefined,
  add: readonly string[],
  clear: readonly string[],
  months: CacheEntry['months'],
): { fallbackDays?: string[] } {
  const out = new Set(Array.isArray(had) ? had : []);
  for (const d of add) out.add(d);
  for (const d of clear) out.delete(d);
  for (const d of out) {
    if (!months[d.slice(0, 7)]?.[d]) out.delete(d);
  }
  return out.size > 0 ? { fallbackDays: [...out].sort() } : {};
}

/** Days asked again per batch, and the most asked in one go. */
const FALLBACK_REFETCH_BATCH = 4;
const FALLBACK_REFETCH_MAX = 62;
const _fallbackRefetchInflight = new Map<string, Promise<number>>();

/**
 * Ask the provider again for the days this location holds from the phone's
 * own calculation (`fallbackDays`), a few at a time — today onwards first,
 * then the days behind — replacing each one the provider answers and
 * clearing its mark. A batch the provider misses entirely ends the run (the
 * phone is still offline, or the provider still down); the marks stay for
 * the next. Stops when the app goes to the background. Returns how many
 * days were replaced.
 *
 * Called when the phone is online (`usePrayerDay`'s connectivity listener).
 */
export function refetchFallbackDays(
  params: Omit<StoredPrayerData, 'months'>,
  maxDays: number = FALLBACK_REFETCH_MAX,
): Promise<number> {
  const inflightKey = JSON.stringify([params.provider, params.latitude, params.longitude, params.calculationMethod, params.school]);
  const running = _fallbackRefetchInflight.get(inflightKey);
  if (running) return running;
  const p = refetchFallbackDaysOnce(params, maxDays).finally(() => {
    _fallbackRefetchInflight.delete(inflightKey);
  });
  _fallbackRefetchInflight.set(inflightKey, p);
  return p;
}

async function refetchFallbackDaysOnce(
  params: Omit<StoredPrayerData, 'months'>,
  maxDays: number,
): Promise<number> {
  if (params.provider === 'local_adhan') return 0;
  const v2 = await loadV2();
  const entry = v2.caches[cacheKey(params)];
  const marked = (entry?.fallbackDays ?? []).filter(d => entry?.months[d.slice(0, 7)]?.[d]);
  if (marked.length === 0) return 0;
  const today = formatLocalDate(new Date());
  const order = [
    ...marked.filter(d => d >= today).sort(),
    ...marked.filter(d => d < today).sort().reverse(),
  ].slice(0, maxDays);

  let replaced = 0;
  for (let i = 0; i < order.length; i += FALLBACK_REFETCH_BATCH) {
    if (i > 0 && isAppBackgrounded()) break;
    const batch = order.slice(i, i + FALLBACK_REFETCH_BATCH);
    const answers = await Promise.all(
      batch.map(async dayKey => {
        const [y = NaN, m = NaN, d] = dayKey.split('-').map(Number);
        try {
          const res = await fetchPrayerTimesUnified({
            provider: params.provider,
            latitude: params.latitude,
            longitude: params.longitude,
            date: new Date(y, m - 1, d),
            calculationMethod: params.calculationMethod,
            school: params.school,
          });
          return { dayKey, timings: res.timings, clock: res.clock };
        } catch (quietError) {
          quiet('prayer/prayerStorage', quietError);
          return null;
        }
      }),
    );
    const got = answers.filter(
      (a): a is { dayKey: string; timings: TimingsMap; clock: string | undefined } => a != null,
    );
    if (got.length === 0) break;
    await queueCacheWrite('fallback refetch', async () => {
      const now = await loadV2();
      const k = cacheKey(params);
      const current = now.caches[k];
      if (!current) return;
      const months = { ...current.months };
      for (const { dayKey, timings } of got) {
        const mk = dayKey.slice(0, 7);
        if (!months[mk]?.[dayKey]) continue; // dropped meanwhile; not brought back
        months[mk] = { ...months[mk], [dayKey]: timings };
      }
      await saveV2(
        {
          caches: {
            ...now.caches,
            [k]: {
              ...current,
              months,
              fallbackDays: undefined,
              lastFetchedAt: new Date().toISOString(),
              utcOffsetMinutes: deviceUtcOffsetMinutes(),
              ...markedDays(current.fallbackDays, [], got.map(a => a.dayKey), months),
              ...clockedDays(
                current,
                got.filter(a => months[a.dayKey.slice(0, 7)]?.[a.dayKey] === a.timings).map(a => [a.dayKey, a.clock] as const),
                months,
              ),
            },
          },
        },
        k,
      );
    });
    replaced += got.length;
  }
  return replaced;
}

/** Run a cache write after every write queued before it (the write mutex). */
function queueCacheWrite(label: string, write: () => Promise<void>): Promise<void> {
  const run = _writeMutex.then(async () => {
    try {
      await withTimeout(write(), MUTEX_TIMEOUT_MS, label);
    } catch (e) {
      console.warn(`prayerStorage: ${label} failed`, e);
    }
  });
  _writeMutex = run;
  return run;
}

/**
 * DROP ONE LOCATION'S STORED MONTHS — issue #56.
 *
 * Not the slot: the slot remembers which location it is and when it was
 * last touched, and a location whose rows are wrong is still a location.
 * The months go, the entry stays, and the next load refills it under the
 * rule now in force.
 *
 * Only this location, and that restraint is the point. A slot holds times
 * in the local clock of ITS coordinates — flying to Casablanca changes
 * this device's offset and changes nothing at all about the Stockholm
 * table stored beside it. Emptying every slot on a shift would make an
 * aeroplane cost a traveller their whole offline year.
 */
export async function dropStoredMonths(
  params: Omit<StoredPrayerData, 'months'>,
): Promise<boolean> {
  let dropped = false;
  try {
    await withTimeout(
      (async () => {
        const v2 = await loadV2();
        const k = cacheKey(params);
        const entry = v2.caches[k];
        if (!entry || Object.keys(entry.months).length === 0) return;
        const next: V2Shape = {
          caches: {
            ...v2.caches,
            [k]: {
              ...entry,
              months: {},
              fallbackDays: undefined,
              // Emptied: the next fill names the slot's clock afresh.
              clock: undefined,
              dayClocks: undefined,
              // The offset the empty entry now stands for, so the next
              // load does not read the drop as another shift.
              utcOffsetMinutes: deviceUtcOffsetMinutes(),
            },
          },
        };
        await saveV2Once(next);
        dropped = true;
      })(),
      MUTEX_TIMEOUT_MS,
      'drop months',
    );
  } catch (e) {
    console.warn('prayerStorage: dropStoredMonths failed', e);
  }
  return dropped;
}

/**
 * Re-fetch days this location already has — issue #56.
 *
 * `refreshPrayerDataCache` fills GAPS: every day already stored is skipped,
 * which is right for a pre-fill and useless for a repair. When the stored
 * rows are the problem, the only refresh worth the name is one that throws
 * them away first. Bounded to the months asked for, because this is a
 * button somebody pressed rather than a background fill.
 */
export async function refetchStoredMonths(
  params: Omit<StoredPrayerData, 'months'>,
  monthKeys: readonly string[],
): Promise<void> {
  try {
    await withTimeout(
      (async () => {
        const v2 = await loadV2();
        const k = cacheKey(params);
        const entry = v2.caches[k];
        if (!entry) return;
        const months = { ...entry.months };
        let touched = false;
        for (const monthKey of monthKeys) {
          if (months[monthKey]) {
            delete months[monthKey];
            touched = true;
          }
        }
        if (!touched) return;
        await saveV2Once({
          caches: {
            ...v2.caches,
            [k]: {
              ...entry,
              months,
              fallbackDays: undefined,
              dayClocks: undefined,
              ...markedDays(entry.fallbackDays, [], [], months),
              ...clockedDays(entry, [], months),
            },
          },
        });
      })(),
      MUTEX_TIMEOUT_MS,
      'refetch months',
    );
  } catch (e) {
    console.warn('prayerStorage: refetchStoredMonths failed', e);
  }
}

/** The `YYYY-MM` key a date belongs to, for callers naming a month. */
export function monthKeyOf(date: Date): string {
  return getMonthKey(date);
}

/**
 * Drop every cache slot whose coordinates are within `radiusDeg` of the given
 * point — used by the city registry to evict a city's prayer-times cache when
 * its retention window lapses (a pass-through city a day after you left, a
 * city you'd settled in a week after). Best-effort and self-contained: a
 * failure here never affects the times currently on screen. No-op if nothing
 * matches. Returns the number of slots removed.
 *
 * `radiusDeg` defaults to 0.05° (~5.5 km) so it catches every 2-decimal
 * cacheKey slot that belongs to the same city anchor without touching a
 * neighbouring city.
 */
export async function purgeCachesNear(
  latitude: number,
  longitude: number,
  radiusDeg: number = 0.05,
): Promise<number> {
  let removed = 0;
  try {
    await withTimeout(
      (async () => {
        const v2 = await loadV2();
        const caches = { ...v2.caches };
        for (const [key, entry] of Object.entries(v2.caches)) {
          if (
            Math.abs(entry.latitude - latitude) <= radiusDeg &&
            Math.abs(entry.longitude - longitude) <= radiusDeg
          ) {
            delete caches[key];
            removed += 1;
          }
        }
        if (removed > 0) {
          await saveV2Once({ caches });
        }
      })(),
      MUTEX_TIMEOUT_MS,
      'purge near',
    );
  } catch (e) {
    console.warn('prayerStorage: purgeCachesNear failed', e);
  }
  return removed;
}

/** Minimum gap between automatic full 12-month syncs (1 hour). */
const FULL_SYNC_COOLDOWN_MS = 60 * 60 * 1000;
const _lastFullSyncAttemptByKey = new Map<string, number>();

/**
 * Run a full 12-month background sync only if:
 *  - The cache for these params has fewer than 12 months stored, AND
 *  - At least FULL_SYNC_COOLDOWN_MS have passed since the last attempt
 *    for the SAME params (other locations are tracked independently so
 *    switching back triggers a sync if needed).
 *
 * Returns true if a sync was kicked off.
 */
/**
 * Whether the app is in the background right now.
 *
 * Read at the moment it is asked rather than subscribed: this file is a
 * store, not a component, and a listener here would outlive every caller.
 */
function isAppBackgrounded(): boolean {
  try {
    return AppState.currentState === 'background';
  } catch (quietError) {
    quiet('prayer/prayerStorage', quietError);
    return false;
  }
}

export async function maybeFullSyncOnWifi(
  params: Omit<StoredPrayerData, 'months'>,
): Promise<boolean> {
  await awaitMethodCurrency();
  const k = cacheKey(params);
  const now = Date.now();
  const last = _lastFullSyncAttemptByKey.get(k) ?? 0;
  if (now - last < FULL_SYNC_COOLDOWN_MS) return false;
  const status = await getCacheStatus(params);
  if (status.monthsStored >= 12) return false;
  _lastFullSyncAttemptByKey.set(k, now);
  // Stop when the user leaves. This is opportunistic prefetching — a year of
  // times they may never scroll to — and it has no business running in
  // someone's pocket. Whatever it managed is kept, and the next Wi-Fi
  // connection continues from there.
  refreshPrayerDataCache(params, 12, undefined, () => !isAppBackgrounded()).catch(
    e => console.warn('WiFi-triggered 12-month sync failed:', e),
  );
  return true;
}

/**
 * Reset the in-memory cooldown so the next call to `maybeFullSyncOnWifi`
 * fires immediately. Used by tests and by the "I switched location and want
 * a fresh sync now" path in the settings screen. Process-local — does not
 * touch persisted state.
 */
export function resetFullSyncCooldown(): void {
  _lastFullSyncAttemptByKey.clear();
}
