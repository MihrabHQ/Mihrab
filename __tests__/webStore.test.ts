/**
 * The browser's and the desktop's store (desktop/web/store.js): the move out
 * of localStorage cut off at every step, a damaged old copy, a full disk, two
 * tabs, and a page closed in the middle of a write.
 *
 * IndexedDB is stood in for by the smallest one with its rules: a transaction
 * lands whole or not at all, and answers come later, never at once.
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { transformSync } from '@babel/core';

const file = path.join(__dirname, '..', 'desktop/web/store.js');
const { code } = transformSync(fs.readFileSync(file, 'utf8'), { filename: file, presets: [['@babel/preset-env', { targets: { node: 'current' } }]], babelrc: false, configFile: false })!;
const module_ = { exports: {} as any };
vm.runInNewContext(code!, { module: module_, exports: module_.exports, setTimeout, CustomEvent: class {} });
const { createStore, JOURNAL } = module_.exports;

type Data = Map<string, string>;
/** `fail(n)`: whether the nth write transaction is refused. */
function fakeIdb(disk: Data, fail: (n: number) => boolean = () => false, held?: { on: boolean }) {
  let writes = 0;
  const later = (f: () => void) => setImmediate(f);
  const request = (value: () => unknown) => {
    const r: any = {};
    later(() => {
      r.result = value();
      r.onsuccess?.();
    });
    return r;
  };
  const db = {
    close: () => undefined,
    createObjectStore: () => undefined,
    transaction: (_t: string, mode: string) => {
      const changes: [string, string | null][] = [];
      const tx: any = {
        objectStore: () => ({
          getAllKeys: () => request(() => [...disk.keys()]),
          getAll: () => request(() => [...disk.values()]),
          put: (v: string, k: string) => void changes.push([k, v]),
          delete: (k: string) => void changes.push([k, null]),
        }),
      };
      if (mode === 'readwrite') {
        const n = writes++;
        const end = () => {
          if (held?.on) return void later(end);
          if (fail(n)) {
            tx.error = Object.assign(new Error('full'), { name: 'QuotaExceededError' });
            return tx.onabort?.();
          }
          for (const [k, v] of changes) v === null ? disk.delete(k) : disk.set(k, v);
          tx.oncomplete?.();
        };
        later(end);
      }
      return tx;
    },
  };
  return { open: () => request(() => db) };
}

function fakeOld(data: Record<string, string> = {}, max = Infinity) {
  const m = new Map(Object.entries(data));
  return {
    m,
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > max) throw new Error('QuotaExceededError');
      m.set(k, v);
    },
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
}

const wait = async () => undefined;
const YEAR = Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`journal.${i}`, JSON.stringify({ d: i, prayed: 'الظهر' })]));

describe('the move', () => {
  it('takes everything over, and leaves the old copy as it was', async () => {
    const old = fakeOld(YEAR);
    const disk: Data = new Map();
    const { face } = await createStore({ idb: fakeIdb(disk), old, wait });
    for (const [k, v] of Object.entries(YEAR)) expect(face.getItem(k)).toBe(v);
    expect(face.length).toBe(400);
    expect(Object.fromEntries(old.m)).toEqual(YEAR);
  });

  it('happens once: the old copy is not read again', async () => {
    const old = fakeOld({ a: 'then' });
    const disk: Data = new Map();
    const first = await createStore({ idb: fakeIdb(disk), old, wait });
    first.face.setItem('a', 'now');
    await first.settled();
    const second = await createStore({ idb: fakeIdb(disk), old, wait });
    expect(second.face.getItem('a')).toBe('now');
  });

  it('cut off, it has not happened: the app goes on with the old store, and the next start moves it all', async () => {
    const old = fakeOld(YEAR);
    const disk: Data = new Map();
    expect(await createStore({ idb: fakeIdb(disk, () => true), old, wait })).toBeNull();
    expect(disk.size).toBe(0);
    old.setItem('journal.new', 'written meanwhile');
    const { face } = await createStore({ idb: fakeIdb(disk), old, wait });
    expect(face.getItem('journal.new')).toBe('written meanwhile');
    expect(face.length).toBe(401);
  });

  it('is not believed when what comes back is not what went in', async () => {
    const disk: Data = new Map();
    const set = disk.set.bind(disk);
    disk.set = (k, v) => set(k, k === 'b' ? v.slice(1) : v);
    expect(await createStore({ idb: fakeIdb(disk), old: fakeOld({ a: '1', b: '22' }), wait })).toBeNull();
  });

  it('a browser with no database goes on as before', async () => {
    expect(await createStore({ idb: undefined, old: fakeOld({ a: '1' }), wait })).toBeNull();
  });
});

