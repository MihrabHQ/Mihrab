/**
 * What the app asks of the notifications' engine, all of it: twenty-four calls.
 * The other nineteen that notifee had (channel groups, the badge, the phone
 * makers' power pages, the drawer) had no caller and are gone. Code of our own
 * in place of the engine (docs/rewrite-plan.md) has these to answer and no more.
 */
import { readFileSync } from 'fs';
import path from 'path';

const source = readFileSync(path.join(__dirname, '../src/native/notifee/NotifeeApiModule.ts'), 'utf8');

const CALLS = [
  'cancelDisplayedNotification',
  'cancelNotification',
  'cancelTriggerNotification',
  'cancelTriggerNotifications',
  'createChannel',
  'createTriggerNotification',
  'deleteChannel',
  'displayNotification',
  'getChannel',
  'getDisplayedNotifications',
  'getInitialNotification',
  'getNotificationCategories',
  'getNotificationSettings',
  'getTriggerNotificationIds',
  'getTriggerNotifications',
  'isBatteryOptimizationEnabled',
  'onBackgroundEvent',
  'onForegroundEvent',
  'openAlarmPermissionSettings',
  'openBatteryOptimizationSettings',
  'registerForegroundService',
  'requestPermission',
  'setNotificationCategories',
  'stopForegroundService',
];

it('the module offers the calls that are used, and no other', () => {
  const has = [...source.matchAll(/^  public (\w+)/gm)].map(m => m[1]);
  expect(has.sort()).toEqual([...CALLS].sort());
});
