/**
 * A newer revision of a method reaching an installed app, end to end
 * (`methodPackUse.ts`), on the case the feature was built for: in December
 * 2026 Tatarstan's timetable for 2027 showed the method (revision 1) an
 * hour late on one evening at Bugulma. Revision 2 mends it. The build here
 * is Mihrab 2.46.0 as it shipped, on revision 1: its Tatarstan copy, list
 * and record are kept under `fixtures/methodPacks/` and stand in for this
 * tree's (which has since taken revision 2 itself). The pack and the list
 * are mihrab-methods' own revision 2, as built.
 */
import { createHash, generateKeyPairSync, sign, type KeyObject } from 'crypto';
import fs from 'fs';
import path from 'path';

const mine = generateKeyPairSync('ed25519');
const rawKey = (key: KeyObject) => (key.export({ format: 'der', type: 'spki' }) as Buffer).subarray(-32).toString('base64');
const idOf = (b64: string) => createHash('sha256').update(Buffer.from(b64, 'base64')).digest('hex').slice(0, 16);
(globalThis as Record<string, unknown>).__testPackKeys = { [idOf(rawKey(mine.publicKey))]: rawKey(mine.publicKey) };
(globalThis as Record<string, unknown>).__testDistribution = 'play';

const mockFetch = jest.fn();
jest.mock('../src/utils/fetchWithRetry', () => ({ fetchWithRetry: (...a: unknown[]) => mockFetch(...a) }));
jest.mock('../src/providers/methodPackKeys', () => {
  const actual = jest.requireActual('../src/providers/methodPackKeys');
  return {
    ...actual,
    methodPackIndexSigned: (text: string, sig: unknown) =>
      actual.methodPackIndexSigned(text, sig, (globalThis as Record<string, unknown>).__testPackKeys),
  };
});
// The build as 2.46.0 shipped it: Tatarstan on revision 1.
jest.mock('../src/providers/tatarstanMethod', () => jest.requireActual('./fixtures/methodPacks/tatarstanMethod-r1'));
jest.mock('../src/providers/data/tatarstanCorrections.json', () => jest.requireActual('./fixtures/methodPacks/tatarstan-r1.corrections.json'));
jest.mock('../src/providers/methodRevisions', () => {
  const actual = jest.requireActual('../src/providers/methodRevisions');
  return { ...actual, METHOD_REVISION: { ...actual.METHOD_REVISION, tatarstan: 1 } };
});
jest.mock('../src/providers/data/correctionsSummaries.json', () => ({
  ...jest.requireActual('../src/providers/data/correctionsSummaries.json'),
  tatarstan: { from: '2026-01-01', to: '2026-12-31', entries: 1858 },
}));
jest.mock('../src/distribution', () => ({
  getAndroidDistribution: () => (globalThis as Record<string, unknown>).__testDistribution ?? 'play',
  // null: the build cannot say which channel it is
  readAndroidDistribution: () => (globalThis as Record<string, unknown>).__testDistribution ?? null,
}));

import { Platform } from 'react-native';
import AsyncStorage from '../src/storage/appStorage';
import { computeLocalAdhanInstants } from '../src/providers/localAdhan';
import { watchComputedBy } from '../src/prayer/computedByWatch';
import { getOrFetchPrayerDay, computedByKey } from '../src/prayer/prayerStorage';
import { refreshStoredPrayerData } from '../src/prayer/refreshStoredData';
import { METHODS_CERTIFICATION_URL, METHODS_CORRECTIONS_BASE_URL, METHODS_PACKS_BASE_URL } from '../src/config/datasets';
import { fetchPrayerTimesUnified } from '../src/providers/fetchPrayerTimes';
import { _resetMethodCurrencyForTests, loadCachedMethodCurrency, methodCurrency, refreshMethodCurrency } from '../src/providers/methodCurrency';
import { _resetMethodPacksForTests, evaluatePack, methodPacksSettled, packFor, packHeld } from '../src/providers/methodPacks';
import {
  PACK_ASR,
  _resetMethodPackUseForTests,
  _usePackForTests,
  hydrateMethodPackUse,
  methodPacksAllowed,
  packInstants,
  packRevisionInUse,
  packUseKey,
  setMethodPacksAllowed,
} from '../src/providers/methodPackUse';
import { METHOD_REVISION } from '../src/providers/methodRevisions';
import { CORRECTION_AUTHORITIES, _resetCorrectionsForTests, correctionsInForce, type Corrections } from '../src/providers/swedenCorrections';
import { _cacheKeyForTests } from '../src/prayer/prayerStorage';

const fixture = (f: string) => fs.readFileSync(path.join(__dirname, 'fixtures/methodPacks', f), 'utf8');
const PACK = fixture('tatarstan-r2.js');
const VECTORS = fixture('tatarstan-r2.vectors.json');
const LIST_TEXT = fixture('tatarstan-r2.corrections.json');
const LIST = JSON.parse(LIST_TEXT) as Corrections;
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const entries = (l: Corrections) => Object.values(l.points).reduce((n, e) => n + e.length, 0);
const SUMMARY = { from: LIST.from, to: LIST.to, entries: entries(LIST) };

function indexText(over: Record<string, unknown> = {}): string {
  return (
    JSON.stringify(
      {
        v: 1,
        serial: 3,
        global: '__mihrabPack',
        packs: {
          tatarstan: { revision: 2, pack: 'tatarstan/r2.js', sha256: sha(PACK), bytes: Buffer.byteLength(PACK), vectors: 'tatarstan/r2.vectors.json', vectorsSha256: sha(VECTORS), cases: JSON.parse(VECTORS).cases.length },
        },
        revoked: [],
        ...over,
      },
      null,
      1,
    ) + '\n'
  );
}
function signed(text: string): string {
  const bytes = Buffer.from(text, 'utf8');
  return JSON.stringify({ v: 1, alg: 'ed25519', keyId: idOf(rawKey(mine.publicKey)), serial: JSON.parse(text).serial, sha256: createHash('sha256').update(bytes).digest('hex'), signature: sign(null, bytes, mine.privateKey).toString('base64') });
}

/** The feed, as the phone sees it. What is `null` cannot be had. */
type Feed = { certification: unknown; list: unknown; index: string | null; pack: string | null; files?: Record<string, string | null>; hold?: Promise<void>; extra?: unknown };
let feed: Feed;
let asked: string[];
const published = (): Feed => ({
  certification: { tatarstan: { certified: true, revision: 2, corrections: SUMMARY } },
  list: LIST,
  index: indexText(),
  pack: PACK,
});
const res = (body: unknown) => ({ ok: body !== null, status: body === null ? 404 : 200, headers: { get: () => null }, json: async () => body, text: async () => String(body) });

