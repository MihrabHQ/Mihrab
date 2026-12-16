/**
 * The fast check beside Maghrib (docs/ramadan-excused-plan.md T6): on
 * which days it shows, what a tap does at each moment, and how it reads.
 *
 * Arithmetic calendar: 1 Ramadan 1448 is 2027-02-07; 2027-03-08 is the
 * 30th day by the calendar, which is the pending day until answered.
 */
jest.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({
    t: (_key: string, fallback?: unknown) => (typeof fallback === 'string' ? fallback : _key),
    i18n: { language: 'en' },
  }),
}));

import { act, create } from 'react-test-renderer';
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import type { UserMonthStart } from '../src/hijri/userMonthStarts';
import { fastCheckMode, fastCheckTap } from '../src/ramadan/fastCheck';
import { FastCheck } from '../src/screens/home/FastCheck';
import type { AppPalette } from '../src/theme/appPalette';

let rows: UserMonthStart[] = [];
function setRows(next: UserMonthStart[]) {
  rows = next;
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts(rows);
}
const opts = () => ({ confirmEdges: true, rows });
const at = (ymd: string, hh: number) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, hh);
};
const maghribOn = (ymd: string) => at(ymd, 17);

beforeEach(() => setRows([]));
afterAll(() => setRows([]));

describe('on which days', () => {
  test('a Ramadan day: before Maghrib, from Maghrib, and a day behind', () => {
    const D = '2027-02-10';
    expect(fastCheckMode(D, D, at(D, 12), maghribOn(D), opts())).toBe('before');
    expect(fastCheckMode(D, D, at(D, 18), maghribOn(D), opts())).toBe('after');
    expect(fastCheckMode(D, '2027-02-11', at('2027-02-11', 9), maghribOn(D), opts())).toBe('past');
  });

  test('never outside Ramadan, never on a day to come, never while excused', () => {
    expect(fastCheckMode('2027-02-06', '2027-02-06', at('2027-02-06', 18), maghribOn('2027-02-06'), opts())).toBeNull();
    expect(fastCheckMode('2027-03-09', '2027-03-09', at('2027-03-09', 18), maghribOn('2027-03-09'), opts())).toBeNull();
    expect(fastCheckMode('2027-02-11', '2027-02-10', at('2027-02-10', 18), maghribOn('2027-02-11'), opts())).toBeNull();
    expect(fastCheckMode('2027-02-10', '2027-02-10', at('2027-02-10', 18), maghribOn('2027-02-10'), opts(), true)).toBeNull();
  });

  test('never on the pending day; back once it is answered as the 30th', () => {
    const P = '2027-03-08';
    expect(fastCheckMode(P, P, at(P, 18), maghribOn(P), opts())).toBeNull();
    setRows([{ year: 1448, month: 10, start: '2027-03-09', confirmed: true, at: '2027-03-07T19:00:00Z' }]);
    expect(fastCheckMode(P, P, at(P, 18), maghribOn(P), opts())).toBe('after');
    // Answered as Eid instead: the day is not Ramadan at all.
    setRows([{ year: 1448, month: 10, start: '2027-03-08', confirmed: true, at: '2027-03-07T19:00:00Z' }]);
    expect(fastCheckMode(P, P, at(P, 18), maghribOn(P), opts())).toBeNull();
  });

  test('follows the month the user confirmed', () => {
    setRows([{ year: 1448, month: 9, start: '2027-02-08', confirmed: true, at: '2027-02-06T18:00:00Z' }]);
    expect(fastCheckMode('2027-02-07', '2027-02-07', at('2027-02-07', 18), maghribOn('2027-02-07'), opts())).toBeNull();
    expect(fastCheckMode('2027-02-08', '2027-02-08', at('2027-02-08', 18), maghribOn('2027-02-08'), opts())).toBe('after');
  });
});

describe('what a tap does', () => {
  test('blank: before Maghrib only "not fasting", from Maghrib fasted, a past day asks', () => {
    expect(fastCheckTap('before', 'blank')).toEqual({ kind: 'ask', answers: ['not-fasted'] });
    expect(fastCheckTap('after', 'blank')).toEqual({ kind: 'fasted' });
    expect(fastCheckTap('past', 'blank')).toEqual({ kind: 'ask', answers: ['fasted', 'not-fasted'] });
  });
  test('a day already marked, either way, is un-marked', () => {
    for (const mode of ['before', 'after', 'past'] as const) {
      expect(fastCheckTap(mode, 'fasted')).toEqual({ kind: 'clear' });
      expect(fastCheckTap(mode, 'not-fasted')).toEqual({ kind: 'clear' });
    }
  });
});

