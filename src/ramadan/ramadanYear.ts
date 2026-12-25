/**
 * THE RAMADAN CORE — one answer to "is it Ramadan, which day, is the month
 * over" (docs/ramadan-excused-plan.md §4.2).
 *
 * Everything in the app that asks one of those questions asks here, and
 * this asks the Hijri layer, which already carries the Ramadan and Shawwal
 * the user confirmed (`hijri/userMonthStarts.ts`). So a month the user
 * confirmed a day off the calendar moves the countdown, the fast check, the
 * odd nights and the Eid screen together.
 *
 * Pure in everything but the Hijri layer: the clock, the day's Maghrib and
 * Fajr, and the options are handed in. Nothing here writes.
 *
 * ── TERMS ─────────────────────────────────────────────────────────────
 *
 * R is the civil date of 1 Ramadan, S of 1 Shawwal; a civil date is a
 * local `YYYY-MM-DD`. A fast belongs to the civil date of its daylight. A
 * night belongs to the day after it: the night of the 21st begins at
 * Maghrib on the 20th.
 *
 * ── THE LENGTH IS NOT THE CALENDAR'S TO DECIDE ────────────────────────
 *
 * A month is 29 or 30 days and which one is announced on the evening of
 * the 29th. So, when the app asks (`confirmEdges`), the length stays
 * undecided until the user says — however sure the calendar is — and the
 * day after the 29th is "pending": no fast check, no Eid screen, the
 * question on Today. Once civil day R + 30 has begun the question is over
 * and the calendar's S stands, unconfirmed: someone who never answers gets
 * the calendar they chose, and never an Eid screen on a guess.
 *
 * ── UNLESS THE AUTHORITY PRINTED IT ───────────────────────────────────
 *
 * Umm al-Qura, Diyanet and others print 1 Shawwal long before it comes
 * (`authorityMonthStart`). Then an unanswered question does not leave the
 * day open: from the first minute of civil day R + 29 — before Suhoor, when
 * it matters — the printed date stands, UNCONFIRMED (22 December 2026, the
 * maintainer). The day is the 30th or 1 Shawwal by it; the question stays
 * on Today, saying the date is the calendar's; the Eid screen still waits
 * for an answer, because a sighting can overrule a printed date. It stands
 * only where it is the date in force: a Ramadan the user moved can leave
 * the printed Shawwal impossible, and then the day is pending as before.
 * A date that is only a rule's prediction never does this.
 */
import { gregorianToHijri, tabularMonthStartJd } from '../hijri/convert';
import type { HijriDate } from '../hijri/events';
import { activeHijriCalendar, authorityMonthStart } from '../hijri/calendar';
import { civilDayKey } from '../hijri/islamicDay';
import type { RamadanOptions } from './ramadanSettings';

export type RamadanYear = {
  hijriYear: number;
  /** R, the civil date of 1 Ramadan. */
  start: string;
  /** The user said so (or the app does not ask). */
  startConfirmed: boolean;
  /** S, the civil date of 1 Shawwal; null while the length is undecided. */
  end: string | null;
  endConfirmed: boolean;
  length: 29 | 30 | null;
};

/**
 * Where a civil day stands. See the table in the plan, §4.2.
 *
 *   out          not near Ramadan
 *   ask-start    the evening before R, and day R itself, while the start
 *                is unconfirmed — Ramadan runs on the calendar's date
 *   in           a Ramadan day
 *   ask-end      from Maghrib on day 29 while the length is undecided
 *   pending-end  civil day R + 29 while the length is undecided
 *                (where the authority printed S, that day is `in` or `out`
 *                by it instead, with the end question still due)
 *   eid          S, once it is confirmed
 */
export type RamadanPhase = 'out' | 'ask-start' | 'in' | 'ask-end' | 'pending-end' | 'eid';

export type RamadanToday = {
  phase: RamadanPhase;
  /** The Ramadan year in question, or null far from any Ramadan. */
  year: RamadanYear | null;
  /** Today's Ramadan day (1–30), or null — null on the pending day too. */
  day: number | null;
  /** Which question is due on Today, if any. */
  question: 'start' | 'end' | null;
  /** From Maghrib before an odd night of the last ten until its Fajr. */
  oddNight: boolean;
  /** The Islamic day (from Maghrib) is a Ramadan day: the seasonal accent. */
  ramadanIslamicDay: boolean;
};

/** Days before which the odd nights of the last ten begin: their eves. */
export const ODD_NIGHT_EVES: readonly number[] = [20, 22, 24, 26, 28];
/** The odd nights themselves: the day each night belongs to. */
export const ODD_NIGHT_DAYS: readonly number[] = [21, 23, 25, 27, 29];
/** When Maghrib is not known, evening is from this hour. */
export const EVENING_FALLBACK_HOUR = 18;
/** When Fajr is not known, the night ends at this hour. */
export const MORNING_FALLBACK_HOUR = 5;

