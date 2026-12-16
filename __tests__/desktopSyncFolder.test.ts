/**
 * The desktop's sync folder, as the renderer reaches it (security review
 * follow-up, Dec 2026, MHR-06).
 *
 * The folder is shared with other devices through whatever the user syncs
 * it with, so anything in it may have been put there by someone else. A
 * name checked only for separators let a link in the folder carry a read,
 * a write or a removal outside it, and a fixed `<name>.tmp` could be
 * planted as a link beforehand. Held here: every operation stays inside
 * the folder by where links lead, and no write goes through a link.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

type Handler = (event: unknown, ...args: unknown[]) => unknown;
const mockHandlers = new Map<string, Handler>();
let mockUserData = '';
let mockPicked: string[] = [];

jest.mock(
  'electron',
  () => ({
    app: { getPath: () => mockUserData, isPackaged: false },
    dialog: { showOpenDialog: async () => ({ canceled: mockPicked.length === 0, filePaths: mockPicked }) },
    powerSaveBlocker: {},
    ipcMain: { handle: (name: string, fn: Handler) => mockHandlers.set(name, fn), on: () => {} },
    safeStorage: {
      isEncryptionAvailable: () => true,
      getSelectedStorageBackend: () => 'gnome_libsecret',
      encryptString: (s: string) => Buffer.from(`v11${s}`, 'utf8'),
      decryptString: (b: Buffer) => b.toString('utf8').slice(3),
    },
  }),
  { virtual: true },
);

const call = async (name: string, ...args: unknown[]) => mockHandlers.get(name)!(null, ...args);
let shared = '';
let outside = '';
const NAME = 'mihrab-ABCDEFGHJKMN.sync.json';

beforeEach(() => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mihrab-syncfolder-')));
  mockUserData = path.join(root, 'userData');
  shared = path.join(root, 'Shared');
  outside = path.join(root, 'outside');
  for (const d of [mockUserData, shared, outside]) fs.mkdirSync(d);
  // The user granted this folder (what `sync:pick` writes).
  fs.writeFileSync(path.join(mockUserData, 'sync-folders.json'), JSON.stringify({ folders: [shared] }));
  fs.writeFileSync(path.join(outside, 'precious.txt'), 'untouched');
  jest.resetModules();
  mockHandlers.clear();
  require('../desktop/electron/services').register(() => null);
});
afterEach(() => {
  fs.rmSync(path.dirname(mockUserData), { recursive: true, force: true });
});

const precious = () => fs.readFileSync(path.join(outside, 'precious.txt'), 'utf8');
const leftovers = () => fs.readdirSync(shared).filter(n => n.endsWith('.tmp'));

describe('the sync folder', () => {
  it('reads, writes, lists and removes its own files, and leaves no temporary file behind', async () => {
    await call('sync:write', shared, NAME, '{"a":1}');
    expect(await call('sync:read', shared, NAME)).toBe('{"a":1}');
    await call('sync:write', shared, NAME, '{"a":2}');
    expect(await call('sync:read', shared, NAME)).toBe('{"a":2}');
    expect(await call('sync:list', shared)).toEqual([NAME]);
    expect(leftovers()).toEqual([]);
    await call('sync:remove', shared, NAME);
    expect(await call('sync:list', shared)).toEqual([]);
  });

  it('refuses a file past the envelope limit by its size, and goes on reading the others (security review, Dec 2026)', async () => {
    const { MAX_ENVELOPE_BYTES } = require('../src/sync/envelope');
    const huge = 'mihrab-0000HUGE0000.sync.json';
    // Sparse: the size is what is refused, and nothing of it is written or read.
    const fd = fs.openSync(path.join(shared, huge), 'w');
    fs.ftruncateSync(fd, MAX_ENVELOPE_BYTES + 1);
    fs.closeSync(fd);
    await call('sync:write', shared, NAME, '{"a":1}');
    const before = process.memoryUsage().arrayBuffers;
    await expect(call('sync:read', shared, huge)).rejects.toThrow(/too large/);
    expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(MAX_ENVELOPE_BYTES / 2);
    expect(await call('sync:read', shared, NAME)).toBe('{"a":1}');
    // At the limit exactly, it is read: the limit is a ceiling, not a guess at what is ours.
    const edge = 'mihrab-0000EDGE0000.sync.json';
    fs.writeFileSync(path.join(shared, edge), Buffer.alloc(MAX_ENVELOPE_BYTES, 0x20));
    expect(((await call('sync:read', shared, edge)) as string).length).toBe(MAX_ENVELOPE_BYTES);
  });

  it('reads text whole across its chunks, multi-byte characters and all', async () => {
    const text = JSON.stringify({ note: 'بسم الله '.repeat(20_000) });
    await call('sync:write', shared, NAME, text);
    expect(await call('sync:read', shared, NAME)).toBe(text);
  });

  it('will not read, write or remove through a link that leads out of the folder', async () => {
    fs.symlinkSync(path.join(outside, 'precious.txt'), path.join(shared, NAME));
    await expect(call('sync:read', shared, NAME)).rejects.toThrow();
    await expect(call('sync:write', shared, NAME, 'overwritten')).rejects.toThrow(/outside the sync folder/);
    await expect(call('sync:remove', shared, NAME)).rejects.toThrow(/outside the sync folder/);
    expect(precious()).toBe('untouched');
    expect(leftovers()).toEqual([]);
  });

  it('does not list a link, so it is never asked for', async () => {
    fs.symlinkSync(path.join(outside, 'precious.txt'), path.join(shared, NAME));
    expect(await call('sync:list', shared)).toEqual([]);
  });

  it('does not write through a temporary name planted beforehand', async () => {
    // What the old write used: `<name>.tmp`, followed if it was a link.
    fs.symlinkSync(path.join(outside, 'precious.txt'), path.join(shared, `${NAME}.tmp`));
    await call('sync:write', shared, NAME, '{"a":1}');
    expect(precious()).toBe('untouched');
    expect(await call('sync:read', shared, NAME)).toBe('{"a":1}');
  });

  it('replaces a dangling link at the name rather than writing where it points', async () => {
    const target = path.join(outside, 'not-yet.txt');
    fs.symlinkSync(target, path.join(shared, NAME));
    await call('sync:write', shared, NAME, '{"a":1}');
    expect(fs.existsSync(target)).toBe(false);
    expect(fs.lstatSync(path.join(shared, NAME)).isSymbolicLink()).toBe(false);
    expect(await call('sync:read', shared, NAME)).toBe('{"a":1}');
  });

  it.each(['', '.', '..', 'a/b', 'a\\b', 'a\0b', `../outside/precious.txt`])('refuses the name %j', async bad => {
    await expect(call('sync:read', shared, bad)).rejects.toThrow(/bad file name/);
    await expect(call('sync:write', shared, bad, 'x')).rejects.toThrow(/bad file name/);
    await expect(call('sync:remove', shared, bad)).rejects.toThrow(/bad file name/);
    expect(precious()).toBe('untouched');
  });

  it('refuses a folder the user did not grant', async () => {
    await expect(call('sync:read', outside, 'precious.txt')).rejects.toThrow(/no access/);
    await expect(call('sync:write', outside, 'precious.txt', 'x')).rejects.toThrow(/no access/);
    await expect(call('sync:list', outside)).rejects.toThrow(/no access/);
    expect(precious()).toBe('untouched');
  });

  it('works in a granted folder that is itself reached through a link', async () => {
    const via = path.join(path.dirname(shared), 'ViaLink');
    fs.symlinkSync(shared, via);
    fs.writeFileSync(path.join(mockUserData, 'sync-folders.json'), JSON.stringify({ folders: [via] }));
    await call('sync:write', via, NAME, '{"a":1}');
    expect(fs.readFileSync(path.join(shared, NAME), 'utf8')).toBe('{"a":1}');
    expect(await call('sync:read', via, NAME)).toBe('{"a":1}');
  });
});

describe('a file chosen by hand', () => {
  it('is refused past the limit without being read, and says so in a form that crosses IPC', async () => {
    const film = path.join(outside, 'film.mp4');
    // Sparse: the size without the bytes, so the test costs no disk.
    fs.closeSync(fs.openSync(film, 'w'));
    fs.truncateSync(film, 33 * 1024 * 1024);
    mockPicked = [film];
    const readFile = jest.spyOn(fs.promises, 'readFile');
    try {
      expect(await call('sync:pickFile')).toEqual({ tooLarge: true, size: 33 * 1024 * 1024 });
      expect(readFile).not.toHaveBeenCalled();
    } finally {
      readFile.mockRestore();
      mockPicked = [];
    }
  });

  it('is read when it fits', async () => {
    const backup = path.join(outside, 'backup.json');
    fs.writeFileSync(backup, '{"ok":true}');
    mockPicked = [backup];
    try {
      expect(await call('sync:pickFile')).toEqual({ name: 'backup.json', base64: Buffer.from('{"ok":true}').toString('base64') });
    } finally {
      mockPicked = [];
    }
  });
});


describe('the app side of the desktop picker', () => {
  it('turns the main process\'s "too large" into the phones\' too_large rejection', async () => {
    jest.resetModules();
    jest.doMock('../desktop/web/shims/desktop', () => ({
      desktop: () => ({ syncFolder: { pickFile: async () => ({ tooLarge: true, size: 34_000_000 }) } }),
    }));
    const { SyncFolder } = require('../desktop/web/native/syncFolder');
    await expect(SyncFolder.pickFile()).rejects.toMatchObject({ code: 'too_large' });
  });

  it('passes a file that fits straight through', async () => {
    jest.resetModules();
    jest.doMock('../desktop/web/shims/desktop', () => ({
      desktop: () => ({ syncFolder: { pickFile: async () => ({ name: 'a.json', base64: 'e30=' }) } }),
    }));
    const { SyncFolder } = require('../desktop/web/native/syncFolder');
    expect(await SyncFolder.pickFile()).toEqual({ name: 'a.json', base64: 'e30=' });
  });
});
