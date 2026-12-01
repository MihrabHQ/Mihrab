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
import { addDaysKey, daysBetween, ramadanDayOfDate, ramadanYearFor } from './ramadanYear';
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
    const [y, m, d] = date.split('-').map(Number);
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
 * The fast carried onto the card of `cardDate` from the day before it: the
 * day whose Maghrib has passed and whose own card has turned (from its
 * Isha), until the chosen moment. Null when there is none — and always
 * when the check would not be shown on that day's own card
 * (`fastCheckMode`: not a settled Ramadan day, excused, the pending day).
 */
export function carriedFast(p: {
  /** The card being drawn. */
  cardDate: string;
  today: string;
  now: Date;
  until: FastCheckUntil;
  /** The day before the card: its Maghrib and Isha. */
  prevMaghrib: Date | null;
  prevIsha: Date | null;
  /** The card's own Fajr — the end of that night. */
  cardFajr: Date | null;
  opts: RamadanOptions;
  excused?: boolean;
}): { date: string; mode: FastCheckMode } | null {
  if (p.until === 'isha') return null;
  const ok = (d: Date | null): d is Date => d != null && Number.isFinite(d.getTime());
  if (!ok(p.prevMaghrib) || !ok(p.prevIsha)) return null;
  const t = p.now.getTime();
  if (t < p.prevIsha.getTime()) return null;
  let cutoff: number | null = null;
  if (p.until === 'civil') {
    const [y, m, d] = p.cardDate.split('-').map(Number);
    cutoff = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
  } else if (ok(p.cardFajr)) {
    cutoff =
      p.until === 'fajr'
        ? p.cardFajr.getTime()
        : p.prevMaghrib.getTime() + (p.cardFajr.getTime() - p.prevMaghrib.getTime()) / 2;
  }
  if (cutoff == null || t >= cutoff) return null;
  const date = addDaysKey(p.cardDate, -1);
  const mode = fastCheckMode(date, p.today, p.now, p.prevMaghrib, p.opts, p.excused);
  return mode ? { date, mode } : null;
}

export function fastCheckTap(mode: FastCheckMode, state: FastState): FastCheckTap {
  if (state !== 'blank') return { kind: 'clear' };
  if (mode === 'after') return { kind: 'fasted' };
  if (mode === 'before') return { kind: 'ask', answers: ['not-fasted'] };
  return { kind: 'ask', answers: ['fasted', 'not-fasted'] };
}
