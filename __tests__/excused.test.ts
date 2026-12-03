/**
 * Excused periods, the pure module (docs/ramadan-excused-plan.md §4.6, T11):
 * slot order, what a period covers, switching on and off, edits and
 * removals, reading a stored blob. Dates are plain civil-date strings — no
 * clock is read — so the zone does not matter; the suite still runs in two.
 */
import {
  compareSlots,
  coerceExcused,
  covers,
  editPeriod,
  EMPTY_EXCUSED,
  excusedFn,
  isExcused,
  isOn,
  livePeriods,
  newPeriodId,
  openPeriods,
  removePeriod,
  setExcusedPrefs,
  turnOff,
  turnOn,
  type ExcusedPeriod,
  type Slot,
} from '../src/excused/excused';
import { withoutExcused, type JournalEntry } from '../src/journal/journal';

const realProcess = require('vm').runInThisContext('process') as NodeJS.Process;
const ZONE_BEFORE = realProcess.env.TZ;
afterAll(() => {
  if (ZONE_BEFORE === undefined) delete realProcess.env.TZ;
  else realProcess.env.TZ = ZONE_BEFORE;
});

const s = (date: string, prayer: Slot['prayer']): Slot => ({ date, prayer });
const T1 = '2026-11-01T12:00:00.000Z';
const T2 = '2026-11-05T12:00:00.000Z';

function period(from: Slot, to: Slot | null, id = 'p1', updatedAt = T1): ExcusedPeriod {
  return { id, from, to, updatedAt };
}

