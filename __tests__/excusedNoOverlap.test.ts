/**
 * NO TWO EXCUSED PERIODS SHARE A PRAYER (docs/ramadan-excused-plan.md §4.6).
 *
 * Three layers keep it so, and each is held here:
 * - the changes refuse it (`turnOn`, `addPeriod`, `editPeriod`);
 * - the picker refuses it first, naming the period (`slotConflict`);
 * - an overlap two devices made apart before a sync is mended on the next
 *   write (`untangle`, applied by `changeExcused`, asked for by
 *   `afterChange`) — never by changing what counts as excused.
 * Then the properties: random sequences of changes, and random pairs of
 * devices merged and mended, never leave two periods sharing a prayer.
 */
const mockDisk = new Map<string, string>();
jest.mock('../src/storage/durableWrite', () => ({
  durableEncryptedGet: jest.fn(async (key: string) => mockDisk.get(key) ?? null),
  durableEncryptedSet: jest.fn(async (key: string, value: string) => {
    mockDisk.set(key, value);
  }),
  onDurableWrite: jest.fn(() => () => {}),
}));
jest.mock('../src/i18n', () => ({
  __esModule: true,
  default: {
    language: 'en',
    t: (key: string, opt?: unknown) =>
      typeof opt === 'string' ? opt : (opt as { defaultValue?: string } | undefined)?.defaultValue ?? key,
  },
}));

import {
  addPeriod,
  coerceExcused,
  compareSlots,
  covers,
  editPeriod,
  EMPTY_EXCUSED,
  EXCUSED_PRAYERS,
  excusedFn,
  hasOverlap,
  livePeriods,
  mergeExcused,
  overlappingPeriod,
  rangesOverlap,
  removePeriod,
  turnOff,
  turnOn,
  untangle,
  type ExcusedPeriod,
  type ExcusedStore,
  type Slot,
} from '../src/excused/excused';
import { addEndInitial, addSlotDays, endChoicesAt, nextSlot, slotConflict } from '../src/excused/excusedSlots';
import {
  _resetExcusedWrites,
  addExcusedPeriod,
  afterChange,
  changeExcused,
  editExcusedPeriod,
  switchExcusedOn,
} from '../src/excused/excusedStore';
import { EXCUSED_KEY, _resetPracticeStore } from '../src/practice/practiceStore';
import { sourceOf } from '../jest/sourceOf';

const s = (date: string, prayer: Slot['prayer']): Slot => ({ date, prayer });
const P = (id: string, from: Slot, to: Slot | null, extra: Partial<ExcusedPeriod> = {}): ExcusedPeriod => ({
  id,
  from,
  to,
  updatedAt: '2026-11-01T00:00:00.000Z',
  ...extra,
});
const NOW = '2026-12-01T12:00:00.000Z';

/** Every slot of the days from `from` for `days`, in order. */
function slotsOver(from: string, days: number): Slot[] {
  const out: Slot[] = [];
  for (let d = 0; d < days; d++) for (const p of EXCUSED_PRAYERS) out.push(s(addSlotDays(from, d), p));
  return out;
}
/** Which slots of a window the live periods cover — what "excused" means. */
function coveredSet(periods: readonly ExcusedPeriod[], window: Slot[]): string {
  const f = excusedFn(periods);
  return window.map(x => (f(x.date, x.prayer) ? '1' : '0')).join('');
}

describe('rangesOverlap', () => {
  const a = { from: s('2026-11-10', 'Asr'), to: s('2026-11-12', 'Fajr') };
  it('touching ends do not overlap, either way round', () => {
    expect(rangesOverlap(a, { from: s('2026-11-12', 'Fajr'), to: null })).toBe(false);
    expect(rangesOverlap({ from: s('2026-11-09', 'Isha'), to: s('2026-11-10', 'Asr') }, a)).toBe(false);
  });
  it('sharing one prayer at either end, containing, contained, identical, and two still-on do', () => {
    expect(rangesOverlap(a, { from: s('2026-11-11', 'Isha'), to: s('2026-11-12', 'Fajr') })).toBe(true);
    expect(rangesOverlap(a, { from: s('2026-11-09', 'Isha'), to: s('2026-11-10', 'Maghrib') })).toBe(true);
    expect(rangesOverlap(a, { from: s('2026-11-01', 'Fajr'), to: null })).toBe(true);
    expect(rangesOverlap(a, { from: s('2026-11-11', 'Fajr'), to: s('2026-11-11', 'Dhuhr') })).toBe(true);
    expect(rangesOverlap(a, a)).toBe(true);
    expect(rangesOverlap({ from: s('2026-11-01', 'Fajr'), to: null }, { from: s('2026-12-01', 'Fajr'), to: null })).toBe(true);
  });
});

