/**
 * The two questions — "has Ramadan been announced?" and "Eid, or the 30th
 * day?" — as data (docs/ramadan-excused-plan.md §4.3).
 *
 * Which question is due comes from the core (`ramadanToday().question`);
 * this file says which answers fit the moment and what each one writes. It
 * writes nothing itself: an answer is a row of `hijriUserMonthStarts`, and
 * the caller saves it through the settings, which hand it to the calendar.
 *
 * Pure. The answers' wording lives in the locale files under `ramadan.`.
 */
import type { UserMonthStart } from '../hijri/userMonthStarts';
import { calendarGregorianToHijri } from '../hijri/convert';
import { MAX_OVERRIDE_SHIFT_DAYS, activeHijriCalendar, authorityMonthStart } from '../hijri/calendar';
import { addDaysKey, civilFirstDayOf, daysBetween, type RamadanToday, type RamadanYear } from './ramadanYear';

export type EdgeAnswerId =
  // The evening before the calendar's first day.
  | 'start-tomorrow'
  | 'start-today-early'
  | 'start-not-yet'
  // The calendar's first day itself, still unanswered.
  | 'start-began-today'
  | 'start-begins-tomorrow'
  // The evening of the 29th.
  | 'end-eid-tomorrow'
  | 'end-thirtieth-tomorrow'
  | 'end-not-yet'
  // The day after the 29th, still unanswered.
  | 'end-eid-today'
  | 'end-thirtieth-today';

export type EdgeMoment = 'eve' | 'day' | 'pending';

export type EdgeQuestion = {
  kind: 'start' | 'end';
  /** eve: the evening before; day: the calendar's first day; pending: the day after the 29th. */
  moment: EdgeMoment;
  year: RamadanYear;
  answers: readonly EdgeAnswerId[];
};

const START_EVE: readonly EdgeAnswerId[] = ['start-tomorrow', 'start-today-early', 'start-not-yet'];
const START_DAY: readonly EdgeAnswerId[] = ['start-began-today', 'start-begins-tomorrow'];
const END_EVE: readonly EdgeAnswerId[] = ['end-eid-tomorrow', 'end-thirtieth-tomorrow', 'end-not-yet'];
const END_PENDING: readonly EdgeAnswerId[] = ['end-eid-today', 'end-thirtieth-today'];

/**
 * The start answers the calendar can hold. A first day more than
 * `MAX_OVERRIDE_SHIFT_DAYS` from the calendar's own is refused by
 * `settleUserStarts` — and a refused row is no row, so the month would
 * fall back to the calendar's date, days in the past. So after two "not
 * announced yet" a third is not offered: by then it begins tomorrow, or it
 * began.
 */
function reachable(year: RamadanYear, answers: readonly EdgeAnswerId[]): readonly EdgeAnswerId[] {
  const calendar = civilFirstDayOf(year.hijriYear, 9, calendarGregorianToHijri);
  if (!calendar) return answers;
  const kept = answers.filter(id => {
    const row = rowForAnswer(id, year, '');
    return !row || Math.abs(daysBetween(calendar, row.start)) <= MAX_OVERRIDE_SHIFT_DAYS;
  });
  return kept.length === answers.length ? answers : kept;
}

/**
 * What the day after the 29th is by the date the authority printed, if it
 * printed one that can stand (`ramadanYear.ts`): the 30th of Ramadan or
 * 1 Shawwal, and whose calendar says so. Null where the calendar only
 * predicts. For the question to say, since it is what an unanswered one
 * comes to.
 */
export function printedLastDay(q: EdgeQuestion): { day: number; month: 9 | 10; year: number; calendar: string } | null {
  if (q.kind !== 'end') return null;
  const S = authorityMonthStart(q.year.hijriYear, 10);
  if (!S || S !== civilFirstDayOf(q.year.hijriYear, 10)) return null;
  const length = daysBetween(q.year.start, S);
  if (length !== 29 && length !== 30) return null;
  const at = length === 30 ? { day: 30, month: 9 as const } : { day: 1, month: 10 as const };
  return { ...at, year: q.year.hijriYear, calendar: activeHijriCalendar().id };
}

