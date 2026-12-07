/**
 * A Hifz run recited by ear (recite/hifzSittings.ts): one sheet at the
 * run's end grades every sitting, and a run left before its sheet is kept
 * as today's unconfirmed recitation.
 */
import {
  _resetHifzSittingsForTests, addRunSitting, clearUnconfirmed, joinSittings, keepUnconfirmed,
  runSittings, takeRunSittings, UNCONFIRMED_KEY,
} from '../src/quran/recite/hifzSittings';
import appStorage from '../src/storage/appStorage';
import { dayOf } from '../src/quran/hifz';

beforeEach(async () => {
  _resetHifzSittingsForTests();
  await appStorage.removeItem(UNCONFIRMED_KEY);
});

test("a run's sittings wait, and are taken once", () => {
  addRunSitting({ ids: ['a'], missed: [], checked: 7 });
  addRunSitting({ ids: ['b', 'c'], missed: [12], checked: 9 });
  expect(runSittings()).toHaveLength(2);
  expect(joinSittings(takeRunSittings())).toEqual({ ids: ['a', 'b', 'c'], missed: [12], checked: 16 });
  expect(takeRunSittings()).toEqual([]);
});

test('kept for today, added to, cleared', async () => {
  const now = Date.UTC(2026, 11, 7, 10, 0);
  await keepUnconfirmed([{ ids: ['a'], missed: [3], checked: 4 }], now);
  await keepUnconfirmed([{ ids: ['b'], missed: [], checked: 2 }], now + 60_000);
  const stored = JSON.parse((await appStorage.getItem(UNCONFIRMED_KEY))!);
  expect(stored.day).toBe(dayOf(now));
  expect(stored.rows.map((r: { ids: string[] }) => r.ids[0])).toEqual(['a', 'b']);
  await clearUnconfirmed();
  expect(await appStorage.getItem(UNCONFIRMED_KEY)).toBeNull();
});

test("yesterday's are replaced, not added to", async () => {
  const day1 = Date.UTC(2026, 11, 6, 12, 0);
  await keepUnconfirmed([{ ids: ['old'], missed: [], checked: 1 }], day1);
  await keepUnconfirmed([{ ids: ['new'], missed: [], checked: 1 }], day1 + 24 * 3600_000);
  const stored = JSON.parse((await appStorage.getItem(UNCONFIRMED_KEY))!);
  expect(stored.rows.map((r: { ids: string[] }) => r.ids[0])).toEqual(['new']);
});

test('nothing heard, nothing kept', async () => {
  await keepUnconfirmed([]);
  expect(await appStorage.getItem(UNCONFIRMED_KEY)).toBeNull();
});
