/*
 * Copyright (c) 2016-present Invertase Limited
 */

import { AppRegistry } from 'react-native';
import { Module } from './types/Module';
import {
  AndroidChannel,
  AndroidNotificationSetting,
  NativeAndroidChannel,
} from './types/NotificationAndroid';
import {
  AuthorizationStatus,
  InitialNotification,
  Notification,
  Event,
  TriggerNotification,
  DisplayedNotification,
  NotificationSettings,
} from './types/Notification';
import { Trigger } from './types/Trigger';
import NotifeeNativeModule, { NativeModuleConfig } from './NotifeeNativeModule';
import {
  isAndroid,
  isArray,
  isFunction,
  isIOS,
  isString,
  kReactNativeNotifeeForegroundServiceHeadlessTask,
  kReactNativeNotifeeNotificationBackgroundEvent,
  kReactNativeNotifeeNotificationEvent,
  NotificationType,
} from './utils';
import validateNotification from './validators/validateNotification';
import validateTrigger from './validators/validateTrigger';
import validateAndroidChannel from './validators/validateAndroidChannel';
import { IOSNotificationCategory, IOSNotificationPermissions } from './types/NotificationIOS';
import validateIOSCategory from './validators/validateIOSCategory';
import validateIOSPermissions from './validators/validateIOSPermissions';

let backgroundEventHandler: (event: Event) => Promise<void>;

let registeredForegroundServiceTask: (notification: Notification) => Promise<void>;

if (isAndroid) {
  // Register foreground service
  AppRegistry.registerHeadlessTask(kReactNativeNotifeeForegroundServiceHeadlessTask, () => {
    if (!registeredForegroundServiceTask) {
      console.warn(
        '[notifee] no registered foreground service has been set for displaying a foreground notification.',
      );
      return (): Promise<void> => Promise.resolve();
    }

    return ({ notification }): Promise<void> => registeredForegroundServiceTask(notification);
  });
}

export default class NotifeeApiModule extends NotifeeNativeModule implements Module {
  constructor(config: NativeModuleConfig) {
    super(config);
    if (isAndroid) {
      // Register background handler
      AppRegistry.registerHeadlessTask(kReactNativeNotifeeNotificationEvent, () => {
        return (event: Event): Promise<void> => {
          if (!backgroundEventHandler) {
            console.warn(
              '[notifee] no background event handler has been set. Set a handler via the "onBackgroundEvent" method.',
            );
            return Promise.resolve();
          }
          return backgroundEventHandler(event);
        };
      });
    } else if (isIOS) {
      this.emitter.addListener(
        kReactNativeNotifeeNotificationBackgroundEvent,
        (event: Event): Promise<void> => {
          if (!backgroundEventHandler) {
            console.warn(
              '[notifee] no background event handler has been set. Set a handler via the "onBackgroundEvent" method.',
            );
            return Promise.resolve();
          }

          return backgroundEventHandler(event);
        },
      );
    }
  }

  public getTriggerNotificationIds = (): Promise<string[]> => {
    if (isAndroid || isIOS) {
      return this.native.getTriggerNotificationIds();
    }

    return Promise.resolve([]);
  };

  public getTriggerNotifications = (): Promise<TriggerNotification[]> => {
    if (isAndroid || isIOS) {
      return this.native.getTriggerNotifications();
    }

    return Promise.resolve([]);
  };

  public getDisplayedNotifications = (): Promise<DisplayedNotification[]> => {
    if (isAndroid || isIOS) {
      return this.native.getDisplayedNotifications();
    }

    return Promise.resolve([]);
  };

  public cancelTriggerNotifications = (notificationIds?: string[]): Promise<void> => {
    if (isAndroid || isIOS) {
      if (notificationIds) {
        if (isAndroid) {
          return this.native.cancelAllNotificationsWithIds(
            notificationIds,
            NotificationType.TRIGGER,
            null,
          );
        }
        return this.native.cancelTriggerNotificationsWithIds(notificationIds);
      }
      return this.native.cancelTriggerNotifications();
    }

    return Promise.resolve();
  };

  public cancelNotification = (notificationId: string, tag?: string): Promise<void> => {
    if (!isString(notificationId)) {
      throw new Error("notifee.cancelNotification(*) 'notificationId' expected a string value.");
    }

    if (isAndroid) {
      return this.native.cancelAllNotificationsWithIds([notificationId], NotificationType.ALL, tag);
    }

    if (isIOS) {
      return this.native.cancelNotification(notificationId);
    }

    return Promise.resolve();
  };

  public cancelDisplayedNotification = (notificationId: string, tag?: string): Promise<void> => {
    if (!isString(notificationId)) {
      throw new Error(
        "notifee.cancelDisplayedNotification(*) 'notificationId' expected a string value.",
      );
    }

    if (isAndroid) {
      return this.native.cancelAllNotificationsWithIds(
        [notificationId],
        NotificationType.DISPLAYED,
        tag,
      );
    }

    if (isIOS) {
      return this.native.cancelDisplayedNotification(notificationId);
    }

    return Promise.resolve();
  };

