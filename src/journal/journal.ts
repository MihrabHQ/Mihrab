/**
 * Prayer journal — task #25.
 *
 * Tap each prayer to mark it on-time / late / missed / qadha (make-up).
 * All data is private and never leaves the device. Storage is via the
 * encrypted layer (the same one that holds coordinates) since
 * "did/didn't pray X today" is sensitive personal information.
 *
 * Data model is a flat append-only log: one entry per (date, prayer)
 * combination. Re-marking a prayer overwrites the previous status.
 */

import { sure } from '../utils/sure';
/**
 * What the log can say about one prayer.
 *
 * ── WHY `cleared` IS A STATUS AND NOT A DELETION ──────────────────────
 *
 * Un-logging used to drop the row. That is correct on one device and
 * wrong the moment there are two: `mergeJournal` is a last-write-wins
 * register keyed by (date, prayer), so an absent row carries no opinion
 * and the other device's copy simply wins. Removing a mis-tap on your
 * phone, then syncing, put it straight back — silently, and by design
 * (`merge.ts` says in as many words that nothing is ever deleted).
 *
 * Issue #13 made that a real cost rather than a theoretical one: someone
 * back-filled three months by accident and asked for a way out. A reset
 * that the next sync round undoes is not a way out.
 *
 * So a clear is a WRITE, not a deletion — a row with `cleared` and a fresh
 * `loggedAt`. The merge needs no new rule and none of its three properties
 * move: it is still newest-wins on the same key, with one more value in
 * the domain. Nothing accumulates either, because a tombstone REPLACES the
 * entry it clears rather than sitting beside it.
 *
 * Everything that reads the journal must treat it as unlogged. The single
 * place that guarantees it is `indexByDate`, which every streak and score
 * goes through; `isLogged` is the check for anywhere else.
 */
export type JournalStatus = 'on-time' | 'late' | 'missed' | 'qadha' | 'cleared';

/** A status a prayer can actually be IN — everything but the tombstone. */
export type LoggedStatus = Exclude<JournalStatus, 'cleared'>;

/** The four a person can choose. `cleared` is what un-choosing writes. */
export const LOGGABLE_STATUSES: readonly LoggedStatus[] = [
  'on-time',
  'late',
  'missed',
  'qadha',
];

/** Is this a prayer the user actually recorded, rather than a tombstone? */
export function isLogged(entry: JournalEntry): boolean {
  return entry.status !== 'cleared';
}
export type JournalPrayer = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';

export type JournalEntry = {
  /** YYYY-MM-DD in local time. */
  date: string;
  prayer: JournalPrayer;
  status: JournalStatus;
  /** ISO timestamp when the user logged this entry. */
  loggedAt: string;
  /**
   * Optional private personal note — task #82. Stored only in the
   * encrypted journal blob; never logged or transmitted. Empty string
   * and undefined are equivalent (no note).
   */
  note?: string;
  /**
   * Prayed in congregation. Present only when the reader said so: absent is
   * "not said", never "alone". An older build drops the field and keeps the
   * row's `loggedAt`, so its copy never outranks this one (`mergeJournal`).
   */
  congregation?: true;
};

/** A prayer that was prayed can have been prayed in congregation; a missed or cleared one cannot. */
const canBeCongregation = (status: JournalStatus): boolean => status !== 'missed' && status !== 'cleared';

/** Parse + sanitize a stored entries array. Drops malformed records. */
export function coerceJournalEntries(input: unknown): JournalEntry[] {
  if (!Array.isArray(input)) return [];
  // `cleared` included: a tombstone that failed to parse would be dropped,
  // and the entry it was clearing would come back on the next sync round.
  const VALID_STATUS: JournalStatus[] = [
    'on-time',
    'late',
    'missed',
    'qadha',
    'cleared',
  ];
  const VALID_PRAYER: JournalPrayer[] = [
    'Fajr',
    'Dhuhr',
    'Asr',
    'Maghrib',
    'Isha',
  ];
  const out: JournalEntry[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date))
      continue;
    if (
      typeof r.prayer !== 'string' ||
      !VALID_PRAYER.includes(r.prayer as JournalPrayer)
    )
      continue;
    if (
      typeof r.status !== 'string' ||
      !VALID_STATUS.includes(r.status as JournalStatus)
    )
      continue;
    if (typeof r.loggedAt !== 'string') continue;
    const note = typeof r.note === 'string' ? r.note : undefined;
    out.push({
      date: r.date,
      prayer: r.prayer as JournalPrayer,
      status: r.status as JournalStatus,
      loggedAt: r.loggedAt,
      ...(note !== undefined ? { note } : {}),
      ...(r.congregation === true && canBeCongregation(r.status as JournalStatus) ? { congregation: true as const } : {}),
    });
  }
  return out;
}

