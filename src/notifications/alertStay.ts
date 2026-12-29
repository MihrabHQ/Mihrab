/**
 * How long the full-screen prayer alert stays over the lock screen (#180).
 *
 * It used to go after ten minutes, lit all that time: too long for a phone
 * whose adhan was over in three, and too short for someone who has the sound
 * off and learns from the page that the prayer is in. So how long it stays is
 * the reader's to say, and it is lit for ten minutes at most.
 *
 *   adhan   as long as the adhan plays (a minute where none does)
 *   10 30 60   minutes
 *   end     until half an hour before the prayer's time is over: the next
 *           prayer, and sunrise for Fajr
 *
 * The page itself is Kotlin's (`AlarmStay.kt`), which works the moment out
 * when the alert is shown: an alert is written days ahead.
 */
export const ALERT_STAYS = ['adhan', '10', '30', '60', 'end'] as const;
export type AlertStay = (typeof ALERT_STAYS)[number];
export const DEFAULT_ALERT_STAY: AlertStay = 'end';

export function coerceAlertStay(value: unknown): AlertStay {
  return ALERT_STAYS.find(s => s === value) ?? DEFAULT_ALERT_STAY;
}
