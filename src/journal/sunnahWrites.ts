/**
 * Writing the sunnah record from a surface that does not hold it — Today's
 * long press. The Log writes its own copy, as it always has.
 *
 * The rules are the fasting writer's (`fasting/fastWrites.ts`): the store is
 * read STRICTLY first and what is written is what was read plus the change,
 * so a store that cannot be read is never replaced by "nothing plus this
 * tap"; and changes are serialised, so two taps are two rounds.
 */
import { durableEncryptedGet, durableEncryptedSet } from '../storage/durableWrite';
import { primePractice, SUNNAH_KEY } from '../practice/practiceStore';
import { quiet } from '../utils/quiet';
import { coerceSunnahLog, setSunnah, type SunnahDay, type SunnahLog } from './sunnah';

let chain: Promise<unknown> = Promise.resolve();

/** Change one day. Resolves to what was written, or null when nothing was. */
export function writeSunnah(date: string, patch: Partial<SunnahDay>): Promise<SunnahLog | null> {
  const run = chain.then(async () => {
    let current: SunnahLog;
    try {
      const raw = await durableEncryptedGet(SUNNAH_KEY, { strict: true });
      current = raw ? coerceSunnahLog(JSON.parse(raw)) : {};
    } catch (e) {
      quiet('journal/sunnahWrites', e);
      return null;
    }
    const next = setSunnah(current, date, patch);
    primePractice({ sunnah: next });
    try {
      await durableEncryptedSet(SUNNAH_KEY, JSON.stringify(next));
      return next;
    } catch (e) {
      console.warn('sunnahWrites: write failed', e);
      primePractice({ sunnah: current });
      return null;
    }
  });
  chain = run.catch(() => undefined);
  return run;
}

/** For tests: forget the queue. */
export function _resetSunnahWrites(): void {
  chain = Promise.resolve();
}