/** The question due now, with the answers that fit this moment, or null. */
export function dueQuestion(today: RamadanToday): EdgeQuestion | null {
  if (!today.question || !today.year) return null;
  if (today.question === 'start') {
    const moment: EdgeMoment = today.day == null ? 'eve' : 'day';
    return {
      kind: 'start',
      moment,
      year: today.year,
      answers: reachable(today.year, moment === 'eve' ? START_EVE : START_DAY),
    };
  }
  // On the day after the 29th, whether it is pending or stands on a printed date.
  const moment: EdgeMoment = today.phase === 'ask-end' ? 'eve' : 'pending';
  return { kind: 'end', moment, year: today.year, answers: moment === 'eve' ? END_EVE : END_PENDING };
}

/**
 * The row an answer writes, or null for "not announced yet" on the 29th —
 * that one writes nothing and the question comes back.
 *
 * "Not yet" the evening before writes a PLACEHOLDER, unconfirmed: the
 * first day moves on by one, the app shows that day as the 30th of
 * Sha'ban, and the question comes back the next evening.
 */
export function rowForAnswer(
  answer: EdgeAnswerId,
  year: RamadanYear,
  nowIso: string,
): UserMonthStart | null {
  const R = year.start;
  const ramadan = (start: string, confirmed = true): UserMonthStart => ({
    year: year.hijriYear,
    month: 9,
    start,
    confirmed,
    at: nowIso,
  });
  const shawwal = (start: string): UserMonthStart => ({
    year: year.hijriYear,
    month: 10,
    start,
    confirmed: true,
    at: nowIso,
  });
  switch (answer) {
    case 'start-tomorrow':
    case 'start-began-today':
      return ramadan(R);
    case 'start-today-early':
      return ramadan(addDaysKey(R, -1));
    case 'start-not-yet':
      return ramadan(addDaysKey(R, 1), false);
    case 'start-begins-tomorrow':
      return ramadan(addDaysKey(R, 1));
    case 'end-eid-tomorrow':
    case 'end-eid-today':
      return shawwal(addDaysKey(R, 29));
    case 'end-thirtieth-tomorrow':
    case 'end-thirtieth-today':
      return shawwal(addDaysKey(R, 30));
    case 'end-not-yet':
      return null;
  }
}

// ── Settings: set or correct the dates at any time in the season ────────

export type DateChoice = { start: string; month: 9 | 10 };

/**
 * The Ramadan a settings row is about: the one whose first day is at most
 * three days ahead, through the month after it. Null the rest of the year.
 * By the calendar's own dates (`calendarGregorianToHijri`), so a correction
 * can be undone from the same place.
 */
export function settingsRamadanYear(today: string): { hijriYear: number; calendarStart: string } | null {
  const [ty = NaN, tm = NaN, td] = today.split('-').map(Number);
  const h = calendarGregorianToHijri(new Date(ty, tm - 1, td, 12));
  for (const y of [h.year, h.year + 1]) {
    const R = civilFirstDayOf(y, 9, calendarGregorianToHijri);
    const S = civilFirstDayOf(y, 10, calendarGregorianToHijri);
    if (!R || !S) continue;
    if (today >= addDaysKey(R, -3) && today < addDaysKey(S, 30)) return { hijriYear: y, calendarStart: R };
  }
  return null;
}

/**
 * The first days a settings sheet offers: a day before the calendar's to two
 * after it — what the questions can reach (two "not announced yet"), so the
 * date in force is always one of the choices.
 */
export function startChoices(calendarStart: string): DateChoice[] {
  return [-1, 0, 1, 2].map(o => ({ start: addDaysKey(calendarStart, o), month: 9 as const }));
}

/** Eid after 29 or after 30 days of the Ramadan in force. */
export function endChoices(ramadanStart: string): DateChoice[] {
  return [29, 30].map(o => ({ start: addDaysKey(ramadanStart, o), month: 10 as const }));
}
