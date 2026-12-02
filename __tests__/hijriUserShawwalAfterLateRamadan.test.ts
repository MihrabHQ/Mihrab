/**
 * "Tomorrow is the 30th", after a Ramadan confirmed two days later than the
 * calendar's, in a calendar whose own Ramadan that year is 29 days: the
 * Shawwal the user confirms is three days from the table's, and was refused
 * as too far — the app then called the 30th day Eid (audit, 2026-12-02).
 */
import { setHijriCalendar, setHijriUserMonthStarts, type HijriCalendarId } from '../src/hijri/calendar';
import { calendarGregorianToHijri, gregorianToHijri } from '../src/hijri/convert';
import { addDaysKey, civilFirstDayOf, daysBetween, ramadanYearFor } from '../src/ramadan/ramadanYear';

const noon = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
const AT = '2027-01-01T00:00:00.000Z';

afterEach(() => {
  setHijriUserMonthStarts([]);
  setHijriCalendar('tabular', 0);
});

/** A year whose Ramadan is 29 days in this calendar's own table. */
function shortRamadanYear(id: HijriCalendarId): { year: number; R: string } | null {
  setHijriCalendar(id, 0);
  setHijriUserMonthStarts([]);
  for (let year = 1446; year <= 1452; year++) {
    const R = civilFirstDayOf(year, 9, calendarGregorianToHijri);
    const S = civilFirstDayOf(year, 10, calendarGregorianToHijri);
    if (R && S && daysBetween(R, S) === 29) return { year, R };
  }
  return null;
}

describe.each(['mabims', 'khgt'] as HijriCalendarId[])('%s', id => {
  it('keeps a 30-day Ramadan that began two days after the calendar’s', () => {
    const found = shortRamadanYear(id);
    if (!found) return; // no 29-day Ramadan in the table's years: nothing to break
    const { year, R } = found;
    const start = addDaysKey(R, 2);
    const eid = addDaysKey(start, 30);
    const rows = [
      { year, month: 9 as const, start, confirmed: true, at: AT },
      { year, month: 10 as const, start: eid, confirmed: true, at: AT },
    ];
    setHijriUserMonthStarts(rows);
    expect(gregorianToHijri(noon(start))).toMatchObject({ month: 9, day: 1 });
    expect(gregorianToHijri(noon(addDaysKey(start, 29)))).toMatchObject({ month: 9, day: 30 });
    expect(gregorianToHijri(noon(eid))).toMatchObject({ month: 10, day: 1 });
    const y = ramadanYearFor(year, eid, { confirmEdges: true, rows });
    expect(y).toMatchObject({ start, end: eid, endConfirmed: true, length: 30 });
    // And every month after is still 29 or 30 days.
    let prev = eid;
    for (let m = 11; m <= 12; m++) {
      const next = civilFirstDayOf(year, m) as string;
      expect([29, 30]).toContain(daysBetween(prev, next));
      prev = next;
    }
  });
});

it('a Shawwal far from the calendar with no confirmed Ramadan beside it is still refused', () => {
  setHijriCalendar('tabular', 0);
  const R = civilFirstDayOf(1448, 9, calendarGregorianToHijri) as string;
  const S = civilFirstDayOf(1448, 10, calendarGregorianToHijri) as string;
  setHijriUserMonthStarts([{ year: 1448, month: 10, start: addDaysKey(S, 5), confirmed: true, at: AT }]);
  expect(civilFirstDayOf(1448, 10)).toBe(S);
  expect(civilFirstDayOf(1448, 9)).toBe(R);
});