/**
 * Update the personal note on an existing entry, or create a fresh
 * entry with `status: 'on-time'` if none exists yet (the user is
 * jotting down a thought without picking a status). Empty string
 * removes the note.
 */
export function setEntryNote(
  entries: JournalEntry[],
  date: string,
  prayer: JournalPrayer,
  note: string,
  now: Date = new Date(),
): JournalEntry[] {
  const trimmed = note.trim();
  const idx = entries.findIndex(e => e.date === date && e.prayer === prayer);
  if (idx < 0) {
    // No entry yet — create one with a neutral default status. The
    // user can change the status later via the row buttons.
    return [
      ...entries,
      {
        date,
        prayer,
        status: 'on-time',
        loggedAt: now.toISOString(),
        ...(trimmed ? { note: trimmed } : {}),
      },
    ];
  }
  const next = entries.slice();
  const prev = sure(next[idx], 'the prayer found above');
  next[idx] = {
    ...prev,
    note: trimmed || undefined,
  };
  return next;
}

/** Return all entries for a given date (any prayer). Used by month view. */
export function entriesForDate(
  entries: JournalEntry[],
  date: string,
): JournalEntry[] {
  return entries.filter(e => e.date === date && isLogged(e));
}

/** Return all unique dates (YYYY-MM-DD) that have any entry, sorted ascending. */
export function loggedDates(entries: JournalEntry[]): string[] {
  const seen = new Set<string>();
  // A day whose every entry has been cleared is a day with nothing logged
  // on it, not a logged day with nothing in it — the difference decides
  // whether "Fill in earlier days" offers it and whether the graph draws
  // paper or a mark.
  for (const e of entries) if (isLogged(e)) seen.add(e.date);
  return Array.from(seen).sort();
}

/**
 * Add or update a journal entry. If an entry for the same (date, prayer)
 * already exists, it's replaced (last-write-wins) and the older entry is
 * discarded — the journal is intent-of-record, not append-only audit log.
 *
 * What was said BESIDE the status stays: the note, and that it was prayed in
 * congregation (unless it was missed after all). Correcting "on time" to
 * "late" used to lose the note without a word.
 */
export function upsertEntry(
  entries: JournalEntry[],
  date: string,
  prayer: JournalPrayer,
  status: JournalStatus,
  now: Date = new Date(),
): JournalEntry[] {
  const was = entries.find(e => e.date === date && e.prayer === prayer);
  const filtered = entries.filter(
    e => !(e.date === date && e.prayer === prayer),
  );
  return [
    ...filtered,
    {
      date,
      prayer,
      status,
      loggedAt: now.toISOString(),
      ...(was?.note ? { note: was.note } : {}),
      ...(was?.congregation && canBeCongregation(status) ? { congregation: true as const } : {}),
    },
  ];
}

/**
 * Say, or take back, that a logged prayer was prayed in congregation.
 *
 * It re-stamps `loggedAt`: the sync merge is newest-wins on the whole row, so
 * a change that kept the old stamp would be undone by the other device. A
 * prayer that is not logged, or was missed, is left alone.
 */
export function setCongregation(
  entries: JournalEntry[],
  date: string,
  prayer: JournalPrayer,
  on: boolean,
  now: Date = new Date(),
): JournalEntry[] {
  const was = entries.find(e => e.date === date && e.prayer === prayer);
  if (!was || !canBeCongregation(was.status) || (was.congregation === true) === on) return entries;
  return entries.map(e => {
    if (e !== was) return e;
    const { congregation: _was, ...rest } = e;
    return { ...rest, loggedAt: now.toISOString(), ...(on ? { congregation: true as const } : {}) };
  });
}