function serve(): void {
  mockFetch.mockImplementation(async (url: string) => {
    asked.push(url);
    if (url === METHODS_CERTIFICATION_URL) return res(feed.certification);
    if (url === `${METHODS_CORRECTIONS_BASE_URL}/tatarstan.json`) return res(feed.list);
    if (url === `${METHODS_CORRECTIONS_BASE_URL}/tatarstan.extra.json`) return res(feed.extra ?? null);
    return res(null);
  });
  (globalThis as { fetch: unknown }).fetch = jest.fn(async (url: string) => {
    asked.push(url);
    const p = url.slice(METHODS_PACKS_BASE_URL.length + 1);
    if (p.endsWith('.js') && feed.hold) await feed.hold;
    const text =
      feed.files && p in feed.files
        ? feed.files[p]
        : p === 'index.json'
          ? feed.index
          : p === 'index.sig.json'
            ? feed.index && signed(feed.index)
            : p === 'tatarstan/r2.js'
              ? feed.pack
              : p === 'tatarstan/r2.vectors.json'
                ? VECTORS
                : null;
    return res(text);
  });
}

// Bugulma, as the Administration's timetable lists it.
const BUGULMA = { latitude: 54.5333, longitude: 52.8 };
const ishaAt = async (at: { latitude: number; longitude: number }, date = new Date(2027, 4, 9, 12)) =>
  (await fetchPrayerTimesUnified({ provider: 'dumrt', ...at, date, calculationMethod: 'auto', school: 0, offline: true })).timings.Isha;
const key = () => _cacheKeyForTests({ provider: 'dumrt', ...BUGULMA, calculationMethod: 'auto', school: 0 });

function restart(): void {
  _resetMethodCurrencyForTests();
  _resetMethodPackUseForTests();
  _resetMethodPacksForTests();
  _resetCorrectionsForTests();
}

// A revision 3 to stand for "the next one": revision 2's method under the next number.
const PACK3 = PACK.replace('METHOD_REVISION = { "tatarstan": 2 }', 'METHOD_REVISION = { "tatarstan": 3 }');
const VECTORS3 = VECTORS.replace('"revision":2', '"revision":3');
const index3 = (pack = PACK3, vectors = VECTORS3) =>
  indexText({
    serial: 5,
    packs: { tatarstan: { revision: 3, pack: 'tatarstan/r3.js', sha256: sha(pack), bytes: Buffer.byteLength(pack), vectors: 'tatarstan/r3.vectors.json', vectorsSha256: sha(vectors), cases: JSON.parse(vectors).cases.length } },
  });
const published3 = (): Feed => ({
  certification: { tatarstan: { certified: true, revision: 3, corrections: SUMMARY } },
  list: LIST,
  index: index3(),
  pack: null,
  files: { 'tatarstan/r3.js': PACK3, 'tatarstan/r3.vectors.json': VECTORS3 },
});
const os = Object.getOwnPropertyDescriptor(Platform, 'OS');
const onAndroid = () => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
afterEach(() => {
  if (os) Object.defineProperty(Platform, 'OS', os);
});

beforeEach(async () => {
  await AsyncStorage.multiRemove(await AsyncStorage.getAllKeys());
  (globalThis as Record<string, unknown>).__testDistribution = 'play';
  restart();
  mockFetch.mockReset();
  asked = [];
  feed = published();
  serve();
});

describe('a new revision of a method, without a new version of the app', () => {
  it('this build is on revision 1, and revision 1 is an hour late that evening at Bugulma', async () => {
    expect(METHOD_REVISION.tatarstan).toBe(1);
    expect(await ishaAt(BUGULMA)).toBe('21:47');
    // the evening before, the last on which the sky still reaches 18° there: right in both revisions
    expect(await ishaAt(BUGULMA, new Date(2027, 4, 8, 12))).toBe('21:43');
  });

  it('one round with the feed: the pack and its list are taken, and the evening is the timetable’s', async () => {
    await loadCachedMethodCurrency();
    const before = key();
    expect(await refreshMethodCurrency(true)).toBe(true);
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
    // the evening before is as it was
    expect(await ishaAt(BUGULMA, new Date(2027, 4, 8, 12))).toBe('21:43');
    // said as current, by the pack's own list — not "update the app"
    expect(methodCurrency('tatarstan', new Date(2027, 4, 9))).toEqual({ state: 'current' });
    expect(methodCurrency('tatarstan', new Date(2028, 0, 1))).toEqual({ state: 'beyond', to: '2027-12-31' });
    // times stored under the build's method are not read as the pack's
    expect(key()).not.toBe(before);
    expect(key()).toContain(`pk=r2:2027-12-31#${SUMMARY.entries}`);
    // the build's own list is still the build's
    expect(correctionsInForce('tatarstan').to).not.toBe(undefined);
  });

  it('is there again at the next start, with nothing asked of the network', async () => {
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    restart();
    asked = [];
    feed = { certification: null, list: null, index: null, pack: null };
    await loadCachedMethodCurrency();
    expect(asked).toEqual([]);
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
    expect(methodCurrency('tatarstan', new Date(2027, 4, 9))).toEqual({ state: 'current' });
  });

  it('a reader’s own spot between the listed places is the build’s method, as before', async () => {
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    expect(packInstants('tatarstan', 54.6, 52.9, 2027, 4, 9, 0)).toBeNull();
    expect(packInstants('tatarstan', BUGULMA.latitude, BUGULMA.longitude, 2027, 4, 9, 0)).not.toBeNull();
  });
});

