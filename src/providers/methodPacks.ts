/**
 * METHOD PACKS — a newer revision of a method, taken from the feed.
 *
 * ── WHY ───────────────────────────────────────────────────────────────
 *
 * A method is code in this build (`*Method.ts`, copies of mihrab-methods').
 * When an authority's timetable shows the method needs to change — in
 * December 2026 Tatarstan's 2027 year had one evening the method put an
 * hour late — the fix was a new revision, and an installed app could only
 * say "update the app" and compute without a list until its owner did.
 *
 * mihrab-methods now publishes each method as a PACK: one file of plain
 * JavaScript, the method and its places, with a few hundred of its own
 * answers beside it (its docs/packs.md is the contract). This module takes
 * one when it is a higher revision than this build computes, and makes it
 * available to compute with.
 *
 * ── WHAT IT IS HELD TO ────────────────────────────────────────────────
 *
 * A pack is code that would compute someone's prayer times, so it is used
 * only after ALL of this, and the method this build was made with is never
 * removed — it is what computes whenever there is no pack, or a pack has
 * been dropped:
 *
 *   1. THE SIGNATURE. The index that names every pack by hash is signed
 *      with a key this app carries (`methodPackKeys`). Where the files were
 *      fetched from proves nothing; the signature is the trust.
 *   2. THE SERIAL only rises: an older signed index is refused.
 *   3. THE HASH of the pack and of its answers, against the index.
 *   4. IT IS WHAT IT SAYS: the pack's authority and revision are the
 *      index's.
 *   5. TESTED ON THIS DEVICE. Every one of its answers is run through it
 *      here and must come out the same, to the millisecond. The pack was
 *      certified on another JavaScript engine than the phone's; this is the
 *      one check made on the phone's own. It is made again when the engine
 *      changes (an update of the app or the system).
 *   6. WITHDRAWN packs (`revoked` in the index) are dropped.
 *   7. A CRASH while a pack is being loaded marks it bad: the next start is
 *      on the method this build was made with.
 *
 * A pack that fails 4 or 5 is remembered by its hash and not fetched again.
 *
 * ── WHO USES IT ───────────────────────────────────────────────────────
 *
 * This file takes, tests, keeps and offers packs (`packFor`). Whether the
 * reader allows it, which authorities compute with one, and the correction
 * list of the pack's revision are `methodPackUse.ts`.
 */
import { Platform } from 'react-native';
import AsyncStorage from '../storage/appStorage';
import { METHODS_PACKS_BASE_URL } from '../config/datasets';
import { sha256HexInSteps } from '../utils/sha256';
import { noted, quiet } from '../utils/quiet';
import { METHOD_REVISION } from './methodRevisions';
import { methodPackIndexSigned } from './methodPackKeys';
import { packNeedsExtraList } from './methodPackCompute';
import type { MethodPack, PackAsr, PackPlace, PackTimes } from './methodPackCompute';

export type { MethodPack, PackAsr, PackPlace, PackTimes };

export type PackEntry = { revision: number; pack: string; sha256: string; bytes: number; vectors: string; vectorsSha256: string; cases: number };
export type PackIndex = { v: 1; serial: number; global: string; packs: Record<string, PackEntry>; revoked: { authority: string; revision: number }[] };

type Authority = keyof typeof METHOD_REVISION;
const KNOWN = Object.keys(METHOD_REVISION) as Authority[];
const isKnown = (a: string): a is Authority => Object.prototype.hasOwnProperty.call(METHOD_REVISION, a);

/** A pack larger than this is not one of ours (the largest, Diyanet's with its places, is 1.4 MB). */
export const MAX_PACK_BYTES = 4 * 1024 * 1024;
const KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

const STATE_KEY = 'methods.packs.v1.state';
const PACK_KEY = (a: string) => `methods.packs.v1.pack.${a}`;
/** Where the correction lists of a held pack's revision are kept (`methodPackUse.ts` writes them): gone with the pack. */
export const METHOD_PACK_LIST_KEY = (a: string) => `methods.packs.v1.list.${a}`;
/**
 * While a pack's code is being run for the first time in a start:
 * `<authority>:<its hash>`, and `:round` after it when it is a pack being
 * tested in a round with the feed rather than one held, loaded at start.
 */