  public cancelTriggerNotification = (notificationId: string): Promise<void> => {
    if (!isString(notificationId)) {
      throw new Error(
        "notifee.cancelTriggerNotification(*) 'notificationId' expected a string value.",
      );
    }

    if (isAndroid) {
      return this.native.cancelAllNotificationsWithIds(
        [notificationId],
        NotificationType.TRIGGER,
        null,
      );
    }

    if (isIOS) {
      return this.native.cancelTriggerNotification(notificationId);
    }

    return Promise.resolve();
  };

  public createChannel = (channel: AndroidChannel): Promise<string> => {
    let options: AndroidChannel;
    try {
      options = validateAndroidChannel(channel);
    } catch (e: any) {
      throw new Error(`notifee.createChannel(*) ${e.message}`);
    }

    if (isAndroid) {
      if (this.native.ANDROID_API_LEVEL < 26) {
        return Promise.resolve(options.id);
      }

      return this.native.createChannel(options).then(() => {
        return options.id;
      });
    }

    return Promise.resolve('');
  };

  public deleteChannel = (channelId: string): Promise<void> => {
    if (!isString(channelId)) {
      throw new Error("notifee.deleteChannel(*) 'channelId' expected a string value.");
    }

    if (isAndroid && this.native.ANDROID_API_LEVEL >= 26) {
      return this.native.deleteChannel(channelId);
    }

    return Promise.resolve();
  };

  public displayNotification = (notification: Notification): Promise<string> => {
    let options: Notification;
    try {
      options = validateNotification(notification);
    } catch (e: any) {
      throw new Error(`notifee.displayNotification(*) ${e.message}`);
    }

    if (isIOS || isAndroid) {
      return this.native.displayNotification(options).then((): string => {
        return options.id as string;
      });
    }

    return Promise.resolve('');
  };

  public openAlarmPermissionSettings = (): Promise<void> => {
    if (isAndroid) {
      return this.native.openAlarmPermissionSettings();
    }

    return Promise.resolve();
  };

  public createTriggerNotification = (
    notification: Notification,
    trigger: Trigger,
  ): Promise<string> => {
    let options: Notification;
    let triggerOptions: Trigger;

    try {
      options = validateNotification(notification);
    } catch (e: any) {
      throw new Error(`notifee.createTriggerNotification(*) ${e.message}`);
    }

    try {
      triggerOptions = validateTrigger(trigger);
    } catch (e: any) {
      throw new Error(`notifee.createTriggerNotification(*) ${e.message}`);
    }

    if (isIOS || isAndroid) {
      return this.native.createTriggerNotification(options, triggerOptions).then((): string => {
        return options.id as string;
      });
    }

    return Promise.resolve('');
  };

  public getChannel = (channelId: string): Promise<NativeAndroidChannel | null> => {
    if (!isString(channelId)) {
      throw new Error("notifee.getChannel(*) 'channelId' expected a string value.");
    }

    if (isAndroid && this.native.ANDROID_API_LEVEL >= 26) {
      return this.native.getChannel(channelId);
    }

    return Promise.resolve(null);
  };

  public getInitialNotification = (): Promise<InitialNotification | null> => {
    if (isIOS || isAndroid) {
      return this.native.getInitialNotification();
    }

    return Promise.resolve(null);
  };

  public onBackgroundEvent = (observer: (event: Event) => Promise<void>): void => {
    if (!isFunction(observer)) {
      throw new Error("notifee.onBackgroundEvent(*) 'observer' expected a function.");
    }

    backgroundEventHandler = observer;
  };

  public onForegroundEvent = (observer: (event: Event) => void): (() => void) => {
    if (!isFunction(observer)) {
      throw new Error("notifee.onForegroundEvent(*) 'observer' expected a function.");
    }

    const subscriber = this.emitter.addListener(
      kReactNativeNotifeeNotificationEvent,
      // @ts-ignore See https://github.com/facebook/react-native/pull/36462
      ({ type, detail }) => {
        observer({ type, detail });
      },
    );

    return (): void => {
      subscriber.remove();
    };
  };

