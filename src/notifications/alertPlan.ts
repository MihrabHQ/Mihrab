/**
 * THE IPHONE'S ALERTS, FURTHER AHEAD THAN IT CAN HOLD.
 *
 * An iPhone keeps the 64 soonest alerts an app has waiting and drops the
 * rest without a word, and it runs nothing of the app when one is shown
 * with the app closed. So prayer alerts were written four days ahead, and a
 * phone whose app was not opened for four days stopped alerting.
 *
 * Now the app makes its alerts a month ahead, every word and sound of them,
 * and:
 *
 *  1. registers as many as fit, soonest first (`alertBudget`);
 *  2. hands all of them to the native side, which keeps them in a file and
 *     registers more whenever iOS gives the app a moment in the background
 *     (ios/PrayerApp/AlertPlan.swift). It works nothing out: an alert is
 *     posted exactly as it was made here;
 *  3. sets one last alert, shortly before the registered ones end, asking
 *     for the app to be opened (`noticeTimeFor`). iOS decides when, and
 *     whether, it gives that moment, so it cannot be promised.
 *
 * ANDROID holds any number and gives the app a moment at every alert, so the
 * four days are registered as before and the days after them, to
 * `ANDROID_ALERT_DAYS`, are left with the native side (AlertPlan.kt), which
 * registers four more when those run low — where the whole app was started
 * for it every second day. Not a month: with the app started now and then,
 * the widgets' days and what else is written from storage are renewed too.
 * And the days end where Ramadan has something to say (`daysBeforeRamadan`):
 * its questions and notices are made three days ahead, by the app.
 *
 * The rules here are ios/Contract/AlertPlanChoice.swift's too, and
 * contract-tests/alert-plan.json holds both to the same answers.
 */

/** Days of alerts made on an iPhone, an iPad and a Mac; elsewhere four. */
export const IOS_ALERT_DAYS = 30;
export const ALERT_DAYS = 4;
/** Days of alerts made on Android; `ALERT_DAYS` of them registered at a time. */
export const ANDROID_ALERT_DAYS = 14;

/** What iOS keeps waiting for one app. */
export const IOS_PENDING_LIMIT = 64;
/** Left free: the last alert, a snooze, a reminder set in the meantime. */
export const PENDING_RESERVE = 4;
/**
 * Prayer alerts never go below this many, however many reminders wait: iOS
 * then drops what is furthest off, which is the reminders' far days too.
 */
export const PRAYER_ALERTS_FLOOR = 40;

/** The last alert's id. Not one of the prayers' (`pt-`), which are swept by prefix. */
export const COVERAGE_NOTICE_ID = 'alerts-end';

const HOUR = 60 * 60 * 1000;
/** Safety cap for how long a delivered prayer notification lingers before it
 *  auto-dismisses, when the next prayer is unusually far off (e.g. Isha→Fajr). */
export const MAX_LINGER_MS = 12 * HOUR;
/** The last alert comes at least this long before the alerts end … */
export const NOTICE_BEFORE_END_MS = 12 * HOUR;
/** … and is not set at all when that is sooner than this. */
export const NOTICE_NOT_BEFORE_MS = 12 * HOUR;

/** How many prayer alerts may be registered beside `others` waiting alerts of other kinds. */
export function alertBudget(others: number): number {
  return Math.max(PRAYER_ALERTS_FLOOR, IOS_PENDING_LIMIT - PENDING_RESERVE - others);
}

/**
 * The instant up to and including which alerts are registered: the
 * `budget`-th soonest, alerts of the same instant kept together only if
 * they all fit. Infinity when everything fits.
 */
export function registeredUntil(times: readonly number[], budget: number): number {
  if (times.length <= budget) return Infinity;
  const sorted = [...times].sort((a, b) => a - b);
  let i = budget - 1;
  while (i >= 0 && sorted[i] === sorted[budget]) i--;
  return sorted[Math.max(i, 0)] ?? Infinity;
}

/** When the last alert comes, of the times offered (12:30 of each day), or null for none. */
export function noticeTimeFor(
  lastAlertAt: number,
  offered: readonly number[],
  now: number,
): number | null {
  let best: number | null = null;
  for (const t of offered) {
    if (t > lastAlertAt - NOTICE_BEFORE_END_MS || t < now + NOTICE_NOT_BEFORE_MS) continue;
    if (best === null || t > best) best = t;
  }
  return best;
}

/** 12:30 by the phone's clock on each of `days` days from `base`. */
export function noticeTimes(base: Date, days: number): number[] {
  return Array.from({ length: days }, (_, i) =>
    new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, 12, 30).getTime(),
  );
}
