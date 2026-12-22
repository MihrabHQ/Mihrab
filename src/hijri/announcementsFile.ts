/**
 * The published-announcements file (data/hijri/v1/announcements.json): its
 * shape, its validation, and the rows it gives one authority
 * (docs/ramadan-excused-plan.md §4.10). Pure — fetching lives in
 * `announcements.ts`.
 *
 * Unlike `overridesFile.ts`, which refuses the whole file for one bad entry,
 * each announcement here stands alone: they come from different countries on
 * different evenings, and a typo in Algeria's must not take Morocco's away
 * on the night it matters. Only the schema refuses the file.
 *
 * Indonesia has no entries here. Every sidang isbat result is already in
 * overrides.json's `mabims` list, and for the authority `id` that list is
 * the announcement: one place to edit.
 */
import type { MonthStartOverride } from './calendar';
import { isAuthorityId, type AuthorityId } from './authorities';
import { USER_MONTH_STARTS_KEEP_YEARS, type UserMonthStart } from './userMonthStarts';
import { isRealDay } from './overridesFile';

export type Announcement = {
  authority: AuthorityId;
  year: number;
  month: 9 | 10;
  /** Civil date of the month's first day, yyyy-mm-dd. */
  start: string;
  source: string;
  url: string;
};

export type AnnouncementsFile = { schema: 1; announcements: Announcement[] };

/** A month start as an authority announced it, shaped like the user's own. */
export type AnnouncedStart = UserMonthStart & { announcedBy: AuthorityId };

/** Not a time anyone wrote; announced rows are never stored or merged. */
const ANNOUNCED_AT = '1970-01-01T00:00:00.000Z';

function validEntry(e: unknown): Announcement | null {
  if (!e || typeof e !== 'object') return null;
  const o = e as Record<string, unknown>;
  if (!isAuthorityId(o.authority)) return null;
  if (!Number.isInteger(o.year) || (o.year as number) < 1400 || (o.year as number) > 1600) return null;
  if (o.month !== 9 && o.month !== 10) return null;
  if (typeof o.start !== 'string' || !isRealDay(o.start)) return null;
  if (typeof o.source !== 'string' || o.source.trim() === '') return null;
  if (typeof o.url !== 'string' || !/^https:\/\/\S+$/.test(o.url)) return null;
  return {
    authority: o.authority,
    year: o.year as number,
    month: o.month,
    start: o.start,
    source: o.source,
    url: o.url,
  };
}

/**
 * The file, or null for another schema. Bad entries are dropped one by
 * one; two for the same authority and month are both dropped (which one is
 * right is not the app's to guess). With `currentHijriYear`, entries more
 * than `USER_MONTH_STARTS_KEEP_YEARS` behind it or more than one year ahead
 * are dropped too — the fasting grid reads five years back.
 */
export function parseAnnouncements(raw: unknown, currentHijriYear?: number): AnnouncementsFile | null {
  if (!raw || typeof raw !== 'object') return null;
  const f = raw as Record<string, unknown>;
  if (f.schema !== 1) return null;
  const list = Array.isArray(f.announcements) ? f.announcements : [];
  const valid: Announcement[] = [];
  for (const e of list) {
    const a = validEntry(e);
    if (!a) continue;
    if (
      currentHijriYear != null &&
      (a.year < currentHijriYear - USER_MONTH_STARTS_KEEP_YEARS || a.year > currentHijriYear + 1)
    ) {
      continue;
    }
    valid.push(a);
  }
  const key = (a: Announcement) => `${a.authority}:${a.year * 100 + a.month}`;
  const count = new Map<string, number>();
  for (const a of valid) count.set(key(a), (count.get(key(a)) ?? 0) + 1);
  return { schema: 1, announcements: valid.filter(a => count.get(key(a)) === 1) };
}

/**
 * The Ramadan and Shawwal one authority announced, as rows. For `id`, the
 * corrections' `mabims` list (the sidang isbat results); for the others,
 * their entries in the file.
 */
export function announcedRowsFor(
  authority: AuthorityId | null,
  announcements: readonly Announcement[],
  mabims: readonly MonthStartOverride[],
  /**
   * The months of the calendar that mihrab-methods' feed says gives this
   * authority's announcements (Morocco's; never a calendar printed ahead,
   * such as Umm al-Qura's): a reader there is not asked (December 2026).
   * An announcement in the file, entered by hand, stands over the same
   * month.
   */
  printed: readonly MonthStartOverride[] = [],
): AnnouncedStart[] {
  if (!authority) return [];
  const fasting = (o: MonthStartOverride) => o.month === 9 || o.month === 10;
  const byHand = announcements.filter(a => a.authority === authority);
  const source =
    authority === 'id'
      ? mabims.filter(fasting)
      : [...byHand, ...printed.filter(o => fasting(o) && !byHand.some(a => a.year === o.year && a.month === o.month))];
  return source
    .map(o => ({
      year: o.year,
      month: o.month as 9 | 10,
      start: o.start,
      confirmed: true,
      at: ANNOUNCED_AT,
      announcedBy: authority,
    }))
    .sort((a, b) => a.year - b.year || a.month - b.month);
}
