/**
 * The Hijri date set to change at Maghrib (`hijri/hijriDayStart`,
 * Settings → Prayer times → Calendar & Ramadan).
 *
 * Arithmetic calendar: 1 Ramadan 1448 is 2027-02-07, its 29th is
 * 2027-03-07, and 2027-03-08 is the day after — pending until answered.
 */
import fs from 'fs';
import path from 'path';

import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import { setRamadanConfirmEdges } from '../src/ramadan/ramadanSettings';
import { formatHijriLabel, formatHijriNow } from '../src/hijri/formatHijriLabel';
import {
  _resetHijriDayStart,
  hijriCivilDate,
  hijriDateFromMaghrib,
  hijriDayStartVersion,
  setHijriDateFromMaghrib,
  setHijriMaghrib,
  subscribeHijriDayStart,
} from '../src/hijri/hijriDayStart';
import { civilDayKey } from '../src/hijri/islamicDay';
import { ramadanToday } from '../src/ramadan/ramadanYear';
import { DEFAULT_SETTINGS } from '../src/settings/types';
import type { UserMonthStart } from '../src/hijri/userMonthStarts';
import { sourceOf } from '../jest/sourceOf';

const at = (ymd: string, hh: number, mm = 0) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, hh, mm);
};
function calendar(rows: UserMonthStart[] = [], confirmEdges = true) {
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts(rows);
  setRamadanConfirmEdges(confirmEdges);
}
/** The setting on, with maghrib at 18:00 on `ymd`. */
function turnOn(ymd: string) {
  setHijriDateFromMaghrib(true);
  setHijriMaghrib(at(ymd, 18));
}

beforeEach(() => {
  jest.useRealTimers();
  _resetHijriDayStart();
  calendar();
});
afterAll(() => {
  _resetHijriDayStart();
  calendar();
});

describe('which civil date the Hijri date NOW is read from', () => {
  test('off (the default): the civil date at every hour', () => {
    setHijriMaghrib(at('2026-12-09', 15));
    expect(hijriDateFromMaghrib()).toBe(false);
    expect(civilDayKey(hijriCivilDate(at('2026-12-09', 20)))).toBe('2026-12-09');
  });

  test('on: today until maghrib, tomorrow from it, today again past midnight', () => {
    turnOn('2026-12-09');
    expect(civilDayKey(hijriCivilDate(at('2026-12-09', 3)))).toBe('2026-12-09');
    expect(civilDayKey(hijriCivilDate(at('2026-12-09', 17, 59)))).toBe('2026-12-09');
    expect(civilDayKey(hijriCivilDate(at('2026-12-09', 18)))).toBe('2026-12-10');
    expect(civilDayKey(hijriCivilDate(at('2026-12-09', 23, 59)))).toBe('2026-12-10');
    // Yesterday's maghrib cannot answer for today: the small hours are
    // already the date of today's daylight, and it is not moved twice.
    expect(civilDayKey(hijriCivilDate(at('2026-12-10', 0, 30)))).toBe('2026-12-10');
    expect(civilDayKey(hijriCivilDate(at('2026-12-10', 19)))).toBe('2026-12-10');
  });

  test('on with no maghrib (no location, a polar day, an unreadable clock): the civil date', () => {
    setHijriDateFromMaghrib(true);
    expect(civilDayKey(hijriCivilDate(at('2026-12-09', 23)))).toBe('2026-12-09');
    setHijriMaghrib(new Date(NaN));
    expect(civilDayKey(hijriCivilDate(at('2026-12-09', 23)))).toBe('2026-12-09');
  });

  test('crossing a month and a year: 31 December evening is 1 January’s date', () => {
    turnOn('2026-12-31');
    expect(civilDayKey(hijriCivilDate(at('2026-12-31', 19)))).toBe('2027-01-01');
  });
});

