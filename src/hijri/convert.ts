/**
 * Gregorian ↔ Hijri conversion — task #20.
 *
 * `gregorianToHijri` reads the date in the calendar the user chose
 * (`calendar.ts`): the arithmetic one below by default, or one of the
 * Indonesian tables, moved by the user's adjustment. Everything in the app
 * that prints or decides on a Hijri date goes through it.
 *
 * The arithmetic (tabular, "Kuwaiti") calendar: a 30-year cycle with 11
 * leap years. Accurate to ±1 day vs. the observed lunar calendar.
 * Reference: Khalid Shaukat, "The Hijri Calendar Algorithm" (1985);
 * standard implementation matched against Tanzil and ulug.org for the
 * range AD 1900–2100.
 */

import type { HijriDate } from './events';
import {
  activeHijriCalendar,
  baseMonthTable,
  fromTable,
  hijriCalendarVersion,
  hijriUserStartEntries,
  julianDay,
  monthTable,
  settleUserStarts,
  type MonthTable,
} from './calendar';
import { sure } from '../utils/sure';

const HIJRI_EPOCH_JD = 1948440; // Julian Day for 1 Muharram 1 AH (16 July 622 CE, Friday)

/**
 * The Hijri date of a Gregorian date (local calendar; only year/month/day
 * are used), in the chosen calendar.
 */
export function gregorianToHijri(d: Date): HijriDate {
  const { id, adjustDays } = activeHijriCalendar();
  const jd = julianDay(d.getFullYear(), d.getMonth() + 1, d.getDate()) + adjustDays;
  const table = monthTable(id);
  if (table) return fromTableOrBeyond(table, jd);
  // The arithmetic calendar has no table — unless the user has confirmed a
  // Ramadan or a Shawwal, and then a short one around those months, read
  // only inside its span.
  const user = tabularUserTable();
  if (user) {
    const inside = fromTable(user, jd);
    if (inside) return inside;
  }
  return tabularFromJd(jd);
}

/**
 * The Hijri date in the calendar the user chose, with its adjustment, but
 * WITHOUT the Ramadan and Shawwal they confirmed (`hijriUserMonthStarts`).
 *
 * For prayer-time code only. An answer to "has Ramadan been announced?"
 * must never move a prayer time (AGENTS.md §1): the offline Umm al-Qura
 * Isha, 120 minutes after Maghrib in Ramadan, reads this, as it read the
 * calendar before the answers existed.
 */
export function calendarGregorianToHijri(d: Date): HijriDate {
  const { id, adjustDays } = activeHijriCalendar();
  const jd = julianDay(d.getFullYear(), d.getMonth() + 1, d.getDate()) + adjustDays;
  const table = baseMonthTable(id);
  if (table) return fromTableOrBeyond(table, jd);
  return tabularFromJd(jd);
}

/** The JDN of the first day of a month in the arithmetic calendar. */
export function tabularMonthStartJd(year: number, month: number): number {
  // The mean year from the epoch lands within a day or two of the real
  // start; walk to it, so this cannot disagree with `tabularFromJd`.
  let jd = HIJRI_EPOCH_JD + Math.floor(((year - 1) * 10631) / 30);
  for (let guard = 0; guard < 40; guard++) {
    const h = tabularFromJd(jd);
    const cmp = h.year - year || h.month - 1 || h.day - 1;
    if (cmp === 0) break;
    jd += cmp > 0 ? -1 : 1;
  }
  for (let m = 1; m < month; m++) jd += hijriMonthLength(year, m);
  return jd;
}

let tabularUser: { version: number; table: MonthTable | null } | null = null;

/**
 * The arithmetic calendar as a table, from Muharram of the year before the
 * user's first confirmed month to Muharram two years after their last, with
 * their months settled into it (`settleUserStarts`). Null when there is
 * nothing to settle. Its first and last months start where the arithmetic
 * calendar starts them (settling cannot move a table's edges), so leaving
 * the span neither skips nor repeats a day.
 */
function tabularUserTable(): MonthTable | null {
  const v = hijriCalendarVersion();
  if (tabularUser && tabularUser.version === v) return tabularUser.table;
  const entries = hijriUserStartEntries();
  let table: MonthTable | null = null;
  if (entries.length > 0) {
    const first = Math.min(...entries.map(e => e.year)) - 1;
    const last = Math.max(...entries.map(e => e.year)) + 2;
    // Each month from where `tabularFromJd` starts it, not by adding
    // `hijriMonthLength`: that function's leap years are not the ones
    // `tabularFromJd` counts, so a sum drifts a day at some year ends.
    const starts: number[] = [];
    for (let y = first; y < last; y++) {
      for (let m = 1; m <= 12; m++) starts.push(tabularMonthStartJd(y, m));
    }
    starts.push(tabularMonthStartJd(last, 1));
    table = settleUserStarts({ starts, year: first, month: 1 }, entries);
  }
  tabularUser = { version: v, table };
  return table;
}

