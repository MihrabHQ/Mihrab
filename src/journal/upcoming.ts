/**
 * Which of the five have not happened yet.
 *
 * Pulled out of the Log screen so the rule can be tested on its own, because
 * it is enforced in two places that must not drift: the status chips, which
 * grey out, and "Mark all on time", which has to skip the same prayers. A
 * button that filled in an Isha four hours away would write a claim into the
 * user's own record that they never made — and the record is the product.
 */
import type { TimingsMap } from '../types/prayer';
import type { JournalPrayer } from './journal';
import { ishraqForDay, type IshraqPlace, type IshraqRule } from '../prayer/ishraqTime';

/** The earliest Ishrāq rule the app offers — used to unlock Duha when Ishrāq itself is off. */
export const EARLIEST_ISHRAQ_RULE: IshraqRule = 'minutes15';

/** Minutes past local midnight, or null if the string is not a clock time. */
export function minutesOfDay(value: unknown): number | null {
  const m = /^\s*(\d{1,2}):(\d{2})/.exec(String(value ?? ''));
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

/**
 * The prayers in `prayers` whose time is still ahead of `now`.
 *
 * Empty unless `isToday` — a past day happened in full, and there is no
 * future day to be on. Empty too when the timetable is missing: a day older
 * than the local cache, or one logged in another city, greys out nothing.
 * Refusing to record a prayer because the app has misplaced its own
 * timetable would be the app's problem charged to the user.
 */
export function upcomingPrayers(
  prayers: readonly JournalPrayer[],
  times: TimingsMap | undefined,
  now: Date,
  isToday: boolean,
): Set<JournalPrayer> {
  const out = new Set<JournalPrayer>();
  if (!isToday || !times) return out;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  for (const p of prayers) {
    const at = minutesOfDay(times[p]);
    if (at !== null && at > nowMinutes) out.add(p);
  }
  return out;
}

/**
 * Whether Duha's time (Ishrāq) is still ahead of `now`.
 *
 * Uses the reader's selected Ishrāq rule when Ishrāq is turned on, or the
 * earliest rule the app offers (`minutes15`, 15 minutes after sunrise) when
 * Ishrāq is off. Empty/false on past days or when Sunrise/Dhuhr are missing,
 * matching `upcomingPrayers`.
 */
export function isDuhaUpcoming(
  times: TimingsMap | undefined,
  now: Date,
  isToday: boolean,
  ishraqEnabled: boolean,
  ishraqRule: IshraqRule,
  place: IshraqPlace,
): boolean {
  if (!isToday || !times) return false;
  const rule = ishraqEnabled ? ishraqRule : EARLIEST_ISHRAQ_RULE;
  const clock =
    ishraqForDay(now, times, rule, place) ??
    (rule !== EARLIEST_ISHRAQ_RULE
      ? ishraqForDay(now, times, EARLIEST_ISHRAQ_RULE, place)
      : undefined);
  const at = minutesOfDay(clock);
  if (at === null) return false;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return at > nowMinutes;
}