describe('who is told', () => {
  test('the switch tells listeners; an equal value does not', () => {
    const seen: number[] = [];
    subscribeHijriDayStart(() => seen.push(hijriDayStartVersion()));
    setHijriDateFromMaghrib(true);
    setHijriDateFromMaghrib(true);
    setHijriDateFromMaghrib('yes');
    expect(seen).toEqual([1, 2]);
    expect(hijriDateFromMaghrib()).toBe(false);
  });

  test('a maghrib published while off wakes nobody, and is there when switched on', () => {
    let calls = 0;
    subscribeHijriDayStart(() => (calls += 1));
    setHijriMaghrib(at('2026-12-09', 18));
    expect(calls).toBe(0);
    setHijriDateFromMaghrib(true);
    expect(calls).toBe(1);
    expect(civilDayKey(hijriCivilDate(at('2026-12-09', 19)))).toBe('2026-12-10');
  });

  test('maghrib passing wakes a screen on the glass, once', () => {
    jest.useFakeTimers();
    jest.setSystemTime(at('2026-12-09', 17, 59));
    let calls = 0;
    subscribeHijriDayStart(() => (calls += 1));
    turnOn('2026-12-09');
    const before = calls;
    jest.advanceTimersByTime(59_000);
    expect(calls).toBe(before);
    jest.advanceTimersByTime(2_000);
    expect(calls).toBe(before + 1);
    jest.advanceTimersByTime(3 * 60 * 60 * 1000);
    expect(calls).toBe(before + 1);
  });

  test('every screen that prints a Hijri date listens through one hook', () => {
    const hook = fs.readFileSync(path.join(__dirname, '../src/hijri/useHijriCalendarVersion.ts'), 'utf8');
    expect(hook).toMatch(/subscribeHijriDayStart\(listener\)/);
    expect(hook).toMatch(/hijriCalendarVersion\(\) \+ hijriDayStartVersion\(\)/);
  });
});

describe('the date line', () => {
  test('an ordinary evening: the next date from maghrib, and a civil day’s label never moves', () => {
    turnOn('2026-12-09');
    const noon = formatHijriNow(at('2026-12-09', 12));
    const evening = formatHijriNow(at('2026-12-09', 19));
    expect(noon).toBe(formatHijriLabel(at('2026-12-09', 12)));
    expect(evening).toBe(formatHijriLabel(at('2026-12-10', 12)));
    expect(evening).not.toBe(noon);
    // A row of the month table, a day in the Log: the day's own date.
    expect(formatHijriLabel(at('2026-12-09', 19))).toBe(noon);
  });

  test('off: the evening keeps the day’s date', () => {
    setHijriMaghrib(at('2026-12-09', 18));
    expect(formatHijriNow(at('2026-12-09', 19))).toBe(formatHijriLabel(at('2026-12-09', 12)));
  });
});

describe('Ramadan', () => {
  test('the eve of Ramadan: 1 Ramadan from maghrib — the night of the first tarawih', () => {
    turnOn('2027-02-06');
    expect(formatHijriNow(at('2027-02-06', 12))).toBe("29 Sha'ban 1448");
    expect(formatHijriNow(at('2027-02-06', 19))).toBe('1 Ramadan 1448');
    // …which is the evening the core already calls a Ramadan night.
    const r = ramadanToday(
      at('2027-02-06', 19),
      { maghrib: at('2027-02-06', 18), fajr: at('2027-02-06', 5) },
      { confirmEdges: true, rows: [] },
    );
    expect(r.ramadanIslamicDay).toBe(true);
    expect(r.question).toBe('start');
  });

  test('the eve, answered "not yet": the date follows the answer', () => {
    calendar([{ year: 1448, month: 9, start: '2027-02-08', confirmed: true, at: 'x' }]);
    turnOn('2027-02-06');
    expect(formatHijriNow(at('2027-02-06', 19))).not.toBe('1 Ramadan 1448');
    turnOn('2027-02-07');
    setHijriMaghrib(at('2027-02-07', 18));
    expect(formatHijriNow(at('2027-02-07', 19))).toBe('1 Ramadan 1448');
  });

  test('the evening of the 29th, unanswered: the night of doubt is named both ways', () => {
    turnOn('2027-03-07');
    expect(formatHijriNow(at('2027-03-07', 12))).toBe('29 Ramadan 1448');
    expect(formatHijriNow(at('2027-03-07', 19))).toBe('30 Ramadan 1448 or 1 Shawwal 1448');
    // Off, that evening is still the 29th and the pending name waits for midnight.
    setHijriDateFromMaghrib(false);
    expect(formatHijriNow(at('2027-03-07', 19))).toBe('29 Ramadan 1448');
  });

  test('the evening of the 29th, answered: Eid night says 1 Shawwal; a thirtieth says 30 Ramadan', () => {
    turnOn('2027-03-07');
    calendar([{ year: 1448, month: 10, start: '2027-03-08', confirmed: true, at: 'x' }]);
    expect(formatHijriNow(at('2027-03-07', 19))).toBe('1 Shawwal 1448');
    calendar([{ year: 1448, month: 10, start: '2027-03-09', confirmed: true, at: 'x' }]);
    expect(formatHijriNow(at('2027-03-07', 19))).toBe('30 Ramadan 1448');
    // …and the evening of that thirtieth is Eid night.
    setHijriMaghrib(at('2027-03-08', 18));
    expect(formatHijriNow(at('2027-03-08', 19))).toBe('1 Shawwal 1448');
  });

  test('not asking (confirm off): the calendar’s date, turned at maghrib', () => {
    calendar([], false);
    turnOn('2027-03-07');
    expect(formatHijriNow(at('2027-03-07', 19))).toBe('30 Ramadan 1448');
  });

  test('switched on in the middle of a Ramadan evening: the date moves at once, the day count does not', () => {
    setHijriMaghrib(at('2027-02-20', 18));
    const now = at('2027-02-20', 21);
    const times = { maghrib: at('2027-02-20', 18), fajr: at('2027-02-20', 5) };
    const before = ramadanToday(now, times, { confirmEdges: true, rows: [] });
    expect(formatHijriNow(now)).toBe('14 Ramadan 1448');
    setHijriDateFromMaghrib(true);
    expect(formatHijriNow(now)).toBe('15 Ramadan 1448');
    // The fast that was just broken is still the 14th's, and the night is
    // the 15th's — an odd night's eve is decided by the core, not by this.
    expect(ramadanToday(now, times, { confirmEdges: true, rows: [] })).toEqual(before);
    expect(before.day).toBe(14);
    setHijriDateFromMaghrib(false);
    expect(formatHijriNow(now)).toBe('14 Ramadan 1448');
  });

  test('a day’s adjustment and the turn at maghrib add up, each once', () => {
    turnOn('2027-02-20');
    setHijriCalendar('tabular', 1);
    expect(formatHijriNow(at('2027-02-20', 12))).toBe('15 Ramadan 1448');
    expect(formatHijriNow(at('2027-02-20', 19))).toBe('16 Ramadan 1448');
  });
});

