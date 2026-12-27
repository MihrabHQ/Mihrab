/**
 * Excused prayers in every reader (docs/ramadan-excused-plan.md §4.6, T12).
 * Each row of the table has a case that fails without its change, and each
 * changed function is checked to answer exactly as before with no periods.
 * Run in two zones: the streaks walk local civil days.
 */
import * as fs from 'fs';
import * as path from 'path';
import {
  computeCurrentStreak,
  computeLongestStreak,
  scoreByDay,
  type JournalEntry,
  type JournalPrayer,
} from '../src/journal/journal';
import { excusedFn, NEVER_EXCUSED, type ExcusedPeriod } from '../src/excused/excused';
import { buildStrip } from '../src/practice/stripRecord';
import { dayIsFullyLogged, fillDayOnTime } from '../src/notifications/endOfDayLog';
import { applyBackfill, planBackfill } from '../src/journal/backfill';
import { applyMonthFill, planMonthFill } from '../src/journal/fillMonths';
import { answeredByDate, loggedByDate } from '../src/journal/loggedPrayers';
import { owedPrayers } from '../src/practice/practiceStats';
import { buildDaruriAlertEvents, localYmd } from '../src/prayer/daruriTimes';
import type { TimingsMap } from '../src/types/prayer';
import { sourceOf } from '../jest/sourceOf';

const realProcess = require('vm').runInThisContext('process') as NodeJS.Process;
const ZONE_BEFORE = realProcess.env.TZ;
afterAll(() => {
  if (ZONE_BEFORE === undefined) delete realProcess.env.TZ;
  else realProcess.env.TZ = ZONE_BEFORE;
});

