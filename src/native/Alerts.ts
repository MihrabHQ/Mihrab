/**
 * ── THE APP'S NOTIFICATIONS, THROUGH ONE DOOR ────────────────────────
 *
 * Every notification the app posts, schedules, cancels or hears about —
 * the prayer alerts and their adhan, the reminders, the Qur'an download's
 * progress, the permission questions — goes through this file. Nothing
 * else in `src/` or `index.js` names the library underneath
 * (`__tests__/alertsThroughOneDoor.test.ts`).
 *
 * WHAT IS BEHIND IT. Our own native code: `android/…/alerts/OwnAlerts.kt`
 * and `ios/PrayerApp/OwnAlerts.swift`. Between that and this file is the
 * JavaScript of Notifee 9.1.8 (Apache-2.0, no longer maintained), in
 * `src/native/notifee/`: the types, and the checking and filling in of what
 * is asked. Its native half was the engine until 2.48.
 *
 * The API is notifee's: the default export is its module object, the
 * named exports its enums and types. A test mocks THIS file
 * (jest.setup.js does, for every suite).
 */
export { default } from './notifee';
export * from './notifee';

import validateNotification from './notifee/validators/validateNotification';
import validateTrigger from './notifee/validators/validateTrigger';
import type { Notification, Trigger } from './notifee';

/**
 * An alert as `createTriggerNotification` hands it to the native engine,
 * without handing it over: for alerts kept to be posted later
 * (notifications/alertPlan.ts).
 */
export function asPosted(
  notification: Notification,
  trigger: Trigger,
): { notification: object; trigger: object } {
  return { notification: validateNotification(notification), trigger: validateTrigger(trigger) };
}
