/**
 * A newer revision of a method, taken from the feed as a pack
 * (src/providers/methodPacks.ts): used only as a file a signed index names,
 * that gives its own answers on this device — and never in the way of the
 * method this build was made with.
 *
 * The pack is a real one, as mihrab-methods builds it (Tatarstan, revision
 * 1); this build is told its own Tatarstan is revision 0, so the pack is
 * the newer.
 */
import { createHash, createPublicKey, generateKeyPairSync, sign } from 'crypto';
import fs from 'fs';
import path from 'path';
import { Platform } from 'react-native';
import AsyncStorage from '../src/storage/appStorage';

const mine = generateKeyPairSync('ed25519');
const rawKey = (key: ReturnType<typeof createPublicKey>) => (key.export({ format: 'der', type: 'spki' }) as Buffer).subarray(-32).toString('base64');
const idOf = (b64: string) => createHash('sha256').update(Buffer.from(b64, 'base64')).digest('hex').slice(0, 16);
(globalThis as Record<string, unknown>).__testPackKeys = { [idOf(rawKey(mine.publicKey))]: rawKey(mine.publicKey) };

jest.mock('../src/providers/methodRevisions', () => {
  const actual = jest.requireActual('../src/providers/methodRevisions');
  return { ...actual, METHOD_REVISION: { ...actual.METHOD_REVISION, tatarstan: 0 } };
});
jest.mock('../src/providers/methodPackKeys', () => {
  const actual = jest.requireActual('../src/providers/methodPackKeys');
  return {
    ...actual,
    methodPackIndexSigned: (text: string, sig: unknown) =>
      actual.methodPackIndexSigned(text, sig, (globalThis as Record<string, unknown>).__testPackKeys),
  };
});

import {
  _resetMethodPacksForTests,
  dropAllMethodPacks,
  engineRunsPacks,
  evaluatePack,
  hydrateMethodPacks,
  onMethodPacksChange,
  methodPacksSettled,
  packFor,
  packHeld,
  parseIndex,
  refreshMethodPacks,
  selfTest,
  type PackIndex,
} from '../src/providers/methodPacks';

const fixture = (f: string) => fs.readFileSync(path.join(__dirname, 'fixtures/methodPacks', f), 'utf8');
const PACK = fixture('tatarstan-r1.js');
const VECTORS = fixture('tatarstan-r1.vectors.json');
const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
const CASES = JSON.parse(VECTORS).cases.length as number;

function indexOf(over: Partial<PackIndex> = {}, pack = PACK, vectors = VECTORS): string {
  const index: PackIndex = {
    v: 1,
    serial: 5,
    global: '__mihrabPack',
    packs: {
      tatarstan: { revision: 1, pack: 'tatarstan/r1.js', sha256: sha(pack), bytes: Buffer.byteLength(pack), vectors: 'tatarstan/r1.vectors.json', vectorsSha256: sha(vectors), cases: JSON.parse(vectors).cases.length },
    },
    revoked: [],
    ...over,
  };
  return JSON.stringify(index, null, 1) + '\n';
}
function signed(indexText: string, key = mine): string {
  const bytes = Buffer.from(indexText, 'utf8');
  return JSON.stringify({
    v: 1,
    alg: 'ed25519',
    keyId: idOf(rawKey(key.publicKey)),
    serial: JSON.parse(indexText).serial,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    signature: sign(null, bytes, key.privateKey).toString('base64'),
  });
}
/** A feed that serves these files, and counts what is asked of it. */
function feed(files: Record<string, string | null>) {
  const asked: string[] = [];
  return {
    asked,
    fetchText: async (p: string) => {
      asked.push(p);
      return files[p] ?? null;
    },
  };
}
const good = (indexText = indexOf()) =>
  feed({ 'index.json': indexText, 'index.sig.json': signed(indexText), 'tatarstan/r1.js': PACK, 'tatarstan/r1.vectors.json': VECTORS });

beforeEach(async () => {
  await AsyncStorage.multiRemove(await AsyncStorage.getAllKeys());
  _resetMethodPacksForTests();
});