describe('how it reads', () => {
  const palette = {
    accent: '#1B6B4A',
    accentBg: '#E3F0EA',
    controlBg: '#EEE',
    border: '#DDD',
    muted: '#666',
  } as unknown as AppPalette;
  const render = (state: 'blank' | 'fasted' | 'not-fasted', ready = true) => {
    const onPress = jest.fn();
    let r!: ReturnType<typeof create>;
    act(() => {
      r = create(<FastCheck state={state} ready={ready} palette={palette} onPress={onPress} />);
    });
    const pill = r.root.findByProps({ accessibilityRole: 'checkbox' });
    return { pill, onPress };
  };

  test('blank, fasted, not fasting: a word for each, and the checkbox state', () => {
    expect(render('blank').pill.props.accessibilityLabel).toBe('Fast: Fast');
    const fasted = render('fasted').pill;
    expect(fasted.props.accessibilityLabel).toBe('Fast: Fasted');
    expect(fasted.props.accessibilityState).toEqual({ checked: true, disabled: false });
    expect(render('not-fasted').pill.props.accessibilityLabel).toBe('Fast: Not fasting');
  });

  test('takes no press until the record has been read', () => {
    const { pill } = render('blank', false);
    expect(pill.props.disabled).toBe(true);
    expect(pill.props.accessibilityState.disabled).toBe(true);
  });
});

describe('today’s check, carried onto the next card after Isha', () => {
  const { carriedFast, coerceFastCheckUntil } = require('../src/ramadan/fastCheck') as typeof import('../src/ramadan/fastCheck');
  // The fast of 10 Feb (a Ramadan day): Maghrib 17:00, Isha 18:30; the
  // next morning's Fajr 05:30, so Islamic midnight is 23:15.
  const D = '2027-02-10';
  const NEXT = '2027-02-11';
  const carry = (now: Date, until: 'isha' | 'midnight' | 'civil' | 'fajr', cardDate = NEXT) =>
    carriedFast({
      cardDate,
      today: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
      now,
      until,
      prevMaghrib: at(cardDate === NEXT ? D : '2027-02-06', 17),
      prevIsha: new Date(at(cardDate === NEXT ? D : '2027-02-06', 18).getTime() + 30 * 60_000),
      cardFajr: new Date(at(cardDate, 5).getTime() + 30 * 60_000),
      opts: opts(),
    });
  const t = (ymd: string, hh: number, mm = 0) => new Date(at(ymd, hh).getTime() + mm * 60_000);

  test('the default is 00:00, and an unknown value reads as it', () => {
    expect(coerceFastCheckUntil(undefined)).toBe('civil');
    expect(coerceFastCheckUntil('noon')).toBe('civil');
    expect(coerceFastCheckUntil('fajr')).toBe('fajr');
  });
  test('"Isha": nothing is carried — the check goes with the turned card, as before', () => {
    expect(carry(t(D, 19), 'isha')).toBeNull();
  });
  test('before Isha the day’s own card still has it: nothing carried', () => {
    expect(carry(t(D, 18), 'civil')).toBeNull();
  });
  test('00:00: from Isha to midnight, one tap marks it kept', () => {
    expect(carry(t(D, 19), 'civil')).toEqual({ date: D, mode: 'after' });
    expect(carry(t(D, 23, 59), 'civil')).toEqual({ date: D, mode: 'after' });
    expect(carry(t(NEXT, 0, 1), 'civil')).toBeNull();
  });
  test('Islamic midnight: halfway from Maghrib to the next Fajr (23:15 here)', () => {
    expect(carry(t(D, 23, 10), 'midnight')).toEqual({ date: D, mode: 'after' });
    expect(carry(t(D, 23, 20), 'midnight')).toBeNull();
  });
  test('Fajr: past midnight the fast is yesterday’s, and a tap asks', () => {
    expect(carry(t(NEXT, 2), 'fajr')).toEqual({ date: D, mode: 'past' });
    expect(carry(t(NEXT, 5, 31), 'fajr')).toBeNull();
  });
  test('never for a day that is not a Ramadan day', () => {
    // The card of 7 Feb (day 1) carries 6 Feb, the last of Sha'ban.
    expect(carry(t('2027-02-06', 20), 'fajr', '2027-02-07')).toBeNull();
  });
  test('both the full page and the Minimal sheet draw it', () => {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const card = fs.readFileSync(path.join(__dirname, '../src/screens/home/TodayCard.tsx'), 'utf8');
    // Once for the card, above the pages — never on one day's page, which
    // made that page a line taller than the others (the table changed size
    // as the days were swiped).
    expect(card.match(/fastCheck\.carriedFor\(/g)).toHaveLength(2);
    expect(card).toContain('(landing === 1 ? fastCheck.carriedFor(1, dayAt(0), dayAt(1)) : null) ??');
    expect(card).toContain('fastCheck.carriedFor(0, dayAt(-1), dayAt(0));');
    const renderDay = card.slice(card.indexOf('const renderDay = '), card.indexOf('const carriedFast ='));
    expect(renderDay).not.toContain('CarriedFastLine');
    const rows = card.slice(card.indexOf('const sheetRows = '), card.indexOf('const liveSheetRows'));
    expect(rows).not.toContain('carried');
    expect(card).toContain('{carriedFast ? <CarriedFastLine label={carriedFast.label} fast={carriedFast.fast} /> : null}');
    const sheet = fs.readFileSync(path.join(__dirname, '../src/screens/home/TodayTimesSheet.tsx'), 'utf8');
    expect(sheet).toContain('{carried ? <CarriedFastLine label={carried.label} fast={carried.fast} /> : null}');
    const dayRows = sheet.slice(sheet.indexOf('function DayRows('), sheet.indexOf('function DayPager('));
    expect(dayRows).not.toContain('CarriedFastLine');
  });
});