const LOADING_KEY = 'methods.packs.v1.loading';
/** What a start reads to know whether there is anything of packs to bring back (`methodPackUse.ts` reads them with its own, in one go). */
export const METHOD_PACKS_START_KEYS = [STATE_KEY, LOADING_KEY] as const;
/** Whether those two say there is: a pack held, or a start that died with one loading. */
export function methodPacksToBringBack(state: string | null | undefined, loading: string | null | undefined): boolean {
  if (loading) return true;
  if (!state) return false;
  try {
    const held = (JSON.parse(state) as Partial<State>).held;
    return !!held && Object.keys(held).length > 0;
  } catch {
    return false;
  }
}

/** `extra`: the pack named a second list ('asr' among its `extraColumns`) when it was taken — it computes only with that list too. */
type Held = { revision: number; sha256: string; testedOn: string; extra?: boolean };
type State = {
  /** The serial of the last index taken. */
  serial: number;
  held: Partial<Record<Authority, Held>>;
  /** Packs that failed on this device, by hash: why. Not fetched again. */
  bad: Record<string, string>;
  /**
   * The serial at which there was nothing left to fetch: every pack the
   * index offered this build was taken or refused for good. A round that
   * finds the signature still naming this serial asks for nothing more.
   */
  settled?: number;
  /** What that was settled for (`settleTag`): another build, or another answer to what is wanted, looks again. */
  settledFor?: string;
  /**
   * Packs, by hash, that the app stopped once while testing: tried once
   * more, and bad at the second time. Stopping there once is as likely the
   * phone's doing (the app put away and killed mid-round) as the pack's.
   */
  strikes?: Record<string, number>;
};
/**
 * `index` and `sig` are the signed index the pack was taken under, kept
 * beside it so that what is stored can be held to a signature again before
 * it is run (`storedAsSigned`). A pack an older build stored has neither.
 */
type Stored = { revision: number; sha256: string; global: string; source: string; vectors: string; index?: string; sig?: unknown };

const fresh = (): State => ({ serial: 0, held: {}, bad: {} });
const inUse = new Map<Authority, MethodPack>();
/**
 * Packs this device holds that have not been run since the start: read
 * from storage, their code not yet evaluated. A pack is run the first time
 * its authority's times are asked for (`packFor`), not at the start: nearly
 * every reader computes with one authority, and Diyanet's pack alone — its
 * 8,318 places — is a tenth of a second of the engine to run (measured on
 * an emulator), which no reader of another authority should wait for.
 */
const waiting = new Map<Authority, { raw: string; held: Held }>();
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(l => l());

/** Listen for a pack being taken or dropped. */
export function onMethodPacksChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The pack to compute `authority` with, or null: compute with the method
 * this build was made with. Only ever a HIGHER revision than the build's.
 */
export function packFor(authority: string): MethodPack | null {
  if (!isKnown(authority)) return null;
  return inUse.get(authority) ?? (waiting.has(authority) ? run(authority) : null);
}

/**
 * What this device holds for an authority, without running it: the
 * revision, which file, and whether it named a second list when taken.
 * Null: nothing held — the build's method computes.
 */
export function packHeld(authority: string): { revision: number; sha256: string; extra: boolean } | null {
  if (!isKnown(authority)) return null;
  const w = waiting.get(authority);
  if (w) return { revision: w.held.revision, sha256: w.held.sha256, extra: w.held.extra === true };
  const pack = inUse.get(authority);
  const held = pack && heldNow.get(authority);
  return pack && held ? { revision: pack.revision, sha256: held.sha256, extra: held.extra === true } : null;
}
/** What `state.held` says of the packs in `inUse`, kept beside them for `packHeld`. */
const heldNow = new Map<Authority, Held>();