describe('until everything is here, the build’s own method computes', () => {
  const unchanged = async () => {
    expect(packRevisionInUse('tatarstan')).toBeNull();
    expect(packUseKey('tatarstan')).toBe('');
    expect(await ishaAt(BUGULMA)).toBe('21:47');
    expect(methodCurrency('tatarstan', new Date(2027, 4, 9))).toEqual({ state: 'coming' });
  };

  it('the revision is published but its pack is not signed yet', async () => {
    feed.index = null;
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    await unchanged();
  });

  it('the pack is signed but the list of its revision cannot be had: the pack is not even fetched', async () => {
    feed.list = null;
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    expect(asked.some(u => u.endsWith('tatarstan/r2.js'))).toBe(false);
    expect(packFor('tatarstan')).toBeNull();
    await unchanged();
    // …and the next round, with the list published, completes it
    feed.list = LIST;
    expect(await refreshMethodCurrency(true)).toBe(true);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
  });

  it('the list on the feed is not the one the certification names, or is for another revision', async () => {
    feed.list = { ...LIST, to: '2027-06-30' };
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    await unchanged();
    feed = published();
    feed.certification = { tatarstan: { certified: true, revision: 3, corrections: SUMMARY } };
    await refreshMethodCurrency(true);
    await unchanged();
  });

  it('the pack is not the file the signed index names', async () => {
    feed.pack = PACK.replace('0.833', '0.834');
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    expect(packFor('tatarstan')).toBeNull();
    await unchanged();
  });

  it('the pack is withdrawn after it was taken', async () => {
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
    feed.index = indexText({ serial: 4, revoked: [{ authority: 'tatarstan', revision: 2 }] });
    expect(await refreshMethodCurrency(true)).toBe(true);
    await unchanged();
  });

  it('a stored list that is for another revision, or not a list, is no list', async () => {
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    for (const bad of [JSON.stringify({ revision: 1, list: LIST }), JSON.stringify({ revision: 2, list: { from: 'x' } }), '{not json']) {
      await AsyncStorage.setItem('methods.packs.v1.list.tatarstan', bad);
      restart();
      feed = { certification: null, list: null, index: null, pack: null };
      await loadCachedMethodCurrency();
      expect(packFor('tatarstan')?.revision).toBe(2);
      expect(packRevisionInUse('tatarstan')).toBeNull();
      expect(await ishaAt(BUGULMA)).toBe('21:47');
    }
  });
});

describe('the reader’s answer', () => {
  it('is yes by default, and no by default in F-Droid’s build — where nothing is asked of the packs’ feed', async () => {
    await hydrateMethodPackUse();
    expect(methodPacksAllowed()).toBe(true);
    restart();
    onAndroid();
    await hydrateMethodPackUse();
    expect(methodPacksAllowed()).toBe(true); // Play's build, saying so
    restart();
    (globalThis as Record<string, unknown>).__testDistribution = 'github';
    await hydrateMethodPackUse();
    expect(methodPacksAllowed()).toBe(true);
    restart();
    (globalThis as Record<string, unknown>).__testDistribution = 'fdroid';
    await loadCachedMethodCurrency();
    expect(methodPacksAllowed()).toBe(false);
    await refreshMethodCurrency(true);
    expect(asked.filter(u => u.startsWith(METHODS_PACKS_BASE_URL))).toEqual([]);
    expect(packFor('tatarstan')).toBeNull();
    expect(await ishaAt(BUGULMA)).toBe('21:47');
    // a yes there is a yes: the next round takes the pack
    await setMethodPacksAllowed(true);
    await refreshMethodCurrency(true);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
    // and it is remembered on this device
    restart();
    await loadCachedMethodCurrency();
    expect(methodPacksAllowed()).toBe(true);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
  });

  it('no drops what was taken — from use and from storage — and is remembered', async () => {
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
    const heard = jest.fn();
    const { onMethodCurrencyChange } = require('../src/providers/methodCurrency');
    const off = onMethodCurrencyChange(heard);
    await setMethodPacksAllowed(false);
    off();
    expect(heard).toHaveBeenCalled();
    expect(methodPacksAllowed()).toBe(false);
    expect(await ishaAt(BUGULMA)).toBe('21:47');
    const keys = await AsyncStorage.getAllKeys();
    expect(keys.filter(k => k.startsWith('methods.packs.v1.pack.') || k.startsWith('methods.packs.v1.list.'))).toEqual([]);
    asked = [];
    await refreshMethodCurrency(true);
    expect(asked.filter(u => u.startsWith(METHODS_PACKS_BASE_URL))).toEqual([]);
    restart();
    await loadCachedMethodCurrency();
    expect(methodPacksAllowed()).toBe(false);
    expect(await ishaAt(BUGULMA)).toBe('21:47');
    // and yes again fetches it again
    await setMethodPacksAllowed(true);
    await refreshMethodCurrency(true);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
  });

  it('an Android build that cannot say which channel it is does not count as a yes', async () => {
    onAndroid();
    (globalThis as Record<string, unknown>).__testDistribution = undefined;
    await loadCachedMethodCurrency();
    expect(methodPacksAllowed()).toBe(false);
    await refreshMethodCurrency(true);
    expect(asked.filter(u => u.startsWith(METHODS_PACKS_BASE_URL))).toEqual([]);
  });

  it('no, said while a round is taking a pack: the pack goes with everything else', async () => {
    let release: () => void = () => {};
    feed.hold = new Promise<void>(r => (release = r));
    await loadCachedMethodCurrency();
    const round = refreshMethodCurrency(true);
    // the round is under way and waiting on the pack's file
    for (let i = 0; i < 200 && !asked.some(u => u.endsWith('tatarstan/r2.js')); i++) await new Promise(r => setTimeout(r, 5));
    expect(asked.some(u => u.endsWith('tatarstan/r2.js'))).toBe(true);
    const off = setMethodPacksAllowed(false);
    release();
    await Promise.all([round, off]);
    expect(packRevisionInUse('tatarstan')).toBeNull();
    expect(packFor('tatarstan')).toBeNull();
    expect((await AsyncStorage.getAllKeys()).filter(k => k.startsWith('methods.packs.v1.pack.') || k.startsWith('methods.packs.v1.list.'))).toEqual([]);
    expect(await ishaAt(BUGULMA)).toBe('21:47');
  });

  it('no then yes in one breath ends on yes, and the next round takes the pack', async () => {
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    const a = setMethodPacksAllowed(false);
    const b = setMethodPacksAllowed(true);
    await Promise.all([a, b]);
    expect(methodPacksAllowed()).toBe(true);
    expect(packRevisionInUse('tatarstan')).toBeNull();
    await refreshMethodCurrency(true);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
  });

  it('is kept outside the settings that sync carries', async () => {
    await setMethodPacksAllowed(false);
    expect(await AsyncStorage.getItem('methods.packs.v1.allowed')).toBe('0');
    expect(await AsyncStorage.getItem('prayerapp.settings.v1')).toBeNull();
  });
});

