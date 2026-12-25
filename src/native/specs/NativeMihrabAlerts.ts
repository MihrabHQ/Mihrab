/**
 * `MihrabAlerts` as JavaScript sees it — the contract the native module is
 * generated against (README.md in this folder): the notifications by our own
 * code, in place of the library's (src/native/notifee), where that is switched
 * on. What the app asks of the library and no more
 * (`__tests__/alertsCallsUsed.test.ts`); src/native/ownAlerts.ts stands
 * between the two. The method of the platform that has no such thing answers
 * with nothing.
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  /** Our own code has the alerts; false in every release so far. */
  isOn(): boolean;

  createTriggerNotification(notification: Object, trigger: Object): Promise<void>;
  displayNotification(notification: Object): Promise<void>;
  getTriggerNotificationIds(): Promise<Array<string>>;
  getTriggerNotifications(): Promise<Array<Object>>;
  getDisplayedNotifications(): Promise<Array<Object>>;
  /** Null: every one that waits. */
  cancelWaiting(ids: Array<string> | null): Promise<void>;
  cancelShown(ids: Array<string>, tag: string | null): Promise<void>;
  /** The tap the app was opened by, once. */
  getInitialNotification(): Promise<Object | null>;

  getNotificationSettings(): Promise<Object>;
  /** `options`: the iPhone's. */
  requestPermission(options: Object | null): Promise<Object>;

  /** Android's. */
  createChannel(channel: Object): Promise<void>;
  deleteChannel(id: string): Promise<void>;
  getChannel(id: string): Promise<Object | null>;
  openAlarmPermissionSettings(): Promise<void>;
  isBatteryOptimizationEnabled(): Promise<boolean>;
  openBatteryOptimizationSettings(): Promise<void>;
  stopForegroundService(): Promise<void>;

  /** The iPhone's and the Mac's: the buttons an alert may have. */
  setNotificationCategories(categories: Array<Object>): Promise<void>;
  getNotificationCategories(): Promise<Array<Object>>;

  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

export default TurboModuleRegistry.get<Spec>('MihrabAlerts');
