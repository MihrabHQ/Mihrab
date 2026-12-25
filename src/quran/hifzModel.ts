/**
 * A hifz plan: what it holds, its limits, and the days it counts in.
 */
import type { Removal } from './quranTypes';

/** How a recitation from memory went. */
export type HifzGrade = 'again' | 'fine' | 'fluent';

export type HifzReview = { at: number; grade: HifzGrade };

export type HifzPortion = {
  id: string;
  /** Absolute ayah indices (`ayahIndexOf`, 1-based), both inclusive. */
  start: number;
  end: number;
  /** Epoch ms it was marked memorised. */
  memorisedAt: number;
  /** Epoch ms of the last change, for the merge. */
  updatedAt: number;
  /**
   * Epoch ms the SCHEDULE alone was last moved by the app rather than by
   * the reader: the rota laid again, the cycle changed, a pause ended.
   *
   * Those used to restamp `updatedAt`, and a portion stamped after its
   * removal outranks the removal (`removedAfter`) — the rule that lets a
   * recitation survive a removal made on another device. So a range taken
   * out on one device came back when another device, before the two
   * synced, merely added stock and laid the rota again (#157). A day that
   * the app moved is not the reader saying the portion is held: it gets
   * this stamp, `updatedAt` is left alone, and between two copies of one
   * `updatedAt` the later-laid one is the schedule (`mergeHifz`).
   */
  laidAt?: number;
  /** Days between the last recitation and the next; the schedule's step. */
  interval: number;
  /** The day it is next due, local `YYYY-MM-DD`. */
  due: string;
  /** The last recitations, newest last; kept to `REVIEWS_KEPT`. */
  reviews: HifzReview[];
  /**
   * The ayahs (absolute indices) marked "missed" in the last sitting, if
   * any: the next read-over shows them, and the portion counts as weak
   * until a sitting without one.
   */
  missed?: number[];
};

/** The cycle, in days: the longest any portion waits. 3 to 60; the page offers `HIFZ_CAPS`. */
export type HifzCap = number;

export type HifzState = {
  portions: HifzPortion[];
  /** Portions the reader took away, with the time — a tombstone, as for bookmarks. */
  removed?: Removal[];
  /** No portion waits longer than this many days between recitations. */
  cap?: HifzCap;
  /**
   * How many PAGES a day's revision asks for before the rest wait for
   * tomorrow (`hifzPages.ts`). It was a count of portions while a portion
   * could be a whole surah; the stored number is read as pages now.
   */
  budget?: number;
  /**
   * The weekdays the reader recites on (0 Sunday … 6 Saturday), when not
   * every day. The rota's shares fall on these days only, and the amount
   * that follows the stock is sized for them; a day off is never "missed".
   */
  days?: number[];
  /**
   * Which lay-out of the old stock this state has had (`ensureLaid`): 1
   * once stock laid out the old way has been put in the order of the
   * muṣḥaf — and the reader has yet to be told; 2 when there is nothing
   * to tell (they were told, or it was in order from the start).
   */
  laid?: number;
  /**
   * Revision paused since this day: nothing is asked for, nothing falls
   * behind, and on resuming every date moves on by the days away.
   */
  pausedAt?: string;
  /** When cap or budget last changed, for the merge. */
  prefsUpdatedAt?: number;
  /**
   * Written by a build that knows `days` and `pausedAt` (2). A copy
   * without it came through a build that does not: that build drops the
   * two fields from whatever it writes, so their absence there says
   * nothing — see `mergeHifz`.
   */
  rev?: number;
};

/** The revision this build writes (`HifzState.rev`). */
export const HIFZ_REV = 2;

export const HIFZ_INTERVALS = [1, 3, 7, 14, 30] as const;

export const HIFZ_DEFAULT_CAP: HifzCap = 30;

export const HIFZ_CAPS: readonly HifzCap[] = [7, 10, 14, 20, 30];

export const HIFZ_MIN_CAP = 3;

export const HIFZ_MAX_CAP = 60;

/** Pages a day, at most: a seven-day cycle of the whole Qur'an is 87. */
export const HIFZ_MAX_BUDGET = 100;

/**
 * Nothing reads further back than the last recitation and today's. Thirty
 * of them on each of 700 portions was 400 KB in a blob that is synced
 * whole.
 */
export const REVIEWS_KEPT = 3;

export const MISSED_KEPT = 60;

export const EMPTY_HIFZ: HifzState = { portions: [] };

// ── Days ─────────────────────────────────────────────────────────────

/**
 * The Hifz day turns at 03:00, not at midnight: a recitation after the
 * night prayer, at half past twelve, belongs to the evening it was made
 * in — it is that day's revision done, not tomorrow's begun.
 */
export const HIFZ_DAY_TURNS_AT = 3;

const key = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** The Hifz day of an instant, `YYYY-MM-DD`: the local calendar day, turning at 03:00. */
export function dayOf(ms: number): string {
  const d = new Date(ms);
  d.setHours(d.getHours() - HIFZ_DAY_TURNS_AT);
  return key(d);
}

/** `days` calendar days after a day key. */
export function addDays(day: string, days: number): string {
  const [y = NaN, m = NaN, d = NaN] = day.split('-').map(Number);
  return key(new Date(y, m - 1, d + days));
}

/** Whole days from `a` to `b` (negative when `b` is earlier). */
export function daysBetween(a: string, b: string): number {
  const [ay = NaN, am = NaN, ad] = a.split('-').map(Number);
  const [by = NaN, bm = NaN, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 864e5);
}

// ── The schedule ─────────────────────────────────────────────────────

export function capOf(state: HifzState): HifzCap {
  return state.cap ?? HIFZ_DEFAULT_CAP;
}

/** The ladder for a cycle: 1, 3, 7, 14, 30 as far as the cycle goes, and the cycle itself on top. */
export function intervalSteps(cap: HifzCap): number[] {
  return [...HIFZ_INTERVALS.filter(d => d < cap), cap];
}