describe('the revision after the one in use', () => {
  const onRevision2 = async () => {
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    expect(packRevisionInUse('tatarstan')).toBe(2);
  };

  it('replaces it in one step: at no moment does the build’s method compute in between', async () => {
    await onRevision2();
    const seen: Array<number | null> = [];
    const { onMethodCurrencyChange } = require('../src/providers/methodCurrency');
    const off = onMethodCurrencyChange(() => seen.push(packRevisionInUse('tatarstan')));
    feed = published3();
    expect(await refreshMethodCurrency(true)).toBe(true);
    off();
    expect(packRevisionInUse('tatarstan')).toBe(3);
    expect(seen).not.toContain(null);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
    expect(key()).toContain('pk=r3:');
    // and it is revision 3 at the next start
    restart();
    feed = { certification: null, list: null, index: null, pack: null };
    await loadCachedMethodCurrency();
    expect(packRevisionInUse('tatarstan')).toBe(3);
  });

  it('whose list cannot be had leaves the one in use in use — and its pack is not even fetched', async () => {
    await onRevision2();
    feed = { ...published3(), list: null };
    asked = [];
    await refreshMethodCurrency(true);
    expect(asked.some(u => u.endsWith('tatarstan/r3.js'))).toBe(false);
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
    // the list published: the next round moves on
    feed = published3();
    await refreshMethodCurrency(true);
    expect(packRevisionInUse('tatarstan')).toBe(3);
  });

  it('that fails its own answers here leaves the one in use in use, at this start and the next', async () => {
    await onRevision2();
    const moved = JSON.parse(VECTORS3);
    moved.cases.find((c: { times: number[] | null }) => c.times).times[5] += 60_000;
    const vectors = JSON.stringify(moved);
    feed = { ...published3(), index: index3(PACK3, vectors), files: { 'tatarstan/r3.js': PACK3, 'tatarstan/r3.vectors.json': vectors } };
    await refreshMethodCurrency(true);
    expect(packFor('tatarstan')?.revision).toBe(2);
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
    restart();
    feed = { certification: null, list: null, index: null, pack: null };
    await loadCachedMethodCurrency();
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
  });

  it('named by the certification before its pack is signed leaves the one in use in use', async () => {
    await onRevision2();
    // certification.json has moved to revision 3; the signed index still offers revision 2
    feed.certification = { tatarstan: { certified: true, revision: 3, corrections: SUMMARY } };
    await refreshMethodCurrency(true);
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
  });
});

describe('a pack for an authority no pack stands in for', () => {
  it('is never fetched', async () => {
    const e = JSON.parse(indexText()).packs.tatarstan;
    // Türkiye Takvimi's method is in mihrab-methods and is no source of this app's; the other is nobody's.
    feed.index = indexText({ packs: { tatarstan: e, turkiyetakvimi: { ...e, revision: 9, pack: 'turkiyetakvimi/r9.js', vectors: 'turkiyetakvimi/r9.vectors.json' }, elsewhere: { ...e, revision: 9, pack: 'elsewhere/r9.js', vectors: 'elsewhere/r9.vectors.json' } } });
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    expect(asked.filter(u => /turkiyetakvimi|elsewhere/.test(u))).toEqual([]);
    expect(packRevisionInUse('tatarstan')).toBe(2);
    // and the round is settled: nothing but the signature is asked for next time
    asked = [];
    await refreshMethodCurrency(true);
    expect(asked.filter(u => u.startsWith(METHODS_PACKS_BASE_URL)).map(u => u.slice(METHODS_PACKS_BASE_URL.length + 1))).toEqual(['index.sig.json']);
  });
});

describe('the screen and the stored times', () => {
  it('the first read after a cold start is already the pack’s, with nobody having asked for the stored state', async () => {
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    restart();
    feed = { certification: null, list: null, index: null, pack: null };
    const day = await getOrFetchPrayerDay({ provider: 'dumrt', ...BUGULMA, calculationMethod: 'auto', school: 0, date: new Date(2027, 4, 9, 12) });
    expect(day.timings.Isha).toBe('20:47');
  });

  it('a day stored under the build’s method is not what is read once the pack is in use, nor the pack’s day after it is gone', async () => {
    const params = { provider: 'dumrt' as const, ...BUGULMA, calculationMethod: 'auto' as const, school: 0, date: new Date(2027, 4, 9, 12) };
    await loadCachedMethodCurrency();
    expect((await getOrFetchPrayerDay(params)).timings.Isha).toBe('21:47');
    await refreshMethodCurrency(true);
    expect((await getOrFetchPrayerDay(params)).timings.Isha).toBe('20:47');
    await setMethodPacksAllowed(false);
    expect((await getOrFetchPrayerDay(params)).timings.Isha).toBe('21:47');
  });

  it('pulling the page down — "refresh stored data" — asks the feed now, and the day comes back the pack’s', async () => {
    const params = { provider: 'dumrt' as const, ...BUGULMA, calculationMethod: 'auto' as const, school: 0 };
    const day = { ...params, date: new Date(2027, 4, 9, 12) };
    // the app has asked within the last twelve hours, before the revision was published
    feed = { certification: { tatarstan: { certified: true, revision: 1, corrections: SUMMARY } }, list: null, index: null, pack: null };
    await loadCachedMethodCurrency();
    await refreshMethodCurrency();
    expect((await getOrFetchPrayerDay(day)).timings.Isha).toBe('21:47');
    feed = published();
    // its own round would not ask again yet
    expect(await refreshMethodCurrency()).toBe(false);
    expect(packRevisionInUse('tatarstan')).toBeNull();
    await refreshStoredPrayerData(params, { month: new Date(2027, 4, 9), monthsAhead: 0 });
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect((await getOrFetchPrayerDay(day)).timings.Isha).toBe('20:47');
  });

  it('a refresh with no network is still a refresh: what is in hand stands', async () => {
    const params = { provider: 'dumrt' as const, ...BUGULMA, calculationMethod: 'auto' as const, school: 0 };
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    mockFetch.mockImplementation(async () => {
      throw new Error('offline');
    });
    (globalThis as { fetch: unknown }).fetch = jest.fn(async () => {
      throw new Error('offline');
    });
    await expect(refreshStoredPrayerData(params, { month: new Date(2027, 4, 9), monthsAhead: 0 })).resolves.toBeUndefined();
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect((await getOrFetchPrayerDay({ ...params, date: new Date(2027, 4, 9, 12) })).timings.Isha).toBe('20:47');
  });

  it('an open screen is told once when a pack comes into use, and once when it goes — not by the start’s own read, nor by a round that changes nothing', async () => {
    const told = jest.fn();
    const off = watchComputedBy(() => computedByKey({ provider: 'dumrt', ...BUGULMA, calculationMethod: 'auto' }), told);
    await loadCachedMethodCurrency();
    await new Promise(r => setTimeout(r, 0));
    expect(told).not.toHaveBeenCalled();
    await refreshMethodCurrency(true);
    expect(told).toHaveBeenCalledTimes(1);
    await refreshMethodCurrency(true);
    expect(told).toHaveBeenCalledTimes(1);
    await setMethodPacksAllowed(false);
    expect(told).toHaveBeenCalledTimes(2);
    off();
    await setMethodPacksAllowed(true);
    await refreshMethodCurrency(true);
    expect(told).toHaveBeenCalledTimes(2);
  });

  it('a start with a pack already held tells the screen nothing: its first load has it', async () => {
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    restart();
    feed = { certification: null, list: null, index: null, pack: null };
    const told = jest.fn();
    const off = watchComputedBy(() => computedByKey({ provider: 'dumrt', ...BUGULMA, calculationMethod: 'auto' }), told);
    await loadCachedMethodCurrency();
    await new Promise(r => setTimeout(r, 0));
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect(told).not.toHaveBeenCalled();
    off();
  });
});

