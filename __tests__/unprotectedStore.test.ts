/**
 * The plain copy of an ordinary record on iOS is out of the backup or it
 * is not kept (security review, Dec 2026).
 */
const mockFiles = new Map<string, string>();
const mockExclude = jest.fn(async (_path: string) => undefined);
let mockHasExclude = true;

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('react-native-blob-util', () => ({
  __esModule: true,
  default: {
    fs: {
      dirs: { LibraryDir: '/app/Library', DocumentDir: '/app/Documents' },
      exists: async (p: string) => mockFiles.has(p) || p === '/app/Library/unprotected',
      mkdir: async () => undefined,
      writeFile: async (p: string, v: string) => void mockFiles.set(p, v),
      readFile: async (p: string) => mockFiles.get(p),
      unlink: async (p: string) => void mockFiles.delete(p),
    },
    get ios() {
      return mockHasExclude ? { excludeFromBackupKey: mockExclude } : {};
    },
  },
}));

import { unprotectedGet, unprotectedSet } from '../src/storage/unprotectedStore';

beforeEach(() => {
  mockFiles.clear();
  mockExclude.mockReset();
  mockExclude.mockResolvedValue(undefined);
  mockHasExclude = true;
});

it('keeps the copy once it is marked as not for backup', async () => {
  await unprotectedSet('prayerapp.journal.v1', '[]');
  expect(await unprotectedGet('prayerapp.journal.v1')).toBe('[]');
  expect(mockExclude).toHaveBeenCalledWith('/app/Library/unprotected/prayerapp.journal.v1');
});

it('names the file on disk exactly, whatever is in its name', async () => {
  // The key is escaped once to make the file name; the library turns what
  // it is given into a URL, which un-escapes once.
  await unprotectedSet('a key: 100%', 'v');
  expect(mockExclude).toHaveBeenCalledWith('/app/Library/unprotected/a%2520key%253A%2520100%2525');
});

it('tries again, and when it cannot be marked the copy is removed and the write fails', async () => {
  mockExclude.mockRejectedValue(new Error('EUNSPECIFIED'));
  await expect(unprotectedSet('prayerapp.journal.v1', '[1]')).rejects.toThrow(/backup/);
  expect(mockExclude).toHaveBeenCalledTimes(2);
  expect(mockFiles.size).toBe(0);
  expect(await unprotectedGet('prayerapp.journal.v1')).toBeNull();
});

it('does not keep a copy where there is no way to mark it', async () => {
  mockHasExclude = false;
  await expect(unprotectedSet('prayerapp.journal.v1', '[1]')).rejects.toThrow(/backup/);
  expect(mockFiles.size).toBe(0);
});

it('succeeds on the second try', async () => {
  mockExclude.mockRejectedValueOnce(new Error('busy'));
  await unprotectedSet('prayerapp.journal.v1', '[2]');
  expect(await unprotectedGet('prayerapp.journal.v1')).toBe('[2]');
});
