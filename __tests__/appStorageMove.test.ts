/**
 * The plain storage's move from AsyncStorage to MMKV (src/storage/
 * appStorage.ts). Under Jest there is no MMKV and the app's storage is
 * AsyncStorage, as it always was — which is what every other suite runs
 * on. Here a stand-in MMKV is put in, and the move itself is held to its
 * promises: everything arrives, nothing half-moved is ever read, the
 * bulky datasets go to a store of their own as they are read, and
 * AsyncStorage is otherwise left as it was.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import appStorage, { MOVED_MARKER, _setAppStorageBackendForTests, isBulkKey } from '../src/storage/appStorage';

class FakeMMKV {
  data = new Map<string, string>();
  failAfter = Infinity;
  private sets = 0;
  getString(key: string) {
    return this.data.get(key);
  }
  set(key: string, value: string) {
    if (++this.sets > this.failAfter) throw new Error('disk full');
    this.data.set(key, value);
  }
  remove(key: string) {
    return this.data.delete(key);
  }
  contains(key: string) {
    return this.data.has(key);
  }
  getAllKeys() {
    return [...this.data.keys()];
  }
}

const seed = async (pairs: Record<string, string>) => {
  for (const [k, v] of Object.entries(pairs)) await AsyncStorage.setItem(k, v);
};

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.restoreAllMocks();
});
afterEach(() => _setAppStorageBackendForTests(undefined));

describe('without MMKV', () => {
  it('is AsyncStorage, call for call', async () => {
    _setAppStorageBackendForTests(null);
    await appStorage.setItem('a', '1');
    expect(await AsyncStorage.getItem('a')).toBe('1');
    await AsyncStorage.setItem('b', '2');
    expect(await appStorage.getItem('b')).toBe('2');
    expect((await appStorage.getAllKeys()).sort()).toEqual(['a', 'b']);
    await appStorage.multiRemove(['a', 'b']);
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  });
});

describe('the move', () => {
  it('brings every key over, marks it last, and leaves AsyncStorage as it was', async () => {
    const many: Record<string, string> = {};
    for (let i = 0; i < 95; i++) many[`k${i}`] = `v${i}`; // more than two chunks
    await seed({ ...many, 'mihrab.quran.v1': '{"marks":[1,2,3]}', 'prayerapp.settings.v1': '{"lang":"ar"}' });
    const fast = new FakeMMKV();
    _setAppStorageBackendForTests(fast);

    expect(await appStorage.getItem('mihrab.quran.v1')).toBe('{"marks":[1,2,3]}');
    expect(fast.data.get('prayerapp.settings.v1')).toBe('{"lang":"ar"}');
    for (let i = 0; i < 95; i++) expect(fast.data.get(`k${i}`)).toBe(`v${i}`);
    expect(fast.contains(MOVED_MARKER)).toBe(true);
    expect([...fast.data.keys()].pop()).toBe(MOVED_MARKER);
    // The old store is not emptied: a move gone wrong has lost nothing.
    expect(await AsyncStorage.getItem('mihrab.quran.v1')).toBe('{"marks":[1,2,3]}');
    expect((await AsyncStorage.getAllKeys()).length).toBe(97);
  });

  it('afterwards reads and writes MMKV, not AsyncStorage', async () => {
    await seed({ a: 'old' });
    const fast = new FakeMMKV();
    _setAppStorageBackendForTests(fast);
    await appStorage.setItem('a', 'new');
    await appStorage.setItem('b', 'made after');
    expect(await appStorage.getItem('a')).toBe('new');
    expect(await AsyncStorage.getItem('a')).toBe('old');
    expect(await AsyncStorage.getItem('b')).toBeNull();
    await appStorage.removeItem('a');
    expect(await appStorage.getItem('a')).toBeNull();
    expect(await appStorage.multiGet(['a', 'b'])).toEqual([['a', null], ['b', 'made after']]);
    await appStorage.multiSet([['c', '3'], ['d', '4']]);
    expect((await appStorage.getAllKeys()).sort()).toEqual(['b', 'c', 'd']);
  });

  it('is not done twice: a second launch does not ask AsyncStorage for anything', async () => {
    await seed({ a: '1' });
    const fast = new FakeMMKV();
    _setAppStorageBackendForTests(fast);
    await appStorage.getItem('a');
    await appStorage.setItem('a', '2');
    // The next launch: the same file, a fresh process.
    _setAppStorageBackendForTests(fast);
    const all = jest.spyOn(AsyncStorage, 'getAllKeys');
    all.mockClear();
    expect(await appStorage.getItem('a')).toBe('2');
    expect(all).not.toHaveBeenCalled();
  });

  it('cut short, is not believed: this run stays on AsyncStorage and the next copies again', async () => {
    await seed({ a: '1', b: '2', c: '3' });
    const fast = new FakeMMKV();
    fast.failAfter = 2; // two keys in, then the disk is full
    _setAppStorageBackendForTests(fast);
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    expect(await appStorage.getItem('c')).toBe('3');
    expect(fast.contains(MOVED_MARKER)).toBe(false);
    // The whole run is AsyncStorage's, including what it writes.
    await appStorage.setItem('a', 'changed while on the old store');
    expect(await AsyncStorage.getItem('a')).toBe('changed while on the old store');

    // The next launch, with room again: the stale half-copy is written over.
    fast.failAfter = Infinity;
    _setAppStorageBackendForTests(fast);
    expect(await appStorage.getItem('a')).toBe('changed while on the old store');
    expect(await appStorage.getItem('b')).toBe('2');
    expect(fast.contains(MOVED_MARKER)).toBe(true);
  });

  it('a failing AsyncStorage at the move loses nothing either', async () => {
    await seed({ a: '1' });
    const fast = new FakeMMKV();
    _setAppStorageBackendForTests(fast);
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(AsyncStorage, 'multiGet').mockRejectedValueOnce(new Error('database is locked'));
    expect(await appStorage.getItem('a')).toBe('1');
    expect(fast.contains(MOVED_MARKER)).toBe(false);
  });

  it('answers callers that arrive during it only once it is whole', async () => {
    await seed({ a: '1', b: '2' });
    const fast = new FakeMMKV();
    _setAppStorageBackendForTests(fast);
    const [a, b, keys] = await Promise.all([appStorage.getItem('a'), appStorage.getItem('b'), appStorage.getAllKeys()]);
    expect([a, b]).toEqual(['1', '2']);
    expect(keys.sort()).toEqual(['a', 'b']);
  });
});

describe('the bulky prayer-time data', () => {
  const bulk = ['namazvakti.tile.v1.10_20', 'namazvakti.city.v1.9541', 'muis.dataset.v1.city.SG', 'jakim.live.v1.WLY01'];

  it('is recognised by its keys', () => {
    for (const k of bulk) expect([k, isBulkKey(k)]).toEqual([k, true]);
    for (const k of ['mihrab.quran.v1', 'prayerapp.settings.v1', 'prayer_times_cache.v2', 'methods.certification.v1']) {
      expect([k, isBulkKey(k)]).toEqual([k, false]);
    }
  });

  it('has its own store: what AsyncStorage held is brought over as it is read, and leaves it', async () => {
    await seed({ [bulk[0]]: 'tile', [bulk[2]]: 'table', small: 's' });
    const fast = new FakeMMKV();
    const tables = new FakeMMKV();
    _setAppStorageBackendForTests(fast, tables);
    expect(await appStorage.getItem(bulk[0])).toBe('tile');
    expect(tables.getString(bulk[0])).toBe('tile');
    expect(await AsyncStorage.getItem(bulk[0])).toBeNull();
    expect(await appStorage.getItem(bulk[0])).toBe('tile');
    expect(await AsyncStorage.getItem(bulk[2])).toBe('table');
    await appStorage.setItem(bulk[1], 'city');
    expect(tables.getString(bulk[1])).toBe('city');
    expect(await AsyncStorage.getItem(bulk[1])).toBeNull();
    for (const k of bulk) expect(fast.contains(k)).toBe(false);
    expect((await appStorage.getAllKeys()).sort()).toEqual([bulk[2], bulk[1], bulk[0], 'small'].sort());
    await appStorage.multiRemove([bulk[0], bulk[2], 'small']);
    for (const k of [bulk[0], bulk[2], 'small']) expect(await appStorage.getItem(k)).toBeNull();
  });

  it('a table fetched while the old one was being read is not put back by it', async () => {
    await seed({ [bulk[1]]: 'last year' });
    _setAppStorageBackendForTests(new FakeMMKV(), new FakeMMKV());
    const [read] = await Promise.all([appStorage.getItem(bulk[1]), appStorage.setItem(bulk[1], 'this year')]);
    expect(read).toBe('this year');
    expect(await appStorage.getItem(bulk[1])).toBe('this year');
  });

  it('with no room for it, stays where it was', async () => {
    await seed({ [bulk[0]]: 'tile' });
    const full = new FakeMMKV();
    full.failAfter = 0;
    _setAppStorageBackendForTests(new FakeMMKV(), full);
    for (let i = 0; i < 2; i++) expect(await appStorage.getItem(bulk[0])).toBe('tile');
    expect(await AsyncStorage.getItem(bulk[0])).toBe('tile');
  });
});

describe('who uses it', () => {
  it('everything in src/ but the file itself, which reads what an older version left', () => {
    const { execSync } = require('child_process');
    const out = execSync("grep -rl \"from '@react-native-async-storage/async-storage'\" src", {
      cwd: require('path').join(__dirname, '..'),
      encoding: 'utf-8',
    })
      .trim()
      .split('\n')
      .sort();
    expect(out).toEqual(['src/storage/appStorage.ts']);
  });
});

/** From 2.44 to 2.47 a new phone was restored without it: the settings and the Quran's marks of the day of the move, or none. */
it('Android’s backups carry the store the app writes, and not the tables', () => {
  const read = (f: string) => require('fs').readFileSync(require('path').join(__dirname, '..', f), 'utf-8') as string;
  const [, id] = /const STORE_ID = '([^']+)'/.exec(read('src/storage/appStorage.ts'))!;
  const [, bulk] = /const TABLES_ID = '([^']+)'/.exec(read('src/storage/appStorage.ts'))!;
  const rules = [read('android/app/src/main/res/xml/backup_rules.xml'), ...read('android/app/src/main/res/xml/data_extraction_rules.xml').split('</cloud-backup>')];
  expect(rules).toHaveLength(3);
  for (const rule of rules) {
    for (const file of [id, `${id}.crc`]) expect(rule).toContain(`<include domain="file" path="mmkv/${file}" />`);
    expect(rule).not.toContain(`path="mmkv/${bulk}`);
  }
});