// ── Civil-date arithmetic, on noon so no DST edge can move a day ────────

function noonOf(ymd: string): Date {
  const [y = NaN, m = NaN, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDaysKey(ymd: string, n: number): string {
  const d = noonOf(ymd);
  d.setDate(d.getDate() + n);
  return civilDayKey(d);
}

/** Whole days from `a` to `b` (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((noonOf(b).getTime() - noonOf(a).getTime()) / 86_400_000);
}

/** A Julian Day Number as a civil date. */
function jdToKey(jd: number): string {
  // Fliegel & Van Flandern.
  let l = jd + 68569;
  const n = Math.floor((4 * l) / 146097);
  l -= Math.floor((146097 * n + 3) / 4);
  const i = Math.floor((4000 * (l + 1)) / 1461001);
  l = l - Math.floor((1461 * i) / 4) + 31;
  const j = Math.floor((80 * l) / 2447);
  const day = l - Math.floor((2447 * j) / 80);
  l = Math.floor(j / 11);
  const month = j + 2 - 12 * l;
  const year = 100 * (n - 49) + i + l;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * The civil date of day 1 of a Hijri month in the calendar in force, the
 * user's answers included. Found by asking the conversion itself, so it can
 * never disagree with a Hijri label printed for the same day.
 */
export function civilFirstDayOf(
  year: number,
  month: number,
  /** `calendarGregorianToHijri` for the calendar's own date, without the user's answers. */
  convert: (d: Date) => HijriDate = gregorianToHijri,
): string | null {
  const { adjustDays } = activeHijriCalendar();
  const guess = jdToKey(tabularMonthStartJd(year, month) - adjustDays);
  for (const o of [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5, -6, 6]) {
    const key = addDaysKey(guess, o);
    const h = convert(noonOf(key));
    if (h.year === year && h.month === month && h.day === 1) return key;
  }
  return null;
}

// ── The year ────────────────────────────────────────────────────────────

/**
 * Ramadan of `hijriYear` as it stands on civil day `today` (which decides
 * only whether the end question is over).
 */
export function ramadanYearFor(
  hijriYear: number,
  today: string,
  opts: RamadanOptions,
): RamadanYear | null {
  const R = civilFirstDayOf(hijriYear, 9);
  const calS = civilFirstDayOf(hijriYear, 10);
  if (!R || !calS) return null;
  const len = daysBetween(R, calS);
  if (len !== 29 && len !== 30) return null;
  if (!opts.confirmEdges) {
    return {
      hijriYear,
      start: R,
      startConfirmed: true,
      end: calS,
      endConfirmed: true,
      length: len,
    };
  }
  const rRow = opts.rows.find(r => r.year === hijriYear && r.month === 9);
  const sRow = opts.rows.find(r => r.year === hijriYear && r.month === 10);
  // A row the calendar refused (`settleUserStarts`) is no answer: the date
  // in force is not the one it names.
  const startConfirmed = !!rRow && rRow.confirmed && rRow.start === R;
  let end: string | null = null;
  let endConfirmed = false;
  if (sRow && sRow.start === calS) {
    end = calS;
    endConfirmed = sRow.confirmed;
  } else if (
    today >= addDaysKey(R, 30) ||
    (today >= addDaysKey(R, 29) && authorityMonthStart(hijriYear, 10) === calS)
  ) {
    end = calS;
  }
  return {
    hijriYear,
    start: R,
    startConfirmed,
    end,
    endConfirmed,
    length: end ? (len as 29 | 30) : null,
  };
}

/** The Ramadan of the Hijri year a civil date is in. */
function yearAround(today: string, opts: RamadanOptions): RamadanYear | null {
  return ramadanYearFor(gregorianToHijri(noonOf(today)).year, today, opts);
}

/**
 * The Ramadan day (1–30) a civil date's fast belongs to, or null. A day the
 * length has not decided yet (R + 29, undecided) counts as day 30 here: a
 * fast logged on it from the Log is a Ramadan fast either way, and the
 * pending day only takes the check off Today.
 */
export function ramadanDayOfDate(
  date: string,
  opts: RamadanOptions,
  _today: string = date,
): number | null {
  const y = yearAround(date, opts);
  if (!y) return null;
  const d = daysBetween(y.start, date);
  const limit = y.end ? daysBetween(y.start, y.end) : 30;
  return d >= 0 && d < limit ? d + 1 : null;
}

/**
 * The day after the 29th while nobody has said whether it is the 30th or
 * Eid (the pending day): its Ramadan year, or null. Its date is not the
 * app's to name, so the date line says both (`formatHijriLabel`).
 */
export function undecidedLastDay(
  date: string,
  today: string,
  opts: RamadanOptions,
): RamadanYear | null {
  const year = ramadanYearFor(gregorianToHijri(noonOf(date)).year, today, opts);
  if (!year || year.end !== null) return null;
  return daysBetween(year.start, date) === 29 ? year : null;
}

/**
 * 1 Shawwal only by the calendar: the app is asking and nobody has said
 * so. No surface greets Eid on such a day — not the event banner, not the
 * widget — until the user says, or the question is over (R + 30) and the
 * calendar's date stands. A printed date (above) is still being asked
 * about: the day reads 1 Shawwal, and the greeting waits.
 */
export function eidIsUndecided(hijri: HijriDate, today: string, opts: RamadanOptions): boolean {
  if (hijri.month !== 10 || hijri.day !== 1) return false;
  const y = ramadanYearFor(hijri.year, today, opts);
  return y != null && (y.end === null || endStillAsked(y, today));
}

/** The day after the 29th standing on a printed date nobody has confirmed: the question is still due. */
function endStillAsked(year: RamadanYear, today: string): boolean {
  return year.end !== null && !year.endConfirmed && daysBetween(year.start, today) === 29;
}

// ── Today ───────────────────────────────────────────────────────────────

const OUT = (year: RamadanYear | null): RamadanToday => ({
  phase: 'out',
  year,
  day: null,
  question: null,
  oddNight: false,
  ramadanIslamicDay: false,
});

/**
 * Where `now` stands. `maghrib` and `fajr` are today's, on `now`'s civil
 * date; either may be null (a day with no times), and then evening is from
 * 18:00 and the night ends at 05:00.
 */
export function ramadanToday(
  now: Date,
  times: { maghrib: Date | null; fajr: Date | null },
  opts: RamadanOptions,
): RamadanToday {
  const today = civilDayKey(now);
  const sameDay = (d: Date | null) =>
    d != null && Number.isFinite(d.getTime()) && civilDayKey(d) === today;
  const evening = sameDay(times.maghrib)
    ? now.getTime() >= (times.maghrib as Date).getTime()
    : now.getHours() >= EVENING_FALLBACK_HOUR;
  const beforeFajr = sameDay(times.fajr)
    ? now.getTime() < (times.fajr as Date).getTime()
    : now.getHours() < MORNING_FALLBACK_HOUR;

  // The eve of R can be the last day of Sha'ban in the same Hijri year, and
  // S is in it too; only Ramadan of this year can be near.
  const year = yearAround(today, opts);
  if (!year) return OUT(null);
  const d = daysBetween(year.start, today);
  const limit = year.end ? daysBetween(year.start, year.end) : 30;

  // Is the Islamic day — which begins at Maghrib — a Ramadan day?
  const islamicD = evening ? d + 1 : d;
  const ramadanIslamicDay = islamicD >= 0 && islamicD < limit;

  if (d === -1) {
    if (evening && !year.startConfirmed) {
      return { ...OUT(year), phase: 'ask-start', question: 'start', ramadanIslamicDay };
    }
    return { ...OUT(year), ramadanIslamicDay };
  }
  if (d < -1) return OUT(year);

  const day = d + 1;
  const odd =
    (evening && ODD_NIGHT_EVES.includes(day)) ||
    (beforeFajr && ODD_NIGHT_DAYS.includes(day));

  if (d <= 27) {
    const asking = d === 0 && !year.startConfirmed;
    return {
      phase: asking ? 'ask-start' : 'in',
      year,
      day,
      question: asking ? 'start' : null,
      oddNight: odd,
      ramadanIslamicDay,
    };
  }
  if (d === 28) {
    const asking = evening && year.end === null;
    return {
      phase: asking ? 'ask-end' : 'in',
      year,
      day,
      question: asking ? 'end' : null,
      oddNight: odd,
      ramadanIslamicDay,
    };
  }
  if (d === 29) {
    if (year.end === null) {
      return {
        phase: 'pending-end',
        year,
        day: null,
        question: 'end',
        // The night just ended is the 30th's: not one of the odd nights.
        oddNight: false,
        ramadanIslamicDay,
      };
    }
    if (limit === 30) {
      return {
        phase: 'in',
        year,
        day: 30,
        question: endStillAsked(year, today) ? 'end' : null,
        oddNight: odd,
        ramadanIslamicDay,
      };
    }
  }
  if (year.end && today === year.end) {
    return {
      ...OUT(year),
      phase: year.endConfirmed ? 'eid' : 'out',
      question: endStillAsked(year, today) ? 'end' : null,
    };
  }
  return OUT(year);
}
