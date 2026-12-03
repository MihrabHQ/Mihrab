/**
 * WHAT A PERIOD EXCUSES (`ExcusedScope`). Outside Ramadan a period excuses
 * the prayer and nothing is asked. In Ramadan the Log asks once whether it
 * excuses the prayer, the fast or both, and each reader goes by the answer:
 * the prayer readers (streak, graph, widget, alerts) by `excusesPrayer`,
 * the fast readers (Today's check, the notices, the fasts offered and
 * cleared) by `excusesFast`. Unasked counts as both, as before. In the
 * arithmetic calendar 1 Ramadan 1448 is 2027-02-07 and 1 Shawwal 2027-03-09.
 */
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import {
  coerceExcused,
  EMPTY_EXCUSED,
  EXCUSED_PRAYERS,
  excusedFn,
  excusedFnFor,
  excusesFast,
  excusesPrayer,
  isExcused,
  livePeriods,
  logPauses,
  mergeExcused,
  setPeriodScope,
  untangle,
  type ExcusedPeriod,
  type ExcusedScope,
  type ExcusedStore,
  type Slot,
} from '../src/excused/excused';
import {
  excusedRowsToClear,
  fastExcusedFn,
  fastLocked,
  needsScope,
  periodInRamadan,
  ramadanDaysToOffer,
} from '../src/excused/excusedRamadan';
import { addSlotDays } from '../src/excused/excusedSlots';
import { excusedPrint } from '../src/excused/useExcusedPrint';
import type { FastEntry } from '../src/fasting/fasting';
import { computeCurrentStreak, withoutExcused, type JournalEntry } from '../src/journal/journal';

afterAll(() => setHijriUserMonthStarts([]));

const s = (date: string, prayer: Slot['prayer']): Slot => ({ date, prayer });
const P = (id: string, from: Slot, to: Slot | null, scope?: ExcusedScope, extra: Partial<ExcusedPeriod> = {}): ExcusedPeriod => ({
  id,
  from,
  to,
  updatedAt: '2027-02-01T00:00:00.000Z',
  ...(scope ? { scope } : {}),
  ...extra,
});
const store = (periods: ExcusedPeriod[], enabled = true): ExcusedStore => ({ ...EMPTY_EXCUSED, enabled, periods });
const opts = () => {
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts([]);
  return { confirmEdges: false, rows: [] };
};
const NOW = '2027-02-20T12:00:00.000Z';
const TODAY = '2027-02-20';
// A Ramadan stretch: the 10th Fajr to the 13th Fajr — the fasts of the 10th, 11th and 12th.
const inRamadan = (scope?: ExcusedScope) => P('r', s('2027-02-10', 'Fajr'), s('2027-02-13', 'Fajr'), scope);

describe('the record', () => {
  it('keeps a known answer through a read and drops anything else', () => {
    const read = coerceExcused({
      enabled: true,
      periods: [
        { ...inRamadan('fast'), id: 'a' },
        { ...inRamadan('prayer'), id: 'b', from: s('2027-02-14', 'Fajr'), to: s('2027-02-15', 'Fajr') },
        { ...inRamadan(), id: 'c', from: s('2027-02-16', 'Fajr'), to: s('2027-02-17', 'Fajr'), scope: 'nonsense' },
      ],
    });
    expect(read.periods.map(p => [p.id, p.scope])).toEqual([
      ['a', 'fast'],
      ['b', 'prayer'],
      ['c', undefined],
    ]);
  });

  it('an unasked period counts as both', () => {
    expect(excusesPrayer(inRamadan())).toBe(true);
    expect(excusesFast(inRamadan())).toBe(true);
  });

  it('setPeriodScope: one period, newer; unchanged for the same answer, an unknown or a removed one', () => {
    const list = [inRamadan(), P('gone', s('2027-02-01', 'Fajr'), null, undefined, { deleted: true })];
    const next = setPeriodScope(list, 'r', 'fast', NOW);
    expect(next.find(p => p.id === 'r')).toMatchObject({ scope: 'fast', updatedAt: NOW });
    expect(setPeriodScope(next, 'r', 'fast', NOW)).toBe(next);
    expect(setPeriodScope(list, 'nope', 'fast', NOW)).toBe(list);
    expect(setPeriodScope(list, 'gone', 'fast', NOW)).toBe(list);
  });

  it('the answer travels: the newer wins in the merge, and the alert print changes with it', () => {
    const a = store([inRamadan()]);
    const b = store([{ ...inRamadan('fast'), updatedAt: NOW }]);
    expect(mergeExcused(a, b).periods[0].scope).toBe('fast');
    expect(mergeExcused(b, a).periods[0].scope).toBe('fast');
    expect(excusedPrint(a)).not.toBe(excusedPrint(b));
  });
});

