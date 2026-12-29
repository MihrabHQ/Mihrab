/**
 * COMPUTING WITH A METHOD PACK.
 *
 * `methodPacks.ts` takes a newer revision of a method from the feed and
 * holds it to its signature and its own answers. This file decides whether
 * a pack computes anyone's prayer times, and gives the times when it does.
 *
 * ── WHEN A PACK COMPUTES ──────────────────────────────────────────────
 *
 * All of these, or the method this build was made with computes, exactly
 * as it did before packs existed:
 *
 *   1. THE READER ALLOWS IT (`methodPacksAllowed`). On by default, and a
 *      switch under Settings › Prayer times; off by default in the F-Droid
 *      build, whose inclusion policy asks for the reader's own yes before
 *      an app downloads code F-Droid has not built. The answer is this
 *      device's: it is kept outside the settings that sync carries, so a
 *      yes on one phone is never a yes on another.
 *   2. THE AUTHORITY IS ONE A PACK CAN STAND IN FOR (`PACK_ASR`): one
 *      whose times here are its method at a listed place's point, then its
 *      correction list — every authority the app computes by its own
 *      method. `__tests__/methodPackEquivalence.test.ts` holds each of them
 *      to that — the pack of this build's own revision against the build's
 *      method, through the app's own source, at every place it lists — and
 *      an authority is on the list only at no difference at all.
 *   3. THE PACK'S OWN CORRECTION LIST IS HERE. A list belongs to one
 *      revision: its entries are the minutes that revision's method misses
 *      by. The list for the pack's revision is taken from the feed, held
 *      to what certification.json names, and kept beside the build's own —
 *      never in its place. A pack is not even fetched until its list is in
 *      hand: a method and its list are certified together, and what
 *      computes meanwhile — the build's method with the build's list, or
 *      the pack of the revision before with its own — is a known quantity
 *      that a half-arrived revision must not displace.
 *      Where the timetable prints a second Asr (Wifaqul Ulama's Shafi'i,
 *      the ACJU's Hanafi) the pack says so (`extraColumns`), and that Asr's
 *      own list, of the same revision, is part of this: without both the
 *      pack is not fetched, and does not compute.
 *   4. THE POINT IS ONE OF THE PACK'S PLACES. A pack computes at the
 *      places it lists. A reader's own spot between them is the build's
 *      method, as before.
 *
 * ── WHAT A PACK CARRIES BEYOND "THE METHOD AT A POINT" ───────────────
 *
 * Nine authorities need more than that, and each has it from the pack or
 * keeps it here, where it is no part of the method:
 *
 *   • Sweden, Diyanet and IGGÖ — one method under three lists, computed
 *     along their own path (`diyanetMethod.ts`). The pack's places carry
 *     the districts' point per prayer and Isha's angle; the path asks the
 *     pack of the list the place is on, and writes the day on the place's
 *     clock as it always has. The pack walks the method's summer rules on
 *     the clock its place's table is printed in; the build, where it does
 *     not know a far place's zone, on the phone's — for a reader who is at
 *     the place the two are one clock.
 *   • Bulgaria, the Maldives and Sri Lanka — a table printed again every
 *     year. Which year's entries stand for the others, and whether by the
 *     day of the year or the month and day, is the pack's to say
 *     (`repeats`), since a list is written for one revision's year.
 *   • Wifaqul Ulama and Sri Lanka — a second Asr with a list of its own
 *     (3, above).
 *   • Iran — the sheets' sunset and midnight are no times the app shows;
 *     its six are the method at a capital's point and the list.
 *   • Jamia Banuri Town — its page prints the zenith and no Dhuhr; the
 *     minute after it is the app's Dhuhr, added here to the pack's zenith
 *     as to the build's (`localAdhan.ts`).
 */
import AsyncStorage from '../storage/appStorage';
import { METHODS_CORRECTIONS_BASE_URL } from '../config/datasets';
import { httpUserAgent } from '../config/httpIdentity';
import { Platform } from 'react-native';
import { readAndroidDistribution } from '../distribution';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { noted, quiet } from '../utils/quiet';
import {
  dropAllMethodPacks,
  engineRunsPacks,
  hydrateMethodPacks,
  METHOD_PACK_LIST_KEY,
  METHOD_PACKS_START_KEYS,
  methodPacksToBringBack,
  notePackNamesSecondList,
  onMethodPacksChange,
  packFor,
  packHeld,
  refreshMethodPacks,
  type RefreshOptions,
  type RefreshResult,
} from './methodPacks';
import {
  packPlaces,
  packUse,
  setPackUse,
  type MethodPack,
  type PackList,
  type PackReady,
  type PackUse,
} from './methodPackCompute';
export { packInstants, packListInUse, packRepeatsInUse, packRevisionInUse, packUseKey, type PackInstants } from './methodPackCompute';
import { packNeedsExtraList } from './methodPackCompute';
import {
  indexCorrections,
  isCorrections,
  summarize,
  type CorrectionAuthority,
  type Corrections,
  type CorrectionsSummary,
} from './swedenCorrections';


