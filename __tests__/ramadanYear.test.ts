/**
 * The Ramadan core (docs/ramadan-excused-plan.md §4.2, T2): which phase a
 * civil day is in, which Ramadan day, whether tonight is an odd night of
 * the last ten — for a 29- and a 30-day month, with and without the
 * user's answers, with the questions switched off, and with no times.
 *
 * In the arithmetic calendar (the default), 1 Ramadan 1448 is 2027-02-07
 * and 1 Shawwal 2027-03-09: a 30-day month by the calendar.
 *
 * Run in four zones (the worker's, switched per block), because a civil
 * date and an evening are local things.
 */
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import type { UserMonthStart } from '../src/hijri/userMonthStarts';
import {
  ramadanDayOfDate,
  ramadanToday,
  ramadanYearFor,
  type RamadanPhase,
} from '../src/ramadan/ramadanYear';
import type { RamadanOptions } from '../src/ramadan/ramadanSettings';

const realProcess = require('vm').runInThisContext('process') as NodeJS.Process;
const ZONE_BEFORE = realProcess.env.TZ;
afterAll(() => {
  if (ZONE_BEFORE === undefined) delete realProcess.env.TZ;
  else realProcess.env.TZ = ZONE_BEFORE;
  setHijriUserMonthStarts([]);
  setHijriCalendar('tabular', 0);
});

const ZONES = ['Europe/Stockholm', 'Asia/Jakarta', 'America/Los_Angeles', 'Pacific/Chatham'];

const R = '2027-02-07';

function row(month: 9 | 10, start: string, confirmed = true): UserMonthStart {
  return { year: 1448, month, start, confirmed, at: '2027-02-06T18:00:00Z' };
}

/** The conversion's module state and the options handed in, kept the same. */
function opts(rows: UserMonthStart[] = [], confirmEdges = true): RamadanOptions {
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts(rows);
  return { confirmEdges, rows };
}

/** A moment on a civil date, local. */
function at(ymd: string, hh: number, mm = 0): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

/** Maghrib 17:30 and Fajr 05:30 on the civil date of `now`. */
function times(now: Date) {
  const key = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = key(now);
  return {
    maghrib: new Date(day.getFullYear(), day.getMonth(), day.getDate(), 17, 30),
    fajr: new Date(day.getFullYear(), day.getMonth(), day.getDate(), 5, 30),
  };
}

type Expect = { phase: RamadanPhase; day?: number | null; question?: 'start' | 'end' | null; odd?: boolean; islamic?: boolean };

function check(o: RamadanOptions, ymd: string, hh: number, want: Expect): void {
  const now = at(ymd, hh);
  const got = ramadanToday(now, times(now), o);
  const subset = {
    phase: got.phase,
    ...(want.day !== undefined ? { day: got.day } : {}),
    ...(want.question !== undefined ? { question: got.question } : {}),
    ...(want.odd !== undefined ? { odd: got.oddNight } : {}),
    ...(want.islamic !== undefined ? { islamic: got.ramadanIslamicDay } : {}),
  };
  expect([ymd, hh, subset]).toEqual([ymd, hh, want]);
}

