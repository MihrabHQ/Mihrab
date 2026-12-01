/**
 * The link between excused periods and Ramadan's fasts
 * (docs/ramadan-excused-plan.md §4.7, T14): the touch rule at each
 * boundary, the days offered, what is cleared, and the fast notices
 * standing down. In the arithmetic calendar 1 Ramadan 1448 is 2027-02-07
 * and 1 Shawwal 2027-03-09.
 */
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import { EMPTY_EXCUSED, type ExcusedPeriod, type ExcusedStore, type Slot } from '../src/excused/excused';
import {
  excusedRowsToClear,
  fastExcusedFn,
  ramadanDaysToOffer,
  touchesDay,
  worthOffering,
} from '../src/excused/excusedRamadan';
import { fastCheckMode } from '../src/ramadan/fastCheck';
import { planRamadanAlerts } from '../src/ramadan/ramadanAlertPlan';
import type { FastEntry } from '../src/fasting/fasting';
import type { UserMonthStart } from '../src/hijri/userMonthStarts';
import type { TimingsMap } from '../src/types/prayer';

const realProcess = require('vm').runInThisContext('process') as NodeJS.Process;
const ZONE_BEFORE = realProcess.env.TZ;
afterAll(() => {
  if (ZONE_BEFORE === undefined) delete realProcess.env.TZ;
  else realProcess.env.TZ = ZONE_BEFORE;
  setHijriUserMonthStarts([]);
});

const s = (date: string, prayer: Slot['prayer']): Slot => ({ date, prayer });
function period(from: Slot, to: Slot | null, id = 'p'): ExcusedPeriod {
  return { id, from, to, updatedAt: '2027-02-01T00:00:00.000Z' };
}
const opts = (rows: UserMonthStart[] = []) => {
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts(rows);
  return { confirmEdges: false, rows };
};
const fast = (date: string, patch: Partial<FastEntry> = {}): FastEntry => ({
  date,
  type: 'ramadan',
  completed: false,
  missed: true,
  loggedAt: '2027-02-12T00:00:00.000Z',
  ...patch,
});

