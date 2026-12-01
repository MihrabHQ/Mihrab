/**
 * The maintainer's decisions after T10 (docs/ramadan-excused-progress.md):
 * the pending day named both ways, the evening after a "not yet" worded
 * for what it is, and the first end question leaving when the second
 * comes.
 *
 * Arithmetic calendar: 1 Ramadan 1448 is 2027-02-07; 2027-03-08 is the
 * day after the 29th, pending until answered.
 */
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import { setRamadanConfirmEdges } from '../src/ramadan/ramadanSettings';
import { formatHijriLabel } from '../src/hijri/formatHijriLabel';
import { undecidedLastDay, ramadanToday } from '../src/ramadan/ramadanYear';
import { dueQuestion } from '../src/ramadan/edgeQuestions';
import type { UserMonthStart } from '../src/hijri/userMonthStarts';

const t = (key: string, opt?: unknown) => {
  const o = (typeof opt === 'object' && opt) || {};
  const d = typeof opt === 'string' ? opt : (o as { defaultValue?: string }).defaultValue ?? key;
  return d.replace(/{{(\w+)}}/g, (_, k) => String((o as Record<string, unknown>)[k] ?? ''));
};
jest.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({ t, i18n: { language: 'en' } }),
}));

const at = (ymd: string, hh: number) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, hh);
};
function rows(next: UserMonthStart[]) {
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts(next);
  setRamadanConfirmEdges(true);
}
beforeEach(() => rows([]));
afterAll(() => rows([]));

describe('the day after the 29th is named both ways until answered', () => {
  test('pending: "30 Ramadan 1448 or 1 Shawwal 1448"', () => {
    expect(undecidedLastDay('2027-03-08', '2027-03-08', { confirmEdges: true, rows: [] })?.hijriYear).toBe(1448);
    expect(formatHijriLabel(at('2027-03-08', 12), at('2027-03-08', 12))).toBe('30 Ramadan 1448 or 1 Shawwal 1448');
  });
  test('answered either way, it is one date again', () => {
    rows([{ year: 1448, month: 10, start: '2027-03-09', confirmed: true, at: 'x' }]);
    expect(formatHijriLabel(at('2027-03-08', 12), at('2027-03-08', 12))).toBe('30 Ramadan 1448');
    rows([{ year: 1448, month: 10, start: '2027-03-08', confirmed: true, at: 'x' }]);
    expect(formatHijriLabel(at('2027-03-08', 12), at('2027-03-08', 12))).toBe('1 Shawwal 1448');
  });
  test('once the question is over, or when the app does not ask, the calendar’s date', () => {
    expect(formatHijriLabel(at('2027-03-08', 12), at('2027-03-09', 12))).toBe('30 Ramadan 1448');
    setRamadanConfirmEdges(false);
    expect(formatHijriLabel(at('2027-03-08', 12), at('2027-03-08', 12))).toBe('30 Ramadan 1448');
  });
  test('every other day is untouched', () => {
    expect(formatHijriLabel(at('2027-03-07', 12), at('2027-03-07', 12))).toBe('29 Ramadan 1448');
    expect(formatHijriLabel(at('2027-02-07', 12), at('2027-02-07', 12))).toBe('1 Ramadan 1448');
  });
});

describe('the evening after "not announced yet"', () => {
  const { edgeQuestionText } = require('../src/screens/ramadan/useRamadanQuestion') as typeof import('../src/screens/ramadan/useRamadanQuestion');
  const q = (ymd: string) => {
    const now = at(ymd, 18);
    const day = (h: number) => at(ymd, h);
    return dueQuestion(ramadanToday(now, { maghrib: day(17), fajr: day(5) }, { confirmEdges: true, rows: rowsNow }))!;
  };
  let rowsNow: UserMonthStart[] = [];
  test('the first evening speaks of the calendar; the next one does not', () => {
    rowsNow = [];
    expect(edgeQuestionText(q('2027-02-06'), t as never, 'en').body).toBe('ramadan.askStartEveBody');
    rowsNow = [{ year: 1448, month: 9, start: '2027-02-08', confirmed: false, at: 'x' }];
    rows(rowsNow);
    expect(edgeQuestionText(q('2027-02-07'), t as never, 'en').body).toBe(
      'Ramadan was not announced yesterday evening. Has it been announced now?',
    );
  });
});
