/**
 * Our own code for the notifications (OwnAlerts.kt, OwnAlerts.swift) under
 * the names the library's module has, so that NotifeeApiModule.ts and all
 * above it are the same whichever is on. Null where it is not: every release
 * so far, the desktop and the browser.
 */
import { Platform } from 'react-native';
import NativeMihrabAlerts, { type Spec } from './specs/NativeMihrabAlerts';
import { nativeModule } from './nativeModule';

/** What of a notification to take away (`NotificationType` in notifee/utils). */
const ALL = 0;
const SHOWN = 1;
const WAITING = 2;

type Library = Record<string, unknown>;
let made: Library | null | undefined;

/** Asked once: which of the two has the alerts does not change under a running app. */
export function ownAlerts(): Library | null {
  if (made !== undefined) return made;
  const own = nativeModule(NativeMihrabAlerts, 'MihrabAlerts') as Spec | undefined;
  return (made = own?.isOn?.() === true ? asTheLibrary(own) : null);
}

function asTheLibrary(own: Spec): Library {
  const cancel = async (ids: string[], which: number, tag: string | null | undefined): Promise<void> => {
    if (which !== WAITING) await own.cancelShown(ids, tag ?? null);
    if (which !== SHOWN) await own.cancelWaiting(ids);
  };
  return {
    ANDROID_API_LEVEL: Platform.OS === 'android' ? Platform.Version : undefined,
    addListener: (name: string) => own.addListener(name),
    removeListeners: (count: number) => own.removeListeners(count),

    createTriggerNotification: (n: object, t: object) => own.createTriggerNotification(n, t),
    displayNotification: (n: object) => own.displayNotification(n),
    getTriggerNotificationIds: () => own.getTriggerNotificationIds(),
    getTriggerNotifications: () => own.getTriggerNotifications(),
    getDisplayedNotifications: () => own.getDisplayedNotifications(),
    getInitialNotification: () => own.getInitialNotification(),

    cancelTriggerNotifications: () => own.cancelWaiting(null),
    // Android's call for all of them …
    cancelAllNotificationsWithIds: cancel,
    // … and the iPhone's, one for each.
    cancelTriggerNotificationsWithIds: (ids: string[]) => cancel(ids, WAITING, null),
    cancelTriggerNotification: (id: string) => cancel([id], WAITING, null),
    cancelDisplayedNotification: (id: string) => cancel([id], SHOWN, null),
    cancelNotification: (id: string) => cancel([id], ALL, null),

    getNotificationSettings: () => own.getNotificationSettings(),
    requestPermission: (options?: object) => own.requestPermission(options ?? null),

    createChannel: (c: object) => own.createChannel(c),
    deleteChannel: (id: string) => own.deleteChannel(id),
    getChannel: (id: string) => own.getChannel(id),
    openAlarmPermissionSettings: () => own.openAlarmPermissionSettings(),
    isBatteryOptimizationEnabled: () => own.isBatteryOptimizationEnabled(),
    openBatteryOptimizationSettings: () => own.openBatteryOptimizationSettings(),
    stopForegroundService: () => own.stopForegroundService(),

    setNotificationCategories: (c: object[]) => own.setNotificationCategories(c),
    getNotificationCategories: () => own.getNotificationCategories(),
  };
}

/** Tests. */
export function _resetOwnAlertsForTests(): void {
  made = undefined;
}
