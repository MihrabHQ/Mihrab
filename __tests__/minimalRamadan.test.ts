/**
 * Ramadan on the Minimal Today: no rows, the words already there change
 * (`src/ramadan/minimalRamadan.ts`).
 */
import fs from 'fs';
import path from 'path';
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import { minimalRamadan } from '../src/ramadan/minimalRamadan';
import { addDaysKey, civilFirstDayOf, ramadanToday } from '../src/ramadan/ramadanYear';
import type { TimingsMap } from '../src/types/prayer';

const DAY = { Imsak: '04:30', Fajr: '04:30', Sunrise: '06:30', Dhuhr: '12:00', Asr: '14:30', Maghrib: '17:00', Isha: '19:00' } as unknown as TimingsMap;
const EARLY = { ...DAY, Imsak: '04:20' } as TimingsMap;
const AT = '2027-01-01T00:00:00.000Z';

let R = '';
let rows: { year: number; month: 9 | 10; start: string; confirmed: boolean; at: string }[] = [];
beforeEach(() => {
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts([]);
  R = civilFirstDayOf(1448, 9) as string;
  rows = [{ year: 1448, month: 9, start: R, confirmed: true, at: AT }];
  setHijriUserMonthStarts(rows);
});
afterEach(() => setHijriUserMonthStarts([]));

function at(day: number, hh: number, mm = 0): Date {
  const [y, m, d] = addDaysKey(R, day - 1).split('-').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}
function on(now: Date, map: TimingsMap = DAY, r = rows) {
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const hm = (s: string) => new Date(dayStart.getTime() + (Number(s.slice(0, 2)) * 60 + Number(s.slice(3))) * 60_000);
  const today = ramadanToday(now, { maghrib: hm(map.Maghrib as string), fajr: hm(map.Fajr as string) }, { confirmEdges: true, rows: r });
  return minimalRamadan(today, map, map, now);
}

describe('the line under the countdown', () => {
  it('is Iftar through the day and Suhoor ends through the night', () => {
    expect(on(at(5, 10)).lead).toEqual({ prayer: 'Maghrib' });
    expect(on(at(5, 3)).lead).toEqual({ prayer: 'Fajr', imsak: null });
    expect(on(at(5, 21)).lead).toEqual({ prayer: 'Fajr', imsak: null });
  });

  it('gives Imsak its time when it is set before Fajr', () => {
    expect(on(at(5, 3), EARLY).lead).toEqual({ prayer: 'Fajr', imsak: '04:20' });
  });

  it('says nothing outside Ramadan, and begins on its eve', () => {
    expect(on(at(-5, 10)).lead).toBeNull();
    expect(on(at(0, 10)).lead).toBeNull();
    expect(on(at(0, 20)).lead).toEqual({ prayer: 'Fajr', imsak: null });
  });
});

describe('the footer', () => {
  it('names an odd night from its Maghrib to its Fajr', () => {
    expect(on(at(20, 16)).night).toBeNull();
    expect(on(at(20, 18)).night).toBe(21);
    expect(on(at(21, 3)).night).toBe(21);
    expect(on(at(21, 10)).night).toBeNull();
  });

  it('asks the question on the evening it is due, and not once answered', () => {
    expect(on(at(0, 20), DAY, []).question).toBe('start');
    expect(on(at(0, 20)).question).toBeNull();
    expect(on(at(29, 20)).question).toBe('end');
    expect(on(at(29, 10)).question).toBeNull();
  });
});

describe('the wiring', () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf-8');
  it('puts the lead before the prayer on the caption, and the rows in the sheet', () => {
    expect(read('src/screens/home/HeroToday.tsx')).toContain('captionLead?.[target.name]');
    const home = read('src/screens/HomeScreen.tsx');
    expect(home).toContain('onMinimalFooterPress = () => requestRamadanAsk()');
    expect(home).toMatch(/timesSheetExtra=\{\s*minimal/);
  });
  it.each('en sv ar bn de es fr hi id ru tr ur zh'.split(' '))('has "Suhoor ends" in %s', l => {
    expect(JSON.parse(read(`src/i18n/locales/${l}.json`)).ramadan.suhoorEnds).toBeTruthy();
  });
});
