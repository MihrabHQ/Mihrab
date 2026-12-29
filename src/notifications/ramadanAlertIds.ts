/**
 * The Ramadan notices' ids, apart from the scheduler so the fast writer can
 * take a day's "log the fast" notice away the moment the day is recorded,
 * without importing the scheduler (which imports the writer).
 */
import { noted } from '../utils/quiet';
import notifee from '../native/Alerts';

/** `data.route` of a question notice: Today, with the question's sheet open (`ramadan/askRequest.ts`). */
export const ROUTE_RAMADAN_ASK = 'ramadanAsk';
/** Today — the fast, Suhoor and odd-night notices. */
export const ROUTE_TODAY = 'today';
/** The Fasting page — the make-up notice. */
export const ROUTE_FASTING = 'fasting';

/** Every Ramadan notice's id starts with this, and nothing else's does. */
export const RAMADAN_ALERT_PREFIX = 'ram-';

export function ramadanAlertId(kind: string, date: string): string {
  return `${RAMADAN_ALERT_PREFIX}${kind}-${date}`;
}

/**
 * A Ramadan question was answered in the app: the question notices of this
 * evening and the last, if they are in the shade, no longer ask anything.
 */
export async function retireAskAlerts(dates: readonly string[]): Promise<void> {
  for (const date of dates) {
    for (const kind of ['ask-start', 'ask-end', 'ask-end-again']) {
      await notifee.cancelNotification(ramadanAlertId(kind, date)).catch(noted('notifications/ramadanAlertIds'));
    }
  }
}

/** The fast of `date` was recorded: its notice is no longer a question. */
export async function retireFastLogAlert(date: string): Promise<void> {
  const id = ramadanAlertId('fast-log', date);
  await notifee.cancelTriggerNotification(id).catch(noted('notifications/ramadanAlertIds'));
  await notifee.cancelNotification(id).catch(noted('notifications/ramadanAlertIds'));
}
