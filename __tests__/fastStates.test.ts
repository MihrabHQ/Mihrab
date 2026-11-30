/**
 * A day's fast says one of three things: fasted, not fasted (owed), or
 * nothing (docs/ramadan-excused-plan.md §4.5, T3).
 *
 * The danger this guards is reading `completed: false` as "not fasted".
 * Unticking a fast has left exactly that row for years, so only a row
 * that says `missed` is owed, and a `missed` row is never counted as a
 * fast by anything that counts fasts.
 */
import {
  coerceFastEntries,
  computeFastStats,
  deleteFastEntry,
  fastStateOf,
  findFastEntry,
  markFasted,
  markNotFasted,
  upsertFastEntry,
  type FastEntry,
} from '../src/fasting/fasting';
import { computePracticeStats } from '../src/practice/practiceStats';
import { buildPracticeBlock } from '../src/widget/widgetBlocks';
import { mergeFasting } from '../src/sync/merge';

const D = '2027-02-10';

describe('three states', () => {
  test('fasted, not fasted, blank, and the transitions between them', () => {
    let e: FastEntry[] = [];
    expect(fastStateOf(findFastEntry(e, D))).toBe('blank');
    e = markNotFasted(e, D);
    expect(fastStateOf(findFastEntry(e, D))).toBe('not-fasted');
    expect(findFastEntry(e, D)).toMatchObject({ type: 'ramadan', completed: false, missed: true });
    e = markFasted(e, D, 'ramadan');
    expect(fastStateOf(findFastEntry(e, D))).toBe('fasted');
    expect(findFastEntry(e, D)?.missed).toBeUndefined();
    e = markNotFasted(e, D);
    expect(fastStateOf(findFastEntry(e, D))).toBe('not-fasted');
    e = deleteFastEntry(e, D);
    expect(fastStateOf(findFastEntry(e, D))).toBe('blank');
    // Marking a cleared day brings it back without the tombstone.
    e = markNotFasted(e, D);
    expect(fastStateOf(findFastEntry(e, D))).toBe('not-fasted');
    expect(e.filter(x => x.date === D)).toHaveLength(1);
  });

  test('an old `completed: false` row is blank, not owed', () => {
    const old: FastEntry = { date: D, type: 'ramadan', completed: false, loggedAt: '2026-03-01T10:00:00Z' };
    expect(fastStateOf(old)).toBe('blank');
  });

  test('`via` marks the excused link, and a hand edit drops it', () => {
    let e = markNotFasted([], D, 'excused');
    expect(findFastEntry(e, D)?.via).toBe('excused');
    e = markNotFasted(e, D);
    expect(findFastEntry(e, D)?.via).toBeUndefined();
    e = markNotFasted(e, D, 'excused');
    e = upsertFastEntry(e, D, { notes: 'travel' });
    expect(findFastEntry(e, D)?.via).toBeUndefined();
    expect(findFastEntry(e, D)?.missed).toBe(true);
  });

  test('coercion keeps the new fields, and never `missed` beside a completed fast', () => {
    const out = coerceFastEntries([
      { date: D, type: 'ramadan', completed: false, missed: true, via: 'excused', loggedAt: 'x' },
      { date: '2027-02-11', type: 'ramadan', completed: true, missed: true, loggedAt: 'x' },
      { date: '2027-02-12', type: 'ramadan', completed: false, missed: 'yes', via: 'other', loggedAt: 'x' },
    ]);
    expect(out[0]).toMatchObject({ missed: true, via: 'excused' });
    expect('missed' in out[1]).toBe(false);
    expect('missed' in out[2]).toBe(false);
    expect('via' in out[2]).toBe(false);
  });
});

describe('a day not fasted is never counted as a fast', () => {
  const NOW = new Date(2027, 1, 20, 12);
  const entries: FastEntry[] = [
    ...markFasted([], '2027-02-08', 'ramadan'),
    ...markNotFasted([], '2027-02-09'),
    ...markFasted([], '2027-02-10', 'ramadan'),
  ];

  test('fast stats', () => {
    const s = computeFastStats(entries, NOW);
    expect(s.ramadanDaysKept).toBe(2);
    expect(s.total).toBe(2);
  });

  test('the practice stats and the widget', () => {
    expect(
      computePracticeStats({ entries: [], fasts: entries, sunnah: {}, streak: 0, bestStreak: 0, now: NOW })
        .fastsThisMonth,
    ).toBe(2);
    const block = buildPracticeBlock({ journal: [], fasts: entries, sunnah: {}, streak: 0, bestStreak: 0, now: NOW });
    expect(block.fastsThisMonth).toBe(2);
  });
});

describe('sync', () => {
  const at = (iso: string) => iso;
  test('the new fields travel, and the newer row wins either way', () => {
    const phone: FastEntry[] = [
      { date: D, type: 'ramadan', completed: false, missed: true, loggedAt: at('2027-02-10T19:00:00Z') },
    ];
    const mac: FastEntry[] = [
      { date: D, type: 'ramadan', completed: true, loggedAt: at('2027-02-10T20:00:00Z') },
    ];
    expect(mergeFasting(phone, mac)).toEqual(mac);
    expect(mergeFasting(mac, phone)).toEqual(mac);
    // A peer from before these fields: its row is older, ours stands whole.
    const old: FastEntry[] = [{ date: D, type: 'ramadan', completed: false, loggedAt: at('2027-02-10T18:00:00Z') }];
    expect(mergeFasting(phone, old)).toEqual(phone);
    expect(mergeFasting(old, phone)).toEqual(phone);
  });
});
