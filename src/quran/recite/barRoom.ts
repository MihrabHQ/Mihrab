/**
 * The room a listening bar takes at the foot of the muṣḥaf
 * (docs/quran-recite-uses-plan.md §4.5.1: the bar takes the place of the
 * page slider — it never lies over a line of the page).
 *
 * The bars are drawn by the screen, over the reader; the reader is what
 * lays the page out. A bar reports its measured height here and the reader
 * gives it that room in place of the slider, so the page (and, where the
 * page scrolls — landscape, large text — its last lines) ends above the bar.
 */
import { useSyncExternalStore } from 'react';

let height = 0;
const listeners = new Set<() => void>();

export function setReciteBarHeight(h: number): void {
  const next = Math.max(0, Math.round(h));
  if (next === height) return;
  height = next;
  listeners.forEach(l => l());
}

/** 0 when no bar is up. */
export function useReciteBarHeight(): number {
  return useSyncExternalStore(
    l => {
      listeners.add(l);
      return () => { listeners.delete(l); };
    },
    () => height,
    () => height,
  );
}
