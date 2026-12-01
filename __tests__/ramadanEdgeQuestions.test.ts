/**
 * The two Ramadan questions (docs/ramadan-excused-plan.md §4.3, T5): which
 * is due, which answers fit the moment, what each one writes, and that the
 * written answer then moves the month the way it says.
 *
 * Arithmetic calendar: 1 Ramadan 1448 is 2027-02-07, a 30-day month by the
 * calendar, so 1 Shawwal by the calendar is 2027-03-09.
 */
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import { withUserMonthStart, type UserMonthStart } from '../src/hijri/userMonthStarts';
import {
  dueQuestion,
  endChoices,
  rowForAnswer,
  settingsRamadanYear,
  startChoices,
  type EdgeAnswerId,
} from '../src/ramadan/edgeQuestions';
import { ramadanToday, type RamadanToday } from '../src/ramadan/ramadanYear';

const NOW_ISO = '2027-02-06T18:00:00.000Z';
let rows: UserMonthStart[] = [];

function setRows(next: UserMonthStart[]) {
  rows = next;
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts(rows);
}
function at(ymd: string, hh: number): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, hh);
}
function today(ymd: string, hh: number): RamadanToday {
  const now = at(ymd, hh);
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const t = (h: number, m: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
  return ramadanToday(now, { maghrib: t(17, 30), fajr: t(5, 30) }, { confirmEdges: true, rows });
}
/** Answer the question due at (ymd, hh) and save the row, as the app does. */
function answer(ymd: string, hh: number, id: EdgeAnswerId): UserMonthStart | null {
  const q = dueQuestion(today(ymd, hh));
  expect(q?.answers).toContain(id);
  const row = rowForAnswer(id, q!.year, NOW_ISO);
  if (row) setRows(withUserMonthStart(rows, row));
  return row;
}

beforeEach(() => setRows([]));
afterAll(() => setRows([]));

describe('which question, and which answers', () => {
  test('the evening before, the first day, the 29th, the pending day; nothing else', () => {
    expect(dueQuestion(today('2027-02-06', 12))).toBeNull();
    expect(dueQuestion(today('2027-02-06', 18))).toMatchObject({
      kind: 'start',
      moment: 'eve',
      answers: ['start-tomorrow', 'start-today-early', 'start-not-yet'],
    });
    expect(dueQuestion(today('2027-02-07', 10))).toMatchObject({
      kind: 'start',
      moment: 'day',
      answers: ['start-began-today', 'start-begins-tomorrow'],
    });
    expect(dueQuestion(today('2027-02-08', 10))).toBeNull();
    expect(dueQuestion(today('2027-03-07', 12))).toBeNull();
    expect(dueQuestion(today('2027-03-07', 18))).toMatchObject({
      kind: 'end',
      moment: 'eve',
      answers: ['end-eid-tomorrow', 'end-thirtieth-tomorrow', 'end-not-yet'],
    });
    expect(dueQuestion(today('2027-03-08', 10))).toMatchObject({
      kind: 'end',
      moment: 'pending',
      answers: ['end-eid-today', 'end-thirtieth-today'],
    });
    expect(dueQuestion(today('2027-03-09', 10))).toBeNull();
  });
});

describe('what each answer writes, and what follows', () => {
  test('"Yes, it begins tomorrow": confirmed, and asked no more', () => {
    expect(answer('2027-02-06', 18, 'start-tomorrow')).toMatchObject({ month: 9, start: '2027-02-07', confirmed: true });
    expect(dueQuestion(today('2027-02-06', 18))).toBeNull();
    expect(today('2027-02-07', 10)).toMatchObject({ phase: 'in', day: 1 });
  });

  test('"It began today": the evening is already the first day', () => {
    answer('2027-02-06', 18, 'start-today-early');
    expect(rows[0]).toMatchObject({ start: '2027-02-06', confirmed: true });
    expect(today('2027-02-06', 18)).toMatchObject({ phase: 'in', day: 1, question: null });
  });

  test('"Not yet", twice: the start moves a day each time and the question comes back', () => {
    answer('2027-02-06', 18, 'start-not-yet');
    expect(rows[0]).toMatchObject({ start: '2027-02-08', confirmed: false });
    expect(today('2027-02-07', 10).phase).toBe('out');
    expect(dueQuestion(today('2027-02-07', 18))?.moment).toBe('eve');
    answer('2027-02-07', 18, 'start-not-yet');
    expect(rows[0]).toMatchObject({ start: '2027-02-09', confirmed: false });
    answer('2027-02-08', 18, 'start-tomorrow');
    expect(rows[0]).toMatchObject({ start: '2027-02-09', confirmed: true });
    expect(today('2027-02-09', 10)).toMatchObject({ phase: 'in', day: 1 });
  });

  test('on the first day: "began today" confirms it, "begins tomorrow" moves it', () => {
    answer('2027-02-07', 10, 'start-began-today');
    expect(rows[0]).toMatchObject({ start: '2027-02-07', confirmed: true });
    setRows([]);
    answer('2027-02-07', 10, 'start-begins-tomorrow');
    expect(rows[0]).toMatchObject({ start: '2027-02-08', confirmed: true });
    expect(today('2027-02-07', 10).phase).toBe('out');
  });

  test('the 29th: Eid tomorrow → Eid screen tomorrow', () => {
    setRows([{ year: 1448, month: 9, start: '2027-02-07', confirmed: true, at: NOW_ISO }]);
    answer('2027-03-07', 18, 'end-eid-tomorrow');
    expect(today('2027-03-08', 10).phase).toBe('eid');
  });

  test('the 29th: the 30th tomorrow → a fast tomorrow, Eid the day after, no second question', () => {
    setRows([{ year: 1448, month: 9, start: '2027-02-07', confirmed: true, at: NOW_ISO }]);
    answer('2027-03-07', 18, 'end-thirtieth-tomorrow');
    expect(today('2027-03-08', 10)).toMatchObject({ phase: 'in', day: 30, question: null });
    expect(today('2027-03-09', 10).phase).toBe('eid');
  });

  test('the 29th: "not announced yet" writes nothing and asks again on the pending day', () => {
    expect(answer('2027-03-07', 18, 'end-not-yet')).toBeNull();
    expect(rows).toEqual([]);
    expect(dueQuestion(today('2027-03-08', 10))?.moment).toBe('pending');
  });

  test('the pending day: "today is Eid" (a day late) and "today is the 30th"', () => {
    answer('2027-03-08', 10, 'end-eid-today');
    expect(today('2027-03-08', 12).phase).toBe('eid');
    setRows([]);
    answer('2027-03-08', 10, 'end-thirtieth-today');
    expect(today('2027-03-08', 12)).toMatchObject({ phase: 'in', day: 30 });
  });
});

describe('from Settings, in season and out of it', () => {
  test('the rows show from three days before the month until a month after Eid', () => {
    expect(settingsRamadanYear('2027-02-03')).toBeNull();
    expect(settingsRamadanYear('2027-02-04')).toEqual({ hijriYear: 1448, calendarStart: '2027-02-07' });
    expect(settingsRamadanYear('2027-04-07')).toEqual({ hijriYear: 1448, calendarStart: '2027-02-07' });
    expect(settingsRamadanYear('2027-04-08')).toBeNull();
    expect(settingsRamadanYear('2026-11-30')).toBeNull();
  });

  test("the choices: a day before the calendar's first day to two after it; Eid after 29 or 30", () => {
    expect(startChoices('2027-02-07').map(c => c.start)).toEqual(['2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09']);
    expect(endChoices('2027-02-07').map(c => c.start)).toEqual(['2027-03-08', '2027-03-09']);
  });

  test("Settings reads the calendar's own first day, whatever the user answered", () => {
    setRows([{ year: 1448, month: 9, start: '2027-02-08', confirmed: true, at: NOW_ISO }]);
    expect(settingsRamadanYear('2027-02-10')?.calendarStart).toBe('2027-02-07');
  });
});

describe('an answer the calendar would refuse is not offered', () => {
  beforeEach(() => setRows([]));
  afterAll(() => setRows([]));

  test('"not announced yet" twice, then not a third time — and the month never falls back', () => {
    // Eve of the calendar's first day, and the two evenings after it.
    answer('2027-02-06', 18, 'start-not-yet');
    answer('2027-02-07', 18, 'start-not-yet');
    const third = dueQuestion(today('2027-02-08', 18));
    expect(third?.kind).toBe('start');
    expect(third?.answers).toEqual(['start-tomorrow', 'start-today-early']);
    // Still the eve: the 9th is the first day, not the calendar's 7th.
    expect(today('2027-02-08', 12).phase).toBe('out');
    expect(today('2027-02-08', 12).day).toBeNull();
  });

  test('on the first day after two "not yet": only "it began today"', () => {
    answer('2027-02-06', 18, 'start-not-yet');
    answer('2027-02-07', 18, 'start-not-yet');
    const q = dueQuestion(today('2027-02-09', 10));
    expect(q?.moment).toBe('day');
    expect(q?.answers).toEqual(['start-began-today']);
  });

  test('with nothing answered every answer is offered, the same lists as before', () => {
    expect(dueQuestion(today('2027-02-06', 18))?.answers).toEqual([
      'start-tomorrow',
      'start-today-early',
      'start-not-yet',
    ]);
    expect(dueQuestion(today('2027-02-07', 10))?.answers).toEqual(['start-began-today', 'start-begins-tomorrow']);
  });
});