describe('the prayer readers go by excusesPrayer', () => {
  const day = '2027-02-11';
  it.each([
    [undefined, true],
    ['both', true],
    ['prayer', true],
    ['fast', false],
  ] as const)('scope %s: prayers excused %s', (scope, excused) => {
    const periods = [inRamadan(scope)];
    for (const prayer of EXCUSED_PRAYERS) {
      expect(excusedFn(periods)(day, prayer)).toBe(excused);
      expect(excusedFnFor(store(periods))(day, prayer)).toBe(excused);
      expect(isExcused(periods, day, prayer)).toBe(excused);
    }
    // The widget is told to stop offering them only when they are excused.
    expect(logPauses(store(periods), day).length > 0).toBe(excused);
  });

  it('outside Ramadan, a period with no answer excuses the prayer — nothing is asked there', () => {
    const o = opts();
    const winter = P('w', s('2026-12-01', 'Asr'), s('2026-12-05', 'Fajr'));
    expect(excusedFn([winter])('2026-12-02', 'Dhuhr')).toBe(true);
    expect(periodInRamadan(winter, o, '2026-12-10')).toBe(false);
    expect(needsScope(winter, o, '2026-12-10')).toBe(false);
  });
});

describe('the fast readers go by excusesFast', () => {
  const o = opts();
  const fast = (date: string, patch: Partial<FastEntry> = {}): FastEntry => ({
    date,
    type: 'ramadan',
    completed: false,
    missed: true,
    loggedAt: NOW,
    ...patch,
  });

  it.each([
    [undefined, true],
    ['both', true],
    ['fast', true],
    ['prayer', false],
  ] as const)('scope %s: the fasts excused %s — Today, the notices, the offer', (scope, excused) => {
    const p = inRamadan(scope);
    const f = fastExcusedFn(store([p]));
    expect(['2027-02-10', '2027-02-11', '2027-02-12'].map(f)).toEqual([excused, excused, excused]);
    expect(f('2027-02-13')).toBe(false);
    const offered = ramadanDaysToOffer(p, [], o, TODAY).map(d => d.date);
    expect(offered).toEqual(excused ? ['2027-02-10', '2027-02-11', '2027-02-12'] : []);
  });

  it('a prayer-only period holds no fast it once added: they are cleared; a fasting-only one keeps them', () => {
    const rows = [fast('2027-02-11', { via: 'excused' }), fast('2027-02-12')];
    expect(excusedRowsToClear(store([inRamadan('prayer')]), rows)).toEqual(['2027-02-11']);
    expect(excusedRowsToClear(store([inRamadan('fast')]), rows)).toEqual([]);
  });

  it('with the feature off, neither side excuses anything, whatever the answer', () => {
    for (const scope of ['both', 'prayer', 'fast'] as const) {
      expect(fastExcusedFn(store([inRamadan(scope)], false))('2027-02-11')).toBe(false);
      expect(excusedFnFor(store([inRamadan(scope)], false))('2027-02-11', 'Asr')).toBe(false);
      expect(logPauses(store([inRamadan(scope)], false), '2027-02-11')).toEqual([]);
    }
  });
});

describe('when the question is due', () => {
  const o = opts();

  it('a period on Ramadan days, not yet asked: due; answered: never again', () => {
    expect(needsScope(inRamadan(), o, TODAY)).toBe(true);
    for (const scope of ['both', 'prayer', 'fast'] as const) expect(needsScope(inRamadan(scope), o, TODAY)).toBe(false);
  });

  it('a period that ran into Ramadan: due once Ramadan has come, not before', () => {
    const open = P('o', s('2027-02-03', 'Dhuhr'), null);
    expect(needsScope(open, o, '2027-02-05')).toBe(false);
    expect(needsScope(open, o, '2027-02-07')).toBe(true);
  });

  it('only its own prayers count: one that ends at Fajr on the 1st of Ramadan ended the night before', () => {
    expect(periodInRamadan(P('x', s('2027-02-04', 'Asr'), s('2027-02-07', 'Fajr')), o, TODAY)).toBe(false);
    expect(periodInRamadan(P('x', s('2027-02-04', 'Asr'), s('2027-02-07', 'Dhuhr')), o, TODAY)).toBe(true);
    // Ends on Eid's eve at Maghrib: its Ramadan prayers count.
    expect(periodInRamadan(P('y', s('2027-03-08', 'Fajr'), s('2027-03-08', 'Maghrib')), o, '2027-03-10')).toBe(true);
    // Starts after Ramadan: not.
    expect(periodInRamadan(P('z', s('2027-03-09', 'Fajr'), s('2027-03-11', 'Fajr')), o, '2027-03-12')).toBe(false);
  });

  it('a removed period is never due', () => {
    expect(needsScope(P('g', s('2027-02-10', 'Fajr'), null, undefined, { deleted: true }), o, TODAY)).toBe(false);
  });
});