describe('a pack, run', () => {
  it('is the real one: Tatarstan’s method and its 44 places, giving its own answers', () => {
    const pack = evaluatePack(PACK, '__mihrabPack')!;
    expect(pack.authority).toBe('tatarstan');
    expect(pack.revision).toBe(1);
    expect(pack.places).toHaveLength(44);
    expect(selfTest(pack, VECTORS, { authority: 'tatarstan', revision: 1, cases: CASES })).toBeNull();
    // Kazan, 21 June 2026: a white night, as the timetable prints it (Fajr 00:58, Isha 22:03, Moscow time)
    const kazan = pack.places.find(p => p.name === 'Kazan')!;
    const t = pack.instants(kazan, 2026, 5, 21)!;
    const clock = (ms: number) => new Date(ms + pack.clock(kazan, 2026, 5, 21) * 60_000).toISOString().slice(11, 16);
    expect([clock(t.times.fajr), clock(t.times.sunrise), clock(t.times.maghrib), clock(t.times.isha)]).toEqual(['00:58', '02:59', '20:33', '22:03']);
    expect(t.printedAsr).toBe(true);
  });

  it('is nothing when the code is not a pack, throws, or is asked for under a name that is not a name', () => {
    expect(evaluatePack('var __mihrabPack = { default: { v: 2 } };', '__mihrabPack')).toBeNull();
    expect(evaluatePack('var __mihrabPack = { default: 7 };', '__mihrabPack')).toBeNull();
    expect(evaluatePack('throw new Error("no");', '__mihrabPack')).toBeNull();
    expect(evaluatePack('this is not javascript', '__mihrabPack')).toBeNull();
    expect(evaluatePack(PACK, 'x; globalThis.pwned = 1; var y')).toBeNull();
    expect((globalThis as Record<string, unknown>).pwned).toBeUndefined();
  });

  it('fails its test when one answer is a minute off, a case is missing, or the answers are another pack’s', () => {
    const pack = evaluatePack(PACK, '__mihrabPack')!;
    const v = JSON.parse(VECTORS);
    const moved = JSON.parse(VECTORS);
    const i = moved.cases.findIndex((c: { times: number[] | null }) => c.times);
    moved.cases[i].times[5] += 60_000;
    expect(selfTest(pack, JSON.stringify(moved), { authority: 'tatarstan', revision: 1, cases: CASES })).toMatch(/isha is \d+, not \d+/);
    expect(selfTest(pack, JSON.stringify({ ...v, cases: v.cases.slice(1) }), { authority: 'tatarstan', revision: 1, cases: CASES })).toMatch(/not the number/);
    expect(selfTest(pack, JSON.stringify({ ...v, revision: 2 }), { authority: 'tatarstan', revision: 1, cases: CASES })).toMatch(/another pack/);
    expect(selfTest(pack, VECTORS, { authority: 'cdum', revision: 1, cases: CASES })).toMatch(/another pack/);
    expect(selfTest(pack, 'not json', { authority: 'tatarstan', revision: 1, cases: CASES })).toMatch(/could not be read/);
    // a pack that answers, but not with a day
    const wild = { ...pack, instants: () => ({ times: { fajr: NaN, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 }, printedAsr: true }) };
    expect(selfTest(wild, VECTORS, { authority: 'tatarstan', revision: 1, cases: CASES })).not.toBeNull();
    const thrower = { ...pack, instants: () => { throw new Error('boom'); } };
    expect(selfTest(thrower, VECTORS, { authority: 'tatarstan', revision: 1, cases: CASES })).toMatch(/it threw \(boom\)/);
  });
});

describe('the index', () => {
  it('names files inside packs/ and nothing else', () => {
    expect(parseIndex(indexOf())).not.toBeNull();
    const bad = (e: Record<string, unknown>) => parseIndex(JSON.stringify({ v: 1, serial: 1, global: 'g', revoked: [], packs: { tatarstan: { ...JSON.parse(indexOf()).packs.tatarstan, ...e } } }));
    expect(bad({ pack: '../../certification.json' })).toBeNull();
    expect(bad({ pack: 'https://example.org/x.js' })).toBeNull();
    expect(bad({ vectors: 'tatarstan/../x.vectors.json' })).toBeNull();
    expect(bad({ sha256: 'abc' })).toBeNull();
    expect(parseIndex('{"v":2}')).toBeNull();
    expect(parseIndex(indexOf({ serial: 0 }))).toBeNull();
    expect(parseIndex('nope')).toBeNull();
  });
});