describe('the changes refuse an overlap', () => {
  const past = P('past', s('2026-11-10', 'Asr'), s('2026-11-12', 'Fajr'));

  it('turnOn: refused when a past period reaches the start; allowed where it ends', () => {
    expect(turnOn([past], s('2026-11-11', 'Fajr'), NOW, 'n')).toEqual([past]);
    expect(turnOn([past], s('2026-11-01', 'Fajr'), NOW, 'n')).toEqual([past]);
    expect(turnOn([past], s('2026-11-12', 'Fajr'), NOW, 'n').map(p => p.id)).toEqual(['past', 'n']);
  });

  it('addPeriod: refused across, inside or around another; allowed exactly between two', () => {
    const later = P('later', s('2026-11-15', 'Fajr'), s('2026-11-16', 'Fajr'));
    const both = [past, later];
    expect(addPeriod(both, s('2026-11-11', 'Isha'), s('2026-11-13', 'Fajr'), NOW, 'n')).toBe(both);
    expect(addPeriod(both, s('2026-11-11', 'Fajr'), s('2026-11-11', 'Asr'), NOW, 'n')).toBe(both);
    expect(addPeriod(both, s('2026-11-01', 'Fajr'), s('2026-11-20', 'Fajr'), NOW, 'n')).toBe(both);
    const gap = addPeriod(both, s('2026-11-12', 'Fajr'), s('2026-11-15', 'Fajr'), NOW, 'n');
    expect(gap.map(p => p.id)).toEqual(['past', 'n', 'later']);
    expect(hasOverlap(gap)).toBe(false);
  });

  it('editPeriod: refused into a neighbour at either end; its own old ends never block it', () => {
    const later = P('later', s('2026-11-15', 'Fajr'), null);
    const both = [past, later];
    expect(editPeriod(both, 'later', { from: s('2026-11-11', 'Isha'), to: null }, NOW)).toBe(both);
    expect(editPeriod(both, 'past', { from: past.from, to: s('2026-11-15', 'Dhuhr') }, NOW)).toBe(both);
    // Growing into the free space, and shrinking, are fine.
    expect(editPeriod(both, 'later', { from: s('2026-11-12', 'Fajr'), to: null }, NOW)).not.toBe(both);
    expect(editPeriod(both, 'past', { from: s('2026-11-08', 'Fajr'), to: s('2026-11-15', 'Fajr') }, NOW)).not.toBe(both);
    expect(editPeriod(both, 'past', { from: s('2026-11-11', 'Fajr'), to: s('2026-11-11', 'Asr') }, NOW)).not.toBe(both);
  });

  it('a removed period blocks nothing', () => {
    const gone = P('gone', s('2026-11-10', 'Fajr'), null, { deleted: true });
    expect(turnOn([gone], s('2026-11-11', 'Fajr'), NOW, 'n').map(p => p.id)).toEqual(['gone', 'n']);
    expect(addPeriod([gone], s('2026-11-11', 'Fajr'), s('2026-11-12', 'Fajr'), NOW, 'n')).toHaveLength(2);
    expect(overlappingPeriod([gone], { from: s('2026-11-11', 'Fajr'), to: null })).toBeNull();
  });
});

