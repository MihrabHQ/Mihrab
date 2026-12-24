/**
 * The desktop's file guard, as the renderer reaches it (security review,
 * Dec 2026).
 *
 * The main process keeps four files of its own in the data folder — the
 * secure store and the list of folders the user granted among them — and
 * the page may not touch them. The guard looked at one path at a time, and
 * a copy is recursive: a folder holding a `sync-folders.json`, copied onto
 * the data folder itself, replaced the list, and the sync calls then read
 * and wrote wherever the page said. And a download was fetched by the main
 * process from any address, `file:` included. Held here: no tree lands on
 * the data folder, the data folder is never a sync folder, and a download
 * is https.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

type Handler = (event: unknown, ...args: unknown[]) => unknown;
const mockHandlers = new Map<string, Handler>();
let mockUserData = '';
const mockFetch = jest.fn();

jest.mock(
  'electron',
  () => ({
    app: { getPath: () => mockUserData, isPackaged: false },
    dialog: {},
    powerSaveBlocker: {},
    net: { fetch: (...args: unknown[]) => mockFetch(...args) },
    ipcMain: { handle: (name: string, fn: Handler) => mockHandlers.set(name, fn), on: () => {} },
    safeStorage: { isEncryptionAvailable: () => false },
  }),
  { virtual: true },
);

const call = async (name: string, ...args: unknown[]) => mockHandlers.get(name)!({ sender: { isDestroyed: () => true } }, ...args);
let outside = '';
const GRANTS = '{"folders":[]}';
const STORE = '{"k":{"p":"kept from the page"}}';

beforeEach(() => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mihrab-fileguard-')));
  mockUserData = path.join(root, 'userData');
  outside = path.join(root, 'outside');
  fs.mkdirSync(path.join(mockUserData, 'Documents'), { recursive: true });
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(mockUserData, 'sync-folders.json'), GRANTS);
  fs.writeFileSync(path.join(mockUserData, 'secure-store.json'), STORE);
  fs.writeFileSync(path.join(outside, 'precious.txt'), 'untouched');
  jest.resetModules();
  mockHandlers.clear();
  mockFetch.mockReset();
  require('../desktop/electron/fsIpc').register();
  require('../desktop/electron/services').register(() => null);
});
afterEach(() => {
  fs.rmSync(path.dirname(mockUserData), { recursive: true, force: true });
});

const grants = () => fs.readFileSync(path.join(mockUserData, 'sync-folders.json'), 'utf8');

describe('a tree cannot land on the data folder', () => {
  const stage = () => path.join(mockUserData, 'Documents', 'x');
  beforeEach(async () => {
    await call('fs:writeFile', path.join(stage(), 'sync-folders.json'), JSON.stringify({ folders: [outside, mockUserData] }), 'utf8');
  });

  it('a copy onto it is refused, and the granted folders are as they were', async () => {
    await expect(call('fs:cp', stage(), mockUserData)).rejects.toThrow(/data folder itself/);
    await expect(call('fs:cp', stage(), path.join(mockUserData, 'Documents', '..'))).rejects.toThrow(/data folder itself/);
    expect(grants()).toBe(GRANTS);
    await expect(call('sync:read', outside, 'precious.txt')).rejects.toThrow(/no access/);
  });

  it('a move onto it is refused', async () => {
    await expect(call('fs:mv', stage(), mockUserData)).rejects.toThrow(/data folder itself/);
    expect(grants()).toBe(GRANTS);
  });

  it('removing it is refused: the main process\'s files would go with it', async () => {
    await expect(call('fs:unlink', mockUserData)).rejects.toThrow(/data folder itself/);
    expect(fs.existsSync(path.join(mockUserData, 'secure-store.json'))).toBe(true);
  });

  it('a copy below it still works', async () => {
    const to = path.join(mockUserData, 'Caches', 'y');
    await call('fs:cp', stage(), to);
    expect(fs.existsSync(path.join(to, 'sync-folders.json'))).toBe(true);
  });
});

describe('the main process\'s files, however the name is cased', () => {
  it.each(['Secure-Store.json', 'SYNC-FOLDERS.JSON', 'Sync-Folders.json.TMP'])('%s is refused', async name => {
    await expect(call('fs:writeFile', path.join(mockUserData, name), '{}', 'utf8')).rejects.toThrow(/outside the app/);
    await expect(call('fs:readFile', path.join(mockUserData, name), 'utf8')).rejects.toThrow(/outside the app/);
  });

  it('Chromium switches from the environment are for an app run from source only', () => {
    const main = fs.readFileSync(path.join(__dirname, '..', 'desktop/electron/main.js'), 'utf8');
    expect(main).toContain('if (!app.isPackaged && process.env.MIHRAB_USER_DATA && process.env.MIHRAB_CHROMIUM_ARGS) {');
  });
});

describe('the data folder is never a sync folder', () => {
  it('a list that names it gives no way to the secure store or the list', async () => {
    fs.writeFileSync(path.join(mockUserData, 'sync-folders.json'), JSON.stringify({ folders: [mockUserData, path.join(mockUserData, 'Documents')] }));
    await expect(call('sync:read', mockUserData, 'secure-store.json')).rejects.toThrow(/no access/);
    await expect(call('sync:write', mockUserData, 'sync-folders.json', '{}')).rejects.toThrow(/no access/);
    await expect(call('sync:list', path.join(mockUserData, 'Documents'))).rejects.toThrow(/no access/);
    expect(fs.readFileSync(path.join(mockUserData, 'secure-store.json'), 'utf8')).toBe(STORE);
  });
});

describe('a download is https', () => {
  const dest = () => path.join(mockUserData, 'Caches', 'got.bin');

  it.each([
    ['a file on the computer', () => `file://${path.join(outside, 'precious.txt')}`],
    ['plain http', () => 'http://192.168.1.1/admin'],
    ['the app\'s own scheme', () => 'mihrab://files/secure-store.json'],
    ['not an address', () => 'precious.txt'],
  ])('%s is refused before anything is fetched', async (_what, url) => {
    await expect(call('fs:download', 1, url(), dest(), {})).rejects.toThrow(/only https/);
    expect(mockFetch).not.toHaveBeenCalled();
    expect(fs.existsSync(dest())).toBe(false);
  });

  it('https is fetched', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 404, body: null, headers: new Map() });
    await expect(call('fs:download', 2, 'https://example.org/a.bin', dest(), {})).resolves.toMatchObject({ status: 404 });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
