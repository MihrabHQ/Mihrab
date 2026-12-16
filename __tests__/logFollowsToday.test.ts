/**
 * Two things the Ramadan walk-through found on the Log (2026-12-02):
 *
 *  - left on today, it stayed on that day after midnight, under a "Back to
 *    today" link;
 *  - it marked the odd nights on the day AFTER each (the 21st, 23rd, …),
 *    all day, while Today marks them from Maghrib on the 20th, 22nd, … —
 *    so on the evening of the 25th the Log said "an odd night" and Today,
 *    rightly, did not.
 */
import * as fs from 'fs';
import * as path from 'path';
import { followToday } from '../src/journal/followToday';
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import { ODD_NIGHT_EVES, addDaysKey, civilFirstDayOf, ramadanDayOfDate, ramadanToday } from '../src/ramadan/ramadanYear';

const LOG = fs.readFileSync(path.join(__dirname, '..', 'src', 'screens', 'LogScreen.tsx'), 'utf8');

describe('followToday', () => {
  it('a screen on today follows today', () => {
    expect(followToday('2027-03-08', '2027-03-08', '2027-03-09')).toBe('2027-03-09');
    // …however long it was away.
    expect(followToday('2027-03-08', '2027-03-08', '2027-03-12')).toBe('2027-03-12');
  });

  it('a screen on a day the user stepped to stays there', () => {
    expect(followToday('2027-03-05', '2027-03-08', '2027-03-09')).toBe('2027-03-05');
  });

  it('nothing moves while the day has not changed', () => {
    expect(followToday('2027-03-08', '2027-03-08', '2027-03-08')).toBe('2027-03-08');
    expect(followToday('2027-03-05', '2027-03-08', '2027-03-08')).toBe('2027-03-05');
  });

  it('the Log uses it, in render', () => {
    expect(LOG).toMatch(/setSelected\(cur => followToday\(cur, seenToday, today\)\)/);
  });
});

describe('the odd nights, on the Log as on Today', () => {
  beforeAll(() => {
    setHijriCalendar('tabular', 0);
    setHijriUserMonthStarts([]);
  });

  it('the Log marks the days whose evening begins an odd night', () => {
    expect(LOG).toMatch(/ODD_NIGHT_EVES\.includes\(ramadanDay\)/);
    expect(LOG).not.toMatch(/ODD_NIGHT_DAYS/);
  });

  it("those are exactly the days Today's card says it on, after Maghrib", () => {
    const opts = { confirmEdges: false, rows: [] };
    const R = civilFirstDayOf(1448, 9)!;
    const marked: number[] = [];
    for (let n = 0; n < 30; n++) {
      const key = addDaysKey(R, n);
      const day = ramadanDayOfDate(key, opts);
      if (day == null) continue;
      const [y, m, d] = key.split('-').map(Number);
      const evening = new Date(y, m - 1, d, 21, 0);
      const r = ramadanToday(
        evening,
        { maghrib: new Date(y, m - 1, d, 18, 0), fajr: new Date(y, m - 1, d, 4, 30) },
        opts,
      );
      if (r.oddNight) marked.push(day);
      // …and never at noon of that day because of the evening to come.
      const noon = ramadanToday(
        new Date(y, m - 1, d, 12, 0),
        { maghrib: new Date(y, m - 1, d, 18, 0), fajr: new Date(y, m - 1, d, 4, 30) },
        opts,
      );
      expect([day, noon.oddNight]).toEqual([day, false]);
    }
    expect(marked).toEqual([...ODD_NIGHT_EVES]);
  });
});

describe("a Ramadan day's fast is the Log's first row, in the prayers' grammar", () => {
  it('sits above the prayers, with two chips', () => {
    const row = LOG.indexOf("label={t('ramadan.fastCheckFasted', 'Fasted')}");
    expect(row).toBeGreaterThan(0);
    expect(row).toBeLessThan(LOG.indexOf('{PRAYERS.map((prayer, index) => {'));
    expect(LOG).toMatch(/label=\{t\('ramadan\.fastNotFasted', 'Not fasted'\)\}\s+selected=\{dayFastState === 'not-fasted'\}/);
  });

  it('the row at the foot is for days outside Ramadan only', () => {
    expect(LOG).toMatch(/\{ramadanDay != null \|\| \(noFastDay && dayFastState === 'blank'\) \? null : \(\s+<View\s+style=\{\[\s+styles\.panelSection,\s+styles\.panelDivider,\s+styles\.fastRow,/);
  });

  it('the chosen answer, tapped again, takes it back; the other answer is one tap', () => {
    expect(LOG).toMatch(/onPress=\{dayFastState === 'not-fasted' \? toggleFast : markNotFasted\}/);
    expect(LOG).toMatch(/dayFastState === 'fasted' \|\| dayFastState === 'blank' \? toggleFast : markFastedInstead/);
  });
});
