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
import { noted, quiet } from '../utils/quiet';
import {
  addPeriod,
  coerceExcused,
  EMPTY_EXCUSED,
  EXCUSED_PRAYERS,
  editPeriod,
  alertsPausedFn,
  excusedFnFor,
  hasOverlap,
  NEVER_EXCUSED,
  removePeriod,
  setExcusedPrefs,
  setPeriodScope,
  turnOff,
  turnOn,
  untangle,
  type ExcusedFn,
  type ExcusedScope,
  type ExcusedStore,
  type Slot,
} from './excused';
import type { JournalPrayer } from '../journal/journal';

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
    const changed = change(current);
    // An overlap a sync brought in is mended by the next write (`untangle`).
    const healed = untangle(changed.periods, nowIso());
    const next = healed === changed.periods ? changed : { ...changed, periods: healed };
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
  chain = run.catch(noted('excused/excusedStore'));
  return run;
}

const nowIso = () => new Date().toISOString();

/**
 * After a write (here, or a sync's — `snapshotStore` calls this too):
 * - the check-in follows the open period (T13): scheduled, moved, or
 *   cancelled;
 * - the widgets are told when logging is paused, and the prayer alerts are
 *   written again so an excused prayer's has no "Log prayer" (T16). Without
 *   this a switch made on the Log waited for the next visit to Today.
 *
 * Asked for lazily, so the pure tests of this store load no notification or
 * widget code.
 */
export function afterChange(store: ExcusedStore): void {
  // A sync that brought two overlapping periods: one write mends it, and
  // that write comes back here with nothing left to mend.
  if (hasOverlap(store.periods)) void changeExcused(s => s);
  try {
    const { rescheduleExcusedCheckIn } =
      require('../notifications/excusedCheckIn') as typeof import('../notifications/excusedCheckIn');
    void rescheduleExcusedCheckIn(store).catch(noted('excused/excusedStore'));
  } catch (quietError) {
    quiet('excused/excusedStore', quietError);
  }
  resyncSurfaces();
}

let resyncing: Promise<void> | null = null;
let resyncAgain = false;

/**
 * The widget payload and the prayer alerts, written again from storage.
 * One run at a time: a change while one is under way asks for one more
 * after it, so a burst of edits costs two runs, not one per edit.
 */
function resyncSurfaces(): void {
  if (resyncing) {
    resyncAgain = true;
    return;
  }
  resyncing = (async () => {
    do {
      resyncAgain = false;
      try {
        const { republishWidgetPayload } =
          require('../widget/republishWidgetPayload') as typeof import('../widget/republishWidgetPayload');
        await republishWidgetPayload('practice').catch(() => false);
        const { resyncPrayerAlertsFromStorage } =
          require('../notifications/afterUpdate') as typeof import('../notifications/afterUpdate');
        await resyncPrayerAlertsFromStorage().catch(() => false);
      } catch (quietError) {
        quiet('excused/excusedStore', quietError);
      }
    } while (resyncAgain);
  })().finally(() => {
    resyncing = null;
  });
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

/** What a period excuses — the Ramadan question's answer. */
export function setExcusedScope(id: string, scope: ExcusedScope): Promise<ExcusedStore | null> {
  return changeExcused(s => {
    const periods = setPeriodScope(s.periods, id, scope, nowIso());
    return periods === s.periods ? s : { ...s, periods };
  });
}

/** The opt-in, the check-in days and the alert pause, which travel together. */
export function setExcusedPreferences(
  patch: Partial<Pick<ExcusedStore, 'enabled' | 'checkInDays' | 'pauseAlerts'>>,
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
/**
 * The prayers whose alerts are paused, for the scheduler (`alertsPausedFn`).
 * Lenient the safe way: a store that cannot be read pauses nothing, so the
 * adhan still comes.
 */
export async function storedAlertsPausedFn(): Promise<ExcusedFn> {
  try {
    return alertsPausedFn(await readExcusedStrict());
  } catch (quietError) {
    quiet('excused/excusedStore', quietError);
    return NEVER_EXCUSED;
  }
}

export async function storedExcusedFn(options: { strict?: boolean } = {}): Promise<ExcusedFn> {
  if (options.strict) return excusedFnFor(await readExcusedStrict());
  try {
    return excusedFnFor(await readExcusedStrict());
  } catch (quietError) {
    quiet('excused/excusedStore', quietError);
    return NEVER_EXCUSED;
  }
}

/**
 * Whether an alert for `prayer` on `date` offers "Log prayer" (T16): not for
 * a prayer inside an excused period. Anything that is not one of the five,
 * or a date that is not a day, offers it as before — the question only
 * takes the button away, never adds one.
 */
export async function logOfferedFor(prayer: string, date: unknown): Promise<boolean> {
  if (!(EXCUSED_PRAYERS as readonly string[]).includes(prayer)) return true;
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return true;
  return !(await storedExcusedFn())(date, prayer as JournalPrayer);
}
