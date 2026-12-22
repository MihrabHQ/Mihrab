/**
 * The authorities' own Hijri calendars, from mihrab-methods' feed
 * (`hijri.json` on its main, beside the certification record): for each, the
 * month starts the authority prints, the rule its unprinted months are
 * predicted by, its name in the app's languages and the prayer sources whose
 * readers follow it by default (#172, December 2026).
 *
 * The calendars are data, not code: a new authority's calendar, and every
 * new month, reaches an installed app with the feed, without an update. A
 * copy is bundled (src/providers/data/hijriCalendars.json, made by
 * scripts/sync-methods.js), the last one downloaded is kept on the phone
 * (`feed.ts`), and the newest by `updated` is in force.
 *
 * Pure state and parsing, on a module of its own so that the calendar and
 * the file's parser can import it without importing each other.
 */
import bundled from '../providers/data/hijriCalendars.json';

export type FeedMonth = { year: number; month: number; start: string };

export type FeedCalendar = {
  /**
   * How the authority begins a month. By 'sighting': announced the evening
   * before, so every month listed is an announcement — its Ramadan and
   * Shawwal are taken as announced (`calendar.ts`). 'calculated': printed
   * ahead, and a sighting may still overrule it at Ramadan and the Eids
   * (Umm al-Qura's calendar and Saudi Arabia's announcement), so its months
   * are never taken for announcements. A feed that does not say is read as
   * calculated.
   */
  basis: 'sighting' | 'calculated';
  /** What the months the authority has not printed yet are predicted by. */
  before: 'mabims' | 'khgt';
  /** The app's prayer sources whose readers follow it on Automatic. */
  sources: readonly string[];
  /** Its name by language; `en` always. */
  names: Readonly<Record<string, string>>;
  months: readonly FeedMonth[];
};

export type HijriFeed = { updated: string; calendars: Readonly<Record<string, FeedCalendar>> };

/** A calendar's id: what a setting may store, and what a table is keyed by. */
export const FEED_ID = /^[a-z][a-z0-9]{1,19}$/;
/** The app's own calendars, which a feed calendar may not stand in for. */
const OWN = new Set(['tabular', 'mabims', 'khgt', 'auto']);

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const UPDATED = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?$/;
const isRealDay = (s: unknown): s is string =>
  typeof s === 'string' && YMD.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

function month(e: unknown): FeedMonth | null {
  const o = e as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return null;
  const { year, month: m, start } = o;
  if (!Number.isInteger(year) || (year as number) < 1400 || (year as number) > 1600) return null;
  if (!Number.isInteger(m) || (m as number) < 1 || (m as number) > 12) return null;
  if (!isRealDay(start)) return null;
  return { year: year as number, month: m as number, start };
}

/**
 * The feed, or null when it is not one. A calendar that does not hold (a
 * bad month, a month twice, no English name, a rule to predict by that
 * this build does not have) is dropped alone: one
 * authority's slip does not take the others with it.
 */
export function parseHijriFeed(raw: unknown): HijriFeed | null {
  const f = raw as Record<string, unknown> | null;
  if (!f || typeof f !== 'object' || f.schema !== 1) return null;
  if (typeof f.updated !== 'string' || !UPDATED.test(f.updated)) return null;
  if (!f.calendars || typeof f.calendars !== 'object') return null;
  const calendars: Record<string, FeedCalendar> = {};
  for (const [id, c] of Object.entries(f.calendars as Record<string, unknown>)) {
    const o = c as Record<string, unknown> | null;
    if (!FEED_ID.test(id) || OWN.has(id) || !o || typeof o !== 'object') continue;
    // A rule this build cannot predict by: the calendar cannot be shown whole.
    if (o.before !== 'mabims' && o.before !== 'khgt') continue;
    const names = o.names as Record<string, unknown> | undefined;
    if (!names || typeof names.en !== 'string' || !names.en) continue;
    if (!Array.isArray(o.months)) continue;
    const months = o.months.map(month);
    if (months.some(m => !m)) continue;
    const keys = new Set((months as FeedMonth[]).map(m => m.year * 100 + m.month));
    if (keys.size !== months.length) continue;
    calendars[id] = {
      basis: o.basis === 'sighting' ? 'sighting' : 'calculated',
      before: o.before,
      sources: Array.isArray(o.sources) ? o.sources.filter((s): s is string => typeof s === 'string') : [],
      names: Object.fromEntries(Object.entries(names).filter(([, v]) => typeof v === 'string' && v)) as Record<string, string>,
      months: months as FeedMonth[],
    };
  }
  return { updated: f.updated, calendars };
}

let feed: HijriFeed = parseHijriFeed(bundled) ?? { updated: '', calendars: {} };

/** The feed in force. */
export function hijriFeed(): HijriFeed {
  return feed;
}

/** Make this the feed in force (`calendar.ts` rebuilds the tables). */
export function replaceHijriFeed(next: HijriFeed): void {
  feed = next;
}

/** The feed's calendars' ids, in its order. */
export function feedCalendarIds(): string[] {
  return Object.keys(feed.calendars);
}

/** A feed calendar's name in a language, or its English one. */
export function feedCalendarName(id: string, lang: string): string | null {
  const c = feed.calendars[id];
  if (!c) return null;
  return c.names[lang] ?? c.names[lang.split('-')[0]] ?? c.names.en;
}

/** The calendar a prayer source's readers follow on Automatic, if a feed calendar names it. */
export function feedCalendarForSource(source: string): string | null {
  for (const [id, c] of Object.entries(feed.calendars)) if (c.sources.includes(source)) return id;
  return null;
}