/**
 * Run a pack held since before this start, now that its authority is asked
 * for. In the middle of computing a day, so nothing here waits: the mark
 * that a pack's code is running is written before it runs (the app's store
 * writes at once on a phone — `appStorage.ts`), and what follows a failure
 * is left to finish by itself, the build's method computing meanwhile.
 */
function run(a: Authority): MethodPack | null {
  const w = waiting.get(a);
  if (!w) return null;
  waiting.delete(a);
  const { raw, held } = w;
  let stored: Stored | null = null;
  try {
    stored = JSON.parse(raw) as Stored | null;
  } catch {
    stored = null;
  }
  // What is kept is not the pack held (lost, or damaged where it lies): gone, with nothing held against the pack itself.
  if (!stored || stored.sha256 !== held.sha256 || stored.revision !== held.revision || typeof stored.source !== 'string') {
    void settle(a, held.sha256, s => drop(s, a)).then(changed);
    return null;
  }
  void AsyncStorage.setItem(LOADING_KEY, `${a}:${held.sha256}`).catch(noted('providers/methodPacks'));
  let pack: MethodPack | null = null;
  let why: string | null = null;
  let tested = false;
  try {
    pack = evaluatePack(stored.source, stored.global);
    why = !pack ? 'it could not be run' : pack.authority !== a || pack.revision !== held.revision ? 'it is not the pack it was stored as' : null;
    // Tested on another engine than this one: tested again before it computes anything.
    if (!why && pack && held.testedOn !== engineId()) {
      why = selfTest(pack, stored.vectors, { authority: a, revision: held.revision, cases: countCases(stored.vectors) });
      tested = !why;
    }
  } catch {
    why = 'it could not be run';
  }
  void AsyncStorage.removeItem(LOADING_KEY).catch(noted('providers/methodPacks'));
  if (why || !pack) {
    // …and whoever computes with packs is told, once it is written down: this one is gone.
    void settle(a, held.sha256, s => drop(s, a, why ?? 'it could not be run')).then(changed);
    return null;
  }
  inUse.set(a, pack);
  heldNow.set(a, held);
  if (tested) {
    const engine = engineId();
    void settle(a, held.sha256, s => {
      s.held[a] = { ...s.held[a]!, testedOn: engine };
    });
  }
  return pack;
}

/**
 * A pack that was run and names a second list, where what was written down
 * when it was taken does not say so: said now, and kept, so that it computes
 * only once that list is here (`methodPackUse.ts`).
 */
export function notePackNamesSecondList(authority: string): void {
  if (!isKnown(authority)) return;
  const held = heldNow.get(authority);
  if (!held || held.extra === true) return;
  const next = { ...held, extra: true };
  heldNow.set(authority, next);
  void settle(authority, held.sha256, s => {
    s.held[authority] = { ...s.held[authority]!, extra: true };
  });
  changed();
}

/** Write down what running a held pack came to — if it is still the pack held. */
function settle(a: Authority, sha256: string, change: (state: State) => void | Promise<void>): Promise<void> {
  // One after another, and after them whatever drops every pack (`dropAllMethodPacks`).
  settling = settling.then(async () => {
    try {
      const state = await readState();
      if (state.held[a]?.sha256 !== sha256) return;
      await change(state);
      await writeState(state);
    } catch (e) {
      quiet('providers/methodPacks', e);
    }
  });
  return settling;
}
let settling: Promise<void> = Promise.resolve();
/** What running a held pack came to has been written down (tests; and before every pack is dropped). */
export function methodPacksSettled(): Promise<void> {
  return settling;
}

/**
 * The JavaScript engine the tests were run on: a pack tested on one is
 * tested again on another. Hermes names its release; the system's version
 * stands for everything else that can change under the app.
 */
export function engineId(): string {
  const hermes = (globalThis as { HermesInternal?: { getRuntimeProperties?: () => Record<string, unknown> } }).HermesInternal;
  let release = 'js';
  try {
    release = String(hermes?.getRuntimeProperties?.()['OSS Release Version'] ?? (hermes ? 'hermes' : 'js'));
  } catch {
    release = 'hermes';
  }
  return `${Platform.OS}:${String(Platform.Version ?? '')}:${release}`;
}