describe('the picker refuses it first (slotConflict)', () => {
  const past = P('past', s('2026-11-10', 'Asr'), s('2026-11-12', 'Fajr'));
  const open = P('open', s('2026-11-20', 'Dhuhr'), null);
  const periods = [past, open];

  it('a period that runs on: nothing may come after its start', () => {
    const on = { kind: 'start' as const, purpose: 'on' as const, other: null };
    expect(slotConflict([past], on, s('2026-11-11', 'Fajr'))?.id).toBe('past');
    expect(slotConflict([past], on, s('2026-11-01', 'Fajr'))?.id).toBe('past');
    expect(slotConflict([past], on, s('2026-11-12', 'Fajr'))).toBeNull();
  });

  it("a past period's start: not inside one; right before one is fine", () => {
    const start = { kind: 'start' as const, purpose: 'add-start' as const, other: null };
    expect(slotConflict(periods, start, s('2026-11-10', 'Asr'))?.id).toBe('past');
    expect(slotConflict(periods, start, s('2026-11-21', 'Fajr'))?.id).toBe('open');
    expect(slotConflict(periods, start, s('2026-11-10', 'Dhuhr'))).toBeNull();
    expect(slotConflict(periods, start, s('2026-11-20', 'Fajr'))).toBeNull();
  });

  it("a past period's end: not past the next period's start", () => {
    const end = { kind: 'end' as const, purpose: 'add-end' as const, other: s('2026-11-14', 'Fajr') };
    expect(slotConflict(periods, end, s('2026-11-20', 'Dhuhr'))).toBeNull();
    expect(slotConflict(periods, end, s('2026-11-20', 'Asr'))?.id).toBe('open');
  });

  it('editing: the period itself never conflicts; its neighbours do', () => {
    const startOfOpen = { kind: 'start' as const, purpose: 'edit' as const, other: null, id: 'open' };
    expect(slotConflict(periods, startOfOpen, s('2026-11-19', 'Fajr'))).toBeNull();
    expect(slotConflict(periods, startOfOpen, s('2026-11-11', 'Fajr'))?.id).toBe('past');
    const endOfPast = { kind: 'end' as const, purpose: 'edit' as const, other: past.from, id: 'past' };
    expect(slotConflict(periods, endOfPast, s('2026-11-20', 'Dhuhr'))).toBeNull();
    expect(slotConflict(periods, endOfPast, s('2026-11-21', 'Fajr'))?.id).toBe('open');
  });

  it('ending periods only shortens them: never refused here', () => {
    const off = { kind: 'end' as const, purpose: 'off' as const, other: open.from };
    expect(slotConflict(periods, off, s('2026-11-25', 'Fajr'))).toBeNull();
  });

  it("a past period's end opens on the next period's start, when that is before now", () => {
    const now = s('2026-12-01', 'Asr');
    expect(addEndInitial(periods, s('2026-11-14', 'Fajr'), now)).toEqual(open.from);
    expect(addEndInitial(periods, s('2026-11-25', 'Fajr'), now)).toEqual(now);
    expect(addEndInitial([P('soon', s('2026-12-01', 'Isha'), null)], s('2026-11-25', 'Fajr'), now)).toEqual(now);
  });

  it('nextSlot walks the five, then the next day', () => {
    expect(nextSlot(s('2026-11-30', 'Asr'))).toEqual(s('2026-11-30', 'Maghrib'));
    expect(nextSlot(s('2026-11-30', 'Isha'))).toEqual(s('2026-12-01', 'Fajr'));
    expect(nextSlot(s('2026-12-31', 'Isha'))).toEqual(s('2027-01-01', 'Fajr'));
  });
});

describe('untangle: what two devices made apart, made one', () => {
  it('nothing overlapping: the same array back', () => {
    const list = [P('a', s('2026-11-01', 'Fajr'), s('2026-11-02', 'Fajr')), P('b', s('2026-11-02', 'Fajr'), null)];
    expect(untangle(list, NOW)).toBe(list);
  });

  it('two still on: the earlier stays on, the later is removed', () => {
    const out = untangle([P('b', s('2026-11-20', 'Asr'), null), P('a', s('2026-11-20', 'Fajr'), null)], NOW);
    expect(livePeriods(out)).toEqual([P('a', s('2026-11-20', 'Fajr'), null)]);
    expect(out.find(p => p.id === 'b')).toMatchObject({ deleted: true, updatedAt: NOW });
  });

  it('a past period reaching into one still on: one, from the earlier start, still on', () => {
    const out = untangle([P('open', s('2026-11-20', 'Asr'), null), P('past', s('2026-11-18', 'Fajr'), s('2026-11-21', 'Fajr'))], NOW);
    expect(livePeriods(out)).toEqual([{ ...P('past', s('2026-11-18', 'Fajr'), null), updatedAt: NOW }]);
  });

  it('a chain joins even where its ends do not touch each other; a period only touching stays apart', () => {
    const a = P('a', s('2026-11-01', 'Fajr'), s('2026-11-03', 'Fajr'));
    const b = P('b', s('2026-11-02', 'Fajr'), s('2026-11-05', 'Fajr'));
    const c = P('c', s('2026-11-04', 'Fajr'), s('2026-11-06', 'Asr'));
    const d = P('d', s('2026-11-06', 'Asr'), s('2026-11-07', 'Fajr'));
    const out = untangle([d, c, b, a], NOW);
    expect(livePeriods(out).map(p => [p.id, p.from.date, p.to?.date, p.to?.prayer])).toEqual([
      ['a', '2026-11-01', '2026-11-06', 'Asr'],
      ['d', '2026-11-06', '2026-11-07', 'Fajr'],
    ]);
  });

  it('a period inside another: the outer stands untouched, the inner is removed', () => {
    const outer = P('outer', s('2026-11-01', 'Fajr'), s('2026-11-10', 'Fajr'));
    const out = untangle([outer, P('inner', s('2026-11-03', 'Fajr'), s('2026-11-04', 'Fajr'))], NOW);
    expect(livePeriods(out)).toEqual([outer]);
  });

  it('the same start on two devices: the lower id stays, on every device', () => {
    const x = P('x', s('2026-11-01', 'Fajr'), s('2026-11-02', 'Fajr'));
    const y = P('y', s('2026-11-01', 'Fajr'), s('2026-11-03', 'Fajr'));
    expect(livePeriods(untangle([y, x], NOW)).map(p => p.id)).toEqual(['x']);
    expect(livePeriods(untangle([x, y], NOW)).map(p => p.id)).toEqual(['x']);
  });

  it('removed periods are left as they are', () => {
    const gone = P('gone', s('2026-11-01', 'Fajr'), null, { deleted: true });
    const list = [gone, P('a', s('2026-11-02', 'Fajr'), null)];
    expect(untangle(list, NOW)).toBe(list);
  });
});

