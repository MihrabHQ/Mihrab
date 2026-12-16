/**
 * The Log offers no fast on an Eid or a day of Tashriq (it offered "Iftar
 * 18:12 · Mark as fasted" on the morning of Eid al-Fitr).
 */
import fs from 'fs';
import path from 'path';
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import { isNoFastDate } from '../src/fasting/fasting';

afterEach(() => setHijriUserMonthStarts([]));

describe('no fast on the days none is kept', () => {
  it('knows Eid al-Fitr by the user\'s own answer', () => {
    setHijriCalendar('tabular', 0);
    setHijriUserMonthStarts([
      { year: 1448, month: 9, start: '2027-02-07', confirmed: true, at: '2027-02-06T20:00:00.000Z' },
      { year: 1448, month: 10, start: '2027-03-08', confirmed: true, at: '2027-03-07T20:00:00.000Z' },
    ]);
    expect(isNoFastDate(new Date(2027, 2, 8, 12))).toBe(true);
    expect(isNoFastDate(new Date(2027, 2, 7, 12))).toBe(false);
    expect(isNoFastDate(new Date(2027, 2, 9, 12))).toBe(false);
  });

  it('the Log hides the fast row on such a day, unless a fast was recorded to unmark', () => {
    const log = fs.readFileSync(path.join(__dirname, '../src/screens/LogScreen.tsx'), 'utf8');
    expect(log).toContain('const noFastDay = isNoFastDate(selectedDate);');
    expect(log).toContain("{ramadanDay != null || (noFastDay && dayFastState === 'blank') ? null : (");
  });
});
