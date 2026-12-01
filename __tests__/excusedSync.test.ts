/**
 * Excused periods across devices (docs/ramadan-excused-plan.md §4.6, D10,
 * T11): the merge's laws over three devices, removals travelling, the
 * "this device only" switch, and snapshots from before this field.
 */
import {
  coerceExcused,
  EMPTY_EXCUSED,
  mergeExcused,
  removePeriod,
  setExcusedPrefs,
  turnOff,
  turnOn,
  type ExcusedStore,
} from '../src/excused/excused';
import {
  buildSnapshot,
  emptyData,
  everything,
  nothing,
  readSnapshot,
  type SnapshotData,
} from '../src/sync/snapshot';
import { mergeData } from '../src/sync/merge';

const T = (d: number, h = 12) => `2026-11-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00.000Z`;
const slot = (date: string, prayer: 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha') => ({ date, prayer });

/** Three devices that each did something different, some of it to the same period. */
function devices(): [ExcusedStore, ExcusedStore, ExcusedStore] {
  const shared = turnOn([], slot('2026-11-01', 'Dhuhr'), T(1), 'shared');
  const a: ExcusedStore = {
    ...setExcusedPrefs(EMPTY_EXCUSED, { enabled: true }, T(1)),
    periods: turnOff(shared, slot('2026-11-06', 'Fajr'), T(6)),
  };
  const b: ExcusedStore = {
    ...setExcusedPrefs(EMPTY_EXCUSED, { enabled: true, checkInDays: 10 }, T(3)),
    // Closed later, on another day: the newer close wins.
    periods: [...turnOff(shared, slot('2026-11-07', 'Asr'), T(7)), ...turnOn([], slot('2026-11-20', 'Fajr'), T(20), 'b-own')],
  };
  const c: ExcusedStore = {
    ...EMPTY_EXCUSED,
    periods: removePeriod(turnOn([], slot('2026-11-10', 'Isha'), T(10), 'c-gone'), 'c-gone', T(11)),
  };
  return [a, b, c];
}

/** Everything a peer can send: thisDeviceOnly is the receiver's own. */
const shared = (x: ExcusedStore) => ({ ...x, thisDeviceOnly: false });

describe('mergeExcused', () => {
  it('is commutative', () => {
    const [a, b, c] = devices();
    for (const [x, y] of [[a, b], [b, c], [a, c]] as const) {
      expect(shared(mergeExcused(x, y))).toEqual(shared(mergeExcused(y, x)));
    }
  });

  it('is idempotent', () => {
    const [a, b] = devices();
    const ab = mergeExcused(a, b);
    expect(mergeExcused(ab, ab)).toEqual(ab);
    expect(mergeExcused(ab, b)).toEqual(ab);
  });

  it('is associative over three devices, in any order of pairing', () => {
    const [a, b, c] = devices();
    const left = mergeExcused(mergeExcused(a, b), c);
    const right = mergeExcused(a, mergeExcused(b, c));
    const other = mergeExcused(mergeExcused(c, a), b);
    expect(shared(left)).toEqual(shared(right));
    expect(shared(left)).toEqual(shared(other));
  });

  it('lands on what each device last said', () => {
    const [a, b, c] = devices();
    const all = mergeExcused(mergeExcused(a, b), c);
    const byId = Object.fromEntries(all.periods.map(p => [p.id, p]));
    expect(byId.shared.to).toEqual(slot('2026-11-07', 'Asr'));
    expect(byId['b-own'].to).toBeNull();
    expect(byId['c-gone'].deleted).toBe(true);
    // The newer preferences, as one.
    expect(all).toMatchObject({ enabled: true, checkInDays: 10, prefsAt: T(3) });
  });

  it('a tie in time keeps the removal', () => {
    const on = turnOn([], slot('2026-11-01', 'Fajr'), T(1), 'p');
    const gone = removePeriod(on, 'p', T(1));
    const x = { ...EMPTY_EXCUSED, periods: on };
    const y = { ...EMPTY_EXCUSED, periods: gone };
    expect(mergeExcused(x, y).periods[0].deleted).toBe(true);
    expect(mergeExcused(y, x).periods[0].deleted).toBe(true);
  });

  it('turnOff closes both periods two devices opened', () => {
    const a = { ...EMPTY_EXCUSED, periods: turnOn([], slot('2026-11-01', 'Asr'), T(1), 'a') };
    const b = { ...EMPTY_EXCUSED, periods: turnOn([], slot('2026-11-01', 'Maghrib'), T(1, 13), 'b') };
    const merged = mergeExcused(a, b);
    const off = turnOff(merged.periods, slot('2026-11-05', 'Fajr'), T(5));
    expect(off.every(p => p.to != null)).toBe(true);
  });

  it("never takes a peer's thisDeviceOnly", () => {
    const local = { ...EMPTY_EXCUSED, thisDeviceOnly: true };
    const peer = { ...EMPTY_EXCUSED, thisDeviceOnly: false, prefsAt: T(30) };
    expect(mergeExcused(local, peer).thisDeviceOnly).toBe(true);
    expect(mergeExcused({ ...local, thisDeviceOnly: false }, { ...peer, thisDeviceOnly: true }).thisDeviceOnly).toBe(false);
  });
});

describe('in a snapshot', () => {
  function data(excused: ExcusedStore): SnapshotData {
    return { ...emptyData(), excused };
  }
  const [a, b] = devices();

  it('travels with the prayers, and not without them', () => {
    expect(buildSnapshot(data(a), everything(), T(30)).data.excused).toEqual(a);
    expect(buildSnapshot(data(a), { ...everything(), prayers: false }, T(30)).data.excused).toBeUndefined();
    expect(buildSnapshot(data(a), nothing(), T(30)).data.excused).toBeUndefined();
  });

  it('a snapshot built with thisDeviceOnly has no excused field at all', () => {
    const snap = buildSnapshot(data({ ...a, thisDeviceOnly: true }), everything(), T(30));
    expect('excused' in snap.data).toBe(false);
    expect(JSON.stringify(snap)).not.toContain('shared');
  });

  it('is read back through the same validator', () => {
    const snap = readSnapshot(JSON.parse(JSON.stringify(buildSnapshot(data(a), everything(), T(30)))));
    expect(snap.data.excused).toEqual(coerceExcused(a));
  });

  it('merges in with the prayers accepted', () => {
    const snap = buildSnapshot(data(b), everything(), T(30));
    expect(mergeData(data(a), snap, everything()).excused).toEqual(mergeExcused(a, b));
    expect(mergeData(data(a), snap, { ...everything(), prayers: false }).excused).toBe(a);
  });

  it('a device kept on this device only takes nothing in either', () => {
    const local = { ...a, thisDeviceOnly: true };
    const snap = buildSnapshot(data(b), everything(), T(30));
    expect(mergeData(data(local), snap, everything()).excused).toBe(local);
  });

  it('a snapshot from before this change leaves the local periods alone', () => {
    const old = readSnapshot({
      format: 'mihrab.snapshot',
      version: 1,
      createdAt: T(30),
      data: { prayers: [] },
    });
    expect(old.data.excused).toBeUndefined();
    expect(mergeData(data(a), old, everything()).excused).toBe(a);
  });

  it("a reader from before this change ignores the field and does not throw", () => {
    // The old `readSnapshot` read only the fields it knew. Simulated: the
    // categories alone, as it built them, from a document carrying excused.
    const doc = JSON.parse(JSON.stringify(buildSnapshot(data(a), everything(), T(30))));
    const { excused: _ignored, ...known } = doc.data;
    expect(() => readSnapshot({ ...doc, data: known })).not.toThrow();
    expect(() => readSnapshot(doc)).not.toThrow();
    expect(doc.version).toBe(1);
  });
});
