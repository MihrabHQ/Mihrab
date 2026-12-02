/**
 * The days no fast is kept on — the two Eids and the days of Tashriq — are
 * never recommended as a sunnah fast and never reminded of, whatever weekday
 * or day of the month they fall on.
 *
 * Found by walking Ramadan 1448 on a device: Eid al-Fitr fell on Monday
 * 8 March 2027, and the Log said "A Sunnah voluntary fast falls on this date".
 */
import * as fs from 'fs';
import * as path from 'path';
import { gregorianToHijri } from '../src/hijri/convert';
import { isNoFastDay } from '../src/hijri/events';
import { isRecommendedVoluntaryFastDay } from '../src/fasting/fasting';
import { collectCandidates } from '../src/notifications/fastingReminders';

const noon = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);

/** Every civil day of the given years that the app's calendar reads as a no-fast day. */
function noFastDays(fromYear: number, toYear: number): Date[] {
  const out: Date[] = [];
  for (const d = noon(fromYear, 1, 1); d.getFullYear() <= toYear; d.setDate(d.getDate() + 1)) {
    if (isNoFastDay(gregorianToHijri(d))) out.push(new Date(d));
  }
  return out;
}

describe('isNoFastDay', () => {
  it('is the two Eids and the three days of Tashriq, and nothing else', () => {
    const yes = [
      [10, 1],
      [12, 10],
      [12, 11],
      [12, 12],
      [12, 13],
    ];
    for (let month = 1; month <= 12; month++) {
      for (let day = 1; day <= 30; day++) {
        const expected = yes.some(([m, d]) => m === month && d === day);
        expect([month, day, isNoFastDay({ year: 1448, month, day })]).toEqual([month, day, expected]);
      }
    }
  });

  it('leaves the fasts beside them alone: Arafah, and the six of Shawwal', () => {
    expect(isNoFastDay({ year: 1448, month: 12, day: 9 })).toBe(false);
    expect(isNoFastDay({ year: 1448, month: 10, day: 2 })).toBe(false);
  });
});

describe('a sunnah fast is never recommended on a no-fast day', () => {
  const days = noFastDays(2025, 2035);

  it('finds five such days a year', () => {
    expect(days.length).toBeGreaterThanOrEqual(50);
  });

  it('none of them is recommended — the Mondays, Thursdays and the 13th among them', () => {
    const weekdayOrWhite = days.filter(d => d.getDay() === 1 || d.getDay() === 4 || gregorianToHijri(d).day === 13);
    // The case has to be in the sample, or this proves nothing.
    expect(weekdayOrWhite.length).toBeGreaterThan(10);
    expect(days.filter(d => isRecommendedVoluntaryFastDay(d))).toEqual([]);
  });

  it('Eid al-Fitr 1448 on a Monday — the day it was found on', () => {
    const eid = noon(2027, 3, 8);
    if (gregorianToHijri(eid).month === 10 && gregorianToHijri(eid).day === 1) {
      expect(eid.getDay()).toBe(1);
      expect(isRecommendedVoluntaryFastDay(eid)).toBe(false);
    }
    // The Thursday after is an ordinary Thursday.
    expect(isRecommendedVoluntaryFastDay(noon(2027, 3, 11))).toBe(true);
  });

  it('the six of Shawwal are recommended, as the reminders already say — and the 1st and 8th are not for that', () => {
    // Shawwal 1448 by the app's calendar; found, not typed in.
    const days: Date[] = [];
    for (const d = noon(2027, 3, 1); d <= noon(2027, 4, 15); d.setDate(d.getDate() + 1)) {
      if (gregorianToHijri(d).month === 10) days.push(new Date(d));
    }
    const byDay = (n: number) => days.find(d => gregorianToHijri(d).day === n)!;
    for (let n = 2; n <= 7; n++) expect([n, isRecommendedVoluntaryFastDay(byDay(n))]).toEqual([n, true]);
    expect(isRecommendedVoluntaryFastDay(byDay(1))).toBe(false);
    const eighth = byDay(8);
    expect(isRecommendedVoluntaryFastDay(eighth)).toBe(eighth.getDay() === 1 || eighth.getDay() === 4);
  });

  it('ordinary Mondays and Thursdays are still recommended', () => {
    expect(isRecommendedVoluntaryFastDay(noon(2026, 4, 13))).toBe(true);
    expect(isRecommendedVoluntaryFastDay(noon(2026, 4, 16))).toBe(true);
  });
});

describe('no reminder is scheduled for a no-fast day', () => {
  it('across ten years of look-ahead windows', () => {
    for (let year = 2025; year <= 2035; year++) {
      for (const c of collectCandidates(noon(year, 1, 1), 366)) {
        expect([c.idSuffix, isNoFastDay(gregorianToHijri(c.date))]).toEqual([c.idSuffix, false]);
      }
    }
  });

  it('still reminds of Arafah and of the six of Shawwal', () => {
    const keys = new Set(collectCandidates(noon(2027, 1, 1), 366).map(c => c.reasonKey));
    expect(keys.has('arafah')).toBe(true);
    expect(keys.has('sixOfShawwal')).toBe(true);
    expect(keys.has('monday')).toBe(true);
  });
});

describe('the fasting page', () => {
  it("ties its Monday/Thursday line to the day being a recommended one", () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'screens', 'FastingScreen.tsx'), 'utf8');
    // Either shape the page has had: a named flag, or the condition inline.
    expect(src).toMatch(/=== 1 \|\| (dow|now\.getDay\(\)) === 4\) && isRecommended/);
  });
});

describe('fasting reminders in and around Ramadan', () => {
  // Found on the emulator in Ramadan 1448: "Tomorrow is Monday — a Sunnah
  // fast" every Sunday and Wednesday of the month, and two reminders on
  // Thursday 11 and Monday 15 March 2027 (the weekday and the six of Shawwal).
  const reminders = collectCandidates(noon(2026, 1, 1), 3 * 366);
  const ymd = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

  it('never reminds of a sunnah fast on a day of Ramadan', () => {
    const inRamadan = reminders.filter((c) => gregorianToHijri(c.date).month === 9);
    expect(inRamadan.map((c) => `${ymd(c.date)} ${c.reasonKey}`)).toEqual([]);
  });

  it('gives a day one reminder, its occasion over its weekday', () => {
    const seen = new Map<string, string[]>();
    for (const c of reminders) seen.set(ymd(c.date), [...(seen.get(ymd(c.date)) ?? []), c.reasonKey]);
    const twice = [...seen].filter(([, r]) => r.length > 1);
    expect(twice).toEqual([]);
    expect(seen.get('2027-3-11')).toEqual(['sixOfShawwal']);
    expect(seen.get('2027-3-15')).toEqual(['sixOfShawwal']);
  });

  it('still reminds of Monday and Thursday outside Ramadan', () => {
    expect(reminders.some((c) => c.reasonKey === 'monday')).toBe(true);
    expect(reminders.some((c) => c.reasonKey === 'thursday')).toBe(true);
  });
});
