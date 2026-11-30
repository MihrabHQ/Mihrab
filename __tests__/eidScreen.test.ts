/**
 * When the Eid screen and the after-Eid summary are due
 * (docs/ramadan-excused-plan.md T9).
 *
 * Arithmetic calendar: 1 Ramadan 1448 is 2027-02-07, the 29th 2027-03-07,
 * 2027-03-08 the day after it (pending until answered), and the
 * calendar's 1 Shawwal 2027-03-09.
 */
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import type { UserMonthStart } from '../src/hijri/userMonthStarts';
import { EID_SCREEN_DAYS, eidScreenDue, ramadanCounts, summaryDue } from '../src/ramadan/eid';
import type { FastEntry } from '../src/fasting/fasting';

let rows: UserMonthStart[] = [];
function setRows(next: UserMonthStart[]) {
  rows = next;
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts(rows);
}
const ask = () => ({ confirmEdges: true, rows });
const noAsk = () => ({ confirmEdges: false, rows });
const shawwal = (start: string, confirmed = true): UserMonthStart => ({ year: 1448, month: 10, start, confirmed, at: 'x' });

beforeEach(() => setRows([]));
afterAll(() => setRows([]));

describe('the Eid screen', () => {
  test('shown for a confirmed 1 Shawwal, on that day', () => {
    setRows([shawwal('2027-03-08')]);
    expect(eidScreenDue('2027-03-07', ask(), {})).toBeNull();
    expect(eidScreenDue('2027-03-08', ask(), {})?.hijriYear).toBe(1448);
  });

  test('never for an assumed one: asked and never answered', () => {
    for (const d of ['2027-03-08', '2027-03-09', '2027-03-10', '2027-03-11']) {
      expect(eidScreenDue(d, ask(), {})).toBeNull();
    }
  });

  test('once only', () => {
    setRows([shawwal('2027-03-08')]);
    expect(eidScreenDue('2027-03-08', ask(), { '1448': '2027-03-08T07:00:00Z' })).toBeNull();
    expect(eidScreenDue('2027-03-09', ask(), { '1448': '2027-03-08T07:00:00Z' })).toBeNull();
  });

  test('a day late when the question is answered on the day after the 29th', () => {
    // Ignored on the evening of the 29th; answered the next day as "today is the 30th".
    setRows([shawwal('2027-03-09')]);
    expect(eidScreenDue('2027-03-08', ask(), {})).toBeNull();
    expect(eidScreenDue('2027-03-09', ask(), {})?.hijriYear).toBe(1448);
  });

  test('on the days of Eid only', () => {
    setRows([shawwal('2027-03-08')]);
    expect(eidScreenDue('2027-03-10', ask(), {})?.hijriYear).toBe(1448);
    expect(EID_SCREEN_DAYS).toBe(3);
    expect(eidScreenDue('2027-03-11', ask(), {})).toBeNull();
  });

  test('not asking: shown on the calendar’s date', () => {
    expect(eidScreenDue('2027-03-08', noAsk(), {})).toBeNull();
    expect(eidScreenDue('2027-03-09', noAsk(), {})?.hijriYear).toBe(1448);
  });
});

describe('the summary on the Log', () => {
  test('after the month ends, confirmed or not, until dismissed', () => {
    expect(summaryDue('2027-03-08', ask(), {})).toBeNull();
    expect(summaryDue('2027-03-09', ask(), {})?.hijriYear).toBe(1448);
    expect(summaryDue('2027-03-20', ask(), { '1448': 'x' })).toBeNull();
  });

  test('for thirty days at most', () => {
    expect(summaryDue('2027-04-07', ask(), {})?.hijriYear).toBe(1448);
    expect(summaryDue('2027-04-08', ask(), {})).toBeNull();
  });

  test('its numbers: Ramadan fasts of that month, and what is owed from it', () => {
    setRows([shawwal('2027-03-08')]);
    const year = eidScreenDue('2027-03-08', ask(), {})!;
    const e = (date: string, more: Partial<FastEntry>): FastEntry => ({
      date,
      type: 'ramadan',
      completed: true,
      loggedAt: 'x',
      ...more,
    });
    const fasts = [
      e('2027-02-07', {}),
      e('2027-02-08', {}),
      e('2027-02-09', { completed: false, missed: true }),
      e('2027-02-10', { cleared: true }),
      e('2027-03-10', { type: 'voluntary' }),
      e('2026-02-20', {}),
    ];
    expect(ramadanCounts(fasts, year, ask(), '2027-03-08')).toEqual({ fasted: 2, owed: 1 });
  });
});

describe('no surface names Eid on the calendar’s guess', () => {
  // A calendar whose Ramadan 1448 is 29 days: move Shawwal a day early, unconfirmed
  // rows do not exist for Shawwal, so use the adjustment-free tabular year 1447
  // instead if it is 29 days; otherwise assert on the helper directly.
  const { eidIsUndecided } = require('../src/ramadan/ramadanYear') as typeof import('../src/ramadan/ramadanYear');
  const S = { year: 1448, month: 10, day: 1 };

  test('undecided while asking, on the 29th’s evening and the day after', () => {
    expect(eidIsUndecided(S, '2027-03-07', ask())).toBe(true);
    expect(eidIsUndecided(S, '2027-03-08', ask())).toBe(true);
  });
  test('decided once answered, once the question is over, or when the app does not ask', () => {
    expect(eidIsUndecided(S, '2027-03-09', ask())).toBe(false);
    expect(eidIsUndecided(S, '2027-03-08', noAsk())).toBe(false);
    setRows([shawwal('2027-03-08')]);
    expect(eidIsUndecided(S, '2027-03-08', ask())).toBe(false);
  });
  test('only ever about 1 Shawwal', () => {
    expect(eidIsUndecided({ year: 1448, month: 10, day: 2 }, '2027-03-08', ask())).toBe(false);
    expect(eidIsUndecided({ year: 1448, month: 12, day: 10 }, '2027-03-08', ask())).toBe(false);
  });
});