describe('what a pack may stand in for', () => {
  it('a method a reader can also pick by hand is the pack’s only when the authority’s own source asks for its own place', () => {
    const real = evaluatePack(PACK, '__mihrabPack')!;
    const place = real.places[0];
    const sentinel = Date.UTC(2027, 4, 9, 3, 33);
    const fake = (authority: string) => ({
      ...real,
      authority,
      instants: () => ({ times: { fajr: sentinel, sunrise: sentinel + 1, dhuhr: sentinel + 2, asr: sentinel + 3, maghrib: sentinel + 4, isha: sentinel + 5 }, printedAsr: true }),
    });
    const empty = { from: '2027-01-01', to: '2027-12-31', points: {} };
    const at = (calculationMethod: number, ownPlace?: boolean) =>
      computeLocalAdhanInstants({ latitude: place.lat, longitude: place.lon, date: new Date(2027, 4, 9, 12), calculationMethod, school: 0, ownPlace }).fajr.getTime();
    for (const [authority, id] of [['morocco', 21], ['algeria', 19], ['indonesia', 20]] as const) {
      _usePackForTests(authority, fake(authority), empty);
      expect(at(id)).not.toBe(sentinel); // chosen by hand, for the spot: the build's method
      expect(at(id, false)).not.toBe(sentinel);
      expect(at(id, true)).toBe(sentinel);
    }
  });

  it('every authority the app computes by its own method, each held to its pack by methodPackEquivalence', () => {
    expect(Object.keys(PACK_ASR).sort()).toEqual([...CORRECTION_AUTHORITIES].sort());
  });

  it('a pack that throws, or gives what is not a time of the day, computes nothing: the build’s method does', () => {
    const real = evaluatePack(PACK, '__mihrabPack')!;
    const place = real.places.find(p => p.name === 'Bugulma')!;
    const at = () => packInstants('tatarstan', place.lat, place.lon, 2027, 4, 9, 0);
    _usePackForTests('tatarstan', real, LIST);
    expect(at()).not.toBeNull();
    _usePackForTests('tatarstan', { ...real, instants: () => { throw new Error('boom'); } }, LIST);
    expect(at()).toBeNull();
    const t = real.instants(place, 2027, 4, 9)!;
    _usePackForTests('tatarstan', { ...real, instants: () => ({ ...t, times: { ...t.times, isha: NaN } }) }, LIST);
    expect(at()).toBeNull();
    _usePackForTests('tatarstan', { ...real, instants: () => ({ ...t, times: { ...t.times, fajr: t.times.fajr - 30 * 86_400_000 } }) }, LIST);
    expect(at()).toBeNull();
    _usePackForTests('tatarstan', { ...real, instants: () => null }, LIST);
    expect(at()).toBeNull();
  });

  it('the list moves a time by its minute, and the Asr only on the Asr the timetable prints', () => {
    const real = evaluatePack(PACK, '__mihrabPack')!;
    const place = real.places.find(p => p.name === 'Bugulma')!;
    const alone = real.instants(place, 2027, 4, 9)!.times;
    const k = `${place.lat.toFixed(3)},${place.lon.toFixed(3)}`;
    _usePackForTests('tatarstan', real, { from: '2027-01-01', to: '2027-12-31', points: { [k]: ['2027-05-09 fajr +1', '2027-05-09 asr -1'] } });
    const got = packInstants('tatarstan', place.lat, place.lon, 2027, 4, 9, 1)!;
    expect(got.fajr.getTime()).toBe(alone.fajr + 60_000);
    expect(got.asr.getTime()).toBe(alone.asr - 60_000); // Tatarstan prints one Asr, whatever the school
    expect(got.isha.getTime()).toBe(alone.isha);
    // an authority whose table prints the first Asr: a Hanafi reader's is the method's own, unmoved
    _usePackForTests('saudi', { ...real, authority: 'saudi', instants: (_p, _y, _m, _d, asr) => ({ times: alone, printedAsr: asr !== 'hanafi' }) }, { from: '2027-01-01', to: '2027-12-31', points: { [k]: ['2027-05-09 asr -1'] } });
    expect(packInstants('saudi', place.lat, place.lon, 2027, 4, 9, 0)!.asr.getTime()).toBe(alone.asr - 60_000);
    expect(packInstants('saudi', place.lat, place.lon, 2027, 4, 9, 1)!.asr.getTime()).toBe(alone.asr);
  });
});