describe.each(['Europe/Stockholm', 'Asia/Jakarta'])('in %s', zone => {
  beforeAll(() => {
    realProcess.env.TZ = zone;
  });

  describe('the touch rule', () => {
    const D = '2027-02-10';
    it('starts at Asr: touches the day; at Maghrib: does not', () => {
      expect(touchesDay(period(s(D, 'Asr'), null), D)).toBe(true);
      expect(touchesDay(period(s(D, 'Maghrib'), null), D)).toBe(false);
      expect(touchesDay(period(s(D, 'Maghrib'), null), '2027-02-11')).toBe(true);
    });
    it('ends at Fajr: does not touch that day; at Dhuhr: does', () => {
      expect(touchesDay(period(s('2027-02-08', 'Asr'), s(D, 'Fajr')), D)).toBe(false);
      expect(touchesDay(period(s('2027-02-08', 'Asr'), s(D, 'Dhuhr')), D)).toBe(true);
    });
    it('a removed period touches nothing', () => {
      expect(touchesDay({ ...period(s(D, 'Fajr'), null), deleted: true }, D)).toBe(false);
    });
  });

  describe('the days offered', () => {
    const today = '2027-03-20';

    it('five days inside Ramadan, all ticked when none has an entry', () => {
      const p = period(s('2027-02-10', 'Dhuhr'), s('2027-02-15', 'Dhuhr'));
      expect(ramadanDaysToOffer(p, [], opts(), today)).toEqual(
        ['2027-02-10', '2027-02-11', '2027-02-12', '2027-02-13', '2027-02-14', '2027-02-15'].map(date => ({
          date,
          ticked: true,
        })),
      );
    });

    it('a day with an entry is offered unticked; a day it already added is not offered', () => {
      const p = period(s('2027-02-10', 'Fajr'), s('2027-02-12', 'Fajr'));
      const fasts = [fast('2027-02-10', { completed: true, missed: undefined }), fast('2027-02-11', { via: 'excused' })];
      expect(ramadanDaysToOffer(p, fasts, opts(), today)).toEqual([{ date: '2027-02-10', ticked: false }]);
    });

    it('no sheet when every day offered already has an entry', () => {
      expect(worthOffering([{ date: '2027-02-12', ticked: false }])).toBe(false);
      expect(worthOffering([{ date: '2027-02-12', ticked: false }, { date: '2027-02-15', ticked: true }])).toBe(true);
      expect(worthOffering([])).toBe(false);
    });

    it('a period wholly outside Ramadan offers nothing (no sheet)', () => {
      const p = period(s('2027-01-10', 'Fajr'), s('2027-01-16', 'Fajr'));
      expect(ramadanDaysToOffer(p, [], opts(), today)).toEqual([]);
    });

    it('across the first day of Ramadan: only the days inside it, by the user’s own month', () => {
      const p = period(s('2027-02-05', 'Fajr'), s('2027-02-09', 'Fajr'));
      expect(ramadanDaysToOffer(p, [], opts(), today).map(d => d.date)).toEqual(['2027-02-07', '2027-02-08']);
      // Ramadan confirmed a day later where she lives: one day fewer.
      const later = opts([{ year: 1448, month: 9, start: '2027-02-08', confirmed: true, at: '2027-02-07T18:00:00Z' }]);
      expect(ramadanDaysToOffer(p, [], later, today).map(d => d.date)).toEqual(['2027-02-08']);
    });

    it('across the last day: not Eid', () => {
      const p = period(s('2027-03-07', 'Fajr'), s('2027-03-11', 'Fajr'));
      expect(ramadanDaysToOffer(p, [], opts(), today).map(d => d.date)).toEqual(['2027-03-07', '2027-03-08']);
    });
  });

  describe('clearing after an edit or a removal', () => {
    it('shortening a period clears only the rows it added that it no longer touches', () => {
      const shorter = period(s('2027-02-10', 'Fajr'), s('2027-02-12', 'Fajr'));
      const store: ExcusedStore = { ...EMPTY_EXCUSED, enabled: true, periods: [shorter] };
      const fasts = [
        fast('2027-02-10', { via: 'excused' }),
        fast('2027-02-11', { via: 'excused' }),
        fast('2027-02-12', { via: 'excused' }),
        fast('2027-02-13', { via: 'excused' }),
        // Changed by hand: never touched.
        fast('2027-02-14'),
        // A deletion already on its way: not a live row.
        fast('2027-02-15', { via: 'excused', cleared: true }),
      ];
      expect(excusedRowsToClear(store, fasts)).toEqual(['2027-02-12', '2027-02-13']);
    });

    it('a removed period: everything it added goes, nothing else', () => {
      const store: ExcusedStore = {
        ...EMPTY_EXCUSED,
        enabled: true,
        periods: [{ ...period(s('2027-02-10', 'Fajr'), s('2027-02-12', 'Fajr')), deleted: true }],
      };
      expect(excusedRowsToClear(store, [fast('2027-02-10', { via: 'excused' }), fast('2027-02-11')])).toEqual([
        '2027-02-10',
      ]);
    });
  });

  describe('the fast check and the fast notices stand down', () => {
    const store: ExcusedStore = {
      ...EMPTY_EXCUSED,
      enabled: true,
      periods: [period(s('2027-02-10', 'Dhuhr'), null)],
    };
    const ex = fastExcusedFn(store);

    it('the check on Today asks nothing about a touched day', () => {
      const o = opts();
      const now = new Date(2027, 1, 10, 19);
      const maghrib = new Date(2027, 1, 10, 17, 30);
      expect(fastCheckMode('2027-02-10', '2027-02-10', now, maghrib, o)).toBe('after');
      expect(fastCheckMode('2027-02-10', '2027-02-10', now, maghrib, o, ex('2027-02-10'))).toBeNull();
      expect(ex('2027-02-09')).toBe(false);
    });

    it('no fast notice and no Suhoor notice for a touched day; the questions are untouched', () => {
      const o = opts();
      const week = [0, 1].map(
        () =>
          ({ Imsak: '05:20', Fajr: '05:30', Sunrise: '07:00', Dhuhr: '12:00', Asr: '15:00', Maghrib: '17:30', Isha: '19:00' }) as unknown as TimingsMap,
      );
      const switches = { ask: false, fastLog: true, suhoor: true, suhoorLeadMinutes: 45, oddNight: false, makeUp: false, makeUpHour: 9 };
      const base = {
        now: new Date(2027, 1, 9, 1),
        week,
        baseDate: new Date(2027, 1, 9),
        opts: o,
        switches,
        fastState: () => 'blank' as const,
        owed: 0,
      };
      const before = planRamadanAlerts(base).map(a => `${a.kind} ${a.date}`);
      const after = planRamadanAlerts({ ...base, excused: ex }).map(a => `${a.kind} ${a.date}`);
      // In time order: Suhoor before the evening's fast notice.
      expect(before).toEqual(['suhoor 2027-02-09', 'fast-log 2027-02-09', 'suhoor 2027-02-10', 'fast-log 2027-02-10']);
      expect(after).toEqual(['suhoor 2027-02-09', 'fast-log 2027-02-09']);
    });

    it('nothing stands down while the feature is off', () => {
      expect(fastExcusedFn({ ...store, enabled: false })('2027-02-10')).toBe(false);
    });
  });
});
