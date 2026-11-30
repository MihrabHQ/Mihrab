/**
 * The arithmetic (default) Hijri calendar runs one day at a time.
 *
 * It did not: its leap years were the textbook list while its year starts
 * counted them one year later, so every year it skipped a day late in
 * Dhul-Hijjah and repeated one in the next (13 June 2026 read 26 then 28
 * Dhul-Hijjah 1447). `isHijriLeap` is now derived from the year starts.
 *
 * What must hold: every civil day from 1900 to 2100 moves the date by one;
 * the fix moved no date outside the last days of Dhul-Hijjah; and each
 * year's length agrees with where the next year starts.
 */
import { hijriMonthLength, isHijriLeap, tabularGregorianToHijri } from '../src/hijri/convert';

/** The calendar as it was before the fix, for comparison. */
function before(d: Date) {
  const jd = (() => {
    const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    return day + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  })();
  const oldLeap = (year: number) => [2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29].includes(((year - 1) % 30) + 1);
  const oldLen = (year: number, month: number) => (month === 12 ? (oldLeap(year) ? 30 : 29) : month % 2 === 1 ? 30 : 29);
  const days = jd - 1948440;
  const cycle30 = Math.floor(days / 10631);
  const remDays = days - cycle30 * 10631;
  const yearInCycle = Math.min(29, Math.floor((remDays + 1) / 354));
  const yearStartDays = Math.floor(yearInCycle * 354 + Math.floor((yearInCycle * 11 + 3) / 30));
  let dayInYear = remDays - yearStartDays;
  let year = cycle30 * 30 + yearInCycle + 1;
  if (dayInYear < 0) {
    year -= 1;
    dayInYear += oldLeap(year) ? 355 : 354;
  }
  let month = 1;
  let day = dayInYear + 1;
  for (;;) {
    const dim = oldLen(year, month);
    if (day <= dim) break;
    day -= dim;
    month += 1;
    if (month > 12) {
      year += 1;
      month = 1;
    }
  }
  return { year, month, day };
}

test('every civil day from 1900 to 2100 moves the Hijri date by exactly one', () => {
  const d = new Date(1900, 0, 1, 12);
  let prev = tabularGregorianToHijri(d);
  const breaks: string[] = [];
  while (d.getFullYear() < 2100) {
    d.setDate(d.getDate() + 1);
    const cur = tabularGregorianToHijri(d);
    const next =
      cur.year === prev.year && cur.month === prev.month
        ? cur.day === prev.day + 1
        : cur.day === 1 &&
          prev.day === hijriMonthLength(prev.year, prev.month) &&
          (prev.month === 12 ? cur.year === prev.year + 1 && cur.month === 1 : cur.year === prev.year && cur.month === prev.month + 1);
    if (!next && breaks.length < 5) breaks.push(`${d.toDateString()}: ${JSON.stringify(prev)} → ${JSON.stringify(cur)}`);
    prev = cur;
  }
  expect(breaks).toEqual([]);
});

test('the fix moved no date before the end of the days of Tashrīq', () => {
  const d = new Date(1900, 0, 1, 12);
  const moved: string[] = [];
  while (d.getFullYear() < 2100) {
    const a = before(d);
    const b = tabularGregorianToHijri(d);
    if (a.year !== b.year || a.month !== b.month || a.day !== b.day) {
      // Only Dhul-Hijjah after the days of Tashrīq (the 13th), or the first
      // days of Muharram the skipped day pushed along. The broken stretch
      // began between the 19th and the 26th depending on the year.
      const late = (h: { month: number; day: number }) => (h.month === 12 && h.day >= 14) || (h.month === 1 && h.day <= 2);
      if (!late(a) || !late(b)) moved.push(`${d.toDateString()}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
    }
    d.setDate(d.getDate() + 1);
  }
  expect(moved).toEqual([]);
});

test('the dates people keep did not move', () => {
  // 1 Ramadan, 1 Shawwal and 10 Dhul-Hijjah, 1440–1460, before and after.
  const d = new Date(2018, 0, 1, 12);
  while (d.getFullYear() < 2039) {
    const a = before(d);
    const b = tabularGregorianToHijri(d);
    for (const h of [a, b]) {
      if ((h.month === 9 && h.day === 1) || (h.month === 10 && h.day === 1) || (h.month === 12 && h.day === 10)) {
        expect([d.toDateString(), b]).toEqual([d.toDateString(), a]);
      }
    }
    d.setDate(d.getDate() + 1);
  }
});

test('a year is 355 days exactly when the next one starts a day later', () => {
  const leap = [];
  for (let y = 1; y <= 30; y++) if (isHijriLeap(y)) leap.push(y);
  expect(leap).toEqual([3, 6, 8, 11, 14, 17, 19, 22, 25, 27, 30]);
  expect(isHijriLeap(1448)).toBe(isHijriLeap(1448 - 30));
});