/**
 * Run a pack's code and take the pack it leaves. Null for anything that is
 * not a pack of the shape this build reads. The code is only ever a file a
 * signed index names by hash; see the head of this file.
 */
let runsCode: boolean | undefined;
/**
 * Whether this engine runs code it is handed as text. Hermes does. The
 * browser and the Windows/Linux app do not, on purpose: their page forbids
 * it (`script-src` without 'unsafe-eval', desktop/web/index.html), and that
 * stays — they take a new build by themselves instead. Where it cannot be
 * done, packs are off: nothing is fetched, and no pack is called bad for it.
 */
export function engineRunsPacks(): boolean {
  if (runsCode === undefined) {
    // The browser and the Windows/Linux app: not even asked, since asking is
    // itself a breach of the page's policy, reported in its console.
    if (Platform.OS === 'web') return (runsCode = false);
    try {
      // eslint-disable-next-line no-new-func -- the question is whether the engine allows it
      runsCode = new Function('return 7;')() === 7;
    } catch {
      runsCode = false;
    }
  }
  return runsCode;
}

export function evaluatePack(source: string, global: string): MethodPack | null {
  if (!/^[A-Za-z_$][\w$]*$/.test(global)) return null;
  try {
    // eslint-disable-next-line no-new-func -- the one place code from the feed is run; held to a signed hash first
    const made = new Function(`${source}\n;return ${global}.default;`)() as Partial<MethodPack> | null | undefined;
    if (!made || typeof made !== 'object') return null;
    if (made.v !== 1 || typeof made.authority !== 'string' || typeof made.revision !== 'number') return null;
    if (!Array.isArray(made.places) || made.places.length === 0) return null;
    if (typeof made.instants !== 'function' || typeof made.extra !== 'function' || typeof made.clock !== 'function') return null;
    return made as MethodPack;
  } catch {
    return null;
  }
}

type Case = { key: string; date: [number, number, number]; asr: PackAsr; times: number[] | null; printedAsr?: boolean };

/**
 * Every answer the pack came with, through the pack, on this device: null
 * when all are the same to the millisecond, else the first that is not.
 * The answers also bound what a pack may give at all: six finite instants
 * within two days of the date. Not their order: a timetable's own
 * convention can put Fajr after sunrise (Islamsk Råd Norge's north, through
 * the light nights), and the answers are the timetable's.
 */
export function selfTest(pack: MethodPack, vectorsText: string, expect: { authority: string; revision: number; cases: number }): string | null {
  let v: { v?: unknown; authority?: unknown; revision?: unknown; cases?: Case[] };
  try {
    v = JSON.parse(vectorsText);
  } catch {
    return 'its answers could not be read';
  }
  if (v.v !== 1 || v.authority !== expect.authority || v.revision !== expect.revision) return 'its answers are for another pack';
  if (!Array.isArray(v.cases) || v.cases.length !== expect.cases || v.cases.length < 50) return 'its answers are not the number the index names';
  const places = new Map(pack.places.map(p => [p.key, p]));
  let withTimes = 0;
  for (const c of v.cases) {
    const place = places.get(c.key);
    const at = `${c.key} ${c.date?.join('-')} ${c.asr}`;
    if (!place) return `no place ${c.key}`;
    let got: ReturnType<MethodPack['instants']>;
    try {
      got = pack.instants(place, c.date[0], c.date[1], c.date[2], c.asr);
    } catch (e) {
      return `${at}: it threw (${String((e as Error)?.message ?? e).slice(0, 80)})`;
    }
    if (c.times === null) {
      if (got !== null) return `${at}: times where there are none`;
      continue;
    }
    if (!got) return `${at}: no times`;
    const day = Date.UTC(c.date[0], c.date[1], c.date[2]);
    for (const [i, key] of KEYS.entries()) {
      const t = got.times[key];
      if (t !== c.times[i]) return `${at}: ${key} is ${t}, not ${c.times[i]}`;
      if (!Number.isFinite(t) || Math.abs(t - day) > 2 * 86_400_000) return `${at}: ${key} is not a time of that day`;
    }
    if (got.printedAsr !== c.printedAsr) return `${at}: which Asr it is`;
    withTimes++;
  }
  return withTimes > 0 ? null : 'none of its answers has times';
}