/**
 * The authorities a pack can stand in for, and which Asr the app gives a
 * reader there: the school's ('school': one shadow length, or two for a
 * Hanafi reader, the list moving only the one the timetable prints), or the
 * one the timetable prints whatever the school ('printed').
 */
export const PACK_ASR: Partial<Record<CorrectionAuthority, 'school' | 'printed'>> = {
  morocco: 'school',
  algeria: 'school',
  indonesia: 'school',
  tatarstan: 'printed',
  cdum: 'printed',
  albania: 'school',
  egypt: 'school',
  kuwait: 'school',
  qatar: 'school',
  jordan: 'school',
  kazakhstan: 'printed',
  brunei: 'school',
  uae: 'school',
  tunisia: 'school',
  saudi: 'school',
  norway: 'printed',
  oman: 'school',
  mjc: 'school',
  // One method under three lists, computed along their own path (`diyanetMethod.ts`).
  sweden: 'school',
  diyanet: 'school',
  iggo: 'school',
  // A table printed again every year: the pack says which year's entries stand for the others.
  bulgaria: 'school',
  maldives: 'school',
  // A second Asr with a list of its own, which a pack computes only with.
  srilanka: 'school',
  wifaq: 'school',
  tehran: 'school',
  banuri: 'school',
};
const CAPABLE = Object.keys(PACK_ASR) as CorrectionAuthority[];
const isCapable = (a: string): a is CorrectionAuthority => Object.prototype.hasOwnProperty.call(PACK_ASR, a);
/** Which authorities a pack is wanted for: a round settled under another answer looks again (`methodPacks.ts`). */
const WANTED_TAG = CAPABLE.join(',');

const ALLOWED_KEY = 'methods.packs.v1.allowed';
const LIST_KEY = METHOD_PACK_LIST_KEY;

type List = PackList;
type Use = PackUse;

/** null: not read yet — nothing is allowed, and nothing is dropped. */
let allowed: boolean | null = null;
const lists = new Map<CorrectionAuthority, List>();
/** The second Asr's lists, for the packs whose timetable prints one (`packNeedsExtraList`): by the same rules as `lists`. */
const extras = new Map<CorrectionAuthority, List>();
/** Lists fetched in the round under way, for packs it may take; kept (`lists`, `extras`, storage) only for a pack it did take. */
const incoming = new Map<CorrectionAuthority, List & { raw: Corrections; extra?: List & { raw: Corrections } }>();
const listeners = new Set<() => void>();
/** Counts the changes to what computes. */
let generation = 0;

/** Listen for a change to what computes with a pack (`methodCurrency.ts` passes it on as its own). */
export function onMethodPackUseChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The pack of an authority, run at the first time asked of it and kept: null,
 * for good, if it cannot be run, is not the revision held, or names a second
 * list this use does not have.
 */
function readyOnce(a: CorrectionAuthority, revision: number, hasExtra: boolean): () => PackReady | null {
  let ready: PackReady | null | undefined;
  const resolve = (): PackReady | null => {
    if (ready !== undefined) return ready;
    const pack = packFor(a);
    ready = !pack || pack.revision !== revision || (packNeedsExtraList(pack) && !hasExtra) ? null : { pack, places: packPlaces(pack) };
    if (!ready) {
      // Out of use NOW, before the day being computed is stored: it is the build's method that
      // computes it, and the stored times' key must say so (`prayerStorage.ts` takes the key when
      // it saves). Whoever listens is told after this call, not in the middle of it.
      const next = new Map(packUse());
      if (next.get(a)?.ready === resolve) {
        next.delete(a);
        setPackUse(next);
        generation += 1;
        void Promise.resolve().then(() => listeners.forEach(l => l()));
      }
      // It names a second list and was not known to: said, so that it waits for that list.
      if (pack && pack.revision === revision && packNeedsExtraList(pack)) void Promise.resolve().then(() => notePackNamesSecondList(a));
    }
    return ready;
  };
  return resolve;
}

