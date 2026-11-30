/**
 * One fast a day, across devices.
 *
 * The store keeps one row per date, but the sync merge kept one per
 * (date, type): a day changed from voluntary to make-up on one phone
 * arrived on the other as a second row for the same day, and the Log
 * showed whichever came first. Now the merge and the read both keep one
 * entry per date — the newest, as it was for a single type.
 */
import { coerceFastEntries, findFastEntry, pickFastEntry, type FastEntry } from '../src/fasting/fasting';
import { mergeFasting } from '../src/sync/merge';

const D = '2027-04-05';
const row = (over: Partial<FastEntry>): FastEntry => ({
  date: D,
  type: 'voluntary',
  completed: true,
  loggedAt: '2027-04-05T10:00:00.000Z',
  ...over,
});

test('a day re-typed on one phone replaces the old row on the other', () => {
  const phone = [row({ type: 'qadha', loggedAt: '2027-04-05T12:00:00.000Z' })];
  const tablet = [row({})];
  for (const merged of [mergeFasting(phone, tablet), mergeFasting(tablet, phone)]) {
    expect(merged).toEqual(phone);
  }
});

test('commutative, idempotent and associative over three devices', () => {
  const a = [row({ type: 'qadha', loggedAt: '2027-04-05T12:00:00.000Z' }), row({ date: '2027-04-06' })];
  const b = [row({}), row({ date: '2027-04-07', type: 'qadha' })];
  const c = [row({ cleared: true, loggedAt: '2027-04-05T12:00:00.000Z' })];
  expect(mergeFasting(a, b)).toEqual(mergeFasting(b, a));
  const ab = mergeFasting(a, b);
  expect(mergeFasting(ab, ab)).toEqual(ab);
  expect(mergeFasting(mergeFasting(a, b), c)).toEqual(mergeFasting(a, mergeFasting(b, c)));
  // In the same instant a deletion outranks the re-typed fast.
  expect(findFastEntry(mergeFasting(ab, c), D)).toBeUndefined();
});

test('a pair an earlier sync left behind collapses on read and on the next merge', () => {
  const pair = [row({ type: 'qadha', loggedAt: '2027-04-05T12:00:00.000Z' }), row({})];
  expect(coerceFastEntries(pair)).toEqual([pair[0]]);
  expect(mergeFasting(pair, [])).toEqual([pair[0]]);
});

test('the same instant: the same winner, whichever side has it', () => {
  const x = row({ type: 'qadha' });
  const y = row({ type: 'voluntary' });
  expect(pickFastEntry(x, y)).toBe(pickFastEntry(y, x));
  const done = row({ type: 'voluntary' });
  const notDone = row({ type: 'qadha', completed: false });
  expect(pickFastEntry(done, notDone)).toBe(done);
  expect(pickFastEntry(notDone, done)).toBe(done);
});
