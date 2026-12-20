/**
 * "Keep the adhan playing" (`adhanKeepsPlaying`, Android, off by default).
 *
 * ── WHY THE ALERT IS LEFT ALONE ───────────────────────────────────────
 *
 * On Android the adhan is the alert's own sound: the channel plays it, the
 * system holds it, and taking the alert away is what stops it. Log prayer
 * and Snooze took it away — a question answered — and the adhan stopped
 * mid-call with it (reported from a Pixel 7 Pro, Dec 2026: "the adhan is
 * cut off when I press Log prayer, in the shade and on the alarm screen").
 * So did a tap that opened the app (`autoCancel`).
 *
 * With the setting on they leave the alert exactly as it is. Not posted
 * again to say "Logged": an update to an alert that is sounding stops the
 * sound too, `onlyAlertOnce` or not — tried on the emulator (Android 17,
 * Dec 2026): the alert said "Logged. The adhan plays on." and the adhan
 * had stopped. The prayer is logged and the snooze placed all the same;
 * the alert goes when it is swiped away (which stops the adhan, as it
 * always has: the one way to quiet it that needs no button), when its
 * prayer is logged and the adhan's time is over (`prayedLeftovers.ts`), or
 * at the next prayer (its own timeout).
 */
import { Platform } from 'react-native';
import type { Notification } from '../native/Alerts';

/** Whether this alert was scheduled to keep its adhan (`prayerNotifications.ts`). */
export function keepsAdhan(notification: Notification | undefined): boolean {
  const data = notification?.data ?? {};
  return Platform.OS === 'android' && data.keep === '1' && data.usesAdhan === '1';
}