/** A small seeded generator: the same cases every run. */
function rng(seed: number) {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 2 ** 32;
  };
}
const WINDOW_START = '2026-11-01';
const WINDOW = slotsOver(WINDOW_START, 14);
const pick = (r: () => number) => WINDOW[Math.floor(r() * WINDOW.length)];

/** One random change through the same functions the app calls. */
function randomChange(periods: ExcusedPeriod[], r: () => number, now: string): ExcusedPeriod[] {
  const live = livePeriods(periods);
  const any = live[Math.floor(r() * live.length)];
  const a = pick(r);
  const b = pick(r);
  const [lo, hi] = compareSlots(a, b) <= 0 ? [a, b] : [b, a];
  switch (Math.floor(r() * 6)) {
    case 0:
      return turnOn(periods, a, now, `on-${now}`);
    case 1:
      return turnOff(periods, a, now);
    case 2:
      return addPeriod(periods, lo, hi, now, `add-${now}`);
    case 3:
      return any ? editPeriod(periods, any.id, { from: lo, to: r() < 0.3 ? null : hi }, now) : periods;
    case 4:
      return any ? removePeriod(periods, any.id, now) : periods;
    default:
      return any ? editPeriod(periods, any.id, { from: any.from, to: r() < 0.5 ? null : hi }, now) : periods;
  }
}
const at = (i: number) => new Date(Date.parse('2026-12-01T00:00:00.000Z') + i * 1000).toISOString();

describe('properties', () => {
  it('no sequence of changes on one device ever leaves two periods sharing a prayer', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const r = rng(seed);
      let periods: ExcusedPeriod[] = [];
      for (let i = 0; i < 40; i++) {
        periods = randomChange(periods, r, at(seed * 1000 + i));
        if (hasOverlap(periods)) throw new Error(`overlap after change ${i}, seed ${seed}`);
      }
    }
  });

  it('two devices changed apart, merged and mended: no overlap, and excused exactly where either said', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const r = rng(seed);
      let shared: ExcusedPeriod[] = [];
      for (let i = 0; i < 6; i++) shared = randomChange(shared, r, at(seed * 1000 + i));
      let a = shared;
      let b = shared;
      for (let i = 0; i < 8; i++) {
        a = randomChange(a, r, at(seed * 1000 + 100 + i));
        b = randomChange(b, r, at(seed * 1000 + 200 + i));
      }
      const store = (periods: ExcusedPeriod[]): ExcusedStore => ({ ...EMPTY_EXCUSED, enabled: true, periods });
      const merged = mergeExcused(store(a), store(b)).periods;
      const mended = untangle(merged, at(seed * 1000 + 999));
      expect(hasOverlap(mended)).toBe(false);
      // Mending changes which records hold it, never what is excused.
      expect(coveredSet(mended, WINDOW)).toBe(coveredSet(merged, WINDOW));
      // Both devices mending the same merge agree, whenever each does it.
      const other = untangle(mergeExcused(store(b), store(a)).periods, at(seed * 1000 + 998));
      expect(livePeriods(other).map(p => [p.id, p.from, p.to])).toEqual(livePeriods(mended).map(p => [p.id, p.from, p.to]));
      // And mending is done once: a second pass changes nothing.
      expect(untangle(mended, at(seed * 1000 + 1500))).toBe(mended);
      // What the mended store holds survives being read back.
      expect(coerceExcused(store(mended), Date.parse(at(seed * 1000))).periods).toEqual(mended);
    }
  });

  it('every live period covers what it says, and only that', () => {
    const p = P('p', s('2026-11-03', 'Isha'), s('2026-11-04', 'Asr'));
    expect(WINDOW.filter(x => covers(p, x)).map(x => `${x.date} ${x.prayer}`)).toEqual([
      '2026-11-03 Isha',
      '2026-11-04 Fajr',
      '2026-11-04 Dhuhr',
    ]);
  });
});