describe('a table printed again every year', () => {
  const real = evaluatePack(PACK, '__mihrabPack')!;
  const place = real.places.find(p => p.name === 'Bugulma')!;
  const k = `${place.lat.toFixed(3)},${place.lon.toFixed(3)}`;
  const alone = (y: number, m: number, d: number) => real.instants(place, y, m, d)!.times;

  it('by the month and the day: the list of the year the pack names stands for every other year', () => {
    // written for 2028, a leap year, as the Maldives' is
    const list = { from: '2028-01-01', to: '2028-12-31', points: { [k]: ['2028-03-01 fajr +1', '2028-02-29 isha -1'] } };
    _usePackForTests('tatarstan', { ...real, repeats: { year: 2028, byMonthDay: true } }, list);
    expect(packInstants('tatarstan', place.lat, place.lon, 2027, 2, 1, 0)!.fajr.getTime()).toBe(alone(2027, 2, 1).fajr + 60_000);
    expect(packInstants('tatarstan', place.lat, place.lon, 2031, 2, 1, 0)!.fajr.getTime()).toBe(alone(2031, 2, 1).fajr + 60_000);
    expect(packInstants('tatarstan', place.lat, place.lon, 2028, 2, 1, 0)!.fajr.getTime()).toBe(alone(2028, 2, 1).fajr + 60_000);
    expect(packInstants('tatarstan', place.lat, place.lon, 2032, 1, 29, 0)!.isha.getTime()).toBe(alone(2032, 1, 29).isha - 60_000);
    // 2 March is not 1 March, in a leap year or out of one
    expect(packInstants('tatarstan', place.lat, place.lon, 2027, 2, 2, 0)!.fajr.getTime()).toBe(alone(2027, 2, 2).fajr);
  });

  it('by the day of the year: the same day’s entry of the year the pack names, as Bulgaria’s', () => {
    // 1 March 2026 is day 60 of its year; in 2028, a leap year, day 60 is 29 February and 1 March is day 61
    const list = { from: '2026-01-01', to: '2026-12-31', points: { [k]: ['2026-03-01 fajr +1'] } };
    _usePackForTests('tatarstan', { ...real, repeats: { year: 2026, byMonthDay: false } }, list);
    expect(packInstants('tatarstan', place.lat, place.lon, 2027, 2, 1, 0)!.fajr.getTime()).toBe(alone(2027, 2, 1).fajr + 60_000);
    expect(packInstants('tatarstan', place.lat, place.lon, 2028, 1, 29, 0)!.fajr.getTime()).toBe(alone(2028, 1, 29).fajr + 60_000);
    expect(packInstants('tatarstan', place.lat, place.lon, 2028, 2, 1, 0)!.fajr.getTime()).toBe(alone(2028, 2, 1).fajr);
  });

  it('a pack that does not say so, or says it unsoundly, has a list of its own dates only', () => {
    const list = { from: '2028-01-01', to: '2028-12-31', points: { [k]: ['2028-03-01 fajr +1'] } };
    for (const repeats of [undefined, { year: 'x', byMonthDay: true }, { year: 2028 }, { year: 99999, byMonthDay: true }]) {
      _usePackForTests('tatarstan', { ...real, repeats } as never, list);
      expect(packInstants('tatarstan', place.lat, place.lon, 2027, 2, 1, 0)!.fajr.getTime()).toBe(alone(2027, 2, 1).fajr);
      expect(packInstants('tatarstan', place.lat, place.lon, 2028, 2, 1, 0)!.fajr.getTime()).toBe(alone(2028, 2, 1).fajr + 60_000);
    }
  });

  it('is current every year from its first, by the pack’s word', async () => {
    const repeating = `${PACK}\n;__mihrabPack.default.repeats = { year: 2027, byMonthDay: true };`;
    feed.index = indexText({ packs: { tatarstan: { ...JSON.parse(indexText()).packs.tatarstan, sha256: sha(repeating), bytes: Buffer.byteLength(repeating) } } });
    feed.pack = repeating;
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect(methodCurrency('tatarstan', new Date(2031, 5, 1))).toEqual({ state: 'current' });
    expect(methodCurrency('tatarstan', new Date(2025, 5, 1)).state).toBe('beyond');
  });
});

describe('a timetable that prints a second Asr', () => {
  const real = evaluatePack(PACK, '__mihrabPack')!;
  const place = real.places.find(p => p.name === 'Bugulma')!;
  const k = `${place.lat.toFixed(3)},${place.lon.toFixed(3)}`;
  const t = real.instants(place, 2027, 4, 9)!.times;
  // the main table prints the Hanafi Asr, as Wifaqul Ulama's; the second list holds the Shafi'i one
  const twoAsrs = { ...real, extraColumns: ['asr'], instants: (_p: unknown, _y: number, _m: number, _d: number, asr?: string) => ({ times: t, printedAsr: asr === 'hanafi' }) } as never;
  const main = { from: '2027-01-01', to: '2027-12-31', points: { [k]: ['2027-05-09 asr -1', '2027-05-09 fajr +1'] } };
  const second = { from: '2027-01-01', to: '2027-12-31', points: { [k]: ['2027-05-09 asr +1'] } };

  it('each Asr is moved by its own list, and the rest by the main one', () => {
    _usePackForTests('tatarstan', twoAsrs, main, second);
    // `tatarstan` asks for the printed Asr whatever the school; an authority that follows the school:
    _usePackForTests('wifaq', { ...(twoAsrs as object), authority: 'wifaq' } as never, main, second);
    const hanafi = packInstants('wifaq', place.lat, place.lon, 2027, 4, 9, 1)!;
    const shafii = packInstants('wifaq', place.lat, place.lon, 2027, 4, 9, 0)!;
    expect(hanafi.asr.getTime()).toBe(t.asr - 60_000);
    expect(shafii.asr.getTime()).toBe(t.asr + 60_000);
    expect(hanafi.fajr.getTime()).toBe(t.fajr + 60_000);
    expect(shafii.fajr.getTime()).toBe(t.fajr + 60_000);
    // and the stored times' key carries both lists
    expect(packUseKey('wifaq')).toBe('r2:2027-12-31#2+2027-12-31#1');
  });

  const twoAsrPack = `${PACK}\n;__mihrabPack.default.extraColumns = ['asr'];`;
  const EXTRA = { from: LIST.from, to: LIST.to, points: { [k]: ['2027-05-09 asr +1'] } };
  const publishTwo = (extra: unknown = EXTRA, named: unknown = { certified: true, corrections: { from: EXTRA.from, to: EXTRA.to, entries: 1 } }) => {
    feed.index = indexText({ packs: { tatarstan: { ...JSON.parse(indexText()).packs.tatarstan, sha256: sha(twoAsrPack), bytes: Buffer.byteLength(twoAsrPack) } } });
    feed.pack = twoAsrPack;
    feed.certification = { tatarstan: { certified: true, revision: 2, corrections: SUMMARY, ...(named ? { extra: named } : {}) } };
    feed.extra = extra;
  };

  it('is taken with both lists, kept with both, and back with both after a restart', async () => {
    publishTwo();
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect(packUseKey('tatarstan')).toBe(`r2:${SUMMARY.to}#${SUMMARY.entries}+${EXTRA.to}#1`);
    restart();
    feed = { certification: null, list: null, index: null, pack: null };
    await loadCachedMethodCurrency();
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect(packUseKey('tatarstan')).toBe(`r2:${SUMMARY.to}#${SUMMARY.entries}+${EXTRA.to}#1`);
  });

  it('whose second list cannot be had, or is not the one named, is not even fetched: the build’s method computes', async () => {
    for (const extra of [null, { ...EXTRA, points: { [k]: ['2027-05-09 asr +1', '2027-05-10 asr +1'] } }, 'not a list']) {
      restart();
      await AsyncStorage.multiRemove(await AsyncStorage.getAllKeys());
      asked = [];
      publishTwo(extra);
      await loadCachedMethodCurrency();
      await refreshMethodCurrency(true);
      expect(packRevisionInUse('tatarstan')).toBeNull();
      expect(asked.filter(u => u.endsWith('.js'))).toEqual([]);
      expect(await ishaAt(BUGULMA)).toBe('21:47');
    }
  });

  it('that the certification names no second list for is taken and held, and computes nothing', async () => {
    publishTwo(EXTRA, null);
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    expect(packFor('tatarstan')?.revision).toBe(2);
    expect(packRevisionInUse('tatarstan')).toBeNull();
    expect(await ishaAt(BUGULMA)).toBe('21:47');
    // named and published later: the next round takes it, and the pack computes
    publishTwo();
    await refreshMethodCurrency(true);
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect(await ishaAt(BUGULMA)).toBe('20:47');
  });

  it('a renewed second list replaces the one held, and the main one stays', async () => {
    publishTwo();
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    const longer = { ...EXTRA, points: { [k]: ['2027-05-09 asr +1', '2027-06-09 asr -1'] } };
    publishTwo(longer, { certified: true, corrections: { from: EXTRA.from, to: EXTRA.to, entries: 2 } });
    await refreshMethodCurrency(true);
    expect(packUseKey('tatarstan')).toBe(`r2:${SUMMARY.to}#${SUMMARY.entries}+${EXTRA.to}#2`);
    restart();
    feed = { certification: null, list: null, index: null, pack: null };
    await loadCachedMethodCurrency();
    expect(packUseKey('tatarstan')).toBe(`r2:${SUMMARY.to}#${SUMMARY.entries}+${EXTRA.to}#2`);
  });
});

