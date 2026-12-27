/**
 * Fasting tracker — task #29.
 *
 * Logs Ramadan fasting days and voluntary fasts. Like the prayer journal
 * (#25), entries persist to **encrypted storage** because fasting history
 * reveals religious practice — sensitive personal data that must never
 * sit in plaintext on disk.
 *
 * Voluntary-fast detection uses pure date math: Mondays/Thursdays are
 * the recurring Sunnah voluntary fasts, plus the three "white days"
 * (13/14/15 of each Hijri month — Ayyam al-Bidh).
 */

import { gregorianToHijri } from '../hijri/convert';
import { isNoFastDay, type HijriDate } from '../hijri/events';
import { civilDayKey } from '../hijri/islamicDay';
import { ramadanDayOfDate } from '../ramadan/ramadanYear';
import { sure } from '../utils/sure';
import { currentRamadanOptions } from '../ramadan/ramadanSettings';

export type FastType = 'ramadan' | 'voluntary' | 'qadha';

export type FastEntry = {
  /** YYYY-MM-DD (local Gregorian). */
  date: string;
  type: FastType;
  /** True when the fast was completed (kept full-day, no break). */
  completed: boolean;
  /** ISO-8601 timestamp the entry was last updated. */
  loggedAt: string;
  /** Optional intention timestamp (set by the niyyah-reminder flow). */
  niyyahAt?: string;
  /** Free-form notes (capped at 500 chars). */
  notes?: string;
  /**
   * A DELETED ENTRY, kept as a dated fact rather than dropped.
   *
   * Deleting used to filter the row out of the array, and the sync merge
   * — which keeps the newest entry per date — cannot tell a row
   * deleted here from a row logged there: the other device still had it,
   * so the delete undid itself on the next round. The journal has always
   * answered this with `status: 'cleared'` (a clear is a WRITE), and this
   * is the same answer in this store's shape. Readers go through
   * `liveFasts`/`findFastEntry`, which never hand back a cleared row;
   * `coerceFastEntries` drops it once it is older than any peer could
   * still argue about.
   */
  cleared?: true;
  /**
   * A Ramadan day NOT fasted — a fast now owed (`balance.ts`). Always with
   * `completed: false`. A `completed: false` row WITHOUT this is not a
   * claim of anything: unticking a fast used to leave exactly that, so it
   * reads as blank, never as owed.
   */
  missed?: true;
  /**
   * Written by the excused-days link (docs/ramadan-excused-plan.md §4.7)
   * rather than by hand. Any hand edit drops it, and from then on the link
   * leaves the row alone.
   */
  via?: 'excused';
};

/** What a day says about its fast. */
export type FastState = 'fasted' | 'not-fasted' | 'blank';

/** How long a deleted entry travels before it is dropped for good. */
export const FAST_TOMBSTONE_TTL_DAYS = 90;

const VALID_TYPES: ReadonlyArray<FastType> = ['ramadan', 'voluntary', 'qadha'];

/** Epoch ms of `loggedAt`, or 0 when it is missing or nonsense. */
function loggedMs(e: FastEntry): number {
  const t = Date.parse(e.loggedAt);
  return Number.isFinite(t) ? t : 0;
}

/**
 * Which of two entries for the SAME DATE stands.
 *
 * ONE FAST A DAY. The store keeps one row per date (`upsertFastEntry`
 * finds by date), but the merge used to key rows by date AND type — so a
 * day changed from voluntary to make-up on one phone arrived on the other
 * as a second row beside the first, and which one the Log showed was
 * whichever came first in the array. With make-up fasts paying off days
 * owed, that could pay a day twice or not at all.
 *
 * The newest `loggedAt` wins. In the same instant: a deletion (the claim
 * an absence cannot make), then a completed fast, then a day marked not
 * fasted, then the type and the whole row in text order — arbitrary, but
 * the same on every device, so the merge stays commutative.
 */