/** An index's text as an index of the shape this build reads, or null. */
export function parseIndex(text: string): PackIndex | null {
  try {
    const x = JSON.parse(text) as Partial<PackIndex>;
    if (!x || x.v !== 1 || typeof x.serial !== 'number' || !Number.isInteger(x.serial) || x.serial < 1) return null;
    if (typeof x.global !== 'string' || !x.packs || typeof x.packs !== 'object' || !Array.isArray(x.revoked)) return null;
    for (const e of Object.values(x.packs)) {
      if (!e || typeof e.revision !== 'number' || typeof e.bytes !== 'number') return null;
      if (!/^[0-9a-f]{64}$/.test(String(e.sha256)) || !/^[0-9a-f]{64}$/.test(String(e.vectorsSha256))) return null;
      // names inside packs/, never a path out of it
      if (!/^[a-z]+\/r\d+\.js$/.test(String(e.pack)) || !/^[a-z]+\/r\d+\.vectors\.json$/.test(String(e.vectors))) return null;
    }
    return x as PackIndex;
  } catch {
    return null;
  }
}

async function readState(): Promise<State> {
  try {
    const raw = await AsyncStorage.getItem(STATE_KEY);
    if (!raw) return fresh();
    const s = JSON.parse(raw) as Partial<State>;
    return {
      serial: typeof s.serial === 'number' ? s.serial : 0,
      held: s.held ?? {},
      bad: s.bad ?? {},
      settled: typeof s.settled === 'number' ? s.settled : undefined,
      settledFor: typeof s.settledFor === 'string' ? s.settledFor : undefined,
      strikes: s.strikes && typeof s.strikes === 'object' ? s.strikes : undefined,
    };
  } catch {
    return fresh();
  }
}
const writeState = (s: State) => AsyncStorage.setItem(STATE_KEY, JSON.stringify(s));

async function drop(state: State, a: Authority, why?: string): Promise<void> {
  const held = state.held[a];
  if (held && why) state.bad[held.sha256] = why;
  delete state.held[a];
  // What the index offers is to be looked at again (a pack lost from storage is fetched again).
  delete state.settled;
  const ran = inUse.delete(a);
  const was = waiting.delete(a) || ran;
  heldNow.delete(a);
  await AsyncStorage.removeItem(PACK_KEY(a)).catch(noted('providers/methodPacks'));
  // Its lists were for its revision alone: nothing reads them again.
  await AsyncStorage.removeItem(METHOD_PACK_LIST_KEY(a)).catch(noted('providers/methodPacks'));
  if (was) changed();
}

/**
 * Is the stored pack still the one a signed index names?
 *
 * A pack is run at every start from the app's storage, and what was checked
 * there was one stored hash against another: the source itself was hashed
 * and held to the signature only on the day it was fetched. Storage is not
 * the feed. It is in Android's backup and goes to a new phone with it, so
 * whoever can alter a backup, or the storage itself, could put code of
 * their own where the pack was and have it run (security review, Dec 2026).
 *
 * So before a stored pack waits to be run: the index kept beside it must
 * carry a signature of one of this build's keys, name this pack for this
 * authority at this revision, and the stored source must hash to what that
 * index says. Anything else is dropped (not marked bad: the real file may
 * be perfectly good) and the next round fetches it again. A pack stored by
 * a build from before this check has no index beside it, and goes the same
 * way once.
 */
async function storedAsSigned(a: Authority, raw: string, held: Held): Promise<boolean> {
  try {
    const stored = JSON.parse(raw) as Stored | null;
    if (!stored || typeof stored.source !== 'string' || typeof stored.index !== 'string') return false;
    if (!methodPackIndexSigned(stored.index, stored.sig)) return false;
    const index = parseIndex(stored.index);
    const e = index && Object.prototype.hasOwnProperty.call(index.packs, a) ? index.packs[a] : null;
    if (!index || !e || index.global !== stored.global) return false;
    if (e.sha256 !== held.sha256 || e.revision !== held.revision) return false;
    return (await sha256HexInSteps(stored.source)) === e.sha256;
  } catch {
    return false;
  }
}

