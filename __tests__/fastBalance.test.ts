/**
 * Ramadan fasts to make up (docs/ramadan-excused-plan.md §4.5, T3).
 *
 * In the arithmetic calendar Ramadan 1447 is 2026-02-18 … 2026-03-19
 * (1 Shawwal 2026-03-20) and Ramadan 1448 is 2027-02-07 … 2027-03-08 —
 * worked out below from the calendar rather than typed in.
 */
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import { fastBalance } from '../src/fasting/balance';
import { markFasted, markNotFasted, deleteFastEntry, type FastEntry } from '../src/fasting/fasting';
import { addDaysKey, civilFirstDayOf } from '../src/ramadan/ramadanYear';
import type { RamadanOptions } from '../src/ramadan/ramadanSettings';

const OPTS: RamadanOptions = { confirmEdges: true, rows: [] };
const TODAY = '2027-06-01';

beforeAll(() => {
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts([]);
});

const R47 = () => civilFirstDayOf(1447, 9) as string;
const R48 = () => civilFirstDayOf(1448, 9) as string;
const S47 = () => civilFirstDayOf(1447, 10) as string;

function notFasted(start: string, days: number[]): FastEntry[] {
  return days.reduce<FastEntry[]>((e, d) => markNotFasted(e, addDaysKey(start, d)), []);
}
function makeUps(dates: string[]): FastEntry[] {
  return dates.reduce<FastEntry[]>((e, d) => markFasted(e, d, 'qadha'), []);
}

test('nothing owed, nothing to show', () => {
  expect(fastBalance([], OPTS, TODAY)).toEqual({ years: [], remaining: 0 });
  // A make-up fast with nothing to pay changes nothing.
  expect(fastBalance(makeUps(['2026-05-04']), OPTS, TODAY)).toEqual({ years: [], remaining: 0 });
});

test('two years, make-up fasts before, between and after', () => {
  const entries = [
    ...notFasted(R47(), [3, 4, 5]),
    ...notFasted(R48(), [10, 11]),
    ...makeUps([
      addDaysKey(R47(), 10), // during Ramadan 1447: pays nothing
      addDaysKey(S47(), 5), // after 1447: pays 1447
      addDaysKey(S47(), 40), // pays 1447
      addDaysKey(R48(), 40), // after 1448: 1447 is the oldest still owed
      addDaysKey(R48(), 41), // 1447 is done; pays 1448
    ]),
  ];
  const b = fastBalance(entries, OPTS, TODAY);
  expect(b.years).toEqual([
    { hijriYear: 1447, owed: 3, madeUp: 3, remaining: 0, payableFrom: addDaysKey(S47(), 1) },
    { hijriYear: 1448, owed: 2, madeUp: 1, remaining: 1, payableFrom: addDaysKey(civilFirstDayOf(1448, 10) as string, 1) },
  ]);
  expect(b.remaining).toBe(1);
});

test('a day marked not fasted outside Ramadan is not owed', () => {
  const stray = markNotFasted([], addDaysKey(R48(), -3));
  expect(fastBalance(stray, OPTS, TODAY).remaining).toBe(0);
});

test('a cleared row is not owed, and a day later fasted is not owed', () => {
  let e = notFasted(R48(), [2, 3]);
  e = deleteFastEntry(e, addDaysKey(R48(), 2));
  e = markFasted(e, addDaysKey(R48(), 3), 'ramadan');
  expect(fastBalance(e, OPTS, TODAY).remaining).toBe(0);
});

test('an old `completed: false` row is not owed', () => {
  const old: FastEntry[] = [
    { date: addDaysKey(R48(), 4), type: 'ramadan', completed: false, loggedAt: '2027-02-11T10:00:00Z' },
  ];
  expect(fastBalance(old, OPTS, TODAY).remaining).toBe(0);
});

test('a make-up fast is asked about only on a date where it would pay a day', () => {
  const { makeUpCountsOn } = require('../src/fasting/balance') as typeof import('../src/fasting/balance');
  const owed = notFasted(R48(), [2, 3]);
  const b = fastBalance(owed, OPTS, TODAY);
  // Before that Ramadan had ended — a date in January, or inside the month — it pays nothing.
  expect(makeUpCountsOn(b, '2027-01-15')).toBe(false);
  expect(makeUpCountsOn(b, addDaysKey(R48(), 10))).toBe(false);
  expect(makeUpCountsOn(b, '2027-04-01')).toBe(true);
  // Nothing owed: never.
  expect(makeUpCountsOn(fastBalance([], OPTS, TODAY), '2027-04-01')).toBe(false);
});

test('a make-up fast logged on Eid day pays nothing; the day after does', () => {
  // No fast is kept on 1 Shawwal. It counted from Eid itself (audit, 2026-12-02).
  const owed = notFasted(R47(), [3]);
  const onEid = fastBalance([...owed, ...makeUps([S47()])], OPTS, TODAY);
  expect(onEid.remaining).toBe(1);
  const dayAfter = fastBalance([...owed, ...makeUps([addDaysKey(S47(), 1)])], OPTS, TODAY);
  expect(dayAfter.remaining).toBe(0);
});