/** Was this prayer logged as prayed in congregation? */
export function inCongregation(entries: readonly JournalEntry[], date: string, prayer: JournalPrayer): boolean {
  return entries.find(e => e.date === date && e.prayer === prayer)?.congregation === true;
}

/**
 * Un-log one (date, prayer) — the Journal's tap-to-deselect (#145) and the
 * single-prayer half of the reset asked for in issue #13.
 *
 * Writes a tombstone rather than dropping the row; see `JournalStatus` for
 * why an absent row is not an opinion and comes back from the other device.
 * A prayer that was never logged stays absent: there is nothing to say.
 */
export function clearEntry(
  entries: JournalEntry[],
  date: string,
  prayer: JournalPrayer,
  now: Date = new Date(),
): JournalEntry[] {
  const existing = entries.find(e => e.date === date && e.prayer === prayer);
  if (!existing || !isLogged(existing)) return entries;
  return entries.map(e =>
    e.date === date && e.prayer === prayer
      ? { date, prayer, status: 'cleared' as const, loggedAt: now.toISOString() }
      : e,
  );
}

/**
 * Un-log everything in a date range, inclusive, or the whole journal when
 * no range is given.
 *
 * One function for a day, a month, a year and everything, because they are
 * the same operation with different endpoints — and because a second
 * implementation of "clear these" is a second chance to leave a row behind
 * that the next sync round then restores over the top of the reset.
 *
 * Only rows that are actually logged become tombstones. Clearing a range
 * that is already clear returns the array unchanged, so a repeated reset
 * does not keep re-stamping `loggedAt` and does not keep waking sync.
 */
export function clearRange(
  entries: JournalEntry[],
  from: string | null,
  to: string | null,
  now: Date = new Date(),
): JournalEntry[] {
  const stamp = now.toISOString();
  let changed = false;
  const next = entries.map(e => {
    if (!isLogged(e)) return e;
    if (from !== null && e.date < from) return e;
    if (to !== null && e.date > to) return e;
    changed = true;
    return {
      date: e.date,
      prayer: e.prayer,
      status: 'cleared' as const,
      loggedAt: stamp,
    };
  });
  return changed ? next : entries;
}

/** Lookup the status of a single (date, prayer) cell, or null if unlogged. */
export function getEntryStatus(
  entries: JournalEntry[],
  date: string,
  prayer: JournalPrayer,
): LoggedStatus | null {
  const hit = entries.find(e => e.date === date && e.prayer === prayer);
  // A tombstone answers "not logged", which is the same answer a prayer
  // nobody has touched gives — so the caller never has to know the
  // difference, and none of them do.
  return hit && isLogged(hit) ? (hit.status as LoggedStatus) : null;
}

export type JournalStats = {
  /** Number of entries logged on-time, across all dates. */
  onTime: number;
  late: number;
  missed: number;
  qadha: number;
  /** Total prayers logged (any status). */
  total: number;
  /** On-time fraction (0..1) over all logged prayers. NaN when total === 0. */
  onTimeRatio: number;
};

/** Aggregate stats over the entire journal (or a filtered subset passed in). */
export function computeStats(entries: JournalEntry[]): JournalStats {
  let onTime = 0,
    late = 0,
    missed = 0,
    qadha = 0;
  for (const e of entries) {
    if (e.status === 'on-time') onTime += 1;
    else if (e.status === 'late') late += 1;
    else if (e.status === 'missed') missed += 1;
    else if (e.status === 'qadha') qadha += 1;
  }
  const total = onTime + late + missed + qadha;
  return {
    onTime,
    late,
    missed,
    qadha,
    total,
    onTimeRatio: total === 0 ? Number.NaN : onTime / total,
  };
}

const ALL_PRAYERS: JournalPrayer[] = [
  'Fajr',
  'Dhuhr',
  'Asr',
  'Maghrib',
  'Isha',
];

