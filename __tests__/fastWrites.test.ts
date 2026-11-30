/**
 * The one writer for the fasting store (docs/ramadan-excused-plan.md §4.5,
 * T3): it reads before it writes, refuses a store it could not read,
 * serialises changes, and puts the shared cache back when a write fails.
 */
const mockDisk = new Map<string, string>();
let mockReadFails = false;
let mockWriteFails = false;

jest.mock('../src/storage/durableWrite', () => ({
  durableEncryptedGet: jest.fn(async (key: string) => {
    if (mockReadFails) throw new Error('encrypted store unreadable');
    return mockDisk.get(key) ?? null;
  }),
  durableEncryptedSet: jest.fn(async (key: string, value: string) => {
    if (mockWriteFails) throw new Error('write failed');
    mockDisk.set(key, value);
  }),
}));
jest.mock('../src/practice/practiceStore', () => ({
  FASTING_KEY: 'prayerapp.fasting.v1',
  primePractice: jest.fn(),
}));

import * as fs from 'fs';
import * as path from 'path';
import { changeFasts, writeFasted, writeFastCleared, writeNotFasted, _resetFastWrites } from '../src/fasting/fastWrites';
import { primePractice } from '../src/practice/practiceStore';
import type { FastEntry } from '../src/fasting/fasting';

const KEY = 'prayerapp.fasting.v1';
const stored = (): FastEntry[] => JSON.parse(mockDisk.get(KEY) ?? '[]');

beforeEach(() => {
  mockDisk.clear();
  mockReadFails = false;
  mockWriteFails = false;
  _resetFastWrites();
  (primePractice as jest.Mock).mockClear();
});

test('writes what it read plus the change', async () => {
  mockDisk.set(KEY, JSON.stringify([{ date: '2027-01-04', type: 'voluntary', completed: true, loggedAt: 'x' }]));
  await writeFasted('2027-02-10', 'ramadan');
  expect(stored().map(e => e.date)).toEqual(['2027-01-04', '2027-02-10']);
  expect(primePractice).toHaveBeenCalledTimes(1);
});

test('refuses to write over a store it could not read', async () => {
  mockDisk.set(KEY, JSON.stringify([{ date: '2027-01-04', type: 'voluntary', completed: true, loggedAt: 'x' }]));
  mockReadFails = true;
  await expect(writeNotFasted('2027-02-10')).resolves.toBeNull();
  mockReadFails = false;
  expect(stored()).toHaveLength(1);
  expect(primePractice).not.toHaveBeenCalled();
});

test('a failed write puts the shared cache back', async () => {
  mockWriteFails = true;
  await expect(writeFasted('2027-02-10', 'ramadan')).resolves.toBeNull();
  const calls = (primePractice as jest.Mock).mock.calls;
  expect(calls).toHaveLength(2);
  expect(calls[1][0]).toEqual({ fasts: [] });
});

test('two changes in quick succession: the second reads the first', async () => {
  await Promise.all([writeFasted('2027-02-10', 'ramadan'), writeNotFasted('2027-02-11')]);
  expect(stored().map(e => [e.date, e.completed])).toEqual([
    ['2027-02-10', true],
    ['2027-02-11', false],
  ]);
});

test('a change that changes nothing writes nothing', async () => {
  await writeFastCleared('2027-02-10');
  expect(mockDisk.has(KEY)).toBe(false);
  const same = await changeFasts(cur => cur);
  expect(same).toEqual([]);
  expect(primePractice).not.toHaveBeenCalled();
});

test('the fasting key is written by this writer and the sync store only', () => {
  // The Fasting screen kept its own copy of the key and its own write
  // until Ramadan plan T7 made it a view.
  const SRC = path.join(__dirname, '..', 'src');
  const writers: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name) && /durableEncryptedSet\(\s*FASTING_KEY/.test(fs.readFileSync(p, 'utf8'))) {
        writers.push(path.relative(SRC, p));
      }
    }
  };
  walk(SRC);
  expect(writers.sort()).toEqual(
    ['fasting/fastWrites.ts', 'sync/snapshotStore.ts'].sort(),
  );
});

test('the fasting key is declared once', () => {
  const SRC = path.join(__dirname, '..', 'src');
  const declared: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name) && /const\s+\w+\s*=\s*['"]prayerapp\.fasting\.v1['"]/.test(fs.readFileSync(p, 'utf8'))) {
        declared.push(path.relative(SRC, p));
      }
    }
  };
  walk(SRC);
  expect(declared).toEqual(['practice/practiceStore.ts']);
});
