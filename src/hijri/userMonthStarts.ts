/**
 * THE USER'S OWN MONTH STARTS — Ramadan and Shawwal, as announced where
 * they live (docs/ramadan-excused-plan.md §4.1).
 *
 * The calendar the user chose says when Ramadan begins; the authority they
 * follow may say a day either side, and only on the evening itself. The
 * app asks, and the answer is kept here — one row per (Hijri year, month)
 * — and applied inside the Hijri conversion (`calendar.ts`,
 * `settleUserStarts`), so that every reader of a Hijri date, the widget and
 * the alerts included, follows the user's month without knowing it did.
 *
 * Only Ramadan (9) and Shawwal (10). Those are the two months the app asks
 * about, and a list that could move any month would be a second calendar
 * setting with no question in front of it.
 *
 * Pure: no storage, no clock, no conversion. `storage.ts` coerces the
 * setting through `coerceUserMonthStarts`; sync merges two devices' lists
 * through `mergeUserMonthStarts`.
 */
import { isRealDay } from './overridesFile';

export type UserMonthStart = {
  /** Hijri year. */
  year: number;
  /** Ramadan (9) or Shawwal (10); nothing else is accepted. */
  month: 9 | 10;
  /** The civil date of the month's first day, local `YYYY-MM-DD`. */
  start: string;
  /**
   * True when the user said so. False for an answer that is only a
   * placeholder: "not yet" moves the start a day on and asks again.
   */
  confirmed: boolean;
  /** ISO time the row was written — the merge's tie-breaker. */
  at: string;
};

/** How many Hijri years back a row is kept. The fasting grid steps back five. */
export const USER_MONTH_STARTS_KEEP_YEARS = 5;

function rowKey(r: { year: number; month: number }): number {
  return r.year * 100 + r.month;
}

function atMs(iso: string): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

/**
 * Which of two rows for the same month stands: the newer `at`, and on equal
 * times the one whose text sorts later — an arbitrary rule, but the same
 * one on every device, so the merge stays commutative.
 */
function newer(a: UserMonthStart, b: UserMonthStart): UserMonthStart {
  const ta = atMs(a.at);
  const tb = atMs(b.at);
  if (ta !== tb) return ta > tb ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

function validRow(v: unknown): UserMonthStart | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  if (!Number.isInteger(r.year) || (r.year as number) < 1400 || (r.year as number) > 1600) {
    return null;
  }
  if (r.month !== 9 && r.month !== 10) return null;
  if (typeof r.start !== 'string' || !isRealDay(r.start)) return null;
  if (typeof r.at !== 'string' || !Number.isFinite(Date.parse(r.at))) return null;
  return {
    year: r.year as number,
    month: r.month,
    start: r.start,
    confirmed: r.confirmed === true,
    at: r.at,
  };
}

function sorted(rows: Iterable<UserMonthStart>): UserMonthStart[] {
  return [...rows].sort((a, b) => rowKey(a) - rowKey(b));
}

/**
 * The stored list, cleaned: bad rows dropped, one row per month (the
 * newer), and — when the current Hijri year is given — rows more than
 * `USER_MONTH_STARTS_KEEP_YEARS` behind it dropped. The merge calls this
 * without a year, so that what two devices agree on never depends on
 * either one's clock.
 */
export function coerceUserMonthStarts(
  input: unknown,
  currentHijriYear?: number,
): UserMonthStart[] {
  if (!Array.isArray(input)) return [];
  const byMonth = new Map<number, UserMonthStart>();
  for (const v of input) {
    const row = validRow(v);
    if (!row) continue;
    if (
      currentHijriYear != null &&
      row.year < currentHijriYear - USER_MONTH_STARTS_KEEP_YEARS
    ) {
      continue;
    }
    const k = rowKey(row);
    const had = byMonth.get(k);
    byMonth.set(k, had ? newer(had, row) : row);
  }
  return sorted(byMonth.values());
}

/**
 * Two devices' lists: every month either has, and for a month both have,
 * the newer answer. Commutative, idempotent and associative, like every
 * rule in `sync/merge.ts`.
 */
export function mergeUserMonthStarts(
  local: unknown,
  incoming: unknown,
): UserMonthStart[] {
  return coerceUserMonthStarts([
    ...coerceUserMonthStarts(local),
    ...coerceUserMonthStarts(incoming),
  ]);
}

/** Replace (or add) the row for one month. */
export function withUserMonthStart(
  list: readonly UserMonthStart[],
  row: UserMonthStart,
): UserMonthStart[] {
  return sorted([...list.filter(r => rowKey(r) !== rowKey(row)), row]);
}

/** The row for one month, or undefined. */
export function userMonthStartFor(
  list: readonly UserMonthStart[],
  year: number,
  month: 9 | 10,
): UserMonthStart | undefined {
  return list.find(r => r.year === year && r.month === month);
}
