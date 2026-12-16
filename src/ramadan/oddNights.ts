/**
 * THE ODD NIGHTS OF THE LAST TEN, made visible (2026-12-02).
 *
 * They were one muted label on the Ramadan card and a notice that was off
 * and only findable in Settings. Now: the night is named on Today with the
 * door to its dua, the notice names it, and the notice is OFFERED once, as
 * the last ten approach, instead of waiting to be found.
 *
 * What the app says stays inside D5 (docs/ramadan-excused-plan.md): that
 * Laylat al-Qadr is sought in these nights — never which night it is, and
 * the 27th is drawn like the other four.
 *
 * Pure: everything here is asked of a `RamadanToday`.
 */
import { ODD_NIGHT_DAYS, type RamadanToday } from './ramadanYear';

/** The days on which the reminder is offered: as the last ten approach. */
export const ODD_ASK_DAYS: readonly number[] = [19, 20];

/**
 * Which night it is (21, 23, 25, 27 or 29) while an odd night is on — from
 * its Maghrib, when the civil day is still the day before, until its Fajr.
 */
export function oddNightNumber(r: RamadanToday): number | null {
  if (!r.oddNight || r.day == null) return null;
  return ODD_NIGHT_DAYS.includes(r.day) ? r.day : r.day + 1;
}

/**
 * Offer the reminder: on the 19th and 20th, to someone who has it off and
 * has not been asked this year. Not once the first odd night has begun —
 * Today is saying the night itself by then.
 */
export function oddNightAskDue(
  r: RamadanToday,
  alertOn: boolean,
  askedYears: readonly number[],
): boolean {
  if (alertOn || r.oddNight || r.day == null || !r.year) return false;
  if (r.phase !== 'in') return false;
  return ODD_ASK_DAYS.includes(r.day) && !askedYears.includes(r.year.hijriYear);
}

/**
 * Which of Ramadan's rows Today is showing, for the page's budget
 * (`home/homeBudget.ts`): the same conditions the rows themselves use. The
 * reminder's offer is counted without the device's "already asked" record
 * (the budget is worked out in render); answered, the page is sized for a
 * row it no longer has until the 21st — a slightly smaller hero, never a
 * hidden row.
 */
export function ramadanRowsOnToday(
  r: RamadanToday,
  oddAlertOn: boolean,
): { question: number; countdown: boolean; night: boolean } {
  return {
    // The Ramadan question is a notice over the page, not a row of it.
    question: oddNightAskDue(r, oddAlertOn, []) ? 1 : 0,
    countdown: r.ramadanIslamicDay && r.phase !== 'pending-end',
    night: oddNightNumber(r) != null,
  };
}