/** Work out again what computes; tell the listeners when it is not what it was. */
function rebuild(): void {
  const active = packUse();
  const next = new Map<CorrectionAuthority, Use>();
  if (allowed === true) {
    for (const a of CAPABLE) {
      // What is held, without running it: a pack is run when its authority's times are first asked for.
      const held = packHeld(a);
      if (!held) continue;
      // The list of the pack's revision: the one in force, or the one fetched
      // for a pack this round is taking (`incoming`), so that a pack replacing
      // an older one computes from the moment it is taken.
      const list = [lists.get(a), incoming.get(a)].find(l => l?.revision === held.revision);
      if (!list) continue;
      // A timetable with a second Asr: that Asr's list too, or the build's method computes.
      const extra = held.extra ? [extras.get(a), incoming.get(a)?.extra].find(l => l?.revision === held.revision) : undefined;
      if (held.extra && !extra) continue;
      const was = active.get(a);
      if (was && was.sha256 === held.sha256 && was.revision === held.revision && was.list === list && was.extra === extra) {
        next.set(a, was);
        continue;
      }
      next.set(a, { revision: held.revision, sha256: held.sha256, asr: PACK_ASR[a]!, list, ...(extra ? { extra } : {}), ready: readyOnce(a, held.revision, !!extra) });
    }
  }
  const same = next.size === active.size && [...next].every(([a, u]) => active.get(a) === u);
  if (same) return;
  setPackUse(next);
  generation += 1;
  listeners.forEach(l => l());
}
onMethodPacksChange(rebuild);

/**
 * The default where the reader has not answered: on, but for F-Droid's
 * build, which waits for a yes. On Android the build has to SAY it is
 * Play's or GitHub's: where its channel cannot be read at all (the native
 * constants missing), that is not a yes either — a consent is not assumed
 * from a failure to ask.
 */
export function methodPacksAllowedByDefault(): boolean {
  if (Platform.OS !== 'android') return true;
  const channel = readAndroidDistribution();
  return channel === 'play' || channel === 'github';
}

/** Whether this device may take and compute with method packs (false until read, and where the engine cannot run one). */
export function methodPacksAllowed(): boolean {
  return allowed === true && engineRunsPacks();
}

let hydration: Promise<void> | null = null;
/**
 * The reader's answer, the packs taken before and their lists, back into
 * use. Once a start; `methodCurrency.ts` waits for it with its own read,
 * since the stored times' key says what computed them.
 */
export function hydrateMethodPackUse(): Promise<void> {
  hydration ??= load().catch(e => quiet('providers/methodPackUse', e));
  return hydration;
}

async function load(): Promise<void> {
  if (!engineRunsPacks()) {
    allowed = false;
    return;
  }
  // One read for the answer and for whether there is anything to bring
  // back: this is on the way to a cold start's first times, and for nearly
  // every reader there is nothing — no pack held — and nothing more is done.
  const read = new Map(await AsyncStorage.multiGet([ALLOWED_KEY, ...METHOD_PACKS_START_KEYS]).catch(() => []));
  const stored = read.get(ALLOWED_KEY);
  allowed = stored === '1' ? true : stored === '0' ? false : methodPacksAllowedByDefault();
  if (allowed && methodPacksToBringBack(read.get(METHOD_PACKS_START_KEYS[0]), read.get(METHOD_PACKS_START_KEYS[1]))) await loadPacksAndLists();
  rebuild();
}

async function loadPacksAndLists(): Promise<void> {
  await hydrateMethodPacks();
  for (const a of CAPABLE) {
    const pack = packHeld(a);
    if (!pack) continue;
    try {
      const raw = await AsyncStorage.getItem(LIST_KEY(a));
      if (!raw) continue;
      const { revision, list, extra } = JSON.parse(raw) as { revision?: number; list?: Corrections; extra?: Corrections };
      // A list for another revision, or one that is not a list, is no list: the build's method computes.
      if (revision !== pack.revision || !isCorrections(list)) continue;
      lists.set(a, { revision: pack.revision, summary: summarize(list), index: indexCorrections(list) });
      if (isCorrections(extra)) extras.set(a, { revision: pack.revision, summary: summarize(extra), index: indexCorrections(extra) });
    } catch (e) {
      quiet('providers/methodPackUse', e);
    }
  }
}

/**
 * The reader's answer, given now. Off drops every pack this device holds
 * and its lists — off means nothing that was downloaded computes, or is
 * kept; on brings back what storage has, and the next round with the feed
 * takes the rest.
 */
export function setMethodPacksAllowed(next: boolean): Promise<void> {
  // One at a time, in the order given: off-then-on in quick succession must
  // end on, with what off dropped gone.
  switching = switching.then(() => switchTo(next)).catch(e => quiet('providers/methodPackUse', e));
  return switching;
}
let switching: Promise<void> = Promise.resolve();