/** `YYYY-MM-DD` in local time — the same shape the entries are keyed by. */
function fmt(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

/** date -> prayer -> status, for O(1) day lookup. */
function indexByDate(
  entries: JournalEntry[],
): Map<string, Map<JournalPrayer, JournalStatus>> {
  const byDate = new Map<string, Map<JournalPrayer, JournalStatus>>();
  for (const e of entries) {
    // THE place tombstones are kept out of. Every streak and every "is this
    // day perfect / spoiled" question goes through this index, and
    // `isSpoiled` treats anything that is not on-time as a spoiler — so a
    // cleared prayer left in here would break a streak the user never broke.
    if (!isLogged(e)) continue;
    let day = byDate.get(e.date);
    if (!day) {
      day = new Map();
      byDate.set(e.date, day);
    }
    day.set(e.prayer, e.status);
  }
  return byDate;
}

/**
 * Excused prayers (docs/ramadan-excused-plan.md §4.6): "is this prayer in a
 * live period" — `excused/excused.ts` builds it (`excusedFn`). Kept as a
 * plain function type here so the journal does not import the excused
 * module, which imports the journal. The default excuses nothing, and then
 * every function below takes exactly the path it took before.
 */
export type ExcusedPredicate = (date: string, prayer: JournalPrayer) => boolean;
export const NO_EXCUSED: ExcusedPredicate = () => false;

/**
 * The journal as the record reads it: without what was logged for a prayer
 * that is excused.
 *
 * AN EXCUSED PRAYER IS EXCUSED, WHATEVER WAS LOGGED FOR IT. It used to be
 * the other way about — a prayer logged inside a period was "simply
 * logged" — and a period switched on over days already logged left the
 * graph saying two things at once. Now the period wins everywhere the
 * record is READ: the graph, the streaks, the day's score, what is owed,
 * the widgets. Nothing is taken out of the stored journal: this is a view,
 * and ending or removing the period shows every entry again as it was.
 *
 * Writers never use it. They work on the stored journal, or the entries
 * hidden here would be lost on the next save.
 */
export function withoutExcused<T extends { date: string; prayer: JournalPrayer }>(
  entries: T[],
  excused: ExcusedPredicate | undefined,
): T[] {
  if (!excused || excused === NO_EXCUSED) return entries;
  let hidden = false;
  const shown = entries.filter(e => {
    const out = excused(e.date, e.prayer);
    if (out) hidden = true;
    return !out;
  });
  return hidden ? shown : entries;
}

/**
 * A day for the streaks:
 *   perfect — every prayer on time, or unlogged and excused (at least one on time)
 *   skip    — all five unlogged and excused: it neither counts nor breaks
 *   other   — anything else
 * With nothing excused, `perfect` is what it always was: all five present
 * and all five on time.
 *
 * Shared by both streaks on purpose: the longest must be measured with the
 * same ruler as the current one, or a user can be shown a "best" smaller
 * than the streak they are standing in.
 */
function streakKind(
  day: Map<JournalPrayer, JournalStatus> | undefined,
  date: string,
  excused: ExcusedPredicate,
): 'perfect' | 'skip' | 'other' {
  let excusedCount = 0;
  for (const p of ALL_PRAYERS) {
    const status = day?.get(p);
    if (status === 'on-time') continue;
    if (status == null && excused(date, p)) {
      excusedCount += 1;
      continue;
    }
    return 'other';
  }
  return excusedCount === ALL_PRAYERS.length ? 'skip' : 'perfect';
}

/** Something is already recorded that no later prayer can take back. */
function isSpoiled(
  day: Map<JournalPrayer, JournalStatus> | undefined,
): boolean {
  if (!day) return false;
  for (const status of day.values()) {
    if (status !== 'on-time') return true;
  }
  return false;
}

/**
 * The longest run of perfect days anywhere in the journal — the personal
 * best the current streak is measured against.
 *
 * RECOMPUTED, NOT REMEMBERED. Storing a high-water mark would mean a number
 * that cannot be corrected: the Log screen lets any past day be edited and
 * "Fill in earlier days" writes whole weeks at once, so a stored best would
 * drift away from the record it claims to describe and there would be no way
 * back. Deriving it costs one pass over a journal that is at most a few
 * thousand entries, and it is only ever recomputed when that journal changes.
 *
 * Unlike the current streak this asks nothing about today. Today is either
 * already perfect, in which case it is part of a run like any other day, or
 * it is not, in which case it belongs to no run yet. There is no third state
 * to be careful about, because a best is a fact about finished days.
 */
export function computeLongestStreak(
  entries: JournalEntry[],
  /**
   * Excused prayers (§4.6): a fully excused day is skipped — it neither
   * counts nor breaks a run — and a partly excused day is perfect when
   * every prayer that is not excused was on time.
   */
  excused: ExcusedPredicate = NO_EXCUSED,
): number {
  const byDate = indexByDate(withoutExcused(entries, excused));
  const kind = (date: string) => streakKind(byDate.get(date), date, excused);

  const perfect = new Set<string>();
  for (const date of byDate.keys()) {
    if (kind(date) === 'perfect') perfect.add(date);
  }
  if (perfect.size === 0) return 0;
  // A perfect day always has an entry, so runs lie between these two;
  // the walks below never go past them through a period still open.
  let first = '';
  let last = '';
  for (const d of perfect) {
    if (first === '' || d < first) first = d;
    if (d > last) last = d;
  }

  /** The day before `key`, via a noon-anchored Date so DST cannot shift it. */
  function dayBefore(key: string): string | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
    if (Number.isNaN(d.getTime())) return null;
    d.setDate(d.getDate() - 1);
    return fmt(d);
  }

  let longest = 0;
  for (const start of perfect) {
    // Only walk forward from the START of a run, so each run is measured
    // once however long it is — the whole thing stays O(days). Skipped
    // (fully excused) days are walked through, not stopped at.
    let before = dayBefore(start);
    while (before !== null && before >= first && kind(before) === 'skip') {
      before = dayBefore(before);
    }
    if (before !== null && perfect.has(before)) continue;

    let run = 0;
    let cursor: string | null = start;
    while (cursor !== null && cursor <= last) {
      const k = perfect.has(cursor) ? 'perfect' : kind(cursor);
      if (k === 'other') break;
      if (k === 'perfect') run += 1;
      const next = new Date(
        Number(cursor.slice(0, 4)),
        Number(cursor.slice(5, 7)) - 1,
        Number(cursor.slice(8, 10)),
        12,
      );
      next.setDate(next.getDate() + 1);
      cursor = fmt(next);
    }
    if (run > longest) longest = run;
  }
  return longest;
}

