/**
 * The hadith of the day: one a day, the same one for everyone on that
 * day, from a list Hassan picked (2026-12-16).
 *
 * FROM A PICKED LIST (`DAILY_IDS`, daily-list.json). A hadith put in front
 * of a reader who did not go looking for it — on Today, in a notification,
 * on a card — is the app choosing for them. Two things are asked of it.
 * That it is sound beyond question: every one is an entry HadeethEnc
 * grades ṣaḥīḥ and attributes to al-Bukhārī or Muslim (D43; until the
 * cards it was "Agreed upon" alone). And that it stands alone: a card that
 * opened the day on the cutting of a thief's hand was a ruling out of the
 * context it is taught in. So a rule draws candidates by HadeethEnc's own
 * topics (virtues, character, remembrance, the heart, the Prophet ﷺ, the
 * hereafter — never punishments, family law, battles or the grave) that fit
 * a card in every app language, and a reader picks from those the ones
 * complete on their own (`scripts/hadith/daily-card-candidates.js`, then
 * `scripts/hadith/daily-list.js`; the list for review is
 * docs/hadith/daily-review.md). One that is "Agreed upon" opens in that
 * list; one that is not opens alone (`dailyHadithList`).
 *
 * BY THE DATE, IN A SHUFFLED ORDER. The day is the reader's own calendar
 * day (year, month, day — no clock, no zone arithmetic: `zoneClock.ts` has
 * why offsets are not parsed here), counted from a fixed day. The days fall
 * into cycles as long as the list: each cycle shows every hadith once, in
 * an order shuffled by the cycle's own number (`cycleOrder`) — so it is
 * another order every cycle, and still the same on every device, before
 * and after a reinstall, which is what lets two people talk about
 * "today's". Nothing is stored and nothing depends on the time of day.
 *
 * It was a fixed step through the list (613 places, which came to 11 back
 * each day), the same order every cycle, and it kept landing in one topic:
 * the list is in HadeethEnc's order, which runs by topic.
 *
 * TWO DAYS RUNNING ARE APART. The first day of a cycle is never the last
 * day of the one before, nor of its subject area; inside a cycle, a day
 * whose area is the day before's is swapped with the nearest later day
 * that is not (the areas come with the list, `daily-list.json`). The last day
 * of a cycle stays where the shuffle put it, so the next cycle can know it
 * without working out the one before that.
 *
 * When the list is rebuilt (`scripts/hadith/daily-list.js`) its length
 * changes and so do the cycles: tomorrow's hadith is another than it
 * would have been. Nothing depends on yesterday's.
 */
import { dailyIndex, dayNumber } from '../daily/cycle';
import DAILY from './daily-list.json';
import { AGREED_IDS, AGREED_LIST } from './catalog';

// The cycle itself lives in `src/daily/cycle.ts`, shared with the ayah of the day.
export { cycleOrder, dailyIndex, dayNumber, seeded } from '../daily/cycle';

/** The hadith of the day's list (HadeethEnc ids), in HadeethEnc's order. */
export const DAILY_IDS: readonly string[] = DAILY.ids;
/** Each one's subject area (`scripts/hadith/daily-list.js`): two days running are kept apart by it. */
export const DAILY_AREAS: readonly string[] = DAILY.areas;

/** The entry id (`h:<HadeethEnc id>`) of the hadith of this calendar day, or null where the list is empty. */
export function dailyHadithId(date: Date, ids: readonly string[] = DAILY_IDS): string | null {
  const areas = ids === DAILY_IDS && DAILY_AREAS.length === ids.length ? DAILY_AREAS : undefined;
  const at = dailyIndex(dayNumber(date.getFullYear(), date.getMonth() + 1, date.getDate()), ids.length, areas);
  return at < 0 ? null : `h:${ids[at]}`;
}

/**
 * The list a day's hadith opens in: "Agreed upon" when it is one of them,
 * so the reader can step on through that list; otherwise none, and it opens
 * alone (since the card rule, the list also draws on what only one of the
 * two Ṣaḥīḥs reports, D43).
 */
export function dailyHadithList(id: string): string | undefined {
  return AGREED_IDS.includes(id.replace(/^h:/, '')) ? AGREED_LIST : undefined;
}