describe.each(ZONES)('in %s', zone => {
  beforeAll(() => {
    realProcess.env.TZ = zone;
  });

  test('the year as the calendar has it, undecided until asked', () => {
    const o = opts();
    expect(ramadanYearFor(1448, '2027-02-07', o)).toEqual({
      hijriYear: 1448,
      start: R,
      startConfirmed: false,
      end: null,
      endConfirmed: false,
      length: null,
    });
    // Once R + 30 has begun the question is over and the calendar stands.
    expect(ramadanYearFor(1448, '2027-03-09', o)).toMatchObject({
      end: '2027-03-09',
      endConfirmed: false,
      length: 30,
    });
  });

  test('nobody has answered', () => {
    const o = opts();
    check(o, '2027-02-05', 20, { phase: 'out', islamic: false });
    check(o, '2027-02-06', 12, { phase: 'out', question: null, islamic: false });
    check(o, '2027-02-06', 18, { phase: 'ask-start', question: 'start', day: null, islamic: true });
    // Day 1 is still asked about, and is still day 1.
    check(o, R, 10, { phase: 'ask-start', question: 'start', day: 1, islamic: true });
    check(o, '2027-02-08', 10, { phase: 'in', day: 2, question: null });
    // Day 29: a fasting day, then the end question from Maghrib.
    check(o, '2027-03-07', 10, { phase: 'in', day: 29, question: null });
    check(o, '2027-03-07', 18, { phase: 'ask-end', day: 29, question: 'end', islamic: true });
    // The pending day: no day number (no fast check), the question again.
    check(o, '2027-03-08', 4, { phase: 'pending-end', day: null, question: 'end', odd: false });
    check(o, '2027-03-08', 12, { phase: 'pending-end', day: null, question: 'end' });
    // The calendar's 1 Shawwal, never confirmed: no Eid screen.
    check(o, '2027-03-09', 10, { phase: 'out', question: null });
  });

  test('a confirmed 29-day month', () => {
    const o = opts([row(9, R), row(10, '2027-03-08')]);
    check(o, '2027-02-06', 18, { phase: 'out', question: null, islamic: true });
    check(o, R, 10, { phase: 'in', day: 1, question: null });
    check(o, '2027-03-07', 18, { phase: 'in', day: 29, question: null, islamic: false });
    check(o, '2027-03-08', 10, { phase: 'eid', day: null, question: null, islamic: false });
    check(o, '2027-03-09', 10, { phase: 'out' });
  });

  test('a confirmed 30-day month: Eid the day after, without a second question', () => {
    const o = opts([row(9, R), row(10, '2027-03-09')]);
    check(o, '2027-03-07', 18, { phase: 'in', day: 29, question: null, islamic: true });
    check(o, '2027-03-08', 10, { phase: 'in', day: 30, question: null });
    check(o, '2027-03-08', 18, { phase: 'in', day: 30, islamic: false });
    check(o, '2027-03-09', 10, { phase: 'eid' });
  });

  test('the odd nights run from Maghrib on the eve to Fajr', () => {
    const o = opts([row(9, R)]);
    // Day 20 is 2027-02-26: the night of the 21st begins at its Maghrib.
    check(o, '2027-02-26', 12, { phase: 'in', day: 20, odd: false });
    check(o, '2027-02-26', 18, { phase: 'in', day: 20, odd: true });
    check(o, '2027-02-27', 4, { phase: 'in', day: 21, odd: true });
    check(o, '2027-02-27', 10, { phase: 'in', day: 21, odd: false });
    // An even night is not one of them.
    check(o, '2027-02-27', 18, { phase: 'in', day: 21, odd: false });
    for (const eve of [22, 24, 26, 28]) {
      const d = new Date(2027, 1, 7 + eve - 1);
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      check(o, ymd, 18, { phase: 'in', day: eve, odd: true });
    }
    // The night of the 19th is not in the last ten.
    check(o, '2027-02-24', 18, { phase: 'in', day: 18, odd: false });
  });

  test('a month the user began a day late moves everything with it', () => {
    const o = opts([row(9, '2027-02-08')]);
    check(o, R, 10, { phase: 'out' });
    check(o, R, 18, { phase: 'out', question: null, islamic: true });
    check(o, '2027-02-08', 10, { phase: 'in', day: 1 });
    // The night of the 21st is now from Maghrib on 2027-02-27.
    check(o, '2027-02-26', 18, { phase: 'in', day: 19, odd: false });
    check(o, '2027-02-27', 18, { phase: 'in', day: 20, odd: true });
  });

  test('"not yet": the next evening asks again', () => {
    const o = opts([row(9, '2027-02-08', false)]);
    check(o, R, 18, { phase: 'ask-start', question: 'start' });
    check(o, '2027-02-08', 10, { phase: 'ask-start', day: 1, question: 'start' });
  });

  test('with the questions switched off, the calendar is taken as it is', () => {
    const o = opts([], false);
    check(o, '2027-02-06', 18, { phase: 'out', question: null, islamic: true });
    check(o, R, 10, { phase: 'in', day: 1, question: null });
    check(o, '2027-03-07', 18, { phase: 'in', day: 29, question: null });
    check(o, '2027-03-08', 10, { phase: 'in', day: 30 });
    check(o, '2027-03-09', 10, { phase: 'eid' });
  });

  test('with no times, evening is 18:00 and the night ends at 05:00', () => {
    const o = opts([row(9, R)]);
    const none = { maghrib: null, fajr: null };
    expect(ramadanToday(at('2027-02-26', 17, 59), none, o).oddNight).toBe(false);
    expect(ramadanToday(at('2027-02-26', 18, 0), none, o).oddNight).toBe(true);
    expect(ramadanToday(at('2027-02-27', 4, 59), none, o).oddNight).toBe(true);
    expect(ramadanToday(at('2027-02-27', 5, 0), none, o).oddNight).toBe(false);
    // A Maghrib from another day is no Maghrib.
    const stale = { maghrib: at('2027-02-25', 17, 30), fajr: null };
    expect(ramadanToday(at('2027-02-26', 17, 45), stale, o).oddNight).toBe(false);
  });

  test('the Ramadan day of a date, for the fast it belongs to', () => {
    let o = opts();
    expect(ramadanDayOfDate('2027-02-06', o)).toBeNull();
    expect(ramadanDayOfDate(R, o)).toBe(1);
    // Undecided: the 30th day is still Ramadan's on the Log.
    expect(ramadanDayOfDate('2027-03-08', o, '2027-03-08')).toBe(30);
    expect(ramadanDayOfDate('2027-03-09', o, '2027-03-10')).toBeNull();
    o = opts([row(9, R), row(10, '2027-03-08')]);
    expect(ramadanDayOfDate('2027-03-07', o)).toBe(29);
    expect(ramadanDayOfDate('2027-03-08', o)).toBeNull();
    // Far from any Ramadan.
    expect(ramadanDayOfDate('2026-12-15', opts())).toBeNull();
  });
});
