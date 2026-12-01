/**
 * An announcement in force (docs/ramadan-excused-plan.md §4.10, D16):
 * merged with the user's own answers in the Hijri layer, so the Ramadan
 * core, the Eid screen and the notices follow it with no question asked —
 * and the user's own confirmed answer still wins.
 *
 * In the arithmetic calendar 1 Ramadan 1448 is 2027-02-07 and 1 Shawwal
 * 2027-03-09 (30 days).
 */
import {
  hijriUserMonthStarts,
  setHijriAnnouncementAuthority,
  setHijriAnnouncements,
  setHijriCalendar,
  setHijriOverrides,
  setHijriUserMonthStarts,
} from '../src/hijri/calendar';
import { gregorianToHijri } from '../src/hijri/convert';
import { effectiveMonthStarts, announcedBy } from '../src/hijri/effectiveMonthStarts';
import type { Announcement } from '../src/hijri/announcementsFile';
import type { UserMonthStart } from '../src/hijri/userMonthStarts';
import { ramadanToday, ramadanYearFor } from '../src/ramadan/ramadanYear';
import { currentRamadanOptions, ramadanRows } from '../src/ramadan/ramadanSettings';
import { eidScreenDue } from '../src/ramadan/eid';
import { planRamadanAlerts } from '../src/ramadan/ramadanAlertPlan';
import { announcementCheckDue } from '../src/hijri/announcements';
import {
  HIJRI_ANNOUNCEMENTS_POLL_MS,
  HIJRI_ANNOUNCEMENTS_WATCH_MS,
} from '../src/config/datasets';

const realProcess = require('vm').runInThisContext('process') as NodeJS.Process;
const ZONE_BEFORE = realProcess.env.TZ;

function own(month: 9 | 10, start: string, confirmed = true): UserMonthStart {
  return { year: 1448, month, start, confirmed, at: '2027-02-06T18:00:00Z' };
}

function ann(authority: Announcement['authority'], month: 9 | 10, start: string): Announcement {
  return { authority, year: 1448, month, start, source: 'test', url: 'https://example.org/' };
}

function at(ymd: string, hh: number, mm = 0): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

function times(now: Date) {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  return { maghrib: new Date(y, m, d, 17, 30), fajr: new Date(y, m, d, 5, 30) };
}

function setup(rows: UserMonthStart[], list: Announcement[], authority: Announcement['authority'] | null) {
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts(rows);
  setHijriAnnouncements(list);
  setHijriAnnouncementAuthority(authority);
}

afterEach(() => setup([], [], null));
afterAll(() => {
  if (ZONE_BEFORE === undefined) delete realProcess.env.TZ;
  else realProcess.env.TZ = ZONE_BEFORE;
});

describe('effectiveMonthStarts (D16)', () => {
  const a9 = { ...own(9, '2027-02-08'), at: 'x', announcedBy: 'ma' as const };

  it.each([
    ['no own row: the announcement', [], '2027-02-08', 'ma'],
    ['own confirmed: the user', [own(9, '2027-02-07')], '2027-02-07', null],
    ['own "not yet": the announcement', [own(9, '2027-02-09', false)], '2027-02-08', 'ma'],
  ])('%s', (_label, rows, start, by) => {
    const out = effectiveMonthStarts(rows as UserMonthStart[], [a9]);
    expect(out.find(r => r.month === 9)?.start).toBe(start);
    expect(announcedBy(out, 1448, 9)).toBe(by);
  });

  it('gives the own rows back unchanged with nothing announced', () => {
    const rows = [own(9, '2027-02-07', false)];
    expect(effectiveMonthStarts(rows, [])).toBe(rows);
  });
});

