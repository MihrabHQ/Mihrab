/**
 * A Hifz review on the muṣḥaf page (D10, docs/quran-recite-uses-plan.md
 * §4.5.4): while the reader holds "Hold to see", the page is drawn whole.
 * Set by the review bar (recite/mushafReview.tsx), read by the reader core
 * (mushafReaderCore.tsx), which are not parent and child.
 */
import { useSyncExternalStore } from 'react';

let held = false;
const listeners = new Set<() => void>();

export function setPageReviewHold(on: boolean): void {
  if (on === held) return;
  held = on;
  listeners.forEach(l => l());
}

export function usePageReviewHold(): boolean {
  return useSyncExternalStore(
    l => {
      listeners.add(l);
      return () => { listeners.delete(l); };
    },
    () => held,
    () => held,
  );
}
