/**
 * The authorities' own Hijri calendars, from mihrab-methods' feed
 * (`hijri.json` on its main, beside the certification record): for each, the
 * month starts the authority prints, how it begins a month, the rule its
 * unprinted months are predicted by (and the feed's own prediction, where
 * it gives one), its name in the app's languages, and whose readers follow
 * it by default (#172, December 2026).
 *
 * The calendars are data, not code: a new authority's calendar, every new
 * month, a better prediction, reaches an installed app with the feed,
 * without an update. A copy is bundled (src/providers/data/
 * hijriCalendars.json), the last one downloaded is kept on the phone
 * (`feed.ts`), and the newest by `updated` is in force.
 *
 * THE READER IS mihrab-methods' OWN (`feedReader.ts`, a copy made by
 * scripts/sync-methods.ts): what this app accepts is what that repository
 * tests, and what its daily feed check holds its main to. It ignores what
 * it does not know and drops only a calendar it cannot honour, so the file
 * may grow for years under an installed app. Do not parse the feed
 * anywhere else, and do not teach the app to NEED a field the reader
 * treats as optional.
 *
 * HOW FAR THE FEED REACHES WITHOUT AN UPDATE, said plainly:
 *   - a new calendar, months, names, a prediction (`predicted`): any build;
 *   - `sources`: a prayer source this build has;
 *   - `countries`: a country this build can tell (`countryAt` draws the
 *     countries it routes on and their neighbours, not the world);
 *   - `announces`: an announcing authority this build knows
 *     (`authorities.ts`). Another needs an update.
 * Anything else is ignored, and the reader shown the app's own calendar.
 *
 * This module is the feed in force, on a module of its own so that the
 * calendar and the settings can import it without importing each other.
 */
import bundled from '../providers/data/hijriCalendars.json';
import {
  HIJRI_CALENDAR_ID,
  hijriAnnouncementsOf,
  hijriCalendarFor,
  hijriCalendarName,
  parseHijriFeed,
  type HijriCalendar,
  type HijriFeed,
  type HijriMonth,
} from './feedReader';

export { parseHijriFeed, isNewerHijriFeed, settleHijriStarts } from './feedReader';
export type { HijriFeed };
export type FeedCalendar = HijriCalendar;
export type FeedMonth = HijriMonth;

/** A calendar's id: what a setting may store, and what a table is keyed by. */
export const FEED_ID = HIJRI_CALENDAR_ID;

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
  return hijriCalendarName(feed, id, lang);
}

/** The calendar a reader follows on Automatic: their prayer source's, else their country's, if the feed names one. */
export function feedCalendarFor(source: string, country?: string | null): string | null {
  return hijriCalendarFor(feed, { source, country });
}

/** The months that are an announcing authority's announcements (a calendar by sighting that says so). */
export function feedAnnouncementsOf(authority: string): readonly FeedMonth[] {
  return hijriAnnouncementsOf(feed, authority);
}