describe('the store', () => {
  const seed = (periods: ExcusedPeriod[]) =>
    mockDisk.set(EXCUSED_KEY, JSON.stringify({ ...EMPTY_EXCUSED, enabled: true, periods }));
  const stored = (): ExcusedPeriod[] => JSON.parse(mockDisk.get(EXCUSED_KEY) ?? '{"periods":[]}').periods;

  beforeEach(() => {
    mockDisk.clear();
    _resetExcusedWrites();
    _resetPracticeStore();
  });

  it('refuses an overlapping change and writes nothing', async () => {
    seed([P('past', s('2026-11-10', 'Asr'), s('2026-11-12', 'Fajr')), P('later', s('2026-11-20', 'Fajr'), s('2026-11-22', 'Fajr'))]);
    const before = mockDisk.get(EXCUSED_KEY);
    await switchExcusedOn(s('2026-11-11', 'Fajr'));
    await switchExcusedOn(s('2026-11-21', 'Fajr'));
    await addExcusedPeriod(s('2026-11-11', 'Isha'), s('2026-11-13', 'Fajr'));
    await editExcusedPeriod('past', { from: s('2026-11-10', 'Asr'), to: null });
    expect(mockDisk.get(EXCUSED_KEY)).toBe(before);
  });

  it('allows the same change where it only touches', async () => {
    seed([P('past', s('2026-11-10', 'Asr'), s('2026-11-12', 'Fajr'))]);
    await switchExcusedOn(s('2026-11-12', 'Fajr'));
    expect(livePeriods(stored())).toHaveLength(2);
    expect(hasOverlap(stored())).toBe(false);
  });

  it('a sync that brought an overlap: afterChange asks for one write, which mends it', async () => {
    seed([P('a', s('2026-11-20', 'Fajr'), null), P('b', s('2026-11-20', 'Asr'), null)]);
    afterChange(JSON.parse(mockDisk.get(EXCUSED_KEY)!) as ExcusedStore);
    await changeExcused(x => x); // waits for the queued mend
    expect(livePeriods(stored()).map(p => p.id)).toEqual(['a']);
    expect(hasOverlap(stored())).toBe(false);
  });

  it('any other write mends one too', async () => {
    seed([P('a', s('2026-11-20', 'Fajr'), null), P('b', s('2026-11-20', 'Asr'), null)]);
    await changeExcused(x => ({ ...x, checkInDays: 3 }));
    expect(hasOverlap(stored())).toBe(false);
  });
});