let hydration: Promise<void> | null = null;

/**
 * Bring the packs this device has taken back within reach. Once a start,
 * off the first frame: until it has run, `packFor` is null and the built-in
 * methods compute. No pack's code is run here — each is read from storage
 * and waits (`waiting`) for the first time asked of its authority.
 */
export function hydrateMethodPacks(): Promise<void> {
  hydration ??= (async () => {
    if (!engineRunsPacks()) return;
    const state = await readState();
    let dirty = false;
    // The last start did not finish running a pack's code — one it held, or
    // one it was testing: that pack is not run again.
    const stuck = await AsyncStorage.getItem(LOADING_KEY).catch(noted('providers/methodPacks', null));
    if (stuck) {
      const [a, hash, where] = stuck.split(':');
      const why = 'the app stopped while it was being loaded';
      const named = !!hash && /^[0-9a-f]{64}$/.test(hash);
      // In a round, the first time is forgiven (see `strikes`); a pack held
      // and loaded at start is not: nothing may stand between the reader
      // and the app opening.
      const strikes = named && where === 'round' ? (state.strikes?.[hash] ?? 0) + 1 : 2;
      if (named && strikes < 2) {
        state.strikes = { ...state.strikes, [hash]: strikes };
        delete state.settled;
      } else {
        if (named) {
          state.bad[hash] = why;
          if (state.strikes) delete state.strikes[hash];
        }
        const known = a !== undefined && isKnown(a) ? a : undefined;
        const held = known && state.held[known];
        if (known && held && (!hash || held.sha256 === hash)) await drop(state, known, why);
      }
      dirty = true;
      await AsyncStorage.removeItem(LOADING_KEY).catch(noted('providers/methodPacks'));
    }
    for (const a of KNOWN) {
      const held = state.held[a];
      if (!held) continue;
      // This build has caught up with the pack, or passed it: the build's own method computes.
      if (held.revision <= METHOD_REVISION[a]) {
        await drop(state, a);
        dirty = true;
        continue;
      }
      // As it is kept, unread: a megabyte of code inside a line of JSON is
      // not parsed at a start that may never ask for it.
      const raw = await AsyncStorage.getItem(PACK_KEY(a)).catch(noted('providers/methodPacks', null));
      if (!raw) {
        await drop(state, a);
        dirty = true;
        continue;
      }
      // Held, and not run yet: run when its authority is first asked for (`packFor`).
      if (!(await storedAsSigned(a, raw, held))) {
        await drop(state, a);
        dirty = true;
        continue;
      }
      waiting.set(a, { raw, held });
    }
    if (dirty) await writeState(state).catch(noted('providers/methodPacks'));
    if (inUse.size || waiting.size) changed();
  })().catch(e => quiet('providers/methodPacks', e));
  return hydration;
}

/**
 * Every pack this device holds, gone: from use and from storage. For a
 * reader who switches method updates off — off means nothing that was
 * downloaded computes, or is kept. What failed here stays remembered.
 */
export async function dropAllMethodPacks(): Promise<void> {
  // A round in flight may be about to take one: after it, so that nothing it takes outlives this.
  await round?.catch(noted('providers/methodPacks'));
  await hydration?.catch(noted('providers/methodPacks'));
  await settling;
  const state = await readState();
  const held = KNOWN.filter(a => state.held[a]);
  if (!held.length && !inUse.size && !waiting.size) return;
  const had = inUse.size > 0 || waiting.size > 0;
  inUse.clear();
  waiting.clear();
  heldNow.clear();
  for (const a of held) delete state.held[a];
  delete state.settled;
  await Promise.all(held.map(a => AsyncStorage.removeItem(PACK_KEY(a)).catch(noted('providers/methodPacks'))));
  await writeState(state).catch(noted('providers/methodPacks'));
  // A later switch back on starts from storage again.
  hydration = null;
  if (had) changed();
}

