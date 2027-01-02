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

import { act, create } from '../jest/tree';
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

describe('no line carries the fast onto the next card', () => {
  test('the check is on Maghrib\'s row only, on the full page and in Minimal\'s sheet', () => {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const read = (f: string) => fs.readFileSync(path.join(__dirname, '../src/screens/home', f), 'utf8');
    // It was a line above the table after Isha ("Today's fast"), the same
    // check as the button on Maghrib's row, and it came and went with the
    // card's turn and the clock (2026-12-16).
    expect(fs.existsSync(path.join(__dirname, '../src/screens/home/CarriedFastLine.tsx'))).toBe(false);
    for (const f of ['TodayCard.tsx', 'TodayTimesSheet.tsx', 'useFastCheck.tsx']) {
      expect(read(f)).not.toMatch(/carriedFor|CarriedFastLine|carriedFast/);
    }
    expect(read('useFastCheck.tsx')).toContain('return { fastFor, fastOffer, sheet };');
  });
  test('the setting that timed it is gone from Settings; a stored value still reads', () => {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const card = fs.readFileSync(path.join(__dirname, '../src/screens/settings/RamadanDatesCard.tsx'), 'utf8');
    expect(card).not.toMatch(/ramadanFastCheckUntil/);
    const { coerceFastCheckUntil } = require('../src/ramadan/fastCheck') as typeof import('../src/ramadan/fastCheck');
    expect(coerceFastCheckUntil('fajr')).toBe('fajr');
    expect(coerceFastCheckUntil(undefined)).toBe('civil');
  });
});