export function pickFastEntry(a: FastEntry, b: FastEntry): FastEntry {
  const ta = loggedMs(a);
  const tb = loggedMs(b);
  if (ta !== tb) return ta > tb ? a : b;
  const rank = (e: FastEntry) =>
    e.cleared === true ? 3 : e.completed ? 2 : e.missed === true ? 1 : 0;
  if (rank(a) !== rank(b)) return rank(a) > rank(b) ? a : b;
  if (a.type !== b.type) return a.type > b.type ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

/** One entry per date (`pickFastEntry`), sorted by date. */
export function onePerDate(entries: readonly FastEntry[]): FastEntry[] {
  const byDate = new Map<string, FastEntry>();
  for (const e of entries) {
    const had = byDate.get(e.date);
    byDate.set(e.date, had ? pickFastEntry(had, e) : e);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function coerceFastEntries(input: unknown): FastEntry[] {
  return onePerDate(coerceFastRows(input));
}

function coerceFastRows(input: unknown): FastEntry[] {
  if (!Array.isArray(input)) return [];
  const out: FastEntry[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
    if (typeof r.type !== 'string' || !VALID_TYPES.includes(r.type as FastType)) continue;
    if (typeof r.completed !== 'boolean') continue;
    if (typeof r.loggedAt !== 'string') continue;
    // Past the window a removal needs, the row is gone everywhere and is
    // pure weight in every sealed file — the same prune `coerceKhatmah`
    // and `coerceSunnahLog` do for their tombstones.
    if (r.cleared === true) {
      const at = Date.parse(r.loggedAt);
      const ttl = FAST_TOMBSTONE_TTL_DAYS * 24 * 60 * 60 * 1000;
      if (Number.isFinite(at) && Date.now() - at > ttl) continue;
    }
    out.push({
      date: r.date,
      type: r.type as FastType,
      completed: r.completed,
      loggedAt: r.loggedAt,
      niyyahAt: typeof r.niyyahAt === 'string' ? r.niyyahAt : undefined,
      notes: typeof r.notes === 'string' ? r.notes.slice(0, 500) : undefined,
      ...(r.cleared === true ? { cleared: true as const } : {}),
      // Only beside `completed: false`: a row claiming both is a fast.
      ...(r.missed === true && r.completed === false ? { missed: true as const } : {}),
      ...(r.via === 'excused' ? { via: 'excused' as const } : {}),
    });
  }
  return out;
}

/**
 * The entries a reader would call theirs — everything but the tombstones.
 *
 * Every list, count, grid and streak goes through this. A cleared row is
 * carried so the deletion can reach the other devices, and it must never
 * be mistaken for a fast that happened.
 */
export function liveFasts(entries: readonly FastEntry[]): FastEntry[] {
  return entries.filter(e => e.cleared !== true);
}

export function upsertFastEntry(
  entries: FastEntry[],
  date: string,
  patch: Partial<Omit<FastEntry, 'date'>>,
): FastEntry[] {
  const idx = entries.findIndex(e => e.date === date);
  const now = new Date().toISOString();
  if (idx === -1) {
    return [
      ...entries,
      {
        date,
        type: patch.type ?? 'voluntary',
        completed: patch.completed ?? true,
        loggedAt: now,
        niyyahAt: patch.niyyahAt,
        notes: patch.notes?.slice(0, 500),
        ...(patch.missed === true && patch.completed === false ? { missed: true as const } : {}),
        ...(patch.via === 'excused' ? { via: 'excused' as const } : {}),
      },
    ];
  }
  const next = [...entries];
  // Logging a day that was deleted brings it back: the tombstone's
  // `cleared` must not ride along, or the write lands on a row every
  // reader skips — "Mark as fasted" on a day once unmarked did nothing.
  const kept: FastEntry = { ...sure(next[idx], 'the fast found above') };
  delete kept.cleared;
  // A fast kept is not a fast owed, and a change the patch does not say
  // came from the excused link is a hand edit (`via`).
  if (patch.completed === true) delete kept.missed;
  if (!('via' in patch)) delete kept.via;
  const merged: FastEntry = { ...kept, ...patch, loggedAt: now };
  if (merged.missed !== true) delete merged.missed;
  if (merged.via !== 'excused') delete merged.via;
  next[idx] = merged;
  return next;
}

/** fasted, not fasted, or blank — the three things a day can say. */
export function fastStateOf(entry: FastEntry | undefined): FastState {
  if (!entry || entry.cleared === true) return 'blank';
  if (entry.completed) return 'fasted';
  return entry.missed === true ? 'not-fasted' : 'blank';
}

/** Record `date` as fasted, as a fast of `type`. */
export function markFasted(entries: FastEntry[], date: string, type: FastType): FastEntry[] {
  return upsertFastEntry(entries, date, { type, completed: true });
}

/**
 * Record a Ramadan `date` as not fasted — owed. `via` marks a row the
 * excused link wrote; leave it out for a hand edit.
 */
export function markNotFasted(
  entries: FastEntry[],
  date: string,
  via?: 'excused',
): FastEntry[] {
  return upsertFastEntry(entries, date, {
    type: 'ramadan',
    completed: false,
    missed: true,
    ...(via ? { via } : {}),
  });
}

export function deleteFastEntry(entries: FastEntry[], date: string): FastEntry[] {
  const now = new Date().toISOString();
  let found = false;
  const next = entries.map(e => {
    if (e.date !== date) return e;
    found = true;
    // A WRITE, not a removal — see `cleared`. `loggedAt` moves with it,
    // because the merge keeps the newest word on a date and
    // this is the newest word.
    return { ...e, cleared: true as const, loggedAt: now };
  });
  return found ? next : entries;
}

export function findFastEntry(
  entries: FastEntry[],
  date: string,
): FastEntry | undefined {
  const found = entries.find(e => e.date === date);
  return found?.cleared === true ? undefined : found;
}

/** Detects whether the given Gregorian date is a recurring Sunnah voluntary
 *  fast: Mondays/Thursdays, the three white days (13–15 Hijri), the Day of
 *  Arafah (9 Dhul Hijjah), Ashura (10 Muharram), or the six of Shawwal (the
 *  2nd to the 7th, as the reminders have them) — and never one of the
 *  days no fast is kept on (`isNoFastDay`: the two Eids, the days of Tashriq).
 */
/** A Gregorian date that is an Eid or a day of Tashriq (`isNoFastDay`). */
export function isNoFastDate(date: Date): boolean {
  return isNoFastDay(gregorianToHijri(date));
}

export function isRecommendedVoluntaryFastDay(date: Date): boolean {
  const h = gregorianToHijri(date);
  // An Eid on a Monday is not a Monday fast, and the 13th of Dhul Hijjah is
  // a day of Tashriq before it is a white day.
  if (isNoFastDay(h)) return false;
  const dow = date.getDay();
  if (dow === 1 || dow === 4) return true; // Monday or Thursday
  // White days
  if (h.day === 13 || h.day === 14 || h.day === 15) return true;
  // Arafah (9 Dhul Hijjah)
  if (h.month === 12 && h.day === 9) return true;
  // Ashura (10 Muharram)
  if (h.month === 1 && h.day === 10) return true;
  // The six of Shawwal — the same days the reminders name (2–7 Shawwal).
  if (h.month === 10 && h.day >= 2 && h.day <= 7) return true;
  return false;
}

/**
 * The Ramadan day (1–30) a civil date's fast belongs to, or null — by the
 * month the user confirmed (`ramadan/ramadanYear.ts`).
 */
export function ramadanDayNumber(date: Date, now: Date = new Date()): number | null {
  return ramadanDayOfDate(civilDayKey(date), currentRamadanOptions(), civilDayKey(now));
}

export type FastStats = {
  /** Ramadan days completed in the current Hijri year (or whichever year is queried). */
  ramadanDaysKept: number;
  /** Voluntary fasts completed in the entire log. */
  voluntaryDaysKept: number;
  /** Qadha (make-up) days completed. */
  qadhaDaysKept: number;
  /** Total days fasted (any type, completed=true). */
  total: number;
  /** Current consecutive-day streak ending today (any-type fasts). */
  currentStreak: number;
};

export function computeFastStats(
  entries: FastEntry[],
  now: Date = new Date(),
): FastStats {
  // `liveFasts` first: a deleted day is carried as a tombstone now, and
  // it still has `completed: true` on it from when it was a fast.
  const completed = liveFasts(entries).filter(e => e.completed);
  const stats: FastStats = {
    ramadanDaysKept: 0,
    voluntaryDaysKept: 0,
    qadhaDaysKept: 0,
    total: completed.length,
    currentStreak: 0,
  };
  for (const e of completed) {
    if (e.type === 'ramadan') stats.ramadanDaysKept += 1;
    else if (e.type === 'voluntary') stats.voluntaryDaysKept += 1;
    else if (e.type === 'qadha') stats.qadhaDaysKept += 1;
  }
  // Streak: walk back day-by-day from today as long as a completed entry exists.
  const completedDates = new Set(completed.map(e => e.date));
  const cursor = new Date(now);
  cursor.setHours(12, 0, 0, 0); // noon to avoid DST shift edges
  let streak = 0;
  for (;;) {
    const key = formatDate(cursor);
    if (!completedDates.has(key)) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  stats.currentStreak = streak;
  return stats;
}

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

/** Re-export — kept here so consumers can import HijriDate from this module
 *  alongside the fast types without reaching into hijri/. */
export type { HijriDate };