const FIVE: JournalPrayer[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const AT = '2026-11-01T00:00:00.000Z';

/** Local yyyy-mm-dd of `d` days after 2026-11-01. */
function day(d: number): string {
  const x = new Date(2026, 10, 1 + d, 12);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}
function perfectDay(date: string, except: JournalPrayer[] = []): JournalEntry[] {
  return FIVE.filter(p => !except.includes(p)).map(prayer => ({ date, prayer, status: 'on-time' as const, loggedAt: AT }));
}
function period(fromDay: string, fromPrayer: JournalPrayer, toDay: string | null, toPrayer: JournalPrayer = 'Fajr'): ExcusedPeriod {
  return {
    id: `p-${fromDay}`,
    from: { date: fromDay, prayer: fromPrayer },
    to: toDay ? { date: toDay, prayer: toPrayer } : null,
    updatedAt: AT,
  };
}

/** A journal with something of everything, for the "nothing changed" checks. */
function mixedJournal(): JournalEntry[] {
  return [
    ...perfectDay(day(0)),
    ...perfectDay(day(1)),
    { date: day(2), prayer: 'Fajr', status: 'late', loggedAt: AT },
    ...perfectDay(day(2), ['Fajr']),
    { date: day(3), prayer: 'Asr', status: 'missed', loggedAt: AT },
    { date: day(4), prayer: 'Dhuhr', status: 'cleared', loggedAt: AT },
    ...perfectDay(day(5)),
    ...perfectDay(day(6)),
  ];
}

describe.each(['Europe/Stockholm', 'America/Los_Angeles'])('in %s', zone => {
  beforeAll(() => {
    realProcess.env.TZ = zone;
  });

  describe('with no periods, every changed function answers as before', () => {
    const j = mixedJournal();
    const none = excusedFn([]);
    const now = new Date(2026, 10, 7, 9);

    it('the predicate for no periods is the "never" one', () => {
      expect(none).toBe(NEVER_EXCUSED);
      expect(excusedFn([{ ...period(day(0), 'Fajr', null), deleted: true }])).toBe(NEVER_EXCUSED);
    });

    it('streaks, scores and the strip', () => {
      expect(computeCurrentStreak(j, now, none)).toBe(computeCurrentStreak(j, now));
      expect(computeLongestStreak(j, none)).toBe(computeLongestStreak(j));
      expect(computeLongestStreak(j)).toBe(2);
      expect(scoreByDay(j, none)).toEqual(scoreByDay(j));
      const fasted = new Set<string>();
      expect(buildStrip(j, fasted, now, 4, {}, day(0), none)).toEqual(buildStrip(j, fasted, now, 4, {}, day(0)));
    });

    it('the end-of-day prompt, the fills and the answered set', () => {
      expect(dayIsFullyLogged(j, day(3), none)).toBe(dayIsFullyLogged(j, day(3)));
      expect(fillDayOnTime(j, day(3), now, none)).toEqual(fillDayOnTime(j, day(3), now));
      expect(planBackfill(j, day(0), now, none)).toEqual(planBackfill(j, day(0), now));
      expect(applyBackfill(j, day(0), now, none)).toEqual(applyBackfill(j, day(0), now));
      expect(planMonthFill(j, [], now, 3, none)).toEqual(planMonthFill(j, [], now, 3));
      expect(applyMonthFill(j, [], now, 3, none)).toEqual(applyMonthFill(j, [], now, 3));
      const dates = [day(2), day(3)];
      expect(answeredByDate(j, dates, none)).toEqual(loggedByDate(j, dates));
    });
  });

  describe('streaks', () => {
    // Three perfect days, seven fully excused, three perfect: a run of six.
    const journal = [0, 1, 2, 10, 11, 12].flatMap(d => perfectDay(day(d)));
    const excused = excusedFn([period(day(3), 'Fajr', day(10))]);
    const now = new Date(2026, 10, 13, 9);

    it('survive seven fully excused days and count the days either side', () => {
      expect(computeCurrentStreak(journal, now)).toBe(3);
      expect(computeCurrentStreak(journal, now, excused)).toBe(6);
      expect(computeLongestStreak(journal)).toBe(3);
      expect(computeLongestStreak(journal, excused)).toBe(6);
    });

    it('a partly excused day is perfect when the rest were on time', () => {
      // Excused from Maghrib on day 3 to Dhuhr on day 4: day 3 has Fajr–Asr,
      // day 4 Dhuhr–Isha, all on time.
      const j = [
        ...perfectDay(day(1)),
        ...perfectDay(day(2)),
        ...perfectDay(day(3), ['Maghrib', 'Isha']),
        ...perfectDay(day(4), ['Fajr']),
      ];
      const ex = excusedFn([period(day(3), 'Maghrib', day(4), 'Dhuhr')]);
      expect(computeLongestStreak(j)).toBe(2);
      expect(computeLongestStreak(j, ex)).toBe(4);
      expect(computeCurrentStreak(j, new Date(2026, 10, 5, 9), ex)).toBe(4);
    });

    it('a late prayer inside a period does not break: excused wins over what was logged', () => {
      const j = [...perfectDay(day(1)), { date: day(2), prayer: 'Fajr' as const, status: 'late' as const, loggedAt: AT }];
      const ex = excusedFn([period(day(2), 'Fajr', day(3))]);
      expect(computeCurrentStreak(j, new Date(2026, 10, 3, 23), ex)).toBe(1);
      // …and with the period gone it breaks again: nothing was taken out.
      expect(computeCurrentStreak(j, new Date(2026, 10, 3, 23))).toBe(0);
    });

    it('a fully excused today is neither counted nor a reason to stop', () => {
      const j = [...perfectDay(day(1)), ...perfectDay(day(2))];
      const ex = excusedFn([period(day(3), 'Fajr', null)]);
      expect(computeCurrentStreak(j, new Date(2026, 10, 4, 21), ex)).toBe(2);
    });
  });

  describe('the day score and the graph', () => {
    it("the score's denominator leaves excused prayers out", () => {
      const j = perfectDay(day(1), ['Asr', 'Maghrib']);
      const ex = excusedFn([period(day(1), 'Asr', day(1), 'Isha')]);
      expect(scoreByDay(j).get(day(1))).toEqual({ kept: 3, logged: 3, missed: 0 });
      expect(scoreByDay(j, ex).get(day(1))).toEqual({ kept: 3, logged: 3, missed: 0, excused: 2 });
    });

    it('the strip marks excused cells and does not call them unaccounted', () => {
      const j = perfectDay(day(1), ['Asr']);
      const ex = excusedFn([period(day(1), 'Asr', day(1), 'Maghrib'), period(day(2), 'Fajr', day(3))]);
      const now = new Date(2026, 10, 4, 12);
      const before = buildStrip(j, new Set(), now, 2, {}, day(0)).find(d => d.key === day(1))!;
      const after = buildStrip(j, new Set(), now, 2, {}, day(0), ex);
      const d1 = after.find(d => d.key === day(1))!;
      const d2 = after.find(d => d.key === day(2))!;
      expect(before.unaccounted).toBe(true);
      expect(d1.unaccounted).toBe(false);
      expect(d1.excused).toEqual([false, false, true, false, false]);
      // A fully excused day: the neutral mark in every cell (D8), not a gap.
      expect(d2.excused).toEqual([true, true, true, true, true]);
      expect(d2.unaccounted).toBe(false);
      expect(after.find(d => d.key === day(0))!.excused).toBeUndefined();
    });
  });

  describe('the owed list', () => {
    it('is unchanged: only a stored missed is owed', () => {
      const j: JournalEntry[] = [{ date: day(1), prayer: 'Asr', status: 'missed', loggedAt: AT }];
      expect(owedPrayers(j).map(o => o.prayer)).toEqual(['Asr']);
    });
  });

  describe('the end-of-day prompt', () => {
    const ex = excusedFn([period(day(1), 'Dhuhr', day(2))]);

    it('is not sent for a day whose unlogged prayers are all excused', () => {
      const j = perfectDay(day(1), ['Dhuhr', 'Asr', 'Maghrib', 'Isha']);
      expect(dayIsFullyLogged(j, day(1))).toBe(false);
      expect(dayIsFullyLogged(j, day(1), ex)).toBe(true);
      expect(dayIsFullyLogged([], day(1), ex)).toBe(false); // Fajr was owed
    });

    it('"log all" fills only the prayers that are not excused', () => {
      const out = fillDayOnTime([], day(1), new Date(2026, 10, 2, 22), ex);
      expect(out.map(e => e.prayer)).toEqual(['Fajr']);
    });
  });

  describe('the fill actions', () => {
    const now = new Date(2026, 10, 6, 12);
    const ex = excusedFn([period(day(2), 'Fajr', day(4))]);

    it('"fill in earlier days" leaves excused prayers empty', () => {
      const plan = planBackfill([], day(0), now, ex);
      expect(plan.prayers).toBe(planBackfill([], day(0), now).prayers - 10);
      const out = applyBackfill([], day(0), now, ex);
      expect(out.filter(e => e.date === day(2) || e.date === day(3))).toEqual([]);
      expect(out.filter(e => e.date === day(1))).toHaveLength(5);
    });

    it('"fill three months" leaves them empty, and a fully excused day is not a day to fill', () => {
      const plain = planMonthFill([], [], now);
      const plan = planMonthFill([], [], now, 3, ex);
      expect(plan.days).toBe(plain.days - 2);
      expect(plan.prayers).toBe(plain.prayers - 10);
      const out = applyMonthFill([], [], now, 3, ex);
      expect(out.some(e => e.date === day(2) || e.date === day(3))).toBe(false);
    });

    it('"mark all on time" skips excused prayers (LogScreen)', () => {
      const log = sourceOf('src/screens/LogScreen.tsx');
      const mark = /const markAllOnTime = useCallback\(\(\) => \{[\s\S]*?\}, \[[^\]]*\]\);/.exec(log)?.[0] ?? '';
      expect(mark).toMatch(/if \(excused\(selected, p\)\) continue;/);
      expect(mark).toMatch(/\[entries, selected, persistJournal, upcoming, excused\]/);
    });
  });

});