describe('the authorities computed along a path of their own', () => {
  const real = evaluatePack(PACK, '__mihrabPack')!;
  /** A pack that answers one place with fixed instants of the day asked: 03:10, 05:20, 12:30, 15:40, 18:50 and 20:10 UTC. */
  const fixed = (authority: string, lat: number, lon: number) =>
    ({
      ...real,
      authority,
      places: [{ key: '1', id: `${authority}:1`, name: 'the place', lat, lon, tz: 'UTC' }],
      instants: (_p: unknown, y: number, m: number, d: number) => ({
        times: { fajr: Date.UTC(y, m, d, 3, 10), sunrise: Date.UTC(y, m, d, 5, 20), dhuhr: Date.UTC(y, m, d, 12, 30), asr: Date.UTC(y, m, d, 15, 40), maghrib: Date.UTC(y, m, d, 18, 50), isha: Date.UTC(y, m, d, 20, 10) },
        printedAsr: true,
      }),
    }) as never;
  const none = { from: '2026-01-01', to: '2028-12-31', points: {} };
  const ask = (provider: string, latitude: number, longitude: number) =>
    fetchPrayerTimesUnified({ provider: provider as never, latitude, longitude, date: new Date(2027, 0, 15, 12), calculationMethod: 'auto', school: 0, offline: true }).then(r => r.timings);

  it('Jamia Banuri Town: the pack’s zenith, and Dhuhr the minute after it, as the build has it', async () => {
    const city = (require('../src/providers/data/banuriCities.json') as { lat: number; lon: number }[])[0];
    const built = await ask('banuri', city.lat, city.lon);
    _usePackForTests('banuri', fixed('banuri', city.lat, city.lon), none);
    const got = await ask('banuri', city.lat, city.lon);
    expect(got).not.toEqual(built);
    // Pakistan keeps UTC+5: 12:30 UTC is 17:30 there, and Dhuhr is 17:31
    expect([got.Fajr, got.Dhuhr, got.Isha]).toEqual(['08:10', '17:31', '01:10']);
  });

  it('IGGÖ, Diyanet and Sweden: the pack of the list the place is on, written on the place’s clock', async () => {
    const { IGGO_CITIES } = require('../src/utils/iggoRegion') as typeof import('../src/utils/iggoRegion');
    const { diyanetPlaces } = require('../src/providers/diyanetMethod') as typeof import('../src/providers/diyanetMethod');
    const vienna = IGGO_CITIES[0];
    // IGGÖ's nine are Diyanet's places with IGGÖ's own list: only IGGÖ's pack answers IGGÖ's reader
    _usePackForTests('diyanet', fixed('diyanet', vienna.lat, vienna.lon), none);
    const built = await ask('iggo', vienna.lat, vienna.lon);
    _usePackForTests('iggo', fixed('iggo', vienna.lat, vienna.lon), none);
    const got = await ask('iggo', vienna.lat, vienna.lon);
    expect(got).not.toEqual(built);
    expect([got.Fajr, got.Dhuhr, got.Isha]).toEqual(['04:10', '13:30', '21:10']); // Vienna, winter: UTC+1

    // A place Diyanet lists in Sweden is Diyanet's, like one abroad: Sweden's pack — Islamiska
    // Förbundet's timetable — is not its, even at the very point.
    const swedish = diyanetPlaces().find(p => p.name === 'Stockholm' || p.name === 'STOCKHOLM')!;
    const abroad = diyanetPlaces().find(p => !p.years && !p.clock && Math.abs(p.lon) < 5 && p.lat > 45 && p.lat < 52)!;
    expect(swedish).toBeDefined();
    for (const place of [swedish, abroad]) {
      _resetMethodPackUseForTests();
      const before = await ask('diyanet', place.lat, place.lon);
      _usePackForTests('sweden', fixed('sweden', place.lat, place.lon), none);
      expect(await ask('diyanet', place.lat, place.lon)).toEqual(before);
      _usePackForTests('diyanet', fixed('diyanet', place.lat, place.lon), none);
      const after = await ask('diyanet', place.lat, place.lon);
      expect(after).not.toEqual(before);
      expect(after.Dhuhr).toMatch(/^1[23]:30$/); // 12:30 UTC on a clock at UTC or an hour east of it
    }
  });
});