async function switchTo(next: boolean): Promise<void> {
  await hydrateMethodPackUse();
  if (!engineRunsPacks()) return;
  await AsyncStorage.setItem(ALLOWED_KEY, next ? '1' : '0').catch(e => quiet('providers/methodPackUse', e));
  if (allowed === next) return;
  allowed = next;
  if (next) {
    await loadPacksAndLists();
  } else {
    // Out of use at once; then out of storage — after any round with the
    // feed that is under way, so that a pack it was taking goes too
    // (`dropAllMethodPacks` waits for it, and the round, finding the answer
    // changed, keeps nothing more).
    lists.clear();
    extras.clear();
    incoming.clear();
    rebuild();
    await dropAllMethodPacks();
    await Promise.all(CAPABLE.map(a => AsyncStorage.removeItem(LIST_KEY(a)).catch(noted('providers/methodPackUse'))));
  }
  rebuild();
}

/** What certification.json says of an authority, as far as a pack's list needs it. */
export type PackListEntry = {
  certified: boolean;
  revision?: number;
  corrections?: CorrectionsSummary;
  /** The second Asr's list, where the timetable prints one: certified with the same revision. */
  extra?: { certified: boolean; corrections?: CorrectionsSummary };
};

const sameSummary = (a: CorrectionsSummary, b: CorrectionsSummary) => a.from === b.from && a.to === b.to && a.entries === b.entries;
const headers = { headers: { 'User-Agent': httpUserAgent('Islamic prayer app; methods') } };
const retry = { maxAttempts: 2, baseDelayMs: 800, timeoutMs: 8000 };

async function fetchList(authority: string): Promise<unknown> {
  const res = await fetchWithRetry(`${METHODS_CORRECTIONS_BASE_URL}/${authority}.json`, headers, retry);
  return res.ok ? await res.json() : null;
}

export type PackUseRefreshOptions = {
  /** The round with the packs' feed, given what to ask before a pack is taken (tests). */
  refreshPacks?: (wanted: NonNullable<RefreshOptions['wanted']>) => Promise<RefreshResult>;
  /** An authority's correction list from the feed — `<authority>.extra` for its second Asr's — or null (tests). */
  fetchList?: (authority: string) => Promise<unknown>;
};

/**
 * One round: the packs' own (`refreshMethodPacks`), then for each pack held
 * the correction list of its revision, when certification.json names one
 * for exactly that revision and it is newer than the one here. True when
 * what computes has changed. Never throws.
 */