describe('the store', () => {
  const start = async (data: Record<string, string> = {}, disk: Data = new Map(), extra: object = {}) => {
    const old = fakeOld(data);
    const store = await createStore({ idb: fakeIdb(disk), old, wait, ...extra });
    return { ...store, disk, old };
  };

  it('answers as localStorage does', async () => {
    const { face } = await start({ one: '1' });
    face.setItem('two', 2);
    expect(face.getItem('two')).toBe('2');
    expect(face.getItem('none')).toBeNull();
    expect(Object.keys(face)).toEqual(['one', 'two']);
    expect([face.key(0), face.key(5), face.length]).toEqual(['one', null, 2]);
    face.removeItem('one');
    expect(Object.keys(face)).toEqual(['two']);
    face.clear();
    expect(face.length).toBe(0);
  });

  it('what is deleted is deleted from the old copy too', async () => {
    const { face, old, disk, settled } = await start({ secret: 'x', kept: 'y' });
    face.removeItem('secret');
    await settled();
    expect(old.getItem('secret')).toBeNull();
    expect(disk.has('secret')).toBe(false);
    expect(old.getItem('kept')).toBe('y');
  });

  it('the last value written is the one that lands', async () => {
    const { face, disk, settled } = await start();
    for (let i = 0; i < 50; i++) face.setItem('page', String(i));
    await settled();
    expect(disk.get('page')).toBe('49');
  });

  it('a write refused once is tried again; refused twice, the page is told, and it goes with the next', async () => {
    const disk: Data = new Map();
    const told: unknown[] = [];
    let refuse = 0;
    const store = await createStore({ idb: fakeIdb(disk, () => refuse-- > 0), old: fakeOld({}), wait, onFail: (e: unknown) => told.push(e) });
    refuse = 1;
    store.face.setItem('a', '1');
    await store.settled();
    expect([disk.get('a'), told.length]).toEqual(['1', 0]);
    refuse = 2;
    store.face.setItem('b', '2');
    await store.settled();
    expect([disk.has('b'), store.face.getItem('b'), told.length]).toEqual([false, '2', 1]);
    store.face.setItem('c', '3');
    await store.settled();
    expect([disk.get('b'), disk.get('c')]).toEqual(['2', '3']);
  });

  it('a page closed right after a log keeps the log', async () => {
    const disk: Data = new Map();
    const held = { on: false };
    const old = fakeOld({});
    const store = await createStore({ idb: fakeIdb(disk, () => false, held), old, wait });
    held.on = true;
    store.face.setItem('log', 'Fajr, on time');
    store.face.removeItem('draft');
    store.leave();
    // The page is gone: that write never lands. The next one takes it up.
    const next = await createStore({ idb: fakeIdb(new Map(disk)), old, wait });
    expect(next.face.getItem('log')).toBe('Fajr, on time');
    expect(old.getItem(JOURNAL)).toBeNull();
    held.on = false;
  });

  it('nothing is written down on leaving when everything has landed', async () => {
    const { face, old, leave, settled } = await start();
    face.setItem('a', '1');
    await settled();
    leave();
    expect(old.getItem(JOURNAL)).toBeNull();
  });

  it('two tabs hear of each other’s changes', async () => {
    const tabs: any[] = [];
    const channel = () => {
      const c: any = { postMessage: (d: unknown) => tabs.filter(t => t !== c).forEach(t => t.onmessage({ data: d })) };
      tabs.push(c);
      return c;
    };
    const disk: Data = new Map();
    const a = await start({}, disk, { channel: channel() });
    const b = await start({}, disk, { channel: channel() });
    a.face.setItem('theme', 'dark');
    expect(b.face.getItem('theme')).toBe('dark');
    b.face.setItem('theme', 'light');
    b.face.removeItem('gone');
    await Promise.all([a.settled(), b.settled()]);
    expect(a.face.getItem('theme')).toBe('light');
    expect(disk.get('theme')).toBe('light');
  });
});

it('is open before anything reads localStorage, in the browser and on the desktop', () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  for (const p of ['desktop/web/index.js', 'desktop/web/webapp/index.js']) {
    const src = read(p);
    expect(src).toMatch(/openStore\(\)\s*\.then/);
    // Nothing imported beside it that could read first.
    for (const m of src.matchAll(/^import .* from '([^']+)';$/gm)) expect(['./store', '../store', './lazyData', './lazyScreen', './plainFetch']).toContain(m[1]);
  }
});
