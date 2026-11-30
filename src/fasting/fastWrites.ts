/**
 * THE ONE WRITER for the fasting store (docs/ramadan-excused-plan.md §4.5).
 *
 * The Log, the fast check on Today, the notification's "Fasted" / "Not
 * fasted" and the excused-days link all write through here. It was the
 * Log's own `persistFasts` and the Fasting screen's own copy of the key —
 * two writers, each with its own idea of what the store held.
 *
 * Every change reads the store STRICTLY first and writes what it read plus
 * the change. So a writer with no screen mounted (a notification's handler)
 * is as safe as one with the whole record in hand, and a store that cannot
 * be read is never replaced by "nothing plus this tap": the change is
 * refused instead (`null`), which is the rule the journal's writers keep
 * (`__tests__/journalNeverOverwrittenBlind.test.ts`).
 *
 * Changes are serialised: two taps in quick succession are two
 * read-change-write rounds, the second reading what the first wrote.
 * The encrypted write itself wakes sync (`durableWrite.onDurableWrite`).
 */
import { durableEncryptedGet, durableEncryptedSet } from '../storage/durableWrite';
import { FASTING_KEY, primePractice } from '../practice/practiceStore';
import { quiet } from '../utils/quiet';
import { retireFastLogAlert } from '../notifications/ramadanAlertIds';
import {
  coerceFastEntries,
  deleteFastEntry,
  markFasted,
  markNotFasted,
  type FastEntry,
  type FastType,
} from './fasting';

let chain: Promise<unknown> = Promise.resolve();

/**
 * Apply `change` to the stored fasts. Resolves to what was written, the
 * store unchanged when `change` changed nothing, or null when the store
 * could not be read or the write failed — in which case nothing changed.
 */
export function changeFasts(
  change: (current: FastEntry[]) => FastEntry[],
): Promise<FastEntry[] | null> {
  const run = chain.then(async () => {
    let current: FastEntry[];
    try {
      const raw = await durableEncryptedGet(FASTING_KEY, { strict: true });
      current = raw ? coerceFastEntries(JSON.parse(raw)) : [];
    } catch (quietError) {
      quiet('fasting/fastWrites', quietError);
      return null;
    }
    const next = change(current);
    if (next === current) return current;
    // Published before the write, as the journal's writers do: every
    // surface shows the change at once, and is put back if it fails.
    primePractice({ fasts: next });
    try {
      await durableEncryptedSet(FASTING_KEY, JSON.stringify(next));
      return next;
    } catch (e) {
      console.warn('fastWrites: write failed', e);
      primePractice({ fasts: current });
      return null;
    }
  });
  chain = run.catch(() => undefined);
  return run;
}

/** Record `date` as fasted. */
export function writeFasted(date: string, type: FastType): Promise<FastEntry[] | null> {
  return changeFasts(cur => markFasted(cur, date, type)).then(r => retired(date, r));
}

/** A day recorded either way: its "log the fast" notice is answered. */
function retired(date: string, written: FastEntry[] | null): FastEntry[] | null {
  if (written) void retireFastLogAlert(date);
  return written;
}

/** Record a Ramadan `date` as not fasted (owed). */
export function writeNotFasted(date: string, via?: 'excused'): Promise<FastEntry[] | null> {
  return changeFasts(cur => markNotFasted(cur, date, via)).then(r => retired(date, r));
}

/** Clear whatever `date` says about its fast. */
export function writeFastCleared(date: string): Promise<FastEntry[] | null> {
  return changeFasts(cur => deleteFastEntry(cur, date));
}

/** For tests: forget the queue. */
export function _resetFastWrites(): void {
  chain = Promise.resolve();
}