/**
 * Consecutive days on which all five prayers were logged on time, ending
 * today or yesterday.
 *
 * TODAY IS NOT OVER, AND THE STREAK MUST NOT PRETEND IT IS. This used to
 * start counting at today and stop the instant today was not already five
 * from five, so someone who had prayed every prayer on time for three months
 * was told "0 days" over breakfast, every single morning, until Isha went
 * in. The comment above the loop even described the right rule; the code
 * never implemented it. A streak is a claim about the past.
 *
 * So today is in one of three states:
 *
 *   - all five on time      -> it counts, and the walk starts here
 *   - nothing wrong with it -> undecided; the walk starts at yesterday, and
 *                              an untouched morning shows the run intact
 *   - already spoiled       -> a late, missed or qadha prayer is a fact that
 *                              today can no longer undo, so the streak ends
 *                              now rather than at midnight
 *
 * That last case is where this deliberately parts company with
 * `computeSunnahStreak`, which has no way to be spoiled early: every sunnah
 * is optional, so an unfinished sunnah day is only ever unfinished. A fard
 * prayer marked missed is a different kind of fact, and carrying yesterday's
 * number for another twelve hours after the user has recorded one would be
 * flattery rather than a record.
 */
export function computeCurrentStreak(
  entries: JournalEntry[],
  now: Date = new Date(),
  /** Excused prayers (§4.6), as in `computeLongestStreak`. */
  excused: ExcusedPredicate = NO_EXCUSED,
): number {
  const byDate = indexByDate(withoutExcused(entries, excused));
  const kind = (d: Date) => streakKind(byDate.get(fmt(d)), fmt(d), excused);

  // Noon, so that adding and subtracting days never lands on an hour that
  // does not exist — the same anchor `computeSunnahStreak` and
  // `computeFastStats` use. A cursor left on the wall-clock time of `now`
  // is one DST boundary away from counting a day twice or skipping one.
  const cur = new Date(now);
  cur.setHours(12, 0, 0, 0);

  const today = byDate.get(fmt(cur));
  if (kind(cur) !== 'perfect') {
    // A spoiled today ends the run here and now; an unfinished one is simply
    // not part of the record yet, so the question moves to yesterday. A
    // fully excused today is neither: it is skipped like any excused day.
    if (isSpoiled(today)) return 0;
    cur.setDate(cur.getDate() - 1);
  }

  let streak = 0;
  // A year and a day bounds the loop against a corrupt clock; no streak
  // anyone can hold needs more.
  for (let i = 0; i < 366; i++) {
    const k = kind(cur);
    if (k === 'other') break;
    // A fully excused day neither counts nor breaks (§4.6).
    if (k === 'perfect') streak += 1;
    cur.setDate(cur.getDate() - 1);
  }
  return streak;
}