/**
 * Inside a table, the table. Before or after it, months of the arithmetic
 * calendar's lengths counted from the table's own edge — never the
 * arithmetic calendar's own dates, which can be a day off the table's at
 * the seam and would repeat or skip a day there.
 */
export function fromTableOrBeyond(table: MonthTable, jd: number): HijriDate {
  const inside = fromTable(table, jd);
  if (inside) return inside;
  const s = table.starts;
  const first = sure(s[0], 'the calendar’s first month');
  if (jd < first) {
    let year = table.year;
    let month = table.month;
    let start = first;
    while (jd < start) {
      if (month === 1) {
        year -= 1;
        month = 12;
      } else {
        month -= 1;
      }
      start -= hijriMonthLength(year, month);
    }
    return { year, month, day: jd - start + 1 };
  }
  // After: the month that follows the table's last one.
  const index = table.month - 1 + (s.length - 1);
  let year = table.year + Math.floor(index / 12);
  let month = (index % 12) + 1;
  let start = sure(s[s.length - 1], 'the calendar’s end');
  while (jd >= start + hijriMonthLength(year, month)) {
    start += hijriMonthLength(year, month);
    if (month === 12) {
      year += 1;
      month = 1;
    } else {
      month += 1;
    }
  }
  return { year, month, day: jd - start + 1 };
}

/** The arithmetic calendar alone, whatever the user chose. */
export function tabularGregorianToHijri(d: Date): HijriDate {
  return tabularFromJd(julianDay(d.getFullYear(), d.getMonth() + 1, d.getDate()));
}

function tabularFromJd(jd: number): HijriDate {
  const days = jd - HIJRI_EPOCH_JD;
  // 30-year cycle: 11 leap years at fixed positions.
  const cycle30 = Math.floor(days / 10631);
  const remDays = days - cycle30 * 10631;
  const yearInCycle = Math.min(29, Math.floor((remDays + 1) / 354));
  const yearStartDays = Math.floor((yearInCycle * 354) + Math.floor((yearInCycle * 11 + 3) / 30));
  let dayInYear = remDays - yearStartDays;
  // Handle boundary edge: the rough year-in-cycle estimate can over-shoot
  // by one day at year boundaries because the leap-day distribution is
  // uneven — drop back one year if so.
  let year = cycle30 * 30 + yearInCycle + 1;
  if (dayInYear < 0) {
    year -= 1;
    const leap = isHijriLeap(year);
    dayInYear += leap ? 355 : 354;
  }
  // Convert day-in-year to month/day. Months alternate 30/29 with the 12th
  // month gaining a day in leap years.
  let month = 1;
  let day = dayInYear + 1;
  while (true) {
    const dim = hijriMonthLength(year, month);
    if (day <= dim) break;
    day -= dim;
    month += 1;
    if (month > 12) {
      // Roll into next year — extremely rare cycle-boundary edge.
      year += 1;
      month = 1;
    }
  }
  return { year, month, day };
}

/**
 * True if the given Hijri year is 355 days long — the year whose
 * Dhul-Hijjah has 30 days.
 *
 * DERIVED FROM THE YEAR STARTS, NOT A SEPARATE LIST. `tabularFromJd` places
 * year k of a cycle at 354·(k−1) + ⌊(11·(k−1) + 3) / 30⌋ days, so a year is
 * a day longer exactly when that floor steps up across it:
 * (11·k + 3) mod 30 < 11 — years 3, 6, 8, 11, 14, 17, 19, 22, 25, 27 and 30.
 *
 * This used to be the textbook list (2, 5, 7, 10, …, 29), one year off from
 * the starts. The month walk then gave each year the other's length, so
 * every year the calendar skipped a day late in Dhul-Hijjah and repeated
 * one in the next (13 June 2026: 26 → 28 Dhul-Hijjah 1447; 2 June 2027:
 * 26 Dhul-Hijjah 1448 twice). The year starts are the ones kept, because
 * they are the dates the app has always shown — and on the days people
 * keep (1 Ramadan, 1 Shawwal, 10 Dhul-Hijjah, 1429–1470) they agree with
 * Umm al-Qura 89 times in 126, against 70 for the textbook calendar
 * (measured 2026-11-30 against ICU's islamic-umalqura and islamic-civil).
 * Only the broken days at the end of Dhul-Hijjah change
 * (`__tests__/hijriTabularContinuity.test.ts`).
 */
export function isHijriLeap(year: number): boolean {
  const inCycle = ((year - 1) % 30) + 1;
  return (11 * inCycle + 3) % 30 < 11;
}

/** Days in a given Hijri month: odd months = 30, even = 29; 12th month +1 in leap year. */
export function hijriMonthLength(year: number, month: number): number {
  if (month === 12) return isHijriLeap(year) ? 30 : 29;
  return month % 2 === 1 ? 30 : 29;
}
