/**
 * The link's writes (docs/ramadan-excused-plan.md §4.7, T14), through the
 * one fasting writer (`fasting/fastWrites.ts`): days added as fasts to make
 * up (`missed: true, via: 'excused'`), and rows it added that no period
 * touches any more taken away. A row changed by hand is never touched.
 */
import { changeFasts } from '../fasting/fastWrites';
import { deleteFastEntry, markNotFasted, type FastEntry } from '../fasting/fasting';
import type { ExcusedStore } from './excused';
import { excusedRowsToClear } from './excusedRamadan';

/** Add the ticked days as Ramadan fasts to make up. */
export function addExcusedFasts(dates: readonly string[]): Promise<FastEntry[] | null> {
  if (dates.length === 0) return Promise.resolve(null);
  return changeFasts(cur => dates.reduce((acc, d) => markNotFasted(acc, d, 'excused'), cur));
}

/** Clear what the link added that no live period touches now (after an edit or a removal). */
export function clearStaleExcusedFasts(store: ExcusedStore): Promise<FastEntry[] | null> {
  return changeFasts(cur => {
    const stale = excusedRowsToClear(store, cur);
    return stale.length === 0 ? cur : stale.reduce((acc, d) => deleteFastEntry(acc, d), cur);
  });
}