describe('a pack held is run when its authority’s times are first asked for', () => {
  const runs = () => ((globalThis as Record<string, unknown>).__packRuns as number | undefined) ?? 0;
  const counting = `${PACK}\n;globalThis.__packRuns = (globalThis.__packRuns || 0) + 1;`;
  const publishCounting = (source = counting) => {
    feed.index = indexText({ packs: { tatarstan: { ...JSON.parse(indexText()).packs.tatarstan, sha256: sha(source), bytes: Buffer.byteLength(source) } } });
    feed.pack = source;
  };
  beforeEach(() => {
    delete (globalThis as Record<string, unknown>).__packRuns;
  });

  it('not at the start: in use by its revision and its list, its code not run until a time is asked of it — and then once', async () => {
    publishCounting();
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    expect(runs()).toBe(1); // the round ran it, to test it
    restart();
    feed = { certification: null, list: null, index: null, pack: null };
    await loadCachedMethodCurrency();
    // the start: held, in use, what the stored times are keyed by — and not run
    expect(packHeld('tatarstan')).toMatchObject({ revision: 2, extra: false });
    expect(packRevisionInUse('tatarstan')).toBe(2);
    expect(packUseKey('tatarstan')).toBe(`r2:${SUMMARY.to}#${SUMMARY.entries}`);
    expect(key()).toContain('pk=r2:');
    expect(runs()).toBe(1);
    // a reader of another authority never runs it
    await fetchPrayerTimesUnified({ provider: 'cdum', latitude: 55.75, longitude: 37.62, date: new Date(2027, 4, 9, 12), calculationMethod: 'auto', school: 0, offline: true });
    expect(runs()).toBe(1);
    // its own reader does, at the first time asked, and once
    expect(await ishaAt(BUGULMA)).toBe('20:47');
    expect(runs()).toBe(2);
    expect(await ishaAt(BUGULMA, new Date(2027, 4, 10, 12))).toBe('20:49');
    expect(runs()).toBe(2);
  });

  it('one that cannot be run then gives the build’s times at once, and is gone from use and from storage', async () => {
    publishCounting();
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    // It is the signed pack, so it waits to be run (other code in its place would be dropped at
    // the start: methodPacks.ts, `storedAsSigned`) — and then fails its own test: the answers
    // kept with it are damaged, and the engine is not the one it was tested on.
    const k = 'methods.packs.v1.pack.tatarstan';
    const stored = JSON.parse((await AsyncStorage.getItem(k))!);
    await AsyncStorage.setItem(k, JSON.stringify({ ...stored, vectors: 'not the answers' }));
    const state = JSON.parse((await AsyncStorage.getItem('methods.packs.v1.state'))!);
    state.held.tatarstan.testedOn = 'another engine';
    await AsyncStorage.setItem('methods.packs.v1.state', JSON.stringify(state));
    restart();
    feed = { certification: null, list: null, index: null, pack: null };
    await loadCachedMethodCurrency();
    expect(packRevisionInUse('tatarstan')).toBe(2);
    const told = jest.fn();
    const stop = watchComputedBy(() => computedByKey({ provider: 'dumrt', ...BUGULMA, calculationMethod: 'auto' }), told);
    // through the stored times, as a screen asks: the build's day, stored under the build's key —
    // never under the pack's, where a pack taken again later would read it as its own
    const day = await getOrFetchPrayerDay({ provider: 'dumrt', ...BUGULMA, calculationMethod: 'auto', school: 0, date: new Date(2027, 4, 9, 12) });
    expect(day.timings.Isha).toBe('21:47');
    expect(packRevisionInUse('tatarstan')).toBeNull();
    expect(key()).not.toContain('pk=');
    expect(await ishaAt(BUGULMA)).toBe('21:47');
    await methodPacksSettled();
    expect(packRevisionInUse('tatarstan')).toBeNull();
    expect(packHeld('tatarstan')).toBeNull();
    expect(await AsyncStorage.getItem(k)).toBeNull();
    expect(key()).not.toContain('pk=');
    // an open screen is told, so the day it shows is read again under the build's key
    expect(told).toHaveBeenCalledTimes(1);
    // and the mark that its code was running is not left behind
    expect(await AsyncStorage.getItem('methods.packs.v1.loading')).toBeNull();
    stop();
  });

  it('a start that died while a held pack was being run does not run it again', async () => {
    publishCounting();
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    await AsyncStorage.setItem('methods.packs.v1.loading', `tatarstan:${sha(counting)}`);
    restart();
    feed = { certification: null, list: null, index: null, pack: null };
    await loadCachedMethodCurrency();
    expect(packHeld('tatarstan')).toBeNull();
    expect(await ishaAt(BUGULMA)).toBe('21:47');
    expect(runs()).toBe(1);
  });
});

describe('what is kept with a pack goes with it', () => {
  const LISTS = 'methods.packs.v1.list.tatarstan';

  it('a pack withdrawn takes the list of its revision out of storage too', async () => {
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    expect(await AsyncStorage.getItem(LISTS)).not.toBeNull();
    feed.index = indexText({ serial: 4, revoked: [{ authority: 'tatarstan', revision: 2 }] });
    await refreshMethodCurrency(true);
    expect(packHeld('tatarstan')).toBeNull();
    expect(await AsyncStorage.getItem(LISTS)).toBeNull();
    expect(await ishaAt(BUGULMA)).toBe('21:47');
  });

  it('a build that has caught up with the pack drops the pack and its list at the start, and computes by itself', async () => {
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    // the app is updated to a build whose own Tatarstan is this revision (here: the record says the pack is revision 0)
    const state = JSON.parse((await AsyncStorage.getItem('methods.packs.v1.state'))!);
    state.held.tatarstan.revision = 0;
    await AsyncStorage.setItem('methods.packs.v1.state', JSON.stringify(state));
    restart();
    feed = { certification: null, list: null, index: null, pack: null };
    await loadCachedMethodCurrency();
    expect(packHeld('tatarstan')).toBeNull();
    expect(packRevisionInUse('tatarstan')).toBeNull();
    expect(await AsyncStorage.getItem('methods.packs.v1.pack.tatarstan')).toBeNull();
    expect(await AsyncStorage.getItem(LISTS)).toBeNull();
    expect(key()).not.toContain('pk=');
  });

  it('a pack found, when run, to name a second list it was not known to name stops computing until that list is here', async () => {
    const twoAsrPack = `${PACK}\n;__mihrabPack.default.extraColumns = ['asr'];`;
    feed.index = indexText({ packs: { tatarstan: { ...JSON.parse(indexText()).packs.tatarstan, sha256: sha(twoAsrPack), bytes: Buffer.byteLength(twoAsrPack) } } });
    feed.pack = twoAsrPack;
    await loadCachedMethodCurrency();
    await refreshMethodCurrency(true);
    // what was written down when it was taken is lost: it reads as a pack with one list
    const state = JSON.parse((await AsyncStorage.getItem('methods.packs.v1.state'))!);
    expect(state.held.tatarstan.extra).toBe(true);
    delete state.held.tatarstan.extra;
    await AsyncStorage.setItem('methods.packs.v1.state', JSON.stringify(state));
    restart();
    feed = { certification: null, list: null, index: null, pack: null };
    await loadCachedMethodCurrency();
    expect(packRevisionInUse('tatarstan')).toBe(2);
    // run at the first time asked: it names a second list, there is none, the build computes — and it is no longer in use
    expect(await ishaAt(BUGULMA)).toBe('21:47');
    await Promise.resolve();
    await methodPacksSettled();
    expect(packRevisionInUse('tatarstan')).toBeNull();
    expect(packHeld('tatarstan')).toMatchObject({ revision: 2, extra: true });
    expect(JSON.parse((await AsyncStorage.getItem('methods.packs.v1.state'))!).held.tatarstan.extra).toBe(true);
    expect(key()).not.toContain('pk=');
  });
});

