/**
 * Ramadan fasts still to make up (docs/ramadan-excused-plan.md §4.5).
 *
 * Counted, never ruled on: the app says how many days were marked not
 * fasted and how many make-up fasts have been logged since. What is owed,
 * by when, and whether anything else is due instead is not the app's to
 * say, and nothing here says it.
 *
 *   owed       live rows marked `missed` on a Ramadan day of that year
 *   made up    completed `qadha` fasts, each paying ONE day of the OLDEST
 *              year that still has days owed and whose Ramadan had ended
 *              before the fast — a make-up fast during the Ramadan it
 *              would pay is not one
 *
 * Pure: the entries, the Ramadan options and today are handed in.
 */
import { gregorianToHijri } from '../hijri/convert';
import {
  addDaysKey,
  ramadanDayOfDate,
  ramadanYearFor,
} from '../ramadan/ramadanYear';
import type { RamadanOptions } from '../ramadan/ramadanSettings';
import { liveFasts, type FastEntry } from './fasting';

export type FastBalanceYear = {
  hijriYear: number;
  owed: number;
  madeUp: number;
  remaining: number;
  /** The first civil date a make-up fast can pay this year: the day its Ramadan ended. */
  payableFrom: string;
};

export type FastBalance = {
  /** Oldest first; only years with something owed. */
  years: FastBalanceYear[];
  /** Days still to make up, all years together. */
  remaining: number;
};

function noonOf(ymd: string): Date {
  const [y = NaN, m = NaN, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function fastBalance(
  entries: readonly FastEntry[],
  opts: RamadanOptions,
  today: string,
): FastBalance {
  const live = liveFasts(entries);
  const owed = new Map<number, number>();
  for (const e of live) {
    if (e.missed !== true || e.completed) continue;
    if (ramadanDayOfDate(e.date, opts, today) == null) continue;
    const y = gregorianToHijri(noonOf(e.date)).year;
    owed.set(y, (owed.get(y) ?? 0) + 1);
  }
  const years: FastBalanceYear[] = [...owed.keys()]
    .sort((a, b) => a - b)
    .map(y => ({
      hijriYear: y,
      owed: owed.get(y) ?? 0,
      madeUp: 0,
      remaining: owed.get(y) ?? 0,
      payableFrom: '9999-12-31',
    }));
  if (years.length === 0) return { years: [], remaining: 0 };

  // The first day after each Ramadan: a make-up fast must be on or after it.
  const after = new Map<number, string>();
  for (const y of years) {
    const ry = ramadanYearFor(y.hijriYear, today, opts);
    // From the day AFTER Eid: no fast is kept on 1 Shawwal, so one logged
    // there does not pay a day back (it counted, from Eid itself).
    y.payableFrom = ry ? addDaysKey(ry.end ?? addDaysKey(ry.start, 30), 1) : '9999-12-31';
    after.set(y.hijriYear, y.payableFrom);
  }

  const madeUp = live
    .filter(e => e.type === 'qadha' && e.completed)
    .map(e => e.date)
    .sort();
  for (const date of madeUp) {
    const target = years.find(
      y => y.remaining > 0 && date >= (after.get(y.hijriYear) as string),
    );
    if (!target) continue;
    target.madeUp += 1;
    target.remaining -= 1;
  }
  return { years, remaining: years.reduce((n, y) => n + y.remaining, 0) };
}

/** Would a make-up fast logged on `date` pay a day still owed? */
export function makeUpCountsOn(balance: FastBalance, date: string): boolean {
  return balance.years.some(y => y.remaining > 0 && date >= y.payableFrom);
}
