/**
 * WHICH RAMADAN NOTICES, AND WHEN (docs/ramadan-excused-plan.md T8).
 *
 * Pure: given the clock, a few days of times, the Ramadan options, the
 * switches and the fast record, the list of notices to put on the clock.
 * `notifications/ramadanAlerts.ts` writes them.
 *
 * Every notice is decided by asking the Ramadan core what it says AT THE
 * NOTICE'S OWN INSTANT — the same `ramadanToday` / `dueQuestion` that draw
 * Today. So a question notice is sent exactly when Today would show the
 * question, and an answer given in the app (which moves the month, and
 * reschedules) takes the notice away.
 *
 *   ask-start      30 min after Maghrib, the evening before the first day
 *   ask-end        60 min after Maghrib on the 29th, while undecided
 *   ask-end-again  2 h after that, if it is still undecided by then
 *   fast-log       15 min after Maghrib on a Ramadan day with no entry
 *   suhoor         the lead time before that day's Imsak
 *   odd-night      at Maghrib before each odd night of the last ten
 *   make-up        30 days before the first day, while days are owed
 *
 * A Ramadan day here is a day whose length is settled: never the day after
 * the 29th while nobody has said whether it is the 30th or Eid — unless the
 * authority printed it as the 30th, which stands from that day's first
 * minute. So the fast of a day is asked about as ON that day, not as now:
 * its Suhoor notice is planned the evening before.
 *
 * At most `RAMADAN_LOOK_AHEAD_DAYS` days, and the soonest
 * `RAMADAN_PENDING_LIMIT` of them: iOS keeps only the 64 soonest pending
 * notifications, and none of these may be why a prayer alert is dropped
 * (the same rule as `dhikrReminders.ts`).
 */
import type { TimingsMap } from '../types/prayer';
import { civilDayKey } from '../hijri/islamicDay';
import { gregorianToHijri } from '../hijri/convert';
import { dueQuestion } from './edgeQuestions';
import type { RamadanOptions } from './ramadanSettings';
import {
  ODD_NIGHT_EVES,
  addDaysKey,
  civilFirstDayOf,
  daysBetween,
  ramadanDayOfDate,
  ramadanToday,
  ramadanYearFor,
} from './ramadanYear';
import type { FastState } from '../fasting/fasting';
import { addDays, combineLocalDateAndTime, eventAt, startOfLocalDay } from '../utils/prayerTimes';

export const RAMADAN_LOOK_AHEAD_DAYS = 3;
export const RAMADAN_PENDING_LIMIT = 8;

/** Minutes after Maghrib. */
export const ASK_START_AFTER_MAGHRIB = 30;
export const ASK_END_AFTER_MAGHRIB = 60;
export const ASK_END_AGAIN_AFTER = 120;
export const FAST_LOG_AFTER_MAGHRIB = 15;
/** The make-up notice, this many days before the first day of Ramadan. */
export const MAKE_UP_DAYS_BEFORE = 30;

export const SUHOOR_LEAD_OPTIONS: readonly number[] = [15, 30, 45, 60, 90];
export const DEFAULT_SUHOOR_LEAD = 45;

export function coerceSuhoorLead(value: unknown): number {
  return typeof value === 'number' && SUHOOR_LEAD_OPTIONS.includes(value) ? value : DEFAULT_SUHOOR_LEAD;
}

export type RamadanAlertKind =
  | 'ask-start'
  | 'ask-end'
  | 'ask-end-again'
  | 'fast-log'
  | 'suhoor'
  | 'odd-night'
  | 'make-up';

export type PlannedRamadanAlert = {
  kind: RamadanAlertKind;
  at: Date;
  /** The civil date the notice is about: the fast's day, the evening's day. */
  date: string;
};

export type RamadanAlertSwitches = {
  /** The two questions (D14: on by default, never asking for permission). */
  ask: boolean;
  fastLog: boolean;
  suhoor: boolean;
  suhoorLeadMinutes: number;
  oddNight: boolean;
  makeUp: boolean;
  /** The hour of the make-up notice: the fasting reminders' own. */
  makeUpHour: number;
};

/**
 * A day whose fast is a Ramadan fast, with the month's length settled as far
 * as that day needs it — the same rule as the fast check (`fastCheck.ts`).
 */
export function isSettledRamadanDay(date: string, opts: RamadanOptions, today: string): boolean {
  const day = ramadanDayOfDate(date, opts, today);
  if (day == null) return false;
  if (day < 30) return true;
  const [y = NaN, m = NaN, d] = date.split('-').map(Number);
  const year = ramadanYearFor(gregorianToHijri(new Date(y, m - 1, d, 12)).year, today, opts);
  return !!year && year.end !== null && daysBetween(year.start, year.end) === 30;
}