describe('a round with the feed', () => {
  it('takes a signed, tested pack of a higher revision, and says so once', async () => {
    const heard = jest.fn();
    const off = onMethodPacksChange(heard);
    expect(packFor('tatarstan')).toBeNull();
    const f = good();
    const r = await refreshMethodPacks({ allowed: true, fetchText: f.fetchText });
    expect(r).toEqual({ status: 'read', serial: 5, taken: ['tatarstan'], dropped: [], refused: {} });
    expect(packFor('tatarstan')?.revision).toBe(1);
    expect(heard).toHaveBeenCalledTimes(1);
    // the same index again: the signature names the serial this device is settled at, and nothing more is asked
    const again = good();
    expect(await refreshMethodPacks({ allowed: true, fetchText: again.fetchText })).toMatchObject({ status: 'read', serial: 5, taken: [] });
    expect(again.asked).toEqual(['index.sig.json']);
    off();
  });

  it('takes nothing where it is not allowed, and asks the feed nothing', async () => {
    const f = good();
    expect(await refreshMethodPacks({ allowed: false, fetchText: f.fetchText })).toEqual({ status: 'off' });
    expect(f.asked).toEqual([]);
    expect(packFor('tatarstan')).toBeNull();
  });

  it('is off where the engine does not run code it is handed (the browser, Windows and Linux): nothing asked, nothing called bad', async () => {
    const real = globalThis.Function;
    (globalThis as { Function: unknown }).Function = function () {
      throw new EvalError('Refused to evaluate a string as JavaScript');
    };
    try {
      _resetMethodPacksForTests();
      expect(engineRunsPacks()).toBe(false);
      const f = good();
      expect(await refreshMethodPacks({ allowed: true, fetchText: f.fetchText })).toEqual({ status: 'off' });
      expect(f.asked).toEqual([]);
      await hydrateMethodPacks();
      expect(await AsyncStorage.getItem('methods.packs.v1.state')).toBeNull();
    } finally {
      (globalThis as { Function: unknown }).Function = real;
    }
    // in the browser and the Windows/Linux app the question is not even put to the engine
    const os = Object.getOwnPropertyDescriptor(Platform, 'OS');
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'web' });
    const asking = jest.fn(real);
    (globalThis as { Function: unknown }).Function = asking;
    try {
      _resetMethodPacksForTests();
      expect(engineRunsPacks()).toBe(false);
      expect(asking).not.toHaveBeenCalled();
    } finally {
      (globalThis as { Function: unknown }).Function = real;
      if (os) Object.defineProperty(Platform, 'OS', os);
    }
    _resetMethodPacksForTests();
    expect(engineRunsPacks()).toBe(true);
    expect(await refreshMethodPacks({ allowed: true, fetchText: good().fetchText })).toMatchObject({ taken: ['tatarstan'] });
  });

  it('takes nothing a pack is not newer for: this build’s own revision, or an authority it does not know', async () => {
    const entry = JSON.parse(indexOf()).packs.tatarstan;
    const text = indexOf({ packs: { cdum: { ...entry, pack: 'cdum/r1.js', vectors: 'cdum/r1.vectors.json' }, atlantis: { ...entry, revision: 9, pack: 'atlantis/r9.js', vectors: 'atlantis/r9.vectors.json' } } });
    const f = feed({ 'index.json': text, 'index.sig.json': signed(text) });
    expect(await refreshMethodPacks({ allowed: true, fetchText: f.fetchText })).toMatchObject({ status: 'read', taken: [], refused: {} });
    expect(f.asked.sort()).toEqual(['index.json', 'index.sig.json']);
  });

  it('refuses an index that is not signed, signed by another, or changed after signing', async () => {
    const text = indexOf();
    const other = generateKeyPairSync('ed25519');
    // no signature to be had is no round at all
    const bare = feed({ 'index.json': text, 'index.sig.json': null, 'tatarstan/r1.js': PACK, 'tatarstan/r1.vectors.json': VECTORS });
    expect(await refreshMethodPacks({ allowed: true, fetchText: bare.fetchText })).toEqual({ status: 'unreachable' });
    expect(bare.asked).toEqual(['index.sig.json']);
    for (const files of [
      { 'index.json': text, 'index.sig.json': 'not json' },
      { 'index.json': text, 'index.sig.json': JSON.stringify({ ...JSON.parse(signed(text)), serial: 99 }) },
      { 'index.json': text, 'index.sig.json': signed(text, other) },
      { 'index.json': text.replace(sha(PACK), sha('evil')), 'index.sig.json': signed(text) },
    ]) {
      const f = feed({ ...files, 'tatarstan/r1.js': PACK, 'tatarstan/r1.vectors.json': VECTORS });
      expect(await refreshMethodPacks({ allowed: true, fetchText: f.fetchText })).toEqual({ status: 'unsigned' });
      expect(f.asked).not.toContain('tatarstan/r1.js');
    }
    expect(await refreshMethodPacks({ allowed: true, fetchText: feed({}).fetchText })).toEqual({ status: 'unreachable' });
    expect(packFor('tatarstan')).toBeNull();
  });

  it('refuses an older index, signed though it is', async () => {
    await refreshMethodPacks({ allowed: true, fetchText: good(indexOf({ serial: 9 })).fetchText });
    expect(await refreshMethodPacks({ allowed: true, fetchText: good(indexOf({ serial: 8 })).fetchText })).toEqual({ status: 'older' });
    expect(packFor('tatarstan')).not.toBeNull();
  });

  it('does not take a file that is not the one named, and takes it when it is', async () => {
    const text = indexOf();
    const stale = feed({ 'index.json': text, 'index.sig.json': signed(text), 'tatarstan/r1.js': PACK + '\n// changed', 'tatarstan/r1.vectors.json': VECTORS });
    expect(await refreshMethodPacks({ allowed: true, fetchText: stale.fetchText })).toMatchObject({ taken: [], refused: { tatarstan: 'not the file the index names' } });
    expect(packFor('tatarstan')).toBeNull();
    expect(await refreshMethodPacks({ allowed: true, fetchText: good().fetchText })).toMatchObject({ taken: ['tatarstan'] });
  });

  it('a signed pack that fails its own answers here is refused, remembered, and not fetched again', async () => {
    // the signer vouches for answers this device does not get: one minute moved
    const moved = JSON.parse(VECTORS);
    moved.cases.find((c: { times: number[] | null }) => c.times).times[0] += 60_000;
    const vectors = JSON.stringify(moved);
    const text = indexOf({}, PACK, vectors);
    const files = { 'index.json': text, 'index.sig.json': signed(text), 'tatarstan/r1.js': PACK, 'tatarstan/r1.vectors.json': vectors };
    const first = feed(files);
    const r = await refreshMethodPacks({ allowed: true, fetchText: first.fetchText });
    expect(r).toMatchObject({ status: 'read', taken: [] });
    expect((r as { refused: Record<string, string> }).refused.tatarstan).toMatch(/fajr is \d+, not \d+/);
    expect(packFor('tatarstan')).toBeNull();
    const second = feed(files);
    expect(await refreshMethodPacks({ allowed: true, fetchText: second.fetchText })).toMatchObject({ taken: [] });
    expect(second.asked).not.toContain('tatarstan/r1.js');
  });

  it('a signed pack that is another authority’s, or another revision’s, is refused', async () => {
    const text = indexOf({ packs: { tatarstan: { ...JSON.parse(indexOf()).packs.tatarstan, revision: 3, pack: 'tatarstan/r3.js', vectors: 'tatarstan/r3.vectors.json' } } });
    const f = feed({ 'index.json': text, 'index.sig.json': signed(text), 'tatarstan/r3.js': PACK, 'tatarstan/r3.vectors.json': VECTORS });
    expect(await refreshMethodPacks({ allowed: true, fetchText: f.fetchText })).toMatchObject({ taken: [], refused: { tatarstan: 'it is not the pack the index names' } });
    expect(packFor('tatarstan')).toBeNull();
  });

  it('drops a pack the index withdraws, and does not take it back', async () => {
    await refreshMethodPacks({ allowed: true, fetchText: good().fetchText });
    expect(packFor('tatarstan')).not.toBeNull();
    const text = indexOf({ serial: 6, revoked: [{ authority: 'tatarstan', revision: 1 }] });
    const f = good(text);
    expect(await refreshMethodPacks({ allowed: true, fetchText: f.fetchText })).toMatchObject({ status: 'read', serial: 6, taken: [], dropped: ['tatarstan'] });
    expect(packFor('tatarstan')).toBeNull();
    expect(f.asked).not.toContain('tatarstan/r1.js');
    _resetMethodPacksForTests();
    await hydrateMethodPacks();
    expect(packFor('tatarstan')).toBeNull();
  });
});

