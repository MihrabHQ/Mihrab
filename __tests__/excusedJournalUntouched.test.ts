/**
 * Turning a period on and off writes the excused store and nothing else:
 * the stored journal is byte-identical before and after
 * (docs/ramadan-excused-plan.md §4.6 — "the stored journal never holds an
 * excused status", T12). And the end-of-day "log all", run from a
 * notification with no screen mounted, reads the periods and fills only
 * the prayers that were owed.
 */
const mockDisk = new Map<string, string>();
const mockWrites: string[] = [];

jest.mock('../src/storage/durableWrite', () => ({
  durableEncryptedGet: jest.fn(async (key: string) => mockDisk.get(key) ?? null),
  durableEncryptedSet: jest.fn(async (key: string, value: string) => {
    mockWrites.push(key);
    mockDisk.set(key, value);
  }),
  onDurableWrite: jest.fn(() => () => {}),
}));

import { EXCUSED_KEY, JOURNAL_KEY, _resetPracticeStore } from '../src/practice/practiceStore';
import {
  _resetExcusedWrites,
  editExcusedPeriod,
  removeExcusedPeriod,
  setExcusedPreferences,
  switchExcusedOff,
  switchExcusedOn,
} from '../src/excused/excusedStore';
import { logAllPrayersOnTime } from '../src/notifications/endOfDayLog';
import type { JournalEntry } from '../src/journal/journal';

const JOURNAL: JournalEntry[] = [
  { date: '2026-11-01', prayer: 'Fajr', status: 'on-time', loggedAt: '2026-11-01T05:00:00.000Z' },
  { date: '2026-11-01', prayer: 'Asr', status: 'missed', loggedAt: '2026-11-01T18:00:00.000Z', note: 'travel' },
];

beforeEach(() => {
  mockDisk.clear();
  mockWrites.length = 0;
  _resetExcusedWrites();
  _resetPracticeStore();
});

test('on, edit, off and remove never touch the journal', async () => {
  const bytes = JSON.stringify(JOURNAL);
  mockDisk.set(JOURNAL_KEY, bytes);
  await setExcusedPreferences({ enabled: true });
  const on = await switchExcusedOn({ date: '2026-11-02', prayer: 'Dhuhr' });
  const id = on!.periods[0].id;
  await switchExcusedOff({ date: '2026-11-07', prayer: 'Fajr' });
  await editExcusedPeriod(id, { from: { date: '2026-11-02', prayer: 'Fajr' }, to: { date: '2026-11-07', prayer: 'Fajr' } });
  await removeExcusedPeriod(id);
  expect(mockDisk.get(JOURNAL_KEY)).toBe(bytes);
  expect(new Set(mockWrites)).toEqual(new Set([EXCUSED_KEY]));
  expect(mockDisk.get(EXCUSED_KEY)).not.toContain('status');
});

test('"log all" from the notification leaves the excused prayers empty', async () => {
  mockDisk.set(JOURNAL_KEY, '[]');
  await setExcusedPreferences({ enabled: true });
  await switchExcusedOn({ date: '2026-11-03', prayer: 'Dhuhr' });
  await logAllPrayersOnTime('2026-11-03');
  const stored: JournalEntry[] = JSON.parse(mockDisk.get(JOURNAL_KEY)!);
  expect(stored.map(e => e.prayer)).toEqual(['Fajr']);
});

test('"log all" with nothing excused fills all five, as before', async () => {
  mockDisk.set(JOURNAL_KEY, '[]');
  await logAllPrayersOnTime('2026-11-03');
  expect(JSON.parse(mockDisk.get(JOURNAL_KEY)!)).toHaveLength(5);
});
