/**
 * IS THE CALCULATION CURRENT?
 *
 * Sweden's, Diyanet's, Morocco's, Algeria's, Indonesia's, Tatarstan's,
 * Russia's Central Muftiate's, Albania's, Bulgaria's, Egypt's, Kuwait's,
 * Qatar's, Jordan's, Kazakhstan's, Brunei's, Pakistan's Jamia Banuri
 * Town's and the United Arab Emirates' times are the
 * authority's method computed on the phone, with a correction list that puts
 * the method's few rounding differences back on the printed minute. The
 * list covers the dates the authority's tables did when it was made. Three
 * things can leave the phone behind, and each is said rather than hidden:
 *
 *   • 'beyond' — the day is past the list (the authority has published no
 *     more, or the newer list has not reached the phone): the method alone,
 *     on the printed minute all but rarely (99.1–99.98 %), never a minute
 *     further;
 *   • 'checking' — the authority has published tables the method is not yet
 *     certified on (MihrabHQ/mihrab-methods' certification says so);
 *   • 'update' — the method itself has moved on (a newer revision): its
 *     lists no longer fit this build, so the app must be updated. Said only
 *     once a release that has it is out (the feed's `app`); until then
 *   • 'coming' — the same, with nothing to update to yet.
 *
 * A newer list for the method this build computes is not a reason to update
 * the app: it is downloaded (certification.json names it; the file must
 * match what it names) and put in force within a day.
 *
 * And for the authorities a method pack can stand in for, neither is a
 * newer revision, where the reader allows it: the revision itself is taken
 * from the feed, signed and tested on the phone, with its own list
 * (`methodPacks.ts`, `methodPackUse.ts`). 'update' is then only what is
 * said until the pack has arrived, or where it cannot be used.
 */
import { noted } from '../utils/quiet';
import AsyncStorage from '../storage/appStorage';
import {
  METHODS_CERTIFICATION_POLL_MS,
  METHODS_CERTIFICATION_URL,
  METHODS_CORRECTIONS_BASE_URL,
} from '../config/datasets';
import { httpUserAgent } from '../config/httpIdentity';
import { fetchWithRetry } from '../utils/fetchWithRetry';
import { hydrateClockSkew, noteServerDate } from './clockSkew';
import { afterFirstPaint } from '../boot/firstPaint';
import { METHOD_REVISION } from './methodRevisions';
import {
  CORRECTION_AUTHORITIES,
  clearCorrections,
  correctionsInForce,
  hasCorrectionsOutline,
  isCorrections,
  repeatsFrom,
  setCorrections,
  summarize,
  type CorrectionAuthority,
  type Corrections,
  type CorrectionsSummary,
} from './swedenCorrections';
import { autoMethodForCoords } from './autoMethod';
import { kemenagTable } from './nationalTables';
import { nearestEgyptCity } from './ministryPlaces';
import { alatauHasTwoMargins } from './ministryTimetables';
import { getCalculationPreferences } from '../prayer/calculationPreferences';
import {
  hydrateMethodPackUse,
  onMethodPackUseChange,
  packListInUse,
  packRepeatsInUse,
  packRevisionInUse,
  refreshMethodPackUse,
} from './methodPackUse';
import { EXTRA_AUTHORITIES, extraSummary, setExtraCorrections, type ExtraAuthority } from './extraCorrections';
import { SWEDEN_METHOD_ID } from './swedenMethodId';
import { isCoordinateInSweden } from '../utils/swedenRegion';
import { isCoordinateInMorocco } from '../utils/moroccoRegion';
import { isCoordinateInAlgeria } from '../utils/algeriaRegion';
import { isCoordinateInIndonesia } from '../utils/indonesiaRegion';
import { iggoCityAt } from '../utils/iggoRegion';
import { onOwnTimetableChange } from '../settings/ownTimetable';
import type { PrayerDataProviderId } from '../settings/types';

