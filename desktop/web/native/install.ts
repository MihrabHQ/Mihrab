/**
 * Installs the desktop implementations of the app's own native modules
 * onto react-native-web's NativeModules, before any app module reads them.
 *
 * Modules that are simply absent here (widgets, Live Activities, the
 * compass, haptics, QR scanning) are left absent: every wrapper in
 * src/native already treats a missing module as "this device cannot".
 *
 * Those that are here are held to the phones' definitions (standsFor.ts).
 */
import { desktop } from '../shims/desktop';
import { NativeModules } from 'react-native-web/dist/index';
import './fonts';
import './network';
import { MushafFont } from './mushafFont';
import { MihrabKeyCommands } from './keys';
import './pointer';
import {
  AdhanPlayer,
  AppVersion,
  I18nManager,
  MihrabClipboard,
  MihrabKeepAwake,
  PrayerBuildInfo,
  RateApp,
  SecureRandom,
  SystemClock,
} from './basics';
import { SyncFolder } from './syncFolder';
import { BackgroundLocation } from './backgroundLocation';
import { WordPlayer } from './wordPlayer';
import { standsFor } from './standsFor';
import type { Spec as AdhanPlayerSpec } from '../../../src/native/specs/NativeAdhanPlayer';
import type { Spec as AppVersionSpec } from '../../../src/native/specs/NativeAppVersion';
import type { Spec as BackgroundLocationSpec } from '../../../src/native/specs/NativeBackgroundLocation';
import type { Spec as ClipboardSpec } from '../../../src/native/specs/NativeMihrabClipboard';
import type { Spec as KeepAwakeSpec } from '../../../src/native/specs/NativeMihrabKeepAwake';
import type { Spec as KeyCommandsSpec } from '../../../src/native/specs/NativeMihrabKeyCommands';
import type { Spec as MushafFontSpec } from '../../../src/native/specs/NativeMushafFont';
import type { Spec as BuildInfoSpec } from '../../../src/native/specs/NativePrayerBuildInfo';
import type { Spec as RateAppSpec } from '../../../src/native/specs/NativeRateApp';
import type { Spec as SecureRandomSpec } from '../../../src/native/specs/NativeSecureRandom';
import type { Spec as SyncFolderSpec } from '../../../src/native/specs/NativeSyncFolder';
import type { Spec as SystemClockSpec } from '../../../src/native/specs/NativeSystemClock';
import type { Spec as WordPlayerSpec } from '../../../src/native/specs/NativeWordPlayer';

Object.assign(NativeModules, {
  AdhanPlayer: standsFor<AdhanPlayerSpec>()(AdhanPlayer),
  AppVersion: standsFor<AppVersionSpec>()(AppVersion),
  MihrabKeyCommands: standsFor<KeyCommandsSpec>()(MihrabKeyCommands),
  I18nManager,
  MihrabClipboard: standsFor<ClipboardSpec>()(MihrabClipboard),
  MihrabKeepAwake: standsFor<KeepAwakeSpec>()(MihrabKeepAwake),
  MushafFont: standsFor<MushafFontSpec>()(MushafFont),
  PrayerBuildInfo: standsFor<BuildInfoSpec>()(PrayerBuildInfo),
  RateApp: standsFor<RateAppSpec>()(RateApp),
  SecureRandom: standsFor<SecureRandomSpec>()(SecureRandom),
  // Mihrab Web has no folders to sync through: without the module the app
  // offers no sync at all (`hasFolderPicker`), rather than a page that fails.
  ...(desktop()?.syncFolder ? { SyncFolder: standsFor<SyncFolderSpec>()(SyncFolder) } : null),
  // "Update my location in the background": the desktop app only — Mihrab
  // Web is not running when its tab is closed (`electron/moveHints.js`).
  ...(desktop()?.location ? { BackgroundLocation: standsFor<BackgroundLocationSpec, never, 'probe'>()(BackgroundLocation) } : null),
  SystemClock: standsFor<SystemClockSpec>()(SystemClock),
  // The word reader's player (hold a word on the page to hear it).
  WordPlayer: standsFor<WordPlayerSpec>()(WordPlayer),
});