describe('what is asked before a pack is taken', () => {
  it('a pack that is not wanted is never fetched, and is not asked about again — until what is wanted changes', async () => {
    const f = good();
    const wanted = jest.fn(() => 'no' as const);
    expect(await refreshMethodPacks({ allowed: true, fetchText: f.fetchText, wanted, wantedTag: 'none' })).toMatchObject({ status: 'read', taken: [], refused: {} });
    expect(wanted).toHaveBeenCalledWith('tatarstan', 1);
    expect(f.asked).not.toContain('tatarstan/r1.js');
    // settled: the next round is the signature alone
    const again = good();
    await refreshMethodPacks({ allowed: true, fetchText: again.fetchText, wanted, wantedTag: 'none' });
    expect(again.asked).toEqual(['index.sig.json']);
    // a build that wants more looks again, at the same serial
    const later = good();
    expect(await refreshMethodPacks({ allowed: true, fetchText: later.fetchText, wanted: () => 'yes', wantedTag: 'tatarstan' })).toMatchObject({ taken: ['tatarstan'] });
  });

  it('a pack that is not wanted yet is not fetched, and is asked about at every round until it is', async () => {
    let answer: 'later' | 'yes' = 'later';
    const wanted = async () => answer;
    const first = good();
    expect(await refreshMethodPacks({ allowed: true, fetchText: first.fetchText, wanted })).toMatchObject({ taken: [], refused: { tatarstan: 'not yet: its correction list is not here' } });
    expect(first.asked).not.toContain('tatarstan/r1.js');
    const second = good();
    await refreshMethodPacks({ allowed: true, fetchText: second.fetchText, wanted });
    expect(second.asked).toContain('index.json');
    answer = 'yes';
    expect(await refreshMethodPacks({ allowed: true, fetchText: good().fetchText, wanted })).toMatchObject({ taken: ['tatarstan'] });
  });

  it('a pack that failed here is not asked about: nothing is fetched for it again, its list included', async () => {
    const moved = JSON.parse(VECTORS);
    moved.cases.find((c: { times: number[] | null }) => c.times).times[0] += 60_000;
    const vectors = JSON.stringify(moved);
    const text = indexOf({}, PACK, vectors);
    const files = { 'index.json': text, 'index.sig.json': signed(text), 'tatarstan/r1.js': PACK, 'tatarstan/r1.vectors.json': vectors };
    const wanted = jest.fn(() => 'yes' as const);
    await refreshMethodPacks({ allowed: true, fetchText: feed(files).fetchText, wanted });
    expect(wanted).toHaveBeenCalledTimes(1);
    // a new serial, the same bad pack
    const next = indexOf({ serial: 6 }, PACK, vectors);
    await refreshMethodPacks({ allowed: true, fetchText: feed({ ...files, 'index.json': next, 'index.sig.json': signed(next) }).fetchText, wanted });
    expect(wanted).toHaveBeenCalledTimes(1);
  });
});