describe('mending a sync overlap keeps both answers exactly', () => {
  /** Per slot over a window: prayer excused? fast-excusing period covers it? */
  function picture(periods: readonly ExcusedPeriod[], from: string, days: number): string {
    const live = livePeriods(periods);
    const prayer = excusedFn(periods);
    let out = '';
    for (let d = 0; d < days; d++) {
      const date = addSlotDays(from, d);
      for (const p of EXCUSED_PRAYERS) {
        const fastCover = live.some(x => excusesFast(x) && x.from && slotIn(x, { date, prayer: p }));
        out += prayer(date, p) ? (fastCover ? 'B' : 'P') : fastCover ? 'F' : '.';
      }
    }
    return out;
  }
  function slotIn(x: ExcusedPeriod, slot: Slot): boolean {
    return excusedFn([{ ...x, scope: undefined }])(slot.date, slot.prayer);
  }

  it('a fasting-only period and a both period overlapping: cut where they differ, nothing gained or lost', () => {
    const travel = P('t', s('2027-02-10', 'Fajr'), s('2027-02-14', 'Fajr'), 'fast');
    const both = P('b', s('2027-02-12', 'Fajr'), s('2027-02-16', 'Fajr'), 'both');
    const before = picture([travel, both], '2027-02-09', 8);
    const out = untangle([travel, both], NOW);
    expect(picture(out, '2027-02-09', 8)).toBe(before);
    expect(livePeriods(out).map(p => [p.id, p.from.date, p.to?.date, p.scope])).toEqual([
      ['t', '2027-02-10', '2027-02-12', 'fast'],
      ['t-u1', '2027-02-12', '2027-02-16', 'both'],
    ]);
  });

  it('a prayer-only and a fasting-only period overlapping make "both" where they meet', () => {
    const a = P('a', s('2027-02-10', 'Fajr'), s('2027-02-12', 'Fajr'), 'prayer');
    const b = P('b', s('2027-02-11', 'Fajr'), s('2027-02-13', 'Fajr'), 'fast');
    const out = untangle([a, b], NOW);
    expect(livePeriods(out).map(p => [p.from.date, p.to?.date, p.scope])).toEqual([
      ['2027-02-10', '2027-02-11', 'prayer'],
      ['2027-02-11', '2027-02-12', 'both'],
      ['2027-02-12', '2027-02-13', 'fast'],
    ]);
    expect(picture(out, '2027-02-09', 6)).toBe(picture([a, b], '2027-02-09', 6));
  });

  it('an unasked period overlapping an unasked one stays unasked', () => {
    const out = untangle([P('a', s('2027-02-10', 'Fajr'), null), P('b', s('2027-02-11', 'Fajr'), null)], NOW);
    expect(livePeriods(out)).toEqual([P('a', s('2027-02-10', 'Fajr'), null)]);
  });

  it('random overlaps with random answers: no overlap left, the picture unchanged, the same on both devices', () => {
    let x = 7;
    const r = () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 2 ** 32;
    };
    const scopes = [undefined, 'both', 'prayer', 'fast'] as const;
    for (let run = 0; run < 400; run++) {
      const list: ExcusedPeriod[] = [];
      const n = 2 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) {
        const a = Math.floor(r() * 40);
        const len = 1 + Math.floor(r() * 15);
        const slotAt = (k: number) => s(addSlotDays('2027-02-05', Math.floor(k / 5)), EXCUSED_PRAYERS[k % 5]);
        list.push(P(`p${i}`, slotAt(a), r() < 0.2 ? null : slotAt(a + len), scopes[Math.floor(r() * 4)]));
      }
      const before = picture(list, '2027-02-04', 14);
      const out = untangle(list, NOW);
      const live = livePeriods(out);
      expect(live.some((p, i) => live.some((q, j) => j > i && excusedFn([{ ...p, scope: undefined }]) && overl(p, q)))).toBe(false);
      expect(picture(out, '2027-02-04', 14)).toBe(before);
      const shuffled = untangle([...list].reverse(), NOW);
      // (Nothing to mend comes back as it was given, so compare in order.)
      const key = (l: ExcusedPeriod[]) => l.map(p => [p.id, p.from, p.to, p.scope]).sort((m, n) => (String(m[0]) < String(n[0]) ? -1 : 1));
      expect(key(livePeriods(shuffled))).toEqual(key(live));
    }
  });
});