const STATE_KEY = 'methods.certification.v1';
const CHECKED_KEY = 'methods.certification.v1.checkedAt';
/** The lists and revisions of the build the feed was last read by (`builtWith`). */
const BUILT_KEY = 'methods.certification.v1.builtWith';
/** A build that has not read the feed yet asks at once, but no oftener than this. */
const NEW_BUILD_RETRY_MS = 10 * 60 * 1000;

/**
 * What this build was made with: each authority's revision and the dates
 * and size of the list it carries. Another answer than the one stored means
 * the app has been updated since the feed was last read.
 *
 * It matters because a list kept from the feed is not always newer than
 * the build's: a list can be issued again over the same dates (Diyanet's,
 * when its places in Sweden became its own) and an app updated to a build
 * that carries the later issue still holds the earlier one. So after an
 * update the build's lists stand unless a kept one reaches past them, and
 * the feed is asked at once, without waiting out the half day.
 */
let built: string | null = null;
function builtWith(): string {
  if (built !== null) return built;
  const bundled = require('./data/correctionsSummaries.json') as Record<string, CorrectionsSummary | undefined>;
  built = CORRECTION_AUTHORITIES.map(a => `${a}:${METHOD_REVISION[a]}:${bundled[a]?.to ?? ''}#${bundled[a]?.entries ?? ''}`).join(',');
  return built;
}
const LIST_KEY = (a: CorrectionAuthority) => `methods.corrections.v1.${a}`;
/** The second Asr's list, where the timetable prints one (`extraCorrections.ts`). */
const EXTRA_KEY = (a: ExtraAuthority) => `methods.corrections.v1.${a}.extra`;

export type RemoteEntry = {
  certified: boolean;
  revision?: number;
  corrections?: CorrectionsSummary;
  /** The app's latest release, by the feed's word, and the revision it computes with. */
  app?: { revision: number };
  /** The second Asr's list, certified on its own. */
  extra?: { certified: boolean; corrections?: CorrectionsSummary };
};
type Remote = Partial<Record<CorrectionAuthority, RemoteEntry>>;
let remote: Remote = {};
const listeners = new Set<() => void>();
const changed = () => listeners.forEach(l => l());
// A method pack coming into use, or going out of it, changes the times as a
// newer list does: the same listeners hear of it.
onMethodPackUseChange(changed);
// And so does the reader's own timetable, loaded, replaced or removed.
onOwnTimetableChange(changed);

/** Listen for a change to what is known (a list put in force, a certification read). */
export function onMethodCurrencyChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const same = (a?: CorrectionsSummary, b?: CorrectionsSummary) =>
  !!a && !!b && a.from === b.from && a.to === b.to && a.entries === b.entries;

/**
 * Take a list for this build's method that is newer than the one in force.
 *
 * `checked`: the list has been through `isCorrections`, every entry. A
 * download is checked before it is taken. A stored copy — our own write
 * of a checked download — is taken at launch on its outline alone and
 * checked whole after the first frame (`checkStoredLater`): the walk of
 * Diyanet's nine thousand entries was 22 ms of a cold start on a Pixel
 * 10 Pro, and every read of the times waited for it.
 */
function adopt(
  authority: CorrectionAuthority,
  list: Corrections,
  revision: number | undefined,
  checked: boolean,
  /** A copy kept from before this build: only one that reaches past the build's own list (`builtWith`). */
  fromBefore = false,
): boolean {
  if (revision !== METHOD_REVISION[authority]) return false;
  if (checked ? !isCorrections(list) : !hasCorrectionsOutline(list)) return false;
  const now = correctionsInForce(authority);
  const next = summarize(list);
  if (same(now, next) || next.to < now.to || (fromBefore && next.to <= now.to)) return false;
  setCorrections(authority, list);
  return true;
}

/** The same for the second Asr's list: this build's revision, the shape of a list, newer than the one in force. */
function adoptExtra(authority: ExtraAuthority, list: Corrections, revision: number | undefined, fromBefore = false): boolean {
  if (revision !== METHOD_REVISION[authority]) return false;
  if (!isCorrections(list)) return false;
  const now = extraSummary(authority);
  const next = summarize(list);
  if (same(now, next) || next.to < now.to || (fromBefore && next.to <= now.to)) return false;
  setExtraCorrections(authority, list);
  return true;
}