describe('everything dropped', () => {
  it('waits for a round under way, so a pack it was taking goes too', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>(r => (release = r));
    const f = good();
    const slow = async (p: string) => {
      if (p === 'tatarstan/r1.js') await gate;
      return f.fetchText(p);
    };
    const round = refreshMethodPacks({ allowed: true, fetchText: slow });
    await new Promise(r => setTimeout(r, 20));
    const dropped = dropAllMethodPacks();
    release();
    await Promise.all([round, dropped]);
    expect(packFor('tatarstan')).toBeNull();
    expect(await AsyncStorage.getItem('methods.packs.v1.pack.tatarstan')).toBeNull();
    expect(JSON.parse((await AsyncStorage.getItem('methods.packs.v1.state'))!).held).toEqual({});
    // and what was dropped can be taken again
    expect(await refreshMethodPacks({ allowed: true, fetchText: good().fetchText })).toMatchObject({ taken: ['tatarstan'] });
  });
});

describe('at the next start', () => {
  const start = async () => {
    _resetMethodPacksForTests();
    await hydrateMethodPacks();
  };

  it('the pack is back without the feed, and gives the same times', async () => {
    await refreshMethodPacks({ allowed: true, fetchText: good().fetchText });
    const before = packFor('tatarstan')!.instants(packFor('tatarstan')!.places[0], 2027, 4, 9);
    await start();
    const pack = packFor('tatarstan')!;
    expect(pack).not.toBeNull();
    expect(pack.instants(pack.places[0], 2027, 4, 9)).toEqual(before);
  });

  it('it is tested again when the engine under the app has changed, and dropped if it fails there', async () => {
    await refreshMethodPacks({ allowed: true, fetchText: good().fetchText });
    const version = Object.getOwnPropertyDescriptor(Platform, 'Version');
    Object.defineProperty(Platform, 'Version', { configurable: true, get: () => 'another' });
    try {
      // passes again: kept, and marked as tested here
      await start();
      expect(packFor('tatarstan')).not.toBeNull();
      await methodPacksSettled();
      expect(JSON.parse((await AsyncStorage.getItem('methods.packs.v1.state'))!).held.tatarstan.testedOn).toContain('another');
      // on yet another engine its stored answers no longer hold (here: they were altered)
      const key = 'methods.packs.v1.pack.tatarstan';
      const stored = JSON.parse((await AsyncStorage.getItem(key))!);
      const v = JSON.parse(stored.vectors);
      v.cases.find((c: { times: number[] | null }) => c.times).times[2] += 60_000;
      await AsyncStorage.setItem(key, JSON.stringify({ ...stored, vectors: JSON.stringify(v) }));
      Object.defineProperty(Platform, 'Version', { configurable: true, get: () => 'a third' });
      await start();
      // held, until it is asked for: then run, tested on this engine, and found wanting
      expect(packHeld('tatarstan')).not.toBeNull();
      expect(packFor('tatarstan')).toBeNull();
      await methodPacksSettled();
      expect(packHeld('tatarstan')).toBeNull();
      expect(await AsyncStorage.getItem(key)).toBeNull();
    } finally {
      if (version) Object.defineProperty(Platform, 'Version', version);
    }
  });

  it('a start that died while loading a pack does not load it again, nor fetch it again', async () => {
    await refreshMethodPacks({ allowed: true, fetchText: good().fetchText });
    await AsyncStorage.setItem('methods.packs.v1.loading', `tatarstan:${sha(PACK)}`);
    await start();
    expect(packFor('tatarstan')).toBeNull();
    expect(await AsyncStorage.getItem('methods.packs.v1.loading')).toBeNull();
    const f = good();
    expect(await refreshMethodPacks({ allowed: true, fetchText: f.fetchText })).toMatchObject({ taken: [], refused: { tatarstan: 'the app stopped while it was being loaded' } });
    expect(f.asked).not.toContain('tatarstan/r1.js');
  });

  it('a start that died while a new pack was being tested does not fetch that pack again', async () => {
    // nothing held yet: the app died inside the round, with the pack's code running
    await AsyncStorage.setItem('methods.packs.v1.loading', `tatarstan:${sha(PACK)}`);
    await start();
    expect(await AsyncStorage.getItem('methods.packs.v1.loading')).toBeNull();
    const f = good();
    expect(await refreshMethodPacks({ allowed: true, fetchText: f.fetchText })).toMatchObject({ taken: [], refused: { tatarstan: 'the app stopped while it was being loaded' } });
    expect(f.asked).not.toContain('tatarstan/r1.js');
    expect(packFor('tatarstan')).toBeNull();
  });

  it('stopped once in the middle of a round’s test is forgiven — the phone kills apps — and the second time is not', async () => {
    const mark = `tatarstan:${sha(PACK)}:round`;
    await AsyncStorage.setItem('methods.packs.v1.loading', mark);
    await start();
    expect(await AsyncStorage.getItem('methods.packs.v1.loading')).toBeNull();
    // tried again, and it is fine: taken, and the strike forgotten
    expect(await refreshMethodPacks({ allowed: true, fetchText: good().fetchText })).toMatchObject({ taken: ['tatarstan'] });
    expect(JSON.parse((await AsyncStorage.getItem('methods.packs.v1.state'))!).strikes).toEqual({});

    await AsyncStorage.multiRemove(await AsyncStorage.getAllKeys());
    await AsyncStorage.setItem('methods.packs.v1.loading', mark);
    await start();
    await AsyncStorage.setItem('methods.packs.v1.loading', mark);
    await start();
    const f = good();
    expect(await refreshMethodPacks({ allowed: true, fetchText: f.fetchText })).toMatchObject({ taken: [], refused: { tatarstan: 'the app stopped while it was being loaded' } });
    expect(f.asked).not.toContain('tatarstan/r1.js');
  });

  it('a round leaves no mark behind it', async () => {
    await refreshMethodPacks({ allowed: true, fetchText: good().fetchText });
    expect(await AsyncStorage.getItem('methods.packs.v1.loading')).toBeNull();
  });

  it('a stored pack that is not the one that was taken is dropped; so is one this build has caught up with', async () => {
    await refreshMethodPacks({ allowed: true, fetchText: good().fetchText });
    const key = 'methods.packs.v1.pack.tatarstan';
    const stored = JSON.parse((await AsyncStorage.getItem(key))!);
    await AsyncStorage.setItem(key, JSON.stringify({ ...stored, sha256: 'f'.repeat(64) }));
    await start();
    expect(packFor('tatarstan')).toBeNull();

    await refreshMethodPacks({ allowed: true, fetchText: good().fetchText });
    expect(packFor('tatarstan')).not.toBeNull();
    // the app is updated to a build whose own Tatarstan is this revision (here: the record says the pack is revision 0)
    const state = JSON.parse((await AsyncStorage.getItem('methods.packs.v1.state'))!);
    state.held.tatarstan.revision = 0;
    await AsyncStorage.setItem('methods.packs.v1.state', JSON.stringify(state));
    await start();
    expect(packFor('tatarstan')).toBeNull();
  });

  it('storage that cannot be read is no packs, not a crash', async () => {
    await AsyncStorage.setItem('methods.packs.v1.state', '{not json');
    await start();
    expect(packFor('tatarstan')).toBeNull();
    expect(packFor('nowhere')).toBeNull();
  });
});

