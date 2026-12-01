/**
 * THE ONE WRITER for excused periods (docs/ramadan-excused-plan.md §4.6).
 *
 * Encrypted (`durableEncryptedSet`), like the journal; its preferences live
 * inside it and NOT in the settings blob, which is plaintext and feeds the
 * crash report's whitelist. Nothing from here is ever handed to the crash
 * recorder (`__tests__/excusedNeverInCrashReport.test.ts`).
 *
 * Every change reads the store STRICTLY first and writes what it read plus
 * the change — the fasting writer's rule (`fasting/fastWrites.ts`): a store
 * that cannot be read is never replaced by "nothing plus this tap", the
 * change is refused (`null`). Changes are serialised. The value is
 * published through `primePractice` before the write lands, so every
 * reader of the practice store sees it at once, and put back if the write
 * fails. The encrypted write wakes sync (`sync/recordChanged.ts`).
 *
 * Reading is the practice store's: `loadPractice().excused`, or the
 * `excused` of `usePracticeHistory()`.
 */
import { durableEncryptedGet, durableEncryptedSet } from '../storage/durableWrite';
import { EXCUSED_KEY, primePractice } from '../practice/practiceStore';
import { quiet } from '../utils/quiet';
import {
  addPeriod,
  coerceExcused,
  EMPTY_EXCUSED,
  editPeriod,
  excusedFnFor,
  NEVER_EXCUSED,
  removePeriod,
  setExcusedPrefs,
  turnOff,
  turnOn,
  type ExcusedFn,
  type ExcusedStore,
  type Slot,
} from './excused';

let chain: Promise<unknown> = Promise.resolve();

/** The store as it is on disk, strictly: throws when it exists and cannot be read. */
export async function readExcusedStrict(): Promise<ExcusedStore> {
  const raw = await durableEncryptedGet(EXCUSED_KEY, { strict: true });
  return raw ? coerceExcused(JSON.parse(raw)) : EMPTY_EXCUSED;
}

/**
 * Apply `change` to the stored periods and preferences. Resolves to what
 * was written, the store unchanged when `change` changed nothing, or null
 * when the store could not be read or the write failed — nothing changed.
 */
export function changeExcused(
  change: (current: ExcusedStore) => ExcusedStore,
): Promise<ExcusedStore | null> {
  const run = chain.then(async () => {
    let current: ExcusedStore;
    try {
      current = await readExcusedStrict();
    } catch (quietError) {
      quiet('excused/excusedStore', quietError);
      return null;
    }
    const next = change(current);
    if (next === current) return current;
    primePractice({ excused: next });
    try {
      await durableEncryptedSet(EXCUSED_KEY, JSON.stringify(next));
      afterChange(next);
      return next;
    } catch (e) {
      console.warn('excusedStore: write failed', e);
      primePractice({ excused: current });
      return null;
    }
  });
  chain = run.catch(() => undefined);
  return run;
}

const nowIso = () => new Date().toISOString();

/**
 * After a write: the check-in follows the open period (T13) — scheduled,
 * moved, or cancelled. Asked for lazily, so the pure tests of this store
 * load no notification code.
 */
export function afterChange(store: ExcusedStore): void {
  try {
    const { rescheduleExcusedCheckIn } =
      require('../notifications/excusedCheckIn') as typeof import('../notifications/excusedCheckIn');
    void rescheduleExcusedCheckIn(store).catch(() => undefined);
  } catch (quietError) {
    quiet('excused/excusedStore', quietError);
  }
}

/** Switch on from `from` (already on: unchanged). */
export function switchExcusedOn(from: Slot): Promise<ExcusedStore | null> {
  return changeExcused(s => {
    const periods = turnOn(s.periods, from, nowIso());
    return periods === s.periods ? s : { ...s, periods };
  });
}

/** Switch off at `to`, the first prayer that is not excused (every open period). */
export function switchExcusedOff(to: Slot): Promise<ExcusedStore | null> {
  return changeExcused(s => {
    const periods = turnOff(s.periods, to, nowIso());
    return periods === s.periods ? s : { ...s, periods };
  });
}

/** Change one period's ends. */
export function editExcusedPeriod(
  id: string,
  ends: { from: Slot; to: Slot | null },
): Promise<ExcusedStore | null> {
  return changeExcused(s => {
    const periods = editPeriod(s.periods, id, ends, nowIso());
    return periods === s.periods ? s : { ...s, periods };
  });
}

/** Add a past period. */
export function addExcusedPeriod(from: Slot, to: Slot): Promise<ExcusedStore | null> {
  return changeExcused(s => {
    const periods = addPeriod(s.periods, from, to, nowIso());
    return periods === s.periods ? s : { ...s, periods };
  });
}

/** Remove one period (a tombstone, so the removal travels). */
export function removeExcusedPeriod(id: string): Promise<ExcusedStore | null> {
  return changeExcused(s => {
    const periods = removePeriod(s.periods, id, nowIso());
    return periods === s.periods ? s : { ...s, periods };
  });
}

/** The opt-in and the check-in days, which travel together. */
export function setExcusedPreferences(
  patch: Partial<Pick<ExcusedStore, 'enabled' | 'checkInDays'>>,
): Promise<ExcusedStore | null> {
  return changeExcused(s => setExcusedPrefs(s, patch, nowIso()));
}

/** Keep this store on this device only (not synced or backed up, either way). */
export function setExcusedThisDeviceOnly(value: boolean): Promise<ExcusedStore | null> {
  return changeExcused(s => (s.thisDeviceOnly === value ? s : { ...s, thisDeviceOnly: value }));
}

/** For tests: forget the queue. */
export function _resetExcusedWrites(): void {
  chain = Promise.resolve();
}

/**
 * "Is the fast of this day excused" from the stored periods (§4.7, T14),
 * for the Ramadan notices. Lenient, like `storedExcusedFn`.
 */
export async function storedFastExcusedFn(): Promise<(date: string) => boolean> {
  try {
    const { fastExcusedFn } = require('./excusedRamadan') as typeof import('./excusedRamadan');
    return fastExcusedFn(await readExcusedStrict());
  } catch (quietError) {
    quiet('excused/excusedStore', quietError);
    return () => false;
  }
}

/**
 * The predicate from the stored periods, for a path that has just read the
 * journal from disk and has no practice store to hand (a notification
 * scheduler, the end-of-day action). Lenient: a store that cannot be read
 * excuses nothing — every prayer is asked about, as before this existed.
 * `strict` throws instead, for a writer that fills prayers in.
 */
export async function storedExcusedFn(options: { strict?: boolean } = {}): Promise<ExcusedFn> {
  if (options.strict) return excusedFnFor(await readExcusedStrict());
  try {
    return excusedFnFor(await readExcusedStrict());
  } catch (quietError) {
    quiet('excused/excusedStore', quietError);
    return NEVER_EXCUSED;
  }
}
