/**
 * THE CHECK-IN on a period left on (docs/ramadan-excused-plan.md §4.6, D7,
 * T13): one notification, `checkInDays` after the start, at midday, that
 * says only "A setting on your Log is still on. Tap to review." and opens
 * the Log. It never ends the period.
 *
 * Discretion: it says nothing of what the setting is, and it rides the
 * end-of-day log prompt's channel, so no channel named for this feature
 * appears in the system's notification settings. It is the only
 * notification this feature ever sends.
 *
 * Rewritten whenever the store changes (`excusedStore.ts`) and after a
 * sync round writes it (`sync/snapshotStore.ts`): scheduled, moved when the
 * start moves, cancelled when the period ends. AlarmManager, like the
 * Ramadan notices (`scheduling.ts`).
 */
import { Platform } from 'react-native';
import notifee, { AndroidImportance } from '../native/Alerts';
import i18n from '../i18n';
import type { ExcusedStore } from '../excused/excused';
import { checkInAt } from '../excused/excusedSlots';
import { buildTimestampTrigger, canUseExactAlarms } from './scheduling';
import { SYSTEM_TONE } from './systemTone';
import { noted, quiet } from '../utils/quiet';

/** Every check-in id starts with this, and nothing else's does. */
export const EXCUSED_CHECK_IN_PREFIX = 'exc-';
export const EXCUSED_CHECK_IN_ID = `${EXCUSED_CHECK_IN_PREFIX}checkin`;
/** `data.route`: the Log (`notificationRoute.ts`). */
export const ROUTE_LOG = 'log';
/** The end-of-day prompt's channel (`endOfDayLog.ts`): a plain "Log" channel. */
const CHANNEL_ID = 'prayer_app_end_of_day_log_tone';

async function ensureChannel(): Promise<string> {
  if (Platform.OS !== 'android') return CHANNEL_ID;
  return notifee.createChannel({
    id: CHANNEL_ID,
    name: i18n.t('endOfDay.channelName', 'End-of-day log'),
    importance: AndroidImportance.DEFAULT,
    sound: SYSTEM_TONE,
  });
}

/** Cancel the check-in, scheduled or showing. */
export async function cancelExcusedCheckIn(): Promise<void> {
  await notifee.cancelTriggerNotification(EXCUSED_CHECK_IN_ID).catch(noted('notifications/excusedCheckIn'));
}

/**
 * Write the check-in for this store: one, at `checkInAt`, or none. Returns
 * the time scheduled, or null. A time already past is not scheduled — the
 * Log row itself says the period is on.
 */
export async function rescheduleExcusedCheckIn(
  store: ExcusedStore,
  now: Date = new Date(),
): Promise<Date | null> {
  await cancelExcusedCheckIn();
  const at = checkInAt(store);
  if (!at || at.getTime() <= now.getTime()) return null;
  try {
    const channelId = await ensureChannel().catch(() => CHANNEL_ID);
    const exact = await canUseExactAlarms().catch(() => false);
    await notifee.createTriggerNotification(
      {
        id: EXCUSED_CHECK_IN_ID,
        title: i18n.t('excused.checkInTitle', 'Log'),
        body: i18n.t('excused.checkInBody', 'A setting on your Log is still on. Tap to review.'),
        data: { route: ROUTE_LOG },
        android: { channelId, smallIcon: 'ic_stat_prayer', pressAction: { id: 'default' } },
      },
      buildTimestampTrigger(at.getTime(), exact),
    );
    return at;
  } catch (quietError) {
    quiet('notifications/excusedCheckIn', quietError);
    return null;
  }
}