function parseRemote(x: unknown): Remote | null {
  if (!x || typeof x !== 'object') return null;
  const out: Remote = {};
  for (const a of CORRECTION_AUTHORITIES) {
    const e = (x as Record<string, unknown>)[a] as RemoteEntry | undefined;
    if (!e || typeof e !== 'object' || typeof e.certified !== 'boolean')
      continue;
    const c = e.corrections;
    const ex = (e as { extra?: { certified?: unknown; corrections?: CorrectionsSummary } }).extra;
    const xc = ex?.corrections;
    const released = (e as { app?: { revision?: unknown } }).app?.revision;
    out[a] = {
      certified: e.certified,
      revision: typeof e.revision === 'number' ? e.revision : undefined,
      corrections:
        c &&
        typeof c.from === 'string' &&
        typeof c.to === 'string' &&
        typeof c.entries === 'number'
          ? { from: c.from, to: c.to, entries: c.entries }
          : undefined,
      app: typeof released === 'number' ? { revision: released } : undefined,
      extra:
        ex && typeof ex.certified === 'boolean'
          ? {
              certified: ex.certified,
              corrections:
                xc && typeof xc.from === 'string' && typeof xc.to === 'string' && typeof xc.entries === 'number'
                  ? { from: xc.from, to: xc.to, entries: xc.entries }
                  : undefined,
            }
          : undefined,
    };
  }
  return out;
}

/** What was last downloaded: the lists and the certification. Cheap; call at start. */
export function loadCachedMethodCurrency(): Promise<void> {
  const p = hydrate();
  hydration = p;
  return p;
}

/**
 * The read of what was last downloaded, the first one or the latest.
 *
 * The list in force is part of the prayer cache's key (`prayerStorage.ts`),
 * and settings start this read without waiting for it — so a read of the
 * cache in the first moments after a cold start asked under the BUNDLED
 * list's key and missed a year stored under the downloaded one. Anything
 * whose answer depends on the list in force waits here first. Starts the
 * read if nobody has; once it has settled this is a resolved promise.
 */
let hydration: Promise<void> | null = null;
export function methodCurrencyReady(): Promise<void> {
  return (hydration ??= hydrate());
}

async function hydrate(): Promise<void> {
  // ONE round trip for everything, and the clock skew's read alongside it.
  // Every read of the prayer cache waits for this (`prayerStorage.ts`,
  // `awaitMethodCurrency`), so it is on a cold start's critical path: as
  // one read per key, in turn, it was 175 ms of the launch on a Pixel 10
  // Pro — each AsyncStorage round trip is a bridge call behind the boot's
  // own work — and the week's times sat ready for all of it (2.33).
  const keys = [STATE_KEY, BUILT_KEY, ...CORRECTION_AUTHORITIES.map(LIST_KEY), ...EXTRA_AUTHORITIES.map(EXTRA_KEY)];
  let rows: ReadonlyArray<readonly [string, string | null]> = [];
  try {
    // And how far the phone's clock was from the server's (`clockSkew.ts`):
    // Morocco's times are written by it.
    [rows] = await Promise.all([
      typeof AsyncStorage.multiGet === 'function'
        ? AsyncStorage.multiGet(keys)
        : Promise.all(keys.map(async k => [k, await AsyncStorage.getItem(k)] as const)),
      hydrateClockSkew(),
      // …and the method packs this phone has taken: which revision computes
      // is part of the stored times' key too.
      hydrateMethodPackUse(),
    ]);
  } catch {
    /* the bundled lists stand */
  }
  const read = new Map(rows.map(([k, v]) => [k, v]));
  const unchecked: Array<readonly [CorrectionAuthority, Corrections]> = [];
  try {
    const raw = read.get(STATE_KEY);
    remote = (raw && parseRemote(JSON.parse(raw))) || {};
    // Kept by another build than this one (the app was updated, or this is its first start).
    const fromBefore = read.get(BUILT_KEY) !== builtWith();
    for (const a of CORRECTION_AUTHORITIES) {
      // Each on its own: a copy that cannot be read is that authority's
      // bundled list, not every later authority's too.
      try {
        const stored = read.get(LIST_KEY(a));
        if (!stored) continue;
        const { revision, list } = JSON.parse(stored) as {
          revision?: number;
          list: Corrections;
        };
        if (adopt(a, list, revision, false, fromBefore)) unchecked.push([a, list]);
        // …and a copy this build's own list has overtaken is not kept to come back at a later start.
        else if (fromBefore) void AsyncStorage.removeItem(LIST_KEY(a)).catch(noted('providers/methodCurrency'));
      } catch {
        /* this one's bundled list stands */
      }
    }
    for (const a of EXTRA_AUTHORITIES) {
      try {
        const stored = read.get(EXTRA_KEY(a));
        if (!stored) continue;
        const { revision, list } = JSON.parse(stored) as { revision?: number; list: Corrections };
        // Small lists: checked whole now.
        if (!adoptExtra(a, list, revision, fromBefore) && fromBefore) void AsyncStorage.removeItem(EXTRA_KEY(a)).catch(noted('providers/methodCurrency'));
      } catch {
        /* this one's bundled list stands */
      }
    }
  } catch {
    /* the bundled lists stand */
  }
  changed();
  if (unchecked.length) checkStoredLater(unchecked);
}