describe('the check on Today and "N of 5"', () => {
  const read = (f: string) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

  it('the check draws its own state for an excused prayer, logged before or not, and a tap opens its period', () => {
    const check = read('src/screens/home/LogCheck.tsx');
    expect(check).toMatch(/const isExcused = excused;\s*const shown = isExcused \? null : status;\s*const logged = shown != null;/);
    expect(check).toMatch(/isExcused && styles\.excused/);
    // Pressable stays enabled: only an unread journal disables it.
    expect(check).toMatch(/disabled=\{!ready\}/);
    const card = sourceOf('src/screens/home/TodayCard.tsx');
    expect(card.match(/excused: quickLog\.excusedOn\(key, day\),/g)).toHaveLength(2);
    // The tap is about the period: nothing is logged or un-logged.
    expect(card).toMatch(/if \(quickLog\.excusedOn\(prayer, day\)\) \{\s*const period = excusedPeriodAt\(dayKey\(day\), prayer\);\s*if \(period\) openExcusedPeriod\(period\.id, \{ date: dayKey\(day\), prayer \}\);\s*return;/);
    const quick = read('src/journal/quickLog.ts');
    expect(quick).toMatch(/if \(excusedRef\.current\(date, prayer\)\) return 'nothing';/);
    expect(quick).toMatch(/if \(excusedRef\.current\(date, prayer\)\) return;/);
  });

  it('"N of 5" counts the prayers that are not excused', () => {
    const store = read('src/practice/practiceStore.ts');
    expect(store).toMatch(/excused: EXCUSED_PRAYERS\.filter\(p => isExcusedToday\(today, p\)\)\.length,/);
    expect(store).toMatch(/isLogged\(e\) && !isExcusedToday\(today, e\.prayer\)/);
    const summary = read('src/screens/home/TodaySummary.tsx');
    expect(summary).toMatch(/const total = LOGGABLE_PRAYERS - excused;/);
  });
});

// In the runner's own zone, as `daruriAlreadyLogged.test.ts` runs the same builder.
describe('the second-time alerts', () => {
  beforeAll(() => {
    if (ZONE_BEFORE === undefined) delete realProcess.env.TZ;
    else realProcess.env.TZ = ZONE_BEFORE;
  });
  const timings = {
    Fajr: '04:30', Sunrise: '06:10', Dhuhr: '13:00', Asr: '16:30', Maghrib: '19:50', Isha: '21:30',
    FajrDaruri: '05:20', DhuhrDaruri: '16:30', AsrDaruri: '18:40', MaghribDaruri: '20:20', IshaDaruri: '23:40',
  } as unknown as TimingsMap;
  const BASE = new Date(2026, 8, 4);
  const TODAY = localYmd(BASE);

  it('an excused prayer counts as answered, and its alert is dropped', () => {
    const ex = excusedFn([period(TODAY, 'Asr', TODAY, 'Maghrib')]);
    const answered = answeredByDate([], [TODAY], ex);
    expect(answered[TODAY]).toEqual(['Asr']);
    const early = new Date(2026, 8, 4, 0, 1);
    expect(buildDaruriAlertEvents([timings], BASE, ['AsrDaruri'], 0, early).map(e => e.name)).toContain('AsrDaruri');
    expect(buildDaruriAlertEvents([timings], BASE, ['AsrDaruri'], 0, early, answered)).toEqual([]);
  });

  it('the scheduler hands both of its reads the stored periods, and nothing else changed there', () => {
    const src = fs.readFileSync(path.join(__dirname, '../src/notifications/prayerNotifications.ts'), 'utf8');
    const calls = src.match(/answeredByDate\(\s*await storedJournalEntries\(\)\.catch\(\(\) => \[\]\),\s*daruriDatesFrom\(params\.baseDate \?\? now\),\s*await storedExcusedFn\(\),\s*\)/g);
    expect(calls).toHaveLength(2);
    expect(src).not.toMatch(/loggedByDate\(/);
  });
});