function countCases(vectorsText: string): number {
  try {
    const c = (JSON.parse(vectorsText) as { cases?: unknown[] }).cases;
    return Array.isArray(c) ? c.length : -1;
  } catch {
    return -1;
  }
}

export type RefreshResult =
  | { status: 'off' | 'unreachable' | 'unsigned' | 'unreadable' | 'older' }
  | { status: 'read'; serial: number; taken: string[]; dropped: string[]; refused: Record<string, string> };

export type RefreshOptions = {
  /** False where the user has not agreed to the app taking code (F-Droid), or has switched it off. */
  allowed: boolean;
  /**
   * Whether a pack on offer is to be taken, asked once the index is trusted
   * and before the pack is fetched: 'yes'; 'no' — not one this build
   * computes with, and not to be asked about again; 'later' — not yet (its
   * correction list is not here), ask at the next round. Without it every
   * pack newer than the build's method is taken.
   */
  wanted?: (authority: string, revision: number) => Promise<'yes' | 'no' | 'later'> | 'yes' | 'no' | 'later';
  /** What `wanted` answers 'no' by, as a short text: a round settled under another is not settled. */
  wantedTag?: string;
  /** The text at a path under the packs' address, or null when it cannot be had. */
  fetchText?: (path: string) => Promise<string | null>;
};