describe.each(['Europe/Stockholm', 'Pacific/Chatham'])('in %s', zone => {
  beforeAll(() => {
    realProcess.env.TZ = zone;
  });

  describe('slot order', () => {
    it('by date, then Fajr < Dhuhr < Asr < Maghrib < Isha', () => {
      expect(compareSlots(s('2026-11-01', 'Isha'), s('2026-11-02', 'Fajr'))).toBeLessThan(0);
      expect(compareSlots(s('2026-11-01', 'Fajr'), s('2026-11-01', 'Isha'))).toBeLessThan(0);
      expect(compareSlots(s('2026-11-01', 'Maghrib'), s('2026-11-01', 'Asr'))).toBeGreaterThan(0);
      expect(compareSlots(s('2026-11-01', 'Asr'), s('2026-11-01', 'Asr'))).toBe(0);
    });

    it('across a month end and a year end', () => {
      expect(compareSlots(s('2026-11-30', 'Isha'), s('2026-12-01', 'Fajr'))).toBeLessThan(0);
      expect(compareSlots(s('2026-12-31', 'Isha'), s('2027-01-01', 'Fajr'))).toBeLessThan(0);
      expect(compareSlots(s('2027-02-28', 'Maghrib'), s('2027-03-01', 'Fajr'))).toBeLessThan(0);
    });
  });

  describe('what a period covers', () => {
    // From Isha on 30 Nov to (not including) Asr on 2 Dec: across midnight and a month end.
    const p = period(s('2026-11-30', 'Isha'), s('2026-12-02', 'Asr'));

    it('both ends of a closed period: from is in, to is out', () => {
      expect(covers(p, s('2026-11-30', 'Isha'))).toBe(true);
      expect(covers(p, s('2026-11-30', 'Maghrib'))).toBe(false);
      expect(covers(p, s('2026-12-02', 'Dhuhr'))).toBe(true);
      expect(covers(p, s('2026-12-02', 'Asr'))).toBe(false);
      expect(covers(p, s('2026-12-01', 'Fajr'))).toBe(true);
    });

    it('an open period covers everything from its start', () => {
      const open = period(s('2026-12-01', 'Dhuhr'), null);
      expect(covers(open, s('2026-12-01', 'Fajr'))).toBe(false);
      expect(covers(open, s('2026-12-01', 'Dhuhr'))).toBe(true);
      expect(covers(open, s('2027-06-01', 'Isha'))).toBe(true);
    });

    it('a removed period covers nothing', () => {
      expect(covers({ ...p, deleted: true }, s('2026-12-01', 'Fajr'))).toBe(false);
    });

    it('a prayer inside a period is excused whatever was logged for it, and the entry is kept', () => {
      const logged: JournalEntry[] = [
        { date: '2026-12-01', prayer: 'Dhuhr', status: 'on-time', loggedAt: T2 },
        { date: '2026-12-01', prayer: 'Asr', status: 'cleared', loggedAt: T2 },
        { date: '2026-12-03', prayer: 'Fajr', status: 'late', loggedAt: T2 },
      ];
      expect(isExcused([p], '2026-12-01', 'Dhuhr')).toBe(true);
      expect(isExcused([p], '2026-12-01', 'Fajr')).toBe(true);
      expect(isExcused([p], '2026-12-03', 'Fajr')).toBe(false);
      // What the record reads: without the excused ones. What is stored: all of it.
      const shown = withoutExcused(logged, excusedFn([p]));
      expect(shown).toEqual([logged[2]]);
      expect(logged).toHaveLength(3);
      // No period, or the period removed: the very same list, every entry back.
      expect(withoutExcused(logged, excusedFn([]))).toBe(logged);
      expect(withoutExcused(logged, excusedFn([{ ...p, deleted: true }]))).toBe(logged);
      // A period that hides nothing hands the list back untouched too.
      expect(withoutExcused([logged[2]], excusedFn([p]))).toEqual([logged[2]]);
    });
  });

  describe('switching', () => {
    it('on opens one period; on again while on changes nothing', () => {
      const once = turnOn([], s('2026-12-01', 'Asr'), T1, 'a');
      expect(isOn(once)).toBe(true);
      expect(openPeriods(once).map(p => p.id)).toEqual(['a']);
      expect(turnOn(once, s('2026-12-02', 'Fajr'), T2, 'b')).toBe(once);
    });

    it('off closes EVERY open period — two devices can each have opened one', () => {
      const two = [period(s('2026-12-01', 'Asr'), null, 'a'), period(s('2026-12-01', 'Maghrib'), null, 'b')];
      const off = turnOff(two, s('2026-12-05', 'Fajr'), T2);
      expect(isOn(off)).toBe(false);
      expect(off.map(p => [p.id, p.to, p.updatedAt])).toEqual([
        ['a', s('2026-12-05', 'Fajr'), T2],
        ['b', s('2026-12-05', 'Fajr'), T2],
      ]);
    });

    it('off at or before an open period’s start removes it (it covered nothing)', () => {
      const off = turnOff([period(s('2026-12-01', 'Asr'), null)], s('2026-12-01', 'Asr'), T2);
      expect(livePeriods(off)).toEqual([]);
      expect(off[0].deleted).toBe(true);
    });

    it('off with nothing on changes nothing, and leaves closed periods alone', () => {
      const closed = [period(s('2026-11-01', 'Fajr'), s('2026-11-05', 'Fajr'))];
      expect(turnOff(closed, s('2026-12-01', 'Fajr'), T2)).toBe(closed);
    });
  });

  describe('edits and removals', () => {
    const p = period(s('2026-11-01', 'Dhuhr'), s('2026-11-07', 'Fajr'));

    it('an edit moves the ends and stamps the time', () => {
      const out = editPeriod([p], 'p1', { from: s('2026-11-01', 'Fajr'), to: null }, T2);
      expect(out[0]).toMatchObject({ from: s('2026-11-01', 'Fajr'), to: null, updatedAt: T2 });
    });

    it('an edit that would cover nothing, or names no period, is refused', () => {
      const list = [p];
      expect(editPeriod(list, 'p1', { from: s('2026-11-07', 'Fajr'), to: s('2026-11-07', 'Fajr') }, T2)).toBe(list);
      expect(editPeriod(list, 'nope', { from: s('2026-11-01', 'Fajr'), to: null }, T2)).toBe(list);
    });

    it('a removal is a tombstone; removing it again changes nothing; it cannot be edited', () => {
      const out = removePeriod([p], 'p1', T2);
      expect(out[0]).toMatchObject({ id: 'p1', deleted: true, updatedAt: T2 });
      expect(removePeriod(out, 'p1', T2)).toBe(out);
      expect(editPeriod(out, 'p1', { from: s('2026-11-01', 'Fajr'), to: null }, T2)).toBe(out);
    });

    it('the preferences change together, with one stamp', () => {
      const out = setExcusedPrefs(EMPTY_EXCUSED, { enabled: true, checkInDays: 99 }, T2);
      expect(out).toMatchObject({ enabled: true, checkInDays: 60, prefsAt: T2 });
      expect(setExcusedPrefs(out, { checkInDays: 0 }, T2).checkInDays).toBe(0);
    });
  });

  describe('reading a stored blob', () => {
    it('defaults: off, check-in after 7 days, synced, nothing recorded', () => {
      expect(coerceExcused(undefined)).toEqual(EMPTY_EXCUSED);
      expect(EMPTY_EXCUSED).toMatchObject({ enabled: false, checkInDays: 7, thisDeviceOnly: false, periods: [] });
    });

    it('drops bad periods and keeps the good ones', () => {
      const good = period(s('2026-11-01', 'Dhuhr'), null, 'good');
      const out = coerceExcused({
        v: 1,
        periods: [
          good,
          { ...good, id: '' },
          { ...good, id: 'bad-day', from: s('2026-02-30', 'Fajr') },
          { ...good, id: 'bad-prayer', from: { date: '2026-11-01', prayer: 'Witr' } },
          { ...good, id: 'empty', to: s('2026-11-01', 'Dhuhr') },
          { ...good, id: 'backwards', to: s('2026-10-01', 'Fajr') },
          { ...good, id: 'no-time', updatedAt: 'x' },
        ],
      });
      expect(out.periods.map(p => p.id)).toEqual(['good']);
    });

    it('one period per id, the newer', () => {
      const a = period(s('2026-11-01', 'Dhuhr'), null, 'x', T1);
      const b = { ...a, to: s('2026-11-03', 'Fajr'), updatedAt: T2 };
      expect(coerceExcused({ periods: [b, a] }).periods).toEqual([b]);
    });

    it('ids are distinct for two switches in the same moment', () => {
      expect(newPeriodId(T1, () => 0.1)).not.toBe(newPeriodId(T1, () => 0.2));
    });
  });
});