describe.each(['Europe/Stockholm', 'Africa/Casablanca', 'America/Los_Angeles'])('in %s', zone => {
  beforeAll(() => {
    realProcess.env.TZ = zone;
  });

  it('an announced start takes the start question away: Ramadan is "in" on its day', () => {
    setup([], [ann('ma', 9, '2027-02-08')], 'ma');
    const opts = currentRamadanOptions();
    const eve = ramadanToday(at('2027-02-07', 19), times(at('2027-02-07', 19)), opts);
    expect(eve.question).toBeNull();
    const first = ramadanToday(at('2027-02-08', 12), times(at('2027-02-08', 12)), opts);
    expect(first.phase).toBe('in');
    expect(first.day).toBe(1);
    // …and every Hijri date moved with it.
    expect(gregorianToHijri(at('2027-02-08', 12))).toMatchObject({ month: 9, day: 1 });
  });

  it('without an authority the question stays, whatever the file holds', () => {
    setup([], [ann('ma', 9, '2027-02-08')], null);
    const r = ramadanToday(at('2027-02-07', 9), times(at('2027-02-07', 9)), currentRamadanOptions());
    expect(r.phase).toBe('ask-start');
  });

  it("another authority's announcement is not followed", () => {
    setup([], [ann('sa', 9, '2027-02-06')], 'ma');
    expect(hijriUserMonthStarts()).toEqual([]);
  });

  it('an announced Shawwal: no pending day, the Eid screen due, no question notice planned', () => {
    setup([own(9, '2027-02-07')], [ann('ma', 10, '2027-03-08')], 'ma');
    const opts = currentRamadanOptions();
    const y = ramadanYearFor(1448, '2027-03-07', opts);
    expect(y).toMatchObject({ end: '2027-03-08', endConfirmed: true, length: 29 });
    const day29 = ramadanToday(at('2027-03-07', 19), times(at('2027-03-07', 19)), opts);
    expect(day29.question).toBeNull();
    const eid = ramadanToday(at('2027-03-08', 10), times(at('2027-03-08', 10)), opts);
    expect(eid.phase).toBe('eid');
    expect(eidScreenDue('2027-03-08', opts, {})).not.toBeNull();

    const week = Array.from({ length: 3 }, (_, i) => ({
      Fajr: '05:30',
      Sunrise: '07:00',
      Dhuhr: '12:00',
      Asr: '15:00',
      Maghrib: '17:30',
      Isha: '19:00',
      __i: i,
    }));
    const plan = (o: typeof opts) =>
      planRamadanAlerts({
        now: at('2027-03-07', 12),
        week: week as never,
        baseDate: at('2027-03-07', 0),
        opts: o,
        switches: { ask: true, fastLog: false, suhoor: false, suhoorLeadMinutes: 45, oddNight: false, makeUp: false, makeUpHour: 9 },
        fastState: () => 'blank',
        owed: 0,
      }).filter(p => p.kind.startsWith('ask'));
    expect(plan(opts)).toEqual([]);
    // Not vacuous: without the announcement the same evening is asked.
    setup([own(9, '2027-02-07')], [], 'ma');
    expect(plan(currentRamadanOptions()).length).toBeGreaterThan(0);
  });

  it("the user's confirmed answer a day off the announcement wins", () => {
    setup([own(9, '2027-02-07')], [ann('ma', 9, '2027-02-08')], 'ma');
    expect(ramadanYearFor(1448, '2027-02-07', currentRamadanOptions())?.start).toBe('2027-02-07');
    expect(gregorianToHijri(at('2027-02-07', 12))).toMatchObject({ month: 9, day: 1 });
  });

  it('an announcement three days off the calendar is refused, and the question stays', () => {
    setup([], [ann('ma', 9, '2027-02-10')], 'ma');
    const opts = currentRamadanOptions();
    expect(ramadanYearFor(1448, '2027-02-07', opts)).toMatchObject({ start: '2027-02-07', startConfirmed: false });
    expect(ramadanToday(at('2027-02-07', 9), times(at('2027-02-07', 9)), opts).phase).toBe('ask-start');
  });

  it('a withdrawn entry puts the question back', () => {
    setup([], [ann('ma', 9, '2027-02-08')], 'ma');
    setHijriAnnouncements([]);
    const r = ramadanToday(at('2027-02-07', 19), times(at('2027-02-07', 19)), currentRamadanOptions());
    expect(r.phase).toBe('ask-start');
  });

  it("Indonesia follows the corrections' mabims list", () => {
    setHijriOverrides({ mabims: [{ year: 1448, month: 9, start: '2027-02-08' }], khgt: [] }, '2099-01-01');
    try {
      setup([], [], 'id');
      expect(ramadanYearFor(1448, '2027-02-08', currentRamadanOptions())).toMatchObject({
        start: '2027-02-08',
        startConfirmed: true,
      });
    } finally {
      setHijriOverrides({ mabims: [], khgt: [] }, '');
    }
  });

  it("the screens' helper merges the settings' rows with what the layer holds", () => {
    setup([], [ann('dz', 10, '2027-03-08')], 'dz');
    expect(ramadanRows([own(9, '2027-02-07')]).map(r => [r.month, r.start])).toEqual([
      [9, '2027-02-07'],
      [10, '2027-03-08'],
    ]);
  });
});

describe('the authority in force', () => {
  it('a change of authority wakes the listeners even when no row moves', () => {
    const { hijriCalendarVersion, hijriAnnouncementAuthority } = require('../src/hijri/calendar');
    setup([], [], 'ma');
    const before = hijriCalendarVersion();
    setHijriAnnouncementAuthority(null);
    expect(hijriAnnouncementAuthority()).toBeNull();
    expect(hijriCalendarVersion()).toBe(before + 1);
    // …and the same one again is no change.
    setHijriAnnouncementAuthority(null);
    expect(hijriCalendarVersion()).toBe(before + 1);
  });
});

describe('announcementCheckDue', () => {
  const now = 1_800_000_000_000;
  it('every three hours, every fifteen minutes while watching', () => {
    expect(announcementCheckDue(now - HIJRI_ANNOUNCEMENTS_WATCH_MS - 1, now, false)).toBe(false);
    expect(announcementCheckDue(now - HIJRI_ANNOUNCEMENTS_WATCH_MS - 1, now, true)).toBe(true);
    expect(announcementCheckDue(now - HIJRI_ANNOUNCEMENTS_POLL_MS, now, false)).toBe(true);
    expect(announcementCheckDue(now - 60_000, now, true)).toBe(false);
  });
  it('asks now when it never asked, or the clock was set back', () => {
    expect(announcementCheckDue(NaN, now, false)).toBe(true);
    expect(announcementCheckDue(0, now, false)).toBe(true);
    expect(announcementCheckDue(now + 60_000, now, false)).toBe(true);
  });
});
