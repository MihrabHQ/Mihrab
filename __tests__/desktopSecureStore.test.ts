/**
 * The desktop's secure store and file guard (security review, Dec 2026).
 *
 * Two contracts the main process has to keep for the renderer's policy to
 * mean anything: a sensitive key is stored encrypted or not at all, and a
 * path is inside the data folder by where it IS, not by how it is spelt.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { SENSITIVE_KEYS } from '../src/storage/sensitiveKeys';

type Handler = (event: unknown, ...args: unknown[]) => unknown;
const mockHandlers = new Map<string, Handler>();
const mockSafe = { available: true, backend: 'gnome_libsecret' };
let mockUserData = '';

jest.mock(
  'electron',
  () => ({
    app: { getPath: () => mockUserData, isPackaged: false },
    dialog: {},
    powerSaveBlocker: {},
    ipcMain: { handle: (name: string, fn: Handler) => mockHandlers.set(name, fn), on: () => {} },
    safeStorage: {
      isEncryptionAvailable: () => mockSafe.available,
      getSelectedStorageBackend: () => mockSafe.backend,
      // Chromium's own prefixes: v11 from a keyring, v10 under the fixed password.
      encryptString: (s: string) => Buffer.from(`${mockSafe.backend === 'basic_text' ? 'v10' : 'v11'}${s}`, 'utf8'),
      decryptString: (b: Buffer) => b.toString('utf8').slice(3),
    },
  }),
  { virtual: true },
);

const SECRET = 'prayerapp.sync.secret.v1';
const ORDINARY = 'prayerapp.journal.v1';
const platform = process.platform;
const call = (name: string, ...args: unknown[]) => mockHandlers.get(name)!(null, ...args);
const onDisk = () => fs.readFileSync(path.join(mockUserData, 'secure-store.json'), 'utf8');

beforeEach(() => {
  mockUserData = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mihrab-desktop-')));
  mockSafe.available = true;
  mockSafe.backend = 'gnome_libsecret';
  Object.defineProperty(process, 'platform', { value: 'linux' });
  jest.resetModules();
  mockHandlers.clear();
  require('../desktop/electron/services').register(() => null);
});
afterEach(() => {
  Object.defineProperty(process, 'platform', { value: platform });
  fs.rmSync(mockUserData, { recursive: true, force: true });
});

describe('the secure store', () => {
  it('names the same sensitive keys as the app', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'desktop/electron/services.js'), 'utf8');
    const block = src.slice(src.indexOf('const SENSITIVE_KEYS = new Set(['), src.indexOf(']);', src.indexOf('const SENSITIVE_KEYS')));
    const listed = [...block.matchAll(/'([^']+)'/g)].map(m => m[1]).sort();
    expect(listed).toEqual([...SENSITIVE_KEYS].sort());
  });

  it('with a keyring: stores a secret encrypted and reads it back', () => {
    call('secure:set', SECRET, 'the-secret');
    expect(onDisk()).not.toContain('"p"');
    expect(call('secure:get', SECRET)).toBe('the-secret');
  });

  it.each([
    ['no encryption at all', () => { mockSafe.available = false; }],
    ['Chromium’s fixed-password backend', () => { mockSafe.backend = 'basic_text'; }],
  ])('with %s: refuses a secret, and nothing of it reaches the disk', (_name, degrade) => {
    degrade();
    expect(() => call('secure:set', SECRET, 'the-secret')).toThrow(/keyring/i);
    expect(fs.existsSync(path.join(mockUserData, 'secure-store.json')) ? onDisk() : '').not.toContain('the-secret');
    // An ordinary record keeps the documented fallback.
    call('secure:set', ORDINARY, 'journal');
    expect(call('secure:get', ORDINARY)).toBe('journal');
  });

  it('deletes a secret an older build left in plain text, and answers that there is none', () => {
    fs.writeFileSync(path.join(mockUserData, 'secure-store.json'), JSON.stringify({ [SECRET]: { p: 'leaked' }, [ORDINARY]: { p: 'journal' } }));
    expect(call('secure:get', SECRET)).toBeNull();
    expect(onDisk()).not.toContain('leaked');
    expect(call('secure:get', ORDINARY)).toBe('journal');
  });

  it('deletes a secret sealed under the fixed password, even once a keyring is there', () => {
    mockSafe.backend = 'basic_text';
    const weak = Buffer.from('v10leaked', 'utf8').toString('base64');
    fs.writeFileSync(path.join(mockUserData, 'secure-store.json'), JSON.stringify({ [SECRET]: { e: weak } }));
    mockSafe.backend = 'gnome_libsecret';
    expect(call('secure:get', SECRET)).toBeNull();
    expect(onDisk()).not.toContain(weak);
  });

  it('keeps a keyring-sealed secret while the keyring is away: the read fails, nothing is deleted', () => {
    call('secure:set', SECRET, 'the-secret');
    const before = onDisk();
    mockSafe.backend = 'basic_text';
    expect(() => call('secure:get', SECRET)).toThrow(/keyring/i);
    expect(onDisk()).toBe(before);
    mockSafe.backend = 'gnome_libsecret';
    expect(call('secure:get', SECRET)).toBe('the-secret');
  });
});

describe('the file guard', () => {
  const guard = () => require('../desktop/electron/paths') as { inside(p: string): string; readable(p: string): string; MAIN_ONLY: string[] };

  it('allows a file in the data folder, there or not yet', () => {
    const p = path.join(mockUserData, 'Documents', 'quran', 'new.json');
    expect(guard().inside(p)).toBe(p);
    expect(guard().readable(p)).toBe(p);
  });

  it('refuses a path that leaves by its spelling', () => {
    expect(() => guard().inside(path.join(mockUserData, '..', 'x'))).toThrow(/outside/);
  });

  it('refuses a path that leaves by a link, existing or about to be created under it', () => {
    const elsewhere = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mihrab-elsewhere-')));
    try {
      fs.writeFileSync(path.join(elsewhere, 'secret.txt'), 'x');
      fs.symlinkSync(elsewhere, path.join(mockUserData, 'link'));
      expect(() => guard().readable(path.join(mockUserData, 'link', 'secret.txt'))).toThrow(/outside/);
      expect(() => guard().inside(path.join(mockUserData, 'link', 'new', 'file.txt'))).toThrow(/outside/);
      fs.symlinkSync(path.join(elsewhere, 'secret.txt'), path.join(mockUserData, 'file-link'));
      expect(() => guard().readable(path.join(mockUserData, 'file-link'))).toThrow(/outside/);
    } finally {
      fs.rmSync(elsewhere, { recursive: true, force: true });
    }
  });

  it('keeps the main process’s own files to the main process', () => {
    for (const name of guard().MAIN_ONLY) {
      expect(() => guard().readable(path.join(mockUserData, name))).toThrow(/outside/);
      expect(() => guard().inside(path.join(mockUserData, name))).toThrow(/outside/);
      expect(() => guard().inside(path.join(mockUserData, `${name}.tmp`))).toThrow(/outside/);
    }
    expect(guard().MAIN_ONLY).toEqual(expect.arrayContaining(['secure-store.json', 'sync-folders.json']));
  });
});