/**
 * What each status is worth when the graph colours a day.
 *
 * The square used to darken by the NUMBER of entries, which meant a day
 * marked missed five times looked exactly like a day prayed five times on
 * time — the graph said "you logged" when the user read it as "you prayed",
 * which is worse than saying nothing at all.
 *
 * A missed prayer is worth nothing, so it darkens nothing. Late and qadha
 * are worth less than on time but far more than nothing: both mean the
 * prayer was prayed, and a graph that flattened them to zero would tell a
 * traveller making up Dhuhr on the road that the day was a write-off.
 */
export const STATUS_WEIGHT: Record<LoggedStatus, number> = {
  'on-time': 1,
  late: 0.7,
  qadha: 0.45,
  missed: 0,
};

export type DayScore = {
  /** 0…5, weighted by status — what the fill depth is drawn from. */
  kept: number;
  /** How many of the five have any entry at all, whatever it says. */
  logged: number;
  /**
   * How many were marked `missed`.
   *
   * Tracked separately from the score because it is not a quantity of
   * anything — it is a flag on the day. People use `missed` as a note to
   * themselves that a prayer is owed and will be made up, so the day needs
   * to be findable later; a day of four on-time and one missed is a strong
   * green square and the one thing the user is looking for in it is
   * invisible in the depth. The graph draws a mark from this.
   */
  missed: number;
  /**
   * How many of the five were excused (unlogged, inside a period — §4.6):
   * out of the denominator, so a day is scored on the prayers that were
   * owed. Present only when one was; a day with none reads as it always did.
   */
  excused?: number;
};

/**
 * Every logged day, scored. `logged` is kept separately from `kept` so the
 * graph can tell "nothing recorded" (blank paper) from "recorded, and none
 * of them kept" (a mark, because the user did the work of logging it).
 */
export function scoreByDay(
  entries: JournalEntry[],
  /** Excused prayers (§4.6): counted on the days that have entries. */
  excused: ExcusedPredicate = NO_EXCUSED,
): Map<string, DayScore> {
  // What was logged for an excused prayer is not part of the day's score.
  entries = withoutExcused(entries, excused);
  const out = new Map<string, DayScore>();
  for (const e of entries) {
    if (!isLogged(e)) continue;
    const cur = out.get(e.date) ?? { kept: 0, logged: 0, missed: 0 };
    cur.kept += STATUS_WEIGHT[e.status as LoggedStatus] ?? 0;
    cur.logged += 1;
    if (e.status === 'missed') cur.missed += 1;
    out.set(e.date, cur);
  }
  if (excused !== NO_EXCUSED) {
    const byDate = indexByDate(entries);
    for (const [date, score] of out) {
      const day = byDate.get(date);
      const n = ALL_PRAYERS.filter(p => day?.get(p) == null && excused(date, p)).length;
      if (n > 0) score.excused = n;
    }
  }
  return out;
}
