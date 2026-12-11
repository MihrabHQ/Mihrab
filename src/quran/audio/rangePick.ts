/**
 * Choosing a range's end by tapping the page.
 *
 * In the ayah sheet's Play section, "Pick the end on the page" closes the
 * sheet and waits here. The next ayah tapped in the same surah is the
 * other end: the sheet opens on it with the range filled in, whichever of
 * the two came first on the page. Nobody has to know that the passage
 * they are learning runs from 23 to 31.
 *
 * A module store rather than reader state because the sheet has three
 * hosts (the phone reader, the spread reader, the translation view) and
 * the wait has to survive the sheet being unmounted between the two taps.
 * It lapses by itself: a wait nobody finished must not turn some tap an
 * hour later into a range.
 */
import { useSyncExternalStore } from 'react';

/**
 * What the range is wanted for: to be played (the Play section), or to be
 * marked as memorised (#157: "Memorised from here to…" in the Hifz rows —
 * a stretch in the middle of a surah, marked without typing its numbers
 * and without leaving the page).
 */
export type RangePickPurpose = 'play' | 'hifz';

export type RangePick = { surah: number; from: number; at: number; purpose: RangePickPurpose };

/** How long the page waits for the second tap. */
export const RANGE_PICK_MS = 2 * 60 * 1000;

let pending: RangePick | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function set(next: RangePick | null): void {
  pending = next;
  if (timer) clearTimeout(timer);
  timer = next ? setTimeout(() => set(null), RANGE_PICK_MS) : null;
  listeners.forEach(l => l());
}

/** Wait for the range's other end, starting from this ayah. */
export function startRangePick(surah: number, from: number, purpose: RangePickPurpose = 'play'): void {
  set({ surah, from, at: Date.now(), purpose });
}

export function cancelRangePick(): void {
  if (pending) set(null);
}

/**
 * The sheet opened on an ayah: if a pick is waiting in this surah, this is
 * its other end. Returns the range in page order and ends the wait. A tap
 * in another surah leaves the wait as it is — the reader turned a page to
 * look at something — and returns nothing.
 */
export function takeRangePick(surah: number, ayah: number): { from: number; to: number; purpose: RangePickPurpose } | null {
  const p = pending;
  if (!p || p.surah !== surah) return null;
  set(null);
  return { from: Math.min(p.from, ayah), to: Math.max(p.from, ayah), purpose: p.purpose };
}

export function getRangePick(): RangePick | null {
  return pending;
}

export function useRangePick(): RangePick | null {
  return useSyncExternalStore(
    l => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getRangePick,
    getRangePick,
  );
}
