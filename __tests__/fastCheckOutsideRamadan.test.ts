/**
 * The Fast button on Maghrib's row outside Ramadan, for someone who turned
 * it on in Settings (`fastCheckOutsideRamadan`, off by default).
 */
import fs from 'fs';
import path from 'path';
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import { voluntaryFastCheckShown } from '../src/ramadan/fastCheck';
import { DEFAULT_SETTINGS } from '../src/settings/types';
import { mergeSettings } from '../src/sync/merge';

const ROWS = [
  { year: 1448, month: 9 as const, start: '2027-02-07', confirmed: true, at: '2027-02-06T20:00:00.000Z' },
  { year: 1448, month: 10 as const, start: '2027-03-08', confirmed: true, at: '2027-03-07T20:00:00.000Z' },
];
const OPTS = { confirmEdges: true, rows: ROWS };
beforeEach(() => {
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts(ROWS);
});
afterEach(() => setHijriUserMonthStarts([]));

describe('which days have it', () => {
  it('today and the days before, outside Ramadan', () => {
    expect(voluntaryFastCheckShown('2026-12-16', '2026-12-16', OPTS, false)).toBe(true);
    expect(voluntaryFastCheckShown('2026-12-10', '2026-12-16', OPTS, false)).toBe(true);
  });
  it('never a day still to come', () => {
    expect(voluntaryFastCheckShown('2026-12-17', '2026-12-16', OPTS, false)).toBe(false);
  });
  it('never a day of Ramadan: that day has Ramadan\'s own check, or none', () => {
    expect(voluntaryFastCheckShown('2027-02-20', '2027-02-20', OPTS, false)).toBe(false);
    expect(voluntaryFastCheckShown('2027-02-07', '2027-02-20', OPTS, false)).toBe(false);
    expect(voluntaryFastCheckShown('2027-02-06', '2027-02-20', OPTS, false)).toBe(true);
  });
  it('never an Eid or a day of Tashriq', () => {
    expect(voluntaryFastCheckShown('2027-03-08', '2027-03-08', OPTS, true)).toBe(false);
    expect(voluntaryFastCheckShown('2027-03-09', '2027-03-09', OPTS, false)).toBe(true);
  });
});

describe('the setting', () => {
  const read = (f: string) => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
  it('is off unless chosen, and survives storage and a sync', () => {
    expect(DEFAULT_SETTINGS.fastCheckOutsideRamadan).toBe(false);
    expect(read('settings/storage.ts')).toContain('merged.fastCheckOutsideRamadan = parsed.fastCheckOutsideRamadan === true;');
    const opts = { localLocation: {}, withLocation: false };
    expect(mergeSettings({ theme: 'dark' }, { theme: 'dark', fastCheckOutsideRamadan: true }, opts)).toMatchObject({ fastCheckOutsideRamadan: true });
    expect(mergeSettings({ theme: 'dark', fastCheckOutsideRamadan: true }, { theme: 'light' }, opts)).toMatchObject({ fastCheckOutsideRamadan: true });
  });
  it('is a switch under Settings, Ramadan', () => {
    expect(read('screens/settings/RamadanDatesCard.tsx')).toContain('onValueChange={v => updateSettings({ fastCheckOutsideRamadan: v })}');
  });
  it('a tap marks a voluntary fast, asks which when a make-up fast would count, and a second tap un-marks', () => {
    const hook = read('screens/home/useFastCheck.tsx');
    expect(hook).toMatch(/if \(state !== 'blank'\) void writeFastCleared\(date\);\s*else if \(makeUp && makeUpCountsOn\(makeUp, date\)\) setAskingKind\(date\);\s*else void writeFasted\(date, 'voluntary'\);/);
    // Ramadan's own check wins on a Ramadan day; this one only where it has none.
    expect(hook).toMatch(/if \(mode\) return pillFor\(date, mode\);\s*return outside && voluntaryFastCheckShown\(date, today, opts, isNoFastDate\(dayStart\)\)/);
  });
  it.each('en sv ar bn de es fr hi id ru tr ur zh'.split(' '))('is named and explained in %s', l => {
    const j = JSON.parse(read(`i18n/locales/${l}.json`));
    expect(j.settings.fastCheckOutsideRamadan).toBeTruthy();
    expect(j.settings.fastCheckOutsideRamadanHelp).toBeTruthy();
  });
});