describe('ending a period at a prayer tapped inside it (endChoicesAt)', () => {
  const now = s('2026-12-03', 'Asr');
  const open = P('open', s('2026-12-01', 'Asr'), null);

  it('a later prayer the same day: after it (it was the last excused) or before it (it is to be logged)', () => {
    expect(endChoicesAt(open, s('2026-12-01', 'Isha'), now)).toEqual({
      after: s('2026-12-02', 'Fajr'),
      before: s('2026-12-01', 'Isha'),
    });
  });

  it('a prayer on a later day, likewise', () => {
    expect(endChoicesAt(open, s('2026-12-02', 'Dhuhr'), now)).toEqual({
      after: s('2026-12-02', 'Asr'),
      before: s('2026-12-02', 'Dhuhr'),
    });
  });

  it('its first prayer: only "after" — ending before it would cover nothing', () => {
    expect(endChoicesAt(open, open.from, now)).toEqual({ after: s('2026-12-01', 'Maghrib'), before: null });
  });

  it('the current prayer: only "before" — the prayer after it has not come', () => {
    expect(endChoicesAt(open, now, now)).toEqual({ after: null, before: now });
  });

  it('a prayer still to come: neither', () => {
    expect(endChoicesAt(open, s('2026-12-03', 'Isha'), now)).toEqual({ after: null, before: null });
  });

  it('a prayer the period does not cover, or a removed period: neither', () => {
    expect(endChoicesAt(open, s('2026-12-01', 'Dhuhr'), now)).toEqual({ after: null, before: null });
    const past = P('past', s('2026-11-20', 'Fajr'), s('2026-11-22', 'Fajr'));
    expect(endChoicesAt(past, s('2026-11-22', 'Fajr'), now)).toEqual({ after: null, before: null });
    expect(endChoicesAt({ ...open, deleted: true }, s('2026-12-02', 'Fajr'), now)).toEqual({ after: null, before: null });
  });

  it('a closed period: shortened, never to the end it already has', () => {
    const past = P('past', s('2026-11-20', 'Fajr'), s('2026-11-22', 'Fajr'));
    expect(endChoicesAt(past, s('2026-11-21', 'Isha'), now)).toEqual({ after: null, before: s('2026-11-21', 'Isha') });
    expect(endChoicesAt(past, s('2026-11-21', 'Asr'), now)).toEqual({
      after: s('2026-11-21', 'Maghrib'),
      before: s('2026-11-21', 'Asr'),
    });
  });

  it('what it offers is a valid end: it covers something, and the period never grows', () => {
    const periods = [open, P('past', s('2026-11-20', 'Fajr'), s('2026-11-22', 'Fajr'))];
    for (const p of periods) {
      for (const at of slotsOver('2026-11-19', 16)) {
        const { after, before } = endChoicesAt(p, at, now);
        for (const to of [after, before]) {
          if (!to) continue;
          expect(compareSlots(to, p.from)).toBeGreaterThan(0);
          expect(compareSlots(to, now)).toBeLessThanOrEqual(0);
          if (p.to) expect(compareSlots(to, p.to)).toBeLessThan(0);
          expect(editPeriod(periods, p.id, { from: p.from, to }, NOW)).not.toBe(periods);
        }
      }
    }
  });
});

describe('the Log offers it from the chip', () => {
  const read = (f: string) => require('fs').readFileSync(require('path').join(__dirname, f), 'utf8') as string;
  // The Log's controls, and the flow they call into (shared with Today).
  const src = sourceOf('src/screens/LogScreen.tsx') + read('../src/screens/log/useExcusedFlow.tsx');

  it('the chip opens its period with the prayer it was tapped on; the options sheet without one', () => {
    expect(src).toContain('if (periodId) excusedFlow.openPeriodSheet(periodId, slot);');
    expect(src).toContain('onEdit: id => excusedFlow.openPeriodSheet(id, null),');
  });

  it('the sheet offers both ends first, says what each means, and ends an open period as "End" does', () => {
    expect(src).toContain('const ends = at ? endChoicesAt(p, at, pickLimit) : { after: null, before: null };');
    expect(src).toMatch(/answers: \[\s*\.\.\.\(ends\.after\s*\?\s*\[\{ id: 'endAfter'/);
    expect(src).toMatch(/ends\.after\s*\? t\('excused\.endAfterHint'/);
    expect(src).toMatch(/ends\.before\s*\? t\('excused\.endBeforeHint'/);
    expect(src).toMatch(/if \(p\.to == null\) endAt\(to\);\s*else void afterChange\(editExcusedPeriod\(p\.id, \{ from: p\.from, to \}\), \(\) => \[p\.id\]\);/);
    expect(src).toContain("if (id === 'endAfter' && ends.after) endHere(ends.after);");
    expect(src).toContain("else if (id === 'endBefore' && ends.before) endHere(ends.before);");
  });

  it('is in every language', () => {
    for (const l of ['en', 'sv', 'ar', 'bn', 'de', 'es', 'fr', 'hi', 'id', 'ru', 'tr', 'ur', 'zh']) {
      const e = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, `../src/i18n/locales/${l}.json`), 'utf8')).excused;
      for (const k of ['endAfter', 'endBefore', 'endAfterHint', 'endBeforeHint']) expect(e[k]).toContain('{{prayer}}');
    }
  });
});