describe('the setting', () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

  test('is off by default, additive, and read strictly', () => {
    expect(DEFAULT_SETTINGS.hijriDateFromMaghrib).toBe(false);
    expect(read('src/settings/storage.ts')).toMatch(
      /merged\.hijriDateFromMaghrib = parsed\.hijriDateFromMaghrib === true;/,
    );
  });

  test('reaches the module from the provider, a cold load and a headless republish', () => {
    for (const f of [
      'src/context/PrayerSettingsContext.tsx',
      'src/settings/storage.ts',
      'src/widget/republishWidgetPayload.ts',
    ]) {
      expect(read(f)).toMatch(/setHijriDateFromMaghrib\((settings|s)\.hijriDateFromMaghrib\)/);
    }
    // Maghrib is published whether or not the setting is on.
    expect(read('src/widget/republishWidgetPayload.ts')).toMatch(
      /setHijriMaghrib\(window\[0\]\?\.Maghrib \? eventAt\('Maghrib', window\[0\], now\) : null\)/,
    );
  });

  test('lives with the calendar and the adjustment, not with the khatmah', () => {
    const card = read('src/screens/settings/HijriCalendarCard.tsx');
    expect(card).toMatch(/testID="settings-hijri-from-maghrib"/);
    expect(card).toMatch(/updateSettings\(\{ hijriDateFromMaghrib: next \}\)/);
    expect(card).toMatch(/formatHijriNow\(new Date\(clock\)\)/);
    expect(read('src/screens/settings/QuranKhatmahCard.tsx')).not.toMatch(/hijriDateFromMaghrib/);
  });

  test('Today moves only its own page, by the clock', () => {
    const home = sourceOf('src/screens/HomeScreen.tsx');
    expect(home).toMatch(
      /dayOffset === 0\s*\?\s*formatHijriNow\(new Date\(\)\)\s*:\s*formatHijriLabel\(addDays\(new Date\(\), dayOffset\)\)/,
    );
  });

  test('the widgets are told, and the single date they fall back to is the date now', () => {
    expect(read('src/widget/buildWidgetPayload.ts')).toMatch(
      /hijriDateFromMaghrib\(\) \? \{ hijriFromMaghrib: true as const \} : \{\}/,
    );
    expect(read('src/widget/collectWidgetExtras.ts')).toMatch(/buildHijriBlock\(hijriCivilDate\(now\)\)/);
  });
});
