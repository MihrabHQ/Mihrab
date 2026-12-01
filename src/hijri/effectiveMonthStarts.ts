/**
 * The Ramadan and Shawwal in force: the user's own answers and the
 * announcement of the authority they follow, merged
 * (docs/ramadan-excused-plan.md §4.10, D16).
 *
 * For each month, the first of:
 *   1. the user's confirmed answer — what they were told where they live;
 *   2. the announcement — it counts as confirmed, so no question is asked;
 *   3. the user's "not announced yet" placeholder;
 *   4. nothing: the calendar's date.
 *
 * Nothing here is stored. The announcements live in their own cache, so a
 * corrected or withdrawn entry reaches the phone at its next fetch, and an
 * answer the user gave is never overwritten. Pure.
 */
import type { AuthorityId } from './authorities';
import type { UserMonthStart } from './userMonthStarts';

/** A row in force; `announcedBy` when it is an authority's, not the user's. */
export type MonthStartRow = UserMonthStart & { announcedBy?: AuthorityId };

const key = (r: { year: number; month: number }) => r.year * 100 + r.month;

export function effectiveMonthStarts(
  own: readonly UserMonthStart[],
  announced: readonly MonthStartRow[],
): MonthStartRow[] {
  if (announced.length === 0) return own as MonthStartRow[];
  const out = new Map<number, MonthStartRow>();
  for (const a of announced) out.set(key(a), a);
  for (const r of own) {
    if (r.confirmed || !out.has(key(r))) out.set(key(r), r);
  }
  return [...out.values()].sort((a, b) => key(a) - key(b));
}

/** The authority behind the row for a month, when the row in force is announced. */
export function announcedBy(
  rows: readonly MonthStartRow[],
  year: number,
  month: 9 | 10,
): AuthorityId | null {
  return rows.find(r => r.year === year && r.month === month)?.announcedBy ?? null;
}
