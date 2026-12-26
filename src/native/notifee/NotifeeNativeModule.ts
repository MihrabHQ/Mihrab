/*
 * Copyright (c) 2016-present Invertase Limited
 */

import NotifeeJSEventEmitter from './NotifeeJSEventEmitter';
import { ownAlerts } from '../ownAlerts';
import { EventSubscription, NativeEventEmitter, NativeModules } from 'react-native';

// React Native no longer exports this type (it did when notifee was written).
type NativeModulesStatic = typeof NativeModules;

export interface NativeModuleConfig {
  version: string;
  nativeEvents: string[];
}

export default class NotifeeNativeModule {
  private _nativeModule: NativeModulesStatic | null;
  private _nativeEmitter: NativeEventEmitter;

  public constructor(config: NativeModuleConfig) {
    this._nativeModule = null;
    // @ts-ignore - change here needs resolution https://github.com/DefinitelyTyped/DefinitelyTyped/pull/49560/files
    this._nativeEmitter = new NativeEventEmitter(this.native as EventSubscription['subscriber']);
    for (let i = 0; i < config.nativeEvents.length; i++) {
      const eventName = config.nativeEvents[i];
      if (eventName === undefined) continue;
      this._nativeEmitter.addListener(eventName, (payload: any) => {
        this.emitter.emit(eventName, payload);
      });
    }
  }

  public get emitter() {
    return NotifeeJSEventEmitter;
  }

  public get native(): NativeModulesStatic {
    if (this._nativeModule) {
      return this._nativeModule;
    }

    // Mihrab: our own code, in the place of the library's native module.
    this._nativeModule = ownAlerts();
    if (this._nativeModule == null) {
      throw new Error('Notifee native module not found.');
    }

    return this._nativeModule;
  }
}
