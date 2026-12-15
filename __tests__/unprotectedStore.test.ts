/**
 * The plain copy of an ordinary record on iOS is out of the backup or it
 * is not kept (security review, Dec 2026) — and "out of the backup" is
 * what the FILE says after the mark is set, not what the call that set it
 * returned (security review follow-up, Dec 2026, MHR-08).
 */
const mockFiles = new Map<string, string>();
/** The native check: resolves what the file says after the mark is set. */
const mockExclude = jest.fn(async (_path: string): Promise<boolean> => true);
let mockHasExclude = true;

// What `nativeModule()` reaches under Jest, where every spec is null
// (jest/nativeSpecStandIn.js): the old door, `NativeModules.SyncFolder`.
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  NativeModules: {
    get SyncFolder() {
      return mockHasExclude ? { excludeFromBackup: mockExclude } : undefined;
    },
  },
}));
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
  },
}));

import { unprotectedGet, unprotectedSet } from '../src/storage/unprotectedStore';

beforeEach(() => {
  mockFiles.clear();
  mockExclude.mockReset();
  mockExclude.mockResolvedValue(true);
  mockHasExclude = true;
});

it('keeps the copy once the file says it is not for backup', async () => {
  await unprotectedSet('prayerapp.journal.v1', '[]');
  expect(await unprotectedGet('prayerapp.journal.v1')).toBe('[]');
  expect(mockExclude).toHaveBeenCalledWith('/app/Library/unprotected/prayerapp.journal.v1');
});

it('names the file on disk exactly, whatever is in its name', async () => {
  // The key is escaped once to make the file name, and that name is the
  // path the native side is given: a plain path, not a URL to decode.
  await unprotectedSet('a key: 100%', 'v');
  expect(mockExclude).toHaveBeenCalledWith('/app/Library/unprotected/a%20key%3A%20100%25');
});

it('does not keep a copy whose file does not say it is excluded, though the call succeeded', async () => {
  mockExclude.mockResolvedValue(false);
  await expect(unprotectedSet('prayerapp.journal.v1', '[1]')).rejects.toThrow(/backup/);
  expect(mockExclude).toHaveBeenCalledTimes(2);
  expect(mockFiles.size).toBe(0);
  expect(await unprotectedGet('prayerapp.journal.v1')).toBeNull();
});

it('tries again, and when the check fails the copy is removed and the write fails', async () => {
  mockExclude.mockRejectedValue(new Error('EUNSPECIFIED'));
  await expect(unprotectedSet('prayerapp.journal.v1', '[1]')).rejects.toThrow(/backup/);
  expect(mockExclude).toHaveBeenCalledTimes(2);
  expect(mockFiles.size).toBe(0);
});

it('does not keep a copy where nothing can check the mark', async () => {
  mockHasExclude = false;
  await expect(unprotectedSet('prayerapp.journal.v1', '[1]')).rejects.toThrow(/backup/);
  expect(mockFiles.size).toBe(0);
});

it('succeeds on the second try', async () => {
  mockExclude.mockResolvedValueOnce(false);
  await unprotectedSet('prayerapp.journal.v1', '[2]');
  expect(await unprotectedGet('prayerapp.journal.v1')).toBe('[2]');
});