async function fetchFromFeed(path: string): Promise<string | null> {
  try {
    const res = await fetch(`${METHODS_PACKS_BASE_URL}/${path}`, { headers: { 'cache-control': 'no-cache' } });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

let round: Promise<RefreshResult> | null = null;

/**
 * One round with the feed: read the signed index, drop what it withdraws,
 * and take each pack that is a higher revision than this build computes —
 * after every check at the head of this file. Never throws, and a round
 * that fails anywhere leaves what the device has as it was.
 */
export function refreshMethodPacks(opts: RefreshOptions): Promise<RefreshResult> {
  if (!opts.allowed || !engineRunsPacks()) return Promise.resolve({ status: 'off' });
  round ??= refreshOnce(opts.fetchText ?? fetchFromFeed, opts)
    .catch((e): RefreshResult => {
      quiet('providers/methodPacks', e);
      return { status: 'unreachable' };
    })
    .finally(() => {
      round = null;
    });
  return round;
}

/** What a settled round was settled for: this build's own revisions, and what is wanted. */
const settleTag = (opts: RefreshOptions) => `${KNOWN.map(a => METHOD_REVISION[a]).join('.')}|${opts.wantedTag ?? ''}`;

async function refreshOnce(fetchText: (path: string) => Promise<string | null>, opts: RefreshOptions): Promise<RefreshResult> {
  await hydrateMethodPacks();
  const tag = settleTag(opts);
  // The signature first: it is a few hundred bytes and names the serial, so
  // on the many rounds where nothing is new it is the only request made.
  const sigText = await fetchText('index.sig.json');
  if (sigText === null) return { status: 'unreachable' };
  let sig: unknown = null;
  try {
    sig = JSON.parse(sigText);
  } catch {
    sig = null;
  }
  // After what running a held pack came to has been written down: a pack just found gone is to be fetched again.
  await settling;
  const state = await readState();
  const named = (sig as { serial?: unknown } | null)?.serial;
  if (typeof named === 'number') {
    // 2. the serial only rises (said again of the index itself, below)
    if (named < state.serial) return { status: 'older' };
    if (named === state.serial && state.settled === named && state.settledFor === tag) return { status: 'read', serial: named, taken: [], dropped: [], refused: {} };
  }
  const indexText = await fetchText('index.json');
  if (indexText === null) return { status: 'unreachable' };
  // 1. the signature, over exactly the text that was fetched
  if (!methodPackIndexSigned(indexText, sig)) return { status: 'unsigned' };
  const index = parseIndex(indexText);
  if (!index) return { status: 'unreadable' };
  // 2. the serial only rises
  if (index.serial < state.serial) return { status: 'older' };

  const taken: string[] = [];
  const dropped: string[] = [];
  const refused: Record<string, string> = {};
  // Whether a later round could still take something this index offers.
  let pending = false;
  // 6. withdrawn
  for (const r of index.revoked) {
    if (!r || !isKnown(r.authority)) continue;
    const held = state.held[r.authority];
    if (held && held.revision === r.revision) {
      await drop(state, r.authority, 'withdrawn');
      dropped.push(r.authority);
    }
  }
  const withdrawn = (a: string, revision: number) => index.revoked.some(r => r && r.authority === a && r.revision === revision);
  const engine = engineId();
  for (const a of KNOWN) {
    const e = index.packs[a];
    if (!e || e.revision <= METHOD_REVISION[a] || withdrawn(a, e.revision)) continue;
    if (state.held[a]?.sha256 === e.sha256) continue;
    const was = state.bad[e.sha256];
    if (was) {
      refused[a] = was;
      continue;
    }
    if (e.bytes > MAX_PACK_BYTES || !e.pack.startsWith(`${a}/`) || !e.vectors.startsWith(`${a}/`)) {
      refused[a] = 'not a pack this build takes';
      continue;
    }
    if (opts.wanted) {
      const want = await opts.wanted(a, e.revision);
      if (want === 'no') continue;
      if (want !== 'yes') {
        refused[a] = 'not yet: its correction list is not here';
        pending = true;
        continue;
      }
    }
    const [source, vectors] = await Promise.all([fetchText(e.pack), fetchText(e.vectors)]);
    if (source === null || vectors === null) {
      refused[a] = 'could not be fetched';
      pending = true;
      continue;
    }
    // 3. the hashes. A file that is not the one named is not judged: it may be a copy on its way.
    // In steps, the thread given back between them: Diyanet's pack is more than a megabyte.
    if ((await sha256HexInSteps(source)) !== e.sha256 || (await sha256HexInSteps(vectors)) !== e.vectorsSha256) {
      refused[a] = 'not the file the index names';
      pending = true;
      continue;
    }
    // 4 and 5: what it says it is, and its own answers on this device.
    // 7: marked while its code runs, so a start after the app died here does not fetch and run it again.
    await AsyncStorage.setItem(LOADING_KEY, `${a}:${e.sha256}:round`);
    const pack = evaluatePack(source, index.global);
    const why = !pack
      ? 'it could not be run'
      : pack.authority !== a || pack.revision !== e.revision
        ? 'it is not the pack the index names'
        : selfTest(pack, vectors, { authority: a, revision: e.revision, cases: e.cases });
    await AsyncStorage.removeItem(LOADING_KEY).catch(noted('providers/methodPacks'));
    if (why || !pack) {
      const said = why ?? 'it could not be run';
      state.bad[e.sha256] = said;
      refused[a] = said;
      continue;
    }
    const stored: Stored = { revision: e.revision, sha256: e.sha256, global: index.global, source, vectors, index: indexText, sig };
    await AsyncStorage.setItem(PACK_KEY(a), JSON.stringify(stored));
    state.held[a] = { revision: e.revision, sha256: e.sha256, testedOn: engine, ...(packNeedsExtraList(pack) ? { extra: true } : {}) };
    if (state.strikes) delete state.strikes[e.sha256];
    waiting.delete(a);
    inUse.set(a, pack);
    heldNow.set(a, state.held[a]!);
    taken.push(a);
  }
  state.serial = index.serial;
  if (pending) delete state.settled;
  else {
    state.settled = index.serial;
    state.settledFor = tag;
  }
  await writeState(state);
  if (taken.length) changed();
  return { status: 'read', serial: index.serial, taken, dropped, refused };
}

/** Tests. */
export function _resetMethodPacksForTests(): void {
  inUse.clear();
  waiting.clear();
  heldNow.clear();
  settling = Promise.resolve();
  hydration = null;
  round = null;
  runsCode = undefined;
}