/**
 * Storage is not the feed (security review, Dec 2026). A stored pack is run
 * at every start, and what was checked there was one stored hash against
 * another; the storage is in Android's backup. Before a stored pack waits
 * to be run it is held again to the signed index it was taken under.
 */
describe('a stored pack is held to its signature again before it is run', () => {
  const K = 'methods.packs.v1.pack.tatarstan';
  const start = async () => {
    _resetMethodPacksForTests();
    await hydrateMethodPacks();
  };
  const take = async () => {
    await refreshMethodPacks({ allowed: true, fetchText: good().fetchText });
    return JSON.parse((await AsyncStorage.getItem(K))!) as Record<string, unknown>;
  };
  const ran = () => (globalThis as Record<string, unknown>).__packCodeRan;
  const OTHER = 'globalThis.__packCodeRan = true; var __mihrabPack = { default: null };';
  afterEach(() => {
    delete (globalThis as Record<string, unknown>).__packCodeRan;
  });

  it('keeps the signed index beside the pack', async () => {
    const stored = await take();
    expect(typeof stored.index).toBe('string');
    expect(stored.sig).toMatchObject({ alg: 'ed25519' });
  });

  it('other code put where the pack was is never run, and is removed', async () => {
    const stored = await take();
    await AsyncStorage.setItem(K, JSON.stringify({ ...stored, source: OTHER }));
    await start();
    expect(packFor('tatarstan')).toBeNull();
    expect(ran()).toBeUndefined();
    expect(await AsyncStorage.getItem(K)).toBeNull();
  });

  it('nor with an index of somebody else’s making beside it', async () => {
    const stored = await take();
    // an index that names the other code, signed with a key that is not ours, under our key's name
    const forged = indexOf({}, OTHER);
    const sig = { ...JSON.parse(signed(forged, generateKeyPairSync('ed25519'))), keyId: JSON.parse(signed(forged)).keyId };
    await AsyncStorage.setItem(K, JSON.stringify({ ...stored, source: OTHER, sha256: sha(OTHER), index: forged, sig }));
    const state = JSON.parse((await AsyncStorage.getItem('methods.packs.v1.state'))!);
    state.held.tatarstan.sha256 = sha(OTHER);
    await AsyncStorage.setItem('methods.packs.v1.state', JSON.stringify(state));
    await start();
    expect(packFor('tatarstan')).toBeNull();
    expect(ran()).toBeUndefined();
  });

  it('a pack an older build stored, with no index beside it, goes once and is taken again', async () => {
    const { index: _i, sig: _s, ...old } = await take();
    await AsyncStorage.setItem(K, JSON.stringify(old));
    await start();
    expect(packFor('tatarstan')).toBeNull();
    expect(await refreshMethodPacks({ allowed: true, fetchText: good().fetchText })).toMatchObject({ taken: ['tatarstan'] });
    await start();
    expect(packFor('tatarstan')?.revision).toBe(1);
  });
});