  public requestPermission = (
    permissions: IOSNotificationPermissions = {},
  ): Promise<NotificationSettings> => {
    if (isAndroid) {
      return this.native
        .requestPermission()
        .then(
          ({
            authorizationStatus,
            android,
          }: Pick<NotificationSettings, 'authorizationStatus' | 'android'>) => {
            return {
              authorizationStatus,
              android,
              ios: {
                alert: 1,
                badge: 1,
                criticalAlert: 1,
                showPreviews: 1,
                sound: 1,
                carPlay: 1,
                lockScreen: 1,
                announcement: 1,
                notificationCenter: 1,
                inAppNotificationSettings: 1,
                authorizationStatus,
              },
              web: {},
            };
          },
        );
    }

    if (isIOS) {
      let options: IOSNotificationPermissions;
      try {
        options = validateIOSPermissions(permissions);
      } catch (e: any) {
        throw new Error(`notifee.requestPermission(*) ${e.message}`);
      }

      return this.native
        .requestPermission(options)
        .then(
          ({
            authorizationStatus,
            ios,
          }: Pick<NotificationSettings, 'authorizationStatus' | 'ios'>) => {
            return {
              authorizationStatus,
              ios,
              android: {
                alarm: AndroidNotificationSetting.ENABLED,
              },
              web: {},
            };
          },
        );
    }

    // assume web
    return Promise.resolve({
      authorizationStatus: AuthorizationStatus.NOT_DETERMINED,
      android: {
        alarm: AndroidNotificationSetting.ENABLED,
      },
      ios: {
        alert: 1,
        badge: 1,
        criticalAlert: 1,
        showPreviews: 1,
        sound: 1,
        carPlay: 1,
        lockScreen: 1,
        announcement: 1,
        notificationCenter: 1,
        inAppNotificationSettings: 1,
        authorizationStatus: AuthorizationStatus.NOT_DETERMINED,
      },
      web: {},
    });
  };

  public registerForegroundService(runner: (notification: Notification) => Promise<void>): void {
    if (!isFunction(runner)) {
      throw new Error("notifee.registerForegroundService(_) 'runner' expected a function.");
    }

    if (isAndroid) {
      registeredForegroundServiceTask = runner;
    }

    return;
  }

  public setNotificationCategories = (categories: IOSNotificationCategory[]): Promise<void> => {
    if (!isIOS) {
      return Promise.resolve();
    }

    if (!isArray(categories)) {
      throw new Error(
        "notifee.setNotificationCategories(*) 'categories' expected an array of IOSCategory.",
      );
    }

    const options = [];
    try {
      for (const [i, category] of categories.entries()) {
        options[i] = validateIOSCategory(category);
      }
    } catch (e: any) {
      throw new Error(
        `notifee.setNotificationCategories(*) 'categories' a category is invalid: ${e.message}`,
      );
    }

    return this.native.setNotificationCategories(categories);
  };

  public getNotificationCategories = (): Promise<IOSNotificationCategory[]> => {
    if (!isIOS) {
      return Promise.resolve([]);
    }

    return this.native.getNotificationCategories();
  };

  public getNotificationSettings = (): Promise<NotificationSettings> => {
    if (isAndroid) {
      return this.native
        .getNotificationSettings()
        .then(
          ({
            authorizationStatus,
            android,
          }: Pick<NotificationSettings, 'authorizationStatus' | 'android'>) => {
            return {
              authorizationStatus,
              android,
              ios: {
                alert: 1,
                badge: 1,
                criticalAlert: 1,
                showPreviews: 1,
                sound: 1,
                carPlay: 1,
                lockScreen: 1,
                announcement: 1,
                notificationCenter: 1,
                inAppNotificationSettings: 1,
                authorizationStatus,
              },
              web: {},
            };
          },
        );
    }

    if (isIOS) {
      return this.native
        .getNotificationSettings()
        .then(
          ({
            authorizationStatus,
            ios,
          }: Pick<NotificationSettings, 'authorizationStatus' | 'ios'>) => {
            return {
              authorizationStatus,
              ios,
              android: {
                alarm: AndroidNotificationSetting.ENABLED,
              },
            };
          },
        );
    }

    // assume web
    return Promise.resolve({
      authorizationStatus: AuthorizationStatus.NOT_DETERMINED,
      android: {
        alarm: AndroidNotificationSetting.ENABLED,
      },
      ios: {
        alert: 1,
        badge: 1,
        criticalAlert: 1,
        showPreviews: 1,
        sound: 1,
        carPlay: 1,
        lockScreen: 1,
        announcement: 1,
        notificationCenter: 1,
        inAppNotificationSettings: 1,
        authorizationStatus: AuthorizationStatus.NOT_DETERMINED,
      },
      web: {},
    });
  };

  public isBatteryOptimizationEnabled = (): Promise<boolean> => {
    if (!isAndroid) {
      return Promise.resolve(false);
    }

    return this.native.isBatteryOptimizationEnabled();
  };

  public openBatteryOptimizationSettings = (): Promise<void> => {
    if (!isAndroid) {
      return Promise.resolve();
    }
    return this.native.openBatteryOptimizationSettings();
  };

  public stopForegroundService = (): Promise<void> => {
    if (!isAndroid) {
      return Promise.resolve();
    }
    return this.native.stopForegroundService();
  };
}