export async function refreshMethodPackUse(
  entry: (authority: CorrectionAuthority) => PackListEntry | undefined,
  opts: PackUseRefreshOptions = {},
): Promise<boolean> {
  try {
    await hydrateMethodPackUse();
    if (!methodPacksAllowed()) return false;
    const before = generation;
    const fileFor = async (name: string, named: CorrectionsSummary | undefined): Promise<Corrections | null> => {
      let list: unknown;
      try {
        list = await (opts.fetchList ?? fetchList)(name);
      } catch {
        // A download cut short is this list missed, not the round.
        return null;
      }
      // The file must be the list the certification names, or it is not taken.
      return named && isCorrections(list) && sameSummary(summarize(list), named) ? list : null;
    };
    const listFor = (a: CorrectionAuthority, e: PackListEntry) => fileFor(a, e.corrections);
    /** The second Asr's list the certification names for an authority, if it names one. */
    const extraNamed = (e: PackListEntry | undefined) => (e?.extra?.certified && e.extra.corrections ? e.extra.corrections : undefined);
    const extraFor = (a: CorrectionAuthority, e: PackListEntry) => fileFor(`${a}.extra`, extraNamed(e));
    /**
     * Is a pack the index offers to be taken? Only for an authority a pack
     * stands in for, and only once the correction list of its revision is in
     * hand — so a pack never replaces a working one (or the build's method
     * with its own list) and then waits for a list that does not come.
     */
    const wanted = async (authority: string, revision: number): Promise<'yes' | 'no' | 'later'> => {
      if (!isCapable(authority)) return 'no';
      if (allowed !== true) return 'later';
      const e = entry(authority);
      // Where the certification names a second Asr's list, the pack is taken only with that one too.
      const second = extraNamed(e);
      if (lists.get(authority)?.revision === revision && (!second || extras.get(authority)?.revision === revision)) return 'yes';
      if (!e?.certified || e.revision !== revision || !e.corrections) return 'later';
      const list = await listFor(authority, e);
      if (!list || allowed !== true) return 'later';
      const extra = second ? await extraFor(authority, e) : null;
      if (second && (!extra || allowed !== true)) return 'later';
      incoming.set(authority, {
        revision,
        summary: e.corrections,
        index: indexCorrections(list),
        raw: list,
        ...(second && extra ? { extra: { revision, summary: second, index: indexCorrections(extra), raw: extra } } : {}),
      });
      return 'yes';
    };
    /** The lists as fetched this round, to be written beside what storage already holds of the same revision. */
    const raws = new Map<CorrectionAuthority, { list?: Corrections; extra?: Corrections }>();
    const keep = async (a: CorrectionAuthority, revision: number): Promise<void> => {
      try {
        const fresh = raws.get(a) ?? {};
        let stored: { revision?: number; list?: Corrections; extra?: Corrections } = {};
        if (!fresh.list || !fresh.extra) {
          const raw = await AsyncStorage.getItem(LIST_KEY(a));
          const parsed = raw ? (JSON.parse(raw) as typeof stored) : {};
          if (parsed.revision === revision) stored = parsed;
        }
        const list = fresh.list ?? stored.list;
        const extra = fresh.extra ?? stored.extra;
        if (!list) return;
        await AsyncStorage.setItem(LIST_KEY(a), JSON.stringify({ revision, list, ...(extra && extras.get(a)?.revision === revision ? { extra } : {}) }));
      } catch (err) {
        quiet('providers/methodPackUse', err);
      }
    };
    incoming.clear();
    try {
      await (opts.refreshPacks ?? (w => refreshMethodPacks({ allowed: true, wanted: w, wantedTag: WANTED_TAG })))(wanted);
      // Switched off while the round ran: nothing of it is kept (`switchTo` drops what it took).
      if (allowed !== true) return generation !== before;
      // The list of a pack the round took is now the list in force, and kept.
      for (const [a, l] of incoming) {
        if (packHeld(a)?.revision !== l.revision) continue;
        lists.set(a, { revision: l.revision, summary: l.summary, index: l.index });
        if (l.extra) extras.set(a, { revision: l.revision, summary: l.extra.summary, index: l.extra.index });
        else extras.delete(a);
        raws.set(a, { list: l.raw, extra: l.extra?.raw });
        await keep(a, l.revision);
      }
    } finally {
      incoming.clear();
    }
    // A renewed list for a pack already held: the same revision, more days.
    for (const a of CAPABLE) {
      const pack = packHeld(a);
      if (!pack) continue;
      const e = entry(a);
      if (!e?.certified || e.revision !== pack.revision || !e.corrections) continue;
      const now = lists.get(a);
      const settled = (have: List | undefined, named: CorrectionsSummary) =>
        !!have && have.revision === pack.revision && (sameSummary(have.summary, named) || named.to < have.summary.to);
      let touched = false;
      if (!settled(now, e.corrections)) {
        const list = await listFor(a, e);
        if (list && allowed === true) {
          lists.set(a, { revision: pack.revision, summary: e.corrections, index: indexCorrections(list) });
          raws.set(a, { ...raws.get(a), list });
          touched = true;
        }
      }
      // The second Asr's list, the same way.
      const second = extraNamed(e);
      if (second && !settled(extras.get(a), second)) {
        const extra = await extraFor(a, e);
        if (extra && allowed === true) {
          extras.set(a, { revision: pack.revision, summary: second, index: indexCorrections(extra) });
          raws.set(a, { ...raws.get(a), extra });
          touched = true;
        }
      }
      if (touched) await keep(a, pack.revision);
    }
    rebuild();
    return generation !== before;
  } catch (e) {
    quiet('providers/methodPackUse', e);
    return false;
  }
}

/** Tests: a pack and its list put straight into use, as if taken and allowed. */
export function _usePackForTests(authority: CorrectionAuthority, pack: MethodPack, list: Corrections, extra?: Corrections): void {
  allowed = true;
  const ready = { pack, places: packPlaces(pack) };
  setPackUse(new Map(packUse()).set(authority, {
    revision: pack.revision,
    sha256: '',
    asr: PACK_ASR[authority] ?? 'school',
    list: { revision: pack.revision, summary: summarize(list), index: indexCorrections(list) },
    ...(extra ? { extra: { revision: pack.revision, summary: summarize(extra), index: indexCorrections(extra) } } : {}),
    ready: () => ready,
  }));
}

/** Tests. */
export function _resetMethodPackUseForTests(): void {
  allowed = null;
  lists.clear();
  extras.clear();
  incoming.clear();
  switching = Promise.resolve();
  setPackUse(new Map());
  hydration = null;
  generation = 0;
}