function overl(a: ExcusedPeriod, b: ExcusedPeriod): boolean {
  const { rangesOverlap } = require('../src/excused/excused') as typeof import('../src/excused/excused');
  return rangesOverlap(a, b);
}

/**
 * WHAT THE LOG AND TODAY LOCK. The whole table, in one place:
 *
 *                      | prayers            | the day's fast
 *   outside Ramadan    | locked             | never (a voluntary fast is not owed)
 *   Ramadan, both/none | locked             | locked
 *   Ramadan, prayer    | locked             | to be logged
 *   Ramadan, fasting   | to be logged       | locked
 *
 * "Locked" is `excusedFnFor` for a prayer (the Log's greyed row, Today's
 * check, the writers' second lock) and `fastLocked` for the fast.
 */
describe('what is locked, by the time of year and by what the period excuses', () => {
  const o = opts();
  void o;
  const winterDay = '2026-12-02';
  const ramadanDay = '2027-02-11';
  const winter = (scope?: ExcusedScope) => store([P('w', s('2026-12-01', 'Fajr'), s('2026-12-05', 'Fajr'), scope)]);
  const ramadan = (scope?: ExcusedScope) => store([P('r', s('2027-02-10', 'Fajr'), s('2027-02-13', 'Fajr'), scope)]);

  it('outside Ramadan the prayers are locked and the fast never is, whatever was answered', () => {
    for (const scope of [undefined, 'both', 'prayer'] as const) {
      for (const p of EXCUSED_PRAYERS) expect(excusedFnFor(winter(scope))(winterDay, p)).toBe(true);
      expect(fastLocked(winter(scope), winterDay, false)).toBe(false);
    }
    // Even a period that does excuse fasts: there is no fast owed to excuse.
    expect(fastExcusedFn(winter('both'))(winterDay)).toBe(true);
    expect(fastLocked(winter('both'), winterDay, false)).toBe(false);
    expect(fastLocked(winter('fast'), winterDay, false)).toBe(false);
  });

  it.each([
    [undefined, true, true],
    ['both', true, true],
    ['prayer', true, false],
    ['fast', false, true],
  ] as const)('in Ramadan, answered %s: prayers locked %s, fast locked %s', (scope, prayers, fast) => {
    for (const p of EXCUSED_PRAYERS) expect(excusedFnFor(ramadan(scope))(ramadanDay, p)).toBe(prayers);
    expect(fastLocked(ramadan(scope), ramadanDay, true)).toBe(fast);
  });

  it('locks nothing on a day the period does not reach, or while the feature is off', () => {
    for (const p of EXCUSED_PRAYERS) expect(excusedFnFor(ramadan('both'))('2027-02-14', p)).toBe(false);
    expect(fastLocked(ramadan('both'), '2027-02-14', true)).toBe(false);
    const off = store(ramadan('both').periods, false);
    for (const p of EXCUSED_PRAYERS) expect(excusedFnFor(off)(ramadanDay, p)).toBe(false);
    expect(fastLocked(off, ramadanDay, true)).toBe(false);
  });

  it('a fasting-only period hides no logged prayer; a prayer-only one hides them and gives them back', () => {
    const at = '2027-02-11T12:00:00.000Z';
    const journal: JournalEntry[] = EXCUSED_PRAYERS.map(prayer => ({
      date: ramadanDay,
      prayer,
      status: 'on-time' as const,
      loggedAt: at,
    }));
    const now = new Date(2027, 1, 11, 23);
    // Fasting only: the prayers were owed, are logged, and count.
    expect(withoutExcused(journal, excusedFnFor(ramadan('fast')))).toBe(journal);
    expect(computeCurrentStreak(journal, now, excusedFnFor(ramadan('fast')))).toBe(1);
    // Prayer only: excused, so the day is skipped — neither counted nor a break.
    expect(withoutExcused(journal, excusedFnFor(ramadan('prayer')))).toEqual([]);
    expect(computeCurrentStreak(journal, now, excusedFnFor(ramadan('prayer')))).toBe(0);
    // The period removed: every entry is back, the same list, the day counts.
    const removed = store([{ ...ramadan('prayer').periods[0], deleted: true }]);
    expect(withoutExcused(journal, excusedFnFor(removed))).toBe(journal);
    expect(computeCurrentStreak(journal, now, excusedFnFor(removed))).toBe(1);
  });
});
