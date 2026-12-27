/**
 * The fast check beside Maghrib on Today (docs/ramadan-excused-plan.md T6):
 * on which days it shows, and what a tap does at each moment. Pure.
 *
 *   shown       on a Ramadan day of the card, today or before it — never
 *               on a day still to come, never on the pending day (the day
 *               after the 29th before the user has said whether it is
 *               Eid), and never while an excused period covers the day
 *               (`excused`, T14)
 *   before      today, before Maghrib: the fast is not over. A tap can
 *               only say "Not fasting today"
 *   after       today, from Maghrib: a tap marks the day fasted
 *   past        an earlier day: a tap asks fasted or not fasted
 *
 * A second tap on a day already marked, either way, un-marks it.
 *
 * WHICH DAY. The card's day — the same day as the prayer check beside it,
 * at every hour (`journal/quickLog.ts`). A fast belongs to the civil date
 * of its daylight, and the check after Maghrib is on that date's card.
 */
import type { RamadanOptions } from './ramadanSettings';
import { daysBetween, ramadanDayOfDate, ramadanYearFor } from './ramadanYear';
import { gregorianToHijri } from '../hijri/convert';
import type { FastState } from '../fasting/fasting';

export type FastCheckMode = 'before' | 'after' | 'past';

export type FastCheckTap =
  | { kind: 'clear' }
  | { kind: 'fasted' }
  | { kind: 'ask'; answers: readonly ('fasted' | 'not-fasted')[] };

export function fastCheckMode(
  date: string,
  today: string,
  now: Date,
  maghrib: Date | null,
  opts: RamadanOptions,
  excused = false,
): FastCheckMode | null {
  if (excused || date > today) return null;
  const day = ramadanDayOfDate(date, opts, today);
  if (day == null) return null;
  if (day === 30) {
    const [y = NaN, m = NaN, d] = date.split('-').map(Number);
    const year = ramadanYearFor(gregorianToHijri(new Date(y, m - 1, d, 12)).year, today, opts);
    // The 30th day while nobody has said whether it is the 30th or Eid.
    if (!year || year.end === null || daysBetween(year.start, year.end) !== 30) return null;
  }
  if (date < today) return 'past';
  if (maghrib && Number.isFinite(maghrib.getTime()) && now.getTime() >= maghrib.getTime()) return 'after';
  return maghrib ? 'before' : 'past';
}

/**
 * How long today's check stays on Today after the card has turned to the
 * next day (`ramadanFastCheckUntil`):
 *
 *   isha      not at all — the card turns after the day's last row, and
 *             the check goes with it (how it was)
 *   midnight  until Islamic midnight, halfway from Maghrib to Fajr
 *   civil     until 00:00 (the default)
 *   fajr      until the next Fajr
 */
export type FastCheckUntil = 'isha' | 'midnight' | 'civil' | 'fajr';
export const FAST_CHECK_UNTIL: readonly FastCheckUntil[] = ['isha', 'midnight', 'civil', 'fajr'];
export const DEFAULT_FAST_CHECK_UNTIL: FastCheckUntil = 'civil';

export function coerceFastCheckUntil(value: unknown): FastCheckUntil {
  return FAST_CHECK_UNTIL.includes(value as FastCheckUntil)
    ? (value as FastCheckUntil)
    : DEFAULT_FAST_CHECK_UNTIL;
}

/**
 * The Fast button on a day OUTSIDE Ramadan, for someone who asked for it
 * (settings, `fastCheckOutsideRamadan`): the card's day, today or before
 * it — never a day still to come, never a day of Ramadan (those have the
 * check above, or none while the day is undecided), and never one of the
 * days no fast is kept on (`noFastDay`: the two Eids, the days of Tashriq).
 *
 * A tap marks the day fasted — a voluntary fast, or the user is asked
 * which when a make-up fast would pay a day owed; a second tap un-marks
 * it. There is no "not fasted" here: no fast was owed.
 */
export function voluntaryFastCheckShown(
  date: string,
  today: string,
  opts: RamadanOptions,
  noFastDay: boolean,
): boolean {
  if (date > today || noFastDay) return false;
  return ramadanDayOfDate(date, opts, today) == null;
}

export function fastCheckTap(mode: FastCheckMode, state: FastState): FastCheckTap {
  if (state !== 'blank') return { kind: 'clear' };
  if (mode === 'after') return { kind: 'fasted' };
  if (mode === 'before') return { kind: 'ask', answers: ['not-fasted'] };
  return { kind: 'ask', answers: ['fasted', 'not-fasted'] };
}