/**
 * The whole check of the stored lists taken on their outline, after the
 * first frame. One that fails is a copy damaged on disk: the bundled list
 * is put back in force, the copy removed, and the times recomputed under
 * the bundled key (`changed`).
 */
function checkStoredLater(lists: ReadonlyArray<readonly [CorrectionAuthority, Corrections]>): void {
  void afterFirstPaint().then(() => {
    let reverted = false;
    for (const [a, list] of lists) {
      if (isCorrections(list)) continue;
      clearCorrections(a);
      reverted = true;
      AsyncStorage.removeItem(LIST_KEY(a)).catch(noted('providers/methodCurrency'));
    }
    if (reverted) changed();
  });
}

let inFlight: Promise<boolean> | null = null;
/**
 * Read the certification (at most every twelve hours; forced: now) and take
 * any newer list for this build's methods. True when a list was put in force.
 */
export function refreshMethodCurrency(force = false): Promise<boolean> {
  if (!inFlight) {
    inFlight = refresh(force).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

const headers = {
  headers: { 'User-Agent': httpUserAgent('Islamic prayer app; methods') },
};
const retry = { maxAttempts: 2, baseDelayMs: 800, timeoutMs: 8000 };

async function refresh(force: boolean): Promise<boolean> {
  try {
    if (!force) {
      const [checked, built] = await AsyncStorage.multiGet([CHECKED_KEY, BUILT_KEY]);
      const checkedAt = checked?.[1], builtFor = built?.[1];
      const age = Date.now() - Number(checkedAt);
      // A build that has not read the feed yet does not wait out the half day (`builtWith`).
      const wait = builtFor === builtWith() ? METHODS_CERTIFICATION_POLL_MS : NEW_BUILD_RETRY_MS;
      if (Number.isFinite(age) && age >= 0 && age < wait) return false;
    }
    const res = await fetchWithRetry(METHODS_CERTIFICATION_URL, headers, retry);
    // The server's time, for a phone whose clock was set by hand (`clockSkew.ts`).
    noteServerDate(res);
    await AsyncStorage.setItem(CHECKED_KEY, String(Date.now()));
    if (!res.ok) return false;
    const next = parseRemote(await res.json());
    if (!next) return false;
    remote = next;
    await AsyncStorage.setItem(STATE_KEY, JSON.stringify(next));
    // The feed has been read by this build: what it keeps from here on is the feed's own.
    await AsyncStorage.setItem(BUILT_KEY, builtWith());
    let adopted = false;
    for (const a of CORRECTION_AUTHORITIES) {
      const e = next[a];
      if (!e?.certified || e.revision !== METHOD_REVISION[a] || !e.corrections)
        continue;
      const now = correctionsInForce(a);
      if (same(now, e.corrections) || e.corrections.to < now.to) continue;
      let list: Corrections;
      try {
        const lr = await fetchWithRetry(
          `${METHODS_CORRECTIONS_BASE_URL}/${a}.json`,
          headers,
          retry,
        );
        if (!lr.ok) continue;
        list = (await lr.json()) as Corrections;
      } catch {
        // A download cut short is this list missed, not the round: the
        // other authorities' lists are still taken.
        continue;
      }
      // The file must be the list the certification names, or it is not taken.
      if (!isCorrections(list) || !same(summarize(list), e.corrections))
        continue;
      if (adopt(a, list, e.revision, true)) {
        adopted = true;
        await AsyncStorage.setItem(
          LIST_KEY(a),
          JSON.stringify({ revision: e.revision, list }),
        );
      }
    }
    // The second Asr's lists, the same way.
    for (const a of EXTRA_AUTHORITIES) {
      const e = next[a];
      const x = e?.extra;
      if (!e || !x?.certified || e.revision !== METHOD_REVISION[a] || !x.corrections) continue;
      const now = extraSummary(a);
      if (same(now, x.corrections) || x.corrections.to < now.to) continue;
      let list: Corrections;
      try {
        const lr = await fetchWithRetry(`${METHODS_CORRECTIONS_BASE_URL}/${a}.extra.json`, headers, retry);
        if (!lr.ok) continue;
        list = (await lr.json()) as Corrections;
      } catch {
        continue;
      }
      if (!isCorrections(list) || !same(summarize(list), x.corrections)) continue;
      if (adoptExtra(a, list, e.revision)) {
        adopted = true;
        await AsyncStorage.setItem(EXTRA_KEY(a), JSON.stringify({ revision: e.revision, list }));
      }
    }
    // A newer revision of a method, as a pack, and the list of its revision.
    if (await refreshMethodPackUse(a => next[a])) adopted = true;
    changed();
    return adopted;
  } catch {
    return false;
  }
}

/** Which authority's method answers for a source, a method and a place; null for the rest. */
export function methodAuthorityFor(
  provider: PrayerDataProviderId,
  calculationMethod: number | 'auto',
  latitude: number,
  longitude: number,
): CorrectionAuthority | null {
  switch (provider) {
    case 'islamiska_forbundet':
      return 'sweden';
    case 'iggo':
      // IGGÖ's cities have IGGÖ's own list; elsewhere the source is Diyanet's.
      if (iggoCityAt(latitude, longitude)) return 'iggo';
      return 'diyanet';
    case 'igmg':
    case 'diyanet':
      // In Sweden too: the places Diyanet lists there are Diyanet's own, with
      // Diyanet's list. Islamiska Förbundet's timetable is the source above.
      return 'diyanet';
    case 'habous':
      return isCoordinateInAlgeria(latitude, longitude) ? 'algeria' : 'morocco';
    case 'marw':
      return 'algeria';
    case 'dumrt':
      return 'tatarstan';
    case 'cdum':
      return 'cdum';
    case 'kmsh':
      return 'albania';
    case 'grandmufti':
      return 'bulgaria';
    case 'egypt':
    case 'kuwait':
    case 'qatar':
    case 'jordan':
    case 'kazakhstan':
    case 'brunei':
    case 'banuri':
    case 'uae':
    case 'tehran':
    case 'wifaq':
    case 'tunisia':
    case 'saudi':
    case 'norway':
    case 'maldives':
    case 'oman':
    case 'srilanka':
    case 'mjc':
      return provider;
    case 'kemenag':
      return 'indonesia';
    case 'aladhan': {
      // A ministry's method by hand, or Automatic's, has its list only inside the country.
      const m =
        calculationMethod === 'auto'
          ? autoMethodForCoords(latitude, longitude)
          : calculationMethod;
      if (m === SWEDEN_METHOD_ID)
        return isCoordinateInSweden(latitude, longitude) ? 'sweden' : null;
      if (m === 13) return 'diyanet';
      if (m === 21)
        return isCoordinateInMorocco(latitude, longitude) &&
          !isCoordinateInAlgeria(latitude, longitude)
          ? 'morocco'
          : null;
      if (m === 19)
        return isCoordinateInAlgeria(latitude, longitude) ? 'algeria' : null;
      if (m === 20)
        return isCoordinateInIndonesia(latitude, longitude)
          ? 'indonesia'
          : null;
      return null;
    }
    default:
      return null;
  }
}

export type MethodCurrency =
  | { state: 'current' }
  | { state: 'beyond'; to: string }
  | { state: 'checking' }
  | { state: 'update' }
  /** A newer revision that no release of the app has yet. */
  | { state: 'coming' }
  /** The timetable has no row of this place's own on the day (`data/apartDays.json`): the method alone. */
  | { state: 'apart' }
  /** The reader keeps Alatau's usual margin over the one printed. */
  | { state: 'usualMargin' };

const dateKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;

/** mihrab-methods' src/core/apart.ts, by authority: the place's id, and the days. */
const apartDays = (): Partial<Record<string, { key: string; from: string; to: string }[]>> => require('./data/apartDays.json');

/**
 * `methodCurrency`, and what is true of one place alone: a day its authority's timetable has no row
 * of its own for, and Alatau's margin where the reader keeps the usual one.
 */
export function methodCurrencyAt(
  authority: CorrectionAuthority,
  latitude: number,
  longitude: number,
  date: Date = new Date(),
): MethodCurrency {
  const c = methodCurrency(authority, date);
  if (c.state !== 'current' && c.state !== 'beyond') return c;
  const day = dateKey(date);
  const rows = apartDays()[authority]?.filter(a => day >= a.from && day <= a.to) ?? [];
  if (rows.length) {
    const place = authority === 'indonesia' ? kemenagTable.nearest(latitude, longitude) : authority === 'egypt' ? nearestEgyptCity(latitude, longitude) : null;
    if (place && rows.some(a => a.key === String(place.id))) return { state: 'apart' };
  }
  if (authority === 'kazakhstan' && getCalculationPreferences().alatauUsualMargin && alatauHasTwoMargins(latitude, longitude, date)) return { state: 'usualMargin' };
  return c;
}

/** Is this authority's calculation current for the day? */
export function methodCurrency(
  authority: CorrectionAuthority,
  date: Date = new Date(),
): MethodCurrency {
  const r = remote[authority];
  const day = dateKey(date);
  if (r?.revision !== undefined && r.revision > METHOD_REVISION[authority]) {
    // The newer revision is here as a pack and computes: current by its own list.
    const packList = packRevisionInUse(authority) === r.revision ? packListInUse(authority) : null;
    // An update is asked for only where there is one that brings it.
    if (!packList) return { state: (r.app?.revision ?? 0) > METHOD_REVISION[authority] ? 'update' : 'coming' };
    if (!r.certified) return { state: 'checking' };
    // A table printed again every year, by the pack's own word: its list is the table's minute every year after its first.
    if (packRepeatsInUse(authority)) return day >= (repeatsFrom(authority) ?? packList.from) ? { state: 'current' } : { state: 'beyond', to: packList.to };
    return day > packList.to || day < packList.from ? { state: 'beyond', to: packList.to } : { state: 'current' };
  }
  if (r && !r.certified) return { state: 'checking' };
  const list = correctionsInForce(authority);
  // A table printed again every year: its list is the table's minute every year from the first one checked.
  const repeated = repeatsFrom(authority);
  if (repeated !== null) return day >= repeated ? { state: 'current' } : { state: 'beyond', to: list.to };
  if (day > list.to || day < list.from) return { state: 'beyond', to: list.to };
  return { state: 'current' };
}

/** Tests. */
export function _resetMethodCurrencyForTests(): void {
  remote = {};
  inFlight = null;
  hydration = null;
}
