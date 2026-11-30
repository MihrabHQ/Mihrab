/**
 * The Ramadan notices' ids, apart from the scheduler so the fast writer can
 * take a day's "log the fast" notice away the moment the day is recorded,
 * without importing the scheduler (which imports the writer).
 */
import notifee from '../native/Alerts';

/** Every Ramadan notice's id starts with this, and nothing else's does. */
export const RAMADAN_ALERT_PREFIX = 'ram-';

export function ramadanAlertId(kind: string, date: string): string {
  return `${RAMADAN_ALERT_PREFIX}${kind}-${date}`;
}

/** The fast of `date` was recorded: its notice is no longer a question. */
export async function retireFastLogAlert(date: string): Promise<void> {
  const id = ramadanAlertId('fast-log', date);
  await notifee.cancelTriggerNotification(id).catch(() => {});
  await notifee.cancelNotification(id).catch(() => {});
}