function plus(d: Date, minutes: number): Date {
  return new Date(d.getTime() + minutes * 60_000);
}

function valid(d: Date | null): d is Date {
  return d != null && Number.isFinite(d.getTime());
}

/** The first day of the Ramadan coming after `date`, or null. */
function nextRamadanStart(date: string, opts: RamadanOptions): string | null {
  const [y = NaN, m = NaN, d] = date.split('-').map(Number);
  const h = gregorianToHijri(new Date(y, m - 1, d, 12));
  for (const year of [h.year, h.year + 1]) {
    const R = civilFirstDayOf(year, 9);
    if (R && R > date) {
      // The user's confirmed start, where there is one.
      return ramadanYearFor(year, date, opts)?.start ?? R;
    }
  }
  return null;
}

export function planRamadanAlerts(p: {
  now: Date;
  /** Consecutive days of times, `week[0]` for `baseDate`. */
  week: readonly TimingsMap[];
  baseDate: Date;
  opts: RamadanOptions;
  switches: RamadanAlertSwitches;
  fastState: (date: string) => FastState;
  /**
   * The day's fast is inside an excused period (§4.7, T14): no fast notice
   * and no Suhoor notice for it. A predicate beside `fastState`, not a
   * faked state. None by default.
   */
  excused?: (date: string) => boolean;
  /** Ramadan days still to make up (`fastBalance().remaining`). */
  owed: number;
}): PlannedRamadanAlert[] {
  const { now, opts, switches } = p;
  const today = civilDayKey(now);
  const out: PlannedRamadanAlert[] = [];
  const base = startOfLocalDay(p.baseDate);

  for (let i = 0; i < Math.min(p.week.length, RAMADAN_LOOK_AHEAD_DAYS); i++) {
    const timings = p.week[i];
    if (!timings) continue;
    const dayStart = addDays(base, i);
    const date = civilDayKey(dayStart);
    const maghrib = timings.Maghrib ? eventAt('Maghrib', timings, dayStart) : null;
    const fajr = timings.Fajr ? combineLocalDateAndTime(dayStart, timings.Fajr) : null;
    const times = { maghrib: valid(maghrib) ? maghrib : null, fajr: valid(fajr) ? fajr : null };

    if (switches.ask && times.maghrib) {
      const asks: [RamadanAlertKind, number, 'start' | 'end'][] = [
        ['ask-start', ASK_START_AFTER_MAGHRIB, 'start'],
        ['ask-end', ASK_END_AFTER_MAGHRIB, 'end'],
        ['ask-end-again', ASK_END_AFTER_MAGHRIB + ASK_END_AGAIN_AFTER, 'end'],
      ];
      for (const [kind, minutes, which] of asks) {
        const at = plus(times.maghrib, minutes);
        const q = dueQuestion(ramadanToday(at, times, opts));
        if (q && q.kind === which && q.moment === 'eve') out.push({ kind, at, date });
      }
    }

    const fastDay = isSettledRamadanDay(date, opts, date > today ? date : today);
    const fastExcused = p.excused?.(date) === true;
    if (fastDay && !fastExcused && switches.fastLog && times.maghrib && p.fastState(date) === 'blank') {
      out.push({ kind: 'fast-log', at: plus(times.maghrib, FAST_LOG_AFTER_MAGHRIB), date });
    }
    if (fastDay && !fastExcused && switches.suhoor && timings.Imsak) {
      const imsak = combineLocalDateAndTime(dayStart, timings.Imsak);
      if (valid(imsak)) out.push({ kind: 'suhoor', at: plus(imsak, -coerceSuhoorLead(switches.suhoorLeadMinutes)), date });
    }
    if (fastDay && switches.oddNight && times.maghrib) {
      const day = ramadanDayOfDate(date, opts, today);
      if (day != null && ODD_NIGHT_EVES.includes(day)) out.push({ kind: 'odd-night', at: times.maghrib, date });
    }
    if (switches.makeUp && p.owed > 0) {
      const R = nextRamadanStart(date, opts);
      if (R && addDaysKey(R, -MAKE_UP_DAYS_BEFORE) === date) {
        const at = new Date(dayStart);
        at.setHours(Math.max(0, Math.min(23, switches.makeUpHour)), 0, 0, 0);
        out.push({ kind: 'make-up', at, date });
      }
    }
  }

  return out
    .filter(a => a.at.getTime() > now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, RAMADAN_PENDING_LIMIT);
}
