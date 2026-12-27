/**
 * EXCUSED PERIODS — the days she does not pray, as stretches of prayers
 * (docs/ramadan-excused-plan.md §4.6). Pure: no storage, no clock but the
 * `now` handed in. The store is `excusedStore.ts`; the readers come in T12.
 *
 * A period runs from the first prayer that is excused (inclusive) to the
 * first that is not (`to`, exclusive); `to: null` is "still on". Prayers are
 * slots — a civil date and one of the five — ordered by date, then Fajr <
 * Dhuhr < Asr < Maghrib < Isha. Nothing here names a reason, and nothing
 * leaves the phone except through sync, which the user can switch off for
 * this store alone (`thisDeviceOnly`).
 *
 * THE JOURNAL NEVER HOLDS "EXCUSED". `JournalStatus` is not extended, so an
 * older app can never meet a status it does not know. Excused is derived:
 * a prayer is excused when a live period covers it and the journal has no
 * logged entry for it. A prayer logged by hand inside a period is logged.
 *
 * Deletions are tombstones (`deleted: true`), kept 90 days like the sunnah
 * log's, so a removal on one phone reaches the other instead of coming
 * back from it.
 */
import type { JournalPrayer } from '../journal/journal';

export const EXCUSED_PRAYERS: readonly JournalPrayer[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

export type Slot = { date: string; prayer: JournalPrayer };

/**
 * WHAT A PERIOD EXCUSES. Outside Ramadan only the prayer is at stake, and a
 * period excuses it. In Ramadan some reasons excuse the prayer and the
 * fast, some only the fast (travel), some only the prayer — so there the
 * Log asks, once, when a period reaches a Ramadan day.
 * - absent: not asked yet — counts as both, as every period did before;
 * - 'both': the prayers and the fasts it covers;
 * - 'prayer': the prayers only; Ramadan still asks about the fast;
 * - 'fast': the fasts only; the prayers are owed and counted as usual.
 * Never a reason: only what it excuses.
 */
export type ExcusedScope = 'both' | 'prayer' | 'fast';
export const EXCUSED_SCOPES: readonly ExcusedScope[] = ['both', 'prayer', 'fast'];

export type ExcusedPeriod = {
  id: string;
  /** The first excused prayer (inclusive). */
  from: Slot;
  /** The first prayer that is NOT excused; null while the period is on. */
  to: Slot | null;
  /** ISO time of the last change — the merge's rule. */
  updatedAt: string;
  /** A removal, carried so it reaches the other devices. */
  deleted?: true;
  /** What it excuses; absent until asked (counts as both). See `ExcusedScope`. */
  scope?: ExcusedScope;
};

/** Does this period excuse the prayers it covers? Not a fasting-only one. */
export function excusesPrayer(p: ExcusedPeriod): boolean {
  return p.scope !== 'fast';
}

/** Does this period excuse the fasts it touches? Not a prayer-only one. */
export function excusesFast(p: ExcusedPeriod): boolean {
  return p.scope !== 'prayer';
}

export type ExcusedStore = {
  v: 1;
  /** The opt-in. Off: the feature is not offered anywhere. */
  enabled: boolean;
  /** Days a period may stay on before the check-in; 0 = never (D7). */
  checkInDays: number;
  /**
   * No adhan and no reminder before it for a prayer an excused period
   * covers (the Log's ⋯ menu). Off by default: the maintainer's rule is that
   * an excused prayer's alert still comes, only without "Log prayer". A
   * preference like `enabled`, travelling with it (`prefsAt`).
   */
  pauseAlerts: boolean;
  /**
   * This store takes no part in sync or backup, either way (D10). It
   * describes this device: a peer's value is never taken (`mergeExcused`).
   */
  thisDeviceOnly: boolean;
  /** ISO time `enabled`, `checkInDays` and `pauseAlerts` last changed, as one. */
  prefsAt: string;
  periods: ExcusedPeriod[];
};

export const DEFAULT_CHECK_IN_DAYS = 7;
export const MAX_CHECK_IN_DAYS = 60;
export const EXCUSED_TOMBSTONE_TTL_DAYS = 90;

const EPOCH = '1970-01-01T00:00:00.000Z';

export const EMPTY_EXCUSED: ExcusedStore = {
  v: 1,
  enabled: false,
  checkInDays: DEFAULT_CHECK_IN_DAYS,
  pauseAlerts: false,
  thisDeviceOnly: false,
  prefsAt: EPOCH,
  periods: [],
};

// ── Slots ────────────────────────────────────────────────────────────────

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function realDay(ymd: string): boolean {
  if (!DATE.test(ymd)) return false;
  const ms = Date.parse(`${ymd}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === ymd;
}

/** Negative when `a` comes before `b`; zero when they are the same prayer. */
export function compareSlots(a: Slot, b: Slot): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  return EXCUSED_PRAYERS.indexOf(a.prayer) - EXCUSED_PRAYERS.indexOf(b.prayer);
}

function coerceSlot(v: unknown): Slot | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.date !== 'string' || !realDay(o.date)) return null;
  if (!EXCUSED_PRAYERS.includes(o.prayer as JournalPrayer)) return null;
  return { date: o.date, prayer: o.prayer as JournalPrayer };
}

function atMs(iso: string): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

// ── Reading ──────────────────────────────────────────────────────────────

function coercePeriod(v: unknown): ExcusedPeriod | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== 'string' || o.id === '' || o.id.length > 64) return null;
  const from = coerceSlot(o.from);
  if (!from) return null;
  const to = o.to == null ? null : coerceSlot(o.to);
  if (o.to != null && !to) return null;
  // A period that ends where it begins covers nothing: it is not a period.
  if (to && compareSlots(to, from) <= 0) return null;
  if (typeof o.updatedAt !== 'string' || !Number.isFinite(Date.parse(o.updatedAt))) return null;
  return {
    id: o.id,
    from,
    to,
    updatedAt: o.updatedAt,
    ...(o.deleted === true ? { deleted: true as const } : {}),
    ...(EXCUSED_SCOPES.includes(o.scope as ExcusedScope) ? { scope: o.scope as ExcusedScope } : {}),
  };
}

function coerceCheckInDays(v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return DEFAULT_CHECK_IN_DAYS;
  return Math.min(MAX_CHECK_IN_DAYS, Math.max(0, Math.round(v)));
}

/**
 * The stored blob (or a peer's), cleaned: bad periods dropped, one per id
 * (the newer), and tombstones older than 90 days at `now` forgotten.
 */
export function coerceExcused(v: unknown, now: number = Date.now()): ExcusedStore {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return EMPTY_EXCUSED;
  const o = v as Record<string, unknown>;
  const byId = new Map<string, ExcusedPeriod>();
  for (const raw of Array.isArray(o.periods) ? o.periods : []) {
    const p = coercePeriod(raw);
    if (!p) continue;
    if (p.deleted && now - atMs(p.updatedAt) > EXCUSED_TOMBSTONE_TTL_DAYS * 86_400_000) continue;
    const had = byId.get(p.id);
    byId.set(p.id, had ? newerPeriod(had, p) : p);
  }
  return {
    v: 1,
    enabled: o.enabled === true,
    checkInDays: coerceCheckInDays(o.checkInDays),
    pauseAlerts: o.pauseAlerts === true,
    thisDeviceOnly: o.thisDeviceOnly === true,
    prefsAt:
      typeof o.prefsAt === 'string' && Number.isFinite(Date.parse(o.prefsAt)) ? o.prefsAt : EPOCH,
    periods: sortPeriods(byId.values()),
  };
}

function sortPeriods(list: Iterable<ExcusedPeriod>): ExcusedPeriod[] {
  return [...list].sort(
    (a, b) => compareSlots(a.from, b.from) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/** Periods that are not removals. */
export function livePeriods(periods: readonly ExcusedPeriod[]): ExcusedPeriod[] {
  return periods.filter(p => !p.deleted);
}

// ── Questions ────────────────────────────────────────────────────────────

/** A live period covers this prayer. */
export function covers(period: ExcusedPeriod, slot: Slot): boolean {
  if (period.deleted) return false;
  if (compareSlots(slot, period.from) < 0) return false;
  return period.to == null || compareSlots(slot, period.to) < 0;
}

/**
 * Is this prayer excused: covered by a live period that excuses prayer.
 * Whatever the journal holds for it — a prayer logged before the period
 * was made is excused all the same, and its entry is kept for when the
 * period no longer covers it (`withoutExcused`, journal/journal.ts).
 */
export function isExcused(periods: readonly ExcusedPeriod[], date: string, prayer: JournalPrayer): boolean {
  const slot = { date, prayer };
  return periods.some(p => excusesPrayer(p) && covers(p, slot));
}

/** A stretch of prayers: `from` inclusive, `to` exclusive, null while still on. */
export type SlotRange = { from: Slot; to: Slot | null };

/** Do two stretches share a prayer? Touching ends (one's `to` is the other's `from`) do not. */
export function rangesOverlap(a: SlotRange, b: SlotRange): boolean {
  const aFirst = a.to != null && compareSlots(a.to, b.from) <= 0;
  const bFirst = b.to != null && compareSlots(b.to, a.from) <= 0;
  return !aFirst && !bFirst;
}

/**
 * NO TWO LIVE PERIODS SHARE A PRAYER. The first live period — other than
 * `exceptId`, the one being changed — that would share one with `range`,
 * or null. Every change below refuses what this finds; the picker says so
 * first (`slotConflict`, excusedSlots.ts).
 */
export function overlappingPeriod(
  periods: readonly ExcusedPeriod[],
  range: SlotRange,
  exceptId?: string,
): ExcusedPeriod | null {
  return sortPeriods(livePeriods(periods)).find(p => p.id !== exceptId && rangesOverlap(p, range)) ?? null;
}

/** Two live periods share a prayer — only ever after two devices changed them apart. */
export function hasOverlap(periods: readonly ExcusedPeriod[]): boolean {
  const live = livePeriods(periods);
  return live.some((p, i) => live.some((q, j) => j > i && rangesOverlap(p, q)));
}

/** A period is on now (one still open). */
export function isOn(periods: readonly ExcusedPeriod[]): boolean {
  return periods.some(p => !p.deleted && p.to == null);
}

/** The open periods, earliest first. Usually one; two devices can each open one. */
export function openPeriods(periods: readonly ExcusedPeriod[]): ExcusedPeriod[] {
  return periods.filter(p => !p.deleted && p.to == null);
}

// ── Changes ──────────────────────────────────────────────────────────────

/** A new id: the moment plus a random tail, unique across devices in practice. */
export function newPeriodId(now: string, random: () => number = Math.random): string {
  return `ex-${atMs(now).toString(36)}-${Math.floor(random() * 36 ** 6).toString(36)}`;
}

/**
 * Switch on from `from`. Already on: unchanged (the open period stands).
 * Refused (unchanged) when a period already covers a prayer from `from` on.
 */
export function turnOn(
  periods: readonly ExcusedPeriod[],
  from: Slot,
  now: string,
  id: string = newPeriodId(now),
): ExcusedPeriod[] {
  if (isOn(periods)) return periods as ExcusedPeriod[];
  if (overlappingPeriod(periods, { from, to: null })) return periods as ExcusedPeriod[];
  return sortPeriods([...periods, { id, from, to: null, updatedAt: now }]);
}

/**
 * Switch off at `to` (the first prayer that is not excused). Closes EVERY
 * open period — two devices can each have opened one. An open period that
 * began at or after `to` covered nothing and is removed.
 */
export function turnOff(periods: readonly ExcusedPeriod[], to: Slot, now: string): ExcusedPeriod[] {
  if (!isOn(periods)) return periods as ExcusedPeriod[];
  return sortPeriods(
    periods.map(p => {
      if (p.deleted || p.to != null) return p;
      if (compareSlots(to, p.from) <= 0) return { ...p, deleted: true as const, updatedAt: now };
      return { ...p, to, updatedAt: now };
    }),
  );
}

/**
 * Change a period's ends. Refused (unchanged) for an unknown or removed id,
 * ends that would cover nothing, or ends that reach into another period.
 */
export function editPeriod(
  periods: readonly ExcusedPeriod[],
  id: string,
  ends: { from: Slot; to: Slot | null },
  now: string,
): ExcusedPeriod[] {
  const p = periods.find(x => x.id === id);
  if (!p || p.deleted) return periods as ExcusedPeriod[];
  if (ends.to && compareSlots(ends.to, ends.from) <= 0) return periods as ExcusedPeriod[];
  if (overlappingPeriod(periods, ends, id)) return periods as ExcusedPeriod[];
  return sortPeriods(
    periods.map(x => (x.id === id ? { ...x, from: ends.from, to: ends.to, updatedAt: now } : x)),
  );
}

/** Add a closed period, from the past. Refused (unchanged) when it would cover nothing or reach into another. */
export function addPeriod(
  periods: readonly ExcusedPeriod[],
  from: Slot,
  to: Slot,
  now: string,
  id: string = newPeriodId(now),
): ExcusedPeriod[] {
  if (compareSlots(to, from) <= 0) return periods as ExcusedPeriod[];
  if (overlappingPeriod(periods, { from, to })) return periods as ExcusedPeriod[];
  return sortPeriods([...periods, { id, from, to, updatedAt: now }]);
}

/** Remove a period: a tombstone, so the removal travels. */
export function removePeriod(periods: readonly ExcusedPeriod[], id: string, now: string): ExcusedPeriod[] {
  const p = periods.find(x => x.id === id);
  if (!p || p.deleted) return periods as ExcusedPeriod[];
  return periods.map(x => (x.id === id ? { ...x, deleted: true as const, updatedAt: now } : x));
}

/** Set what a period excuses (the Ramadan question's answer). Unchanged for an unknown or removed id, or the same answer. */
export function setPeriodScope(
  periods: readonly ExcusedPeriod[],
  id: string,
  scope: ExcusedScope,
  now: string,
): ExcusedPeriod[] {
  const p = periods.find(x => x.id === id);
  if (!p || p.deleted || p.scope === scope) return periods as ExcusedPeriod[];
  return periods.map(x => (x.id === id ? { ...x, scope, updatedAt: now } : x));
}

/**
 * Periods that share a prayer, made apart again. Every change on a device
 * refuses an overlap, so this only meets one that two devices made apart
 * before they synced (each opened a period, say). Not done in the merge,
 * which must stay a plain join; done on the next write here
 * (`changeExcused`), which a sync that brought one asks for (`afterChange`).
 *
 * EXACT, IN BOTH THINGS EXCUSED. Each group of overlapping periods is cut
 * at every start and end in it, and each piece gets what the group excused
 * there — the prayer, the fast, or both — then neighbouring pieces that
 * excuse the same are joined. So no prayer and no fast changes whether it
 * is excused; only which records say so. When the group agreed on what it
 * excuses, that is one period: its earliest (by start, then id — the same
 * on every device), stretched to cover them all. Pieces past the first take
 * ids made from the first's, so two devices mending the same merge write
 * the same records. The rest are removed. Periods that only touch are left
 * as they are, and so is a period the mending did not change.
 */
export function untangle(periods: readonly ExcusedPeriod[], now: string): ExcusedPeriod[] {
  if (!hasOverlap(periods)) return periods as ExcusedPeriod[];
  const groups: ExcusedPeriod[][] = [];
  let reach: Slot | null = null;
  for (const p of sortPeriods(livePeriods(periods))) {
    const last = groups[groups.length - 1];
    // Still inside the group: it starts before the group's furthest end (or the group is still on).
    if (last && (reach == null || compareSlots(p.from, reach) < 0)) {
      last.push(p);
      if (reach != null) reach = p.to == null ? null : compareSlots(p.to, reach) > 0 ? p.to : reach;
    } else {
      groups.push([p]);
      reach = p.to;
    }
  }
  const out = new Map(periods.map(p => [p.id, p] as const));
  for (const group of groups) {
    const [head] = group;
    if (!head || group.length < 2) continue;
    const pieces = piecesOf(group);
    const base = head.id.slice(0, 56);
    const kept = new Set<string>();
    pieces.forEach((piece, k) => {
      const id = k === 0 ? head.id : `${base}-u${k}`;
      kept.add(id);
      const was = out.get(id);
      const same =
        was && !was.deleted && compareSlots(was.from, piece.from) === 0 && sameSlot(was.to, piece.to) && was.scope === piece.scope;
      if (same) return;
      out.set(id, {
        id,
        from: piece.from,
        to: piece.to,
        updatedAt: now,
        ...(piece.scope ? { scope: piece.scope } : {}),
      });
    });
    for (const p of group) {
      if (!kept.has(p.id)) out.set(p.id, { ...p, deleted: true as const, updatedAt: now });
    }
  }
  return sortPeriods(out.values());
}

type Piece = { from: Slot; to: Slot | null; scope?: ExcusedScope };

/** A group cut at every start and end, each piece with what the group excused there; like neighbours joined. */
function piecesOf(group: readonly ExcusedPeriod[]): Piece[] {
  const cuts: Slot[] = [];
  for (const p of group) for (const x of [p.from, p.to]) if (x && !cuts.some(c => compareSlots(c, x) === 0)) cuts.push(x);
  cuts.sort(compareSlots);
  const anyOn = group.some(p => p.to == null);
  const pieces: Piece[] = [];
  cuts.forEach((from, i) => {
    const to = cuts[i + 1] ?? null;
    if (to == null && !anyOn) return;
    const here = group.filter(p => covers(p, from));
    if (here.length === 0) return;
    const prayer = here.some(excusesPrayer);
    const fast = here.some(excusesFast);
    // Not asked anywhere here: still not asked. Otherwise the answer the pieces add up to.
    const scope: ExcusedScope | undefined =
      prayer && fast ? (here.every(p => p.scope === undefined) ? undefined : 'both') : prayer ? 'prayer' : 'fast';
    const prev = pieces[pieces.length - 1];
    if (prev && prev.to && compareSlots(prev.to, from) === 0 && prev.scope === scope) prev.to = to;
    else pieces.push({ from, to, ...(scope ? { scope } : {}) });
  });
  return pieces;
}

function sameSlot(a: Slot | null, b: Slot | null): boolean {
  return a == null || b == null ? a === b : compareSlots(a, b) === 0;
}

/** Change the shared preferences (the opt-in, the check-in days, the alert pause) as one. */
export function setExcusedPrefs(
  store: ExcusedStore,
  patch: Partial<Pick<ExcusedStore, 'enabled' | 'checkInDays' | 'pauseAlerts'>>,
  now: string,
): ExcusedStore {
  return {
    ...store,
    ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
    ...(patch.pauseAlerts !== undefined ? { pauseAlerts: patch.pauseAlerts } : {}),
    ...(patch.checkInDays !== undefined ? { checkInDays: coerceCheckInDays(patch.checkInDays) } : {}),
    prefsAt: now,
  };
}

// ── Merging two devices ─────────────────────────────────────────────────

/** Of two versions of one period: the newer; at the same moment, the removal; then a fixed order. */
function newerPeriod(a: ExcusedPeriod, b: ExcusedPeriod): ExcusedPeriod {
  const ta = atMs(a.updatedAt);
  const tb = atMs(b.updatedAt);
  if (ta !== tb) return ta > tb ? a : b;
  if (!!a.deleted !== !!b.deleted) return a.deleted ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

/**
 * Two devices' stores. Periods by id, the newer `updatedAt` winning and a
 * tie keeping the removal; the opt-in and check-in days by `prefsAt`, as
 * one. `thisDeviceOnly` is always this device's own — never a peer's, or a
 * newer "off" elsewhere would switch it off here and send the periods out.
 * Commutative, idempotent and associative in everything a peer can send
 * (`sync/merge.ts`).
 */
export function mergeExcused(local: ExcusedStore, incoming: ExcusedStore): ExcusedStore {
  const byId = new Map<string, ExcusedPeriod>();
  for (const p of [...local.periods, ...incoming.periods]) {
    const had = byId.get(p.id);
    byId.set(p.id, had ? newerPeriod(had, p) : p);
  }
  const lp = atMs(local.prefsAt);
  const ip = atMs(incoming.prefsAt);
  const localWins =
    lp !== ip
      ? lp > ip
      : JSON.stringify([local.enabled, local.checkInDays, local.pauseAlerts]) >=
        JSON.stringify([incoming.enabled, incoming.checkInDays, incoming.pauseAlerts]);
  const prefsFrom = localWins ? local : incoming;
  return {
    v: 1,
    enabled: prefsFrom.enabled,
    checkInDays: prefsFrom.checkInDays,
    pauseAlerts: prefsFrom.pauseAlerts,
    prefsAt: prefsFrom.prefsAt,
    thisDeviceOnly: local.thisDeviceOnly,
    periods: sortPeriods(byId.values()),
  };
}

// ── For the readers (T12) ───────────────────────────────────────────────

/**
 * "Is this prayer inside a live period" — the predicate every reader of the
 * journal is handed (docs/ramadan-excused-plan.md §4.6, T12). It does not
 * look at the journal and does not need to: an excused prayer is excused
 * whatever was logged for it, and the readers drop those entries from what
 * they read (`withoutExcused`) without touching what is stored.
 */
export type ExcusedFn = (date: string, prayer: JournalPrayer) => boolean;

/** No periods: every reader takes exactly the path it took before. */
export const NEVER_EXCUSED: ExcusedFn = () => false;

/** The predicate for a list of periods (`NEVER_EXCUSED` when none is live). */
export function excusedFn(periods: readonly ExcusedPeriod[]): ExcusedFn {
  // A fasting-only period leaves its prayers owed.
  const live = livePeriods(periods).filter(excusesPrayer);
  if (live.length === 0) return NEVER_EXCUSED;
  return (date, prayer) => live.some(p => covers(p, { date, prayer }));
}

/**
 * The predicate for a store: its periods while the feature is on, nothing
 * while it is off. Switching it off keeps the periods (T13) but stops them
 * counting anywhere, so the record reads as it did before the feature —
 * what every reader uses.
 */
export function excusedFnFor(store: ExcusedStore): ExcusedFn {
  return store.enabled ? excusedFn(store.periods) : NEVER_EXCUSED;
}

/** One stretch with logging paused, as a widget is told it (T16). */
export type LogPause = { from: Slot; to: Slot | null };

/**
 * What the home-screen widgets are told (docs/ramadan-excused-plan.md,
 * T16): when logging is paused, from `today` on — never why, and never
 * before today. The live periods that reach today's Fajr or later, each
 * start clamped to today's Fajr, oldest first. Nothing while the feature
 * is off.
 *
 * The widget decides at draw time whether a prayer falls inside one
 * (`logPaused`, src/widget/logPause.ts), so a period still on keeps
 * pausing the days the widget rolls onto by itself.
 */
export function logPauses(store: ExcusedStore, today: string): LogPause[] {
  if (!store.enabled) return [];
  const dawn: Slot = { date: today, prayer: 'Fajr' };
  // A fasting-only period leaves the widget offering its prayers.
  return livePeriods(store.periods)
    .filter(excusesPrayer)
    .filter(p => p.to == null || compareSlots(p.to, dawn) > 0)
    .map(p => ({
      from: compareSlots(p.from, dawn) < 0 ? dawn : { date: p.from.date, prayer: p.from.prayer },
      to: p.to == null ? null : { date: p.to.date, prayer: p.to.prayer },
    }))
    .sort((a, b) => compareSlots(a.from, b.from));
}

/**
 * The prayers whose alerts are paused (`pauseAlerts`): the excused ones —
 * prayer-side only, so a fasting-only period pauses nothing — and none at
 * all while the pause or the feature is off.
 */
export function alertsPausedFn(store: ExcusedStore): ExcusedFn {
  return store.pauseAlerts ? excusedFnFor(store) : NEVER_EXCUSED;
}
