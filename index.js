/**
 * @format
 */

// Before everything: the launch timeline's clock starts here.
// (Named imports are loaded at their first use: the bare one is what makes it first.)
import './src/boot/bootTimeline';
// FIRST, before anything takes a reference to Text: on Android every Text
// is given the app's own Roboto, so a phone's theme font cannot reach the
// UI (issue #16). A no-op elsewhere.
import './src/theme/androidUiFont';
// Next, before anything else that can throw while it is being evaluated:
// a fatal error is written down on the phone (src/crash/crashRecorder.ts).
import './src/crash/install';
// Debug builds on iOS: a launch argument can move the app's clock (src/dev/fakeClock.js).
import './src/dev/fakeClock';
// The device's zone from the native constant, before anything asks Intl
// for it (src/utils/zoneClock.ts): the first resolvedOptions() is a
// formatter built on the JS thread at the first times.
import { nativeTimeZone, nativeWindowOpening } from './src/native/SystemClock';
import { setLaunchZone } from './src/utils/zoneClock';
import 'react-native-gesture-handler';
import { enableFreeze } from 'react-native-screens';
import { AppRegistry } from 'react-native';
import App from './App';
import { bootMark } from './src/boot/bootTimeline';
import { expectWindow, whenNotLaunching } from './src/boot/firstPaint';
import { forgetLaunchLoad, loadForLaunch } from './src/boot/launchLoad';
import { askLaunchLink } from './src/navigation/linking';
import { registerAdhanSafetyControls } from './src/notifications/adhanSafetyControls';
import { adhanMuteToggleTask } from './src/notifications/adhanMute';
import { prayerAlarmActionTask } from './src/notifications/prayerAlarmTask';
import { widgetRefreshTask } from './src/widget/widgetRefreshTask';
import { tilawahWidgetTask } from './src/widget/tilawahWidgetTask';
import { startTilawahWidgetSync } from './src/widget/tilawahWidget';
import { carPlaybackTask } from './src/car/carPlaybackTask';
import { startCarCatalogueSync } from './src/car/carCatalogue';
import { startCarPlay } from './src/car/carPlay';
import { alertsResyncTask } from './src/notifications/afterUpdate';
import {
  locationMovedTask,
  startBackgroundMoveListener,
} from './src/location/backgroundLocation';
// Side effect: subscribes to durable writes so a change to the record
// schedules a sync round. See src/sync/recordChanged.ts.
import './src/sync/recordChanged';
// Side effect: the phone's zone is asked again on every return to the
// foreground. See src/utils/deviceZoneAppState.ts.
import './src/utils/deviceZoneAppState';

// Imports are evaluated first whatever their order; this runs before any
// of them is asked for a time (the first is the settings' load).
setLaunchZone(nativeTimeZone());
// Before the watchers below start: with a window on its way, they write after its first paint.
if (nativeWindowOpening()) {
  expectWindow();
  askLaunchLink();
  void loadForLaunch().catch(() => {
    // The settings provider asks again.
    forgetLaunchLoad();
  });
}

// The React Native module name MUST match what the native side requests
// in `getMainComponentName()` (Android: MainActivity.kt) and the iOS
// AppDelegate's RCTRootView. It's a stable identifier — never the brand.
//
// Was previously read from app.json via `import { name as appName } …`,
// but that path went through a Hermes/Metro caching layer that produced
// bundles with `appName` resolving to something other than the value in
// app.json on disk (v2.0.7/v2.0.8 shipped bundles where `runApplication`
// could not find the registered component). Hard-coding the literal
// makes the registration deterministic regardless of build cache state.
const APP_REGISTRY_NAME = 'PrayerApp';

// Disable react-native-screens' freeze behaviour so all screens in the
// NativeStackNavigator remain live in the React tree. Without this, background
// screens are suspended and do not re-render when the theme context changes
// (e.g. system dark-mode toggle), leaving them stuck on the old palette until
// the user navigates back to them. With only ~5 screens in the stack the
// memory overhead is negligible.
// Nor does any tab by its own option: navigation/MainTabs.tsx says what it did.
enableFreeze(false);

// Wrap module-init side effects so a throw from a downstream import can't
// silently prevent registerComponent from running. The reported v2.0.7+
// "PrayerApp has not been registered" was the visible symptom of an
// earlier failure here being swallowed; surfacing it as a console.error
// at least gives us a stack trace next time.
try {
  registerAdhanSafetyControls();
} catch (e) {
  console.error('[mihrab] registerAdhanSafetyControls failed:', e);
}

// Stamp the first day this build ran, once. The Log's "fill in earlier
// days" button uses it as the earliest day it may offer to fill: without
// it, on a platform whose OS will not say when the app was installed, the
// button would have to either guess or refuse. It writes only if nothing
// is stored, so it records a first launch and never a later one.
try {
  const { recordFirstSeen } = require('./src/journal/installDate');
  void recordFirstSeen();
} catch (e) {
  console.error('[mihrab] recordFirstSeen failed:', e);
}

// The Quran download's foreground service.
//
// Notifee requires the task to be registered before any notification asks
// to be one, and it has to be registered at the top level of the bundle
// rather than from a screen — the process can be started by the system
// with no UI at all. The task itself does nothing but stay pending: the
// download is driven from JS, and resolving this is how the service is
// told it may stop. See src/quran/downloadNotification.ts.
try {
  const notifee = require('./src/native/Alerts').default;
  const { foregroundServiceTask } = require('./src/quran/downloadNotification');
  notifee.registerForegroundService(() => foregroundServiceTask());
} catch (e) {
  console.error('[mihrab] registerForegroundService failed:', e);
}

// What nobody's first screen shows starts once that screen is drawn; at once in a
// process with no window, which was started for exactly this.
const afterLaunch = start => void whenNotLaunching().then(start);

bootMark('index');
AppRegistry.registerComponent(APP_REGISTRY_NAME, () => App);

// Quran recitation playback service (lock-screen / notification remote
// controls + memorization pause-between-repeats). The player itself is
// only set up on first play (see src/quran/audio/playback.ts).
try {
  const TrackPlayer = require('./src/quran/audio/engine').default;
  const { PlaybackService } = require('./src/quran/audio/PlaybackService');
  TrackPlayer.registerPlaybackService(() => PlaybackService);
} catch (e) {
  console.error('[mihrab] registerPlaybackService failed:', e);
}

// HeadlessJS task for the Live Activity "Mute next adhan" toggle (Android 17+).
// Dispatched by AdhanMuteHeadlessService; must match its task name.
AppRegistry.registerHeadlessTask('AdhanMuteToggle', () => adhanMuteToggleTask);

// HeadlessJS task behind the refresh glyph on a home-screen widget: one sync
// round, then a rebuild of the payload. Dispatched by
// WidgetRefreshHeadlessService; must match its task name.
AppRegistry.registerHeadlessTask('WidgetRefresh', () => widgetRefreshTask);

// HeadlessJS task behind the Tilawah widget's controls (Android): play,
// pause, the surah and ayah arrows and shuffle, as the Tilawah page does
// them, with the app open or closed. Dispatched by
// TilawahWidgetHeadlessService; must match its task name. The card itself
// follows the listen for as long as this JavaScript runs.
AppRegistry.registerHeadlessTask('TilawahWidget', () => tilawahWidgetTask);
afterLaunch(startTilawahWidgetSync);
// Android Auto (docs/android-auto-plan.md): what the car asks of the player
// that only the app can answer, and the words its screens are drawn with.
// Started by MihrabMediaBrowserService through TilawahWidgetHeadlessService;
// must match the task name it passes.
AppRegistry.registerHeadlessTask('CarPlayback', () => carPlaybackTask);
afterLaunch(startCarCatalogueSync);
// CarPlay (docs/carplay-plan.md): the same catalogue, drawn by the car from
// templates; what a row or a button there asks for is done here.
startCarPlay();

// HeadlessJS task behind the full-screen prayer alert's Snooze and Log
// buttons (issue #63). Dispatched by PrayerAlarmHeadlessService; must match
// its task name.
AppRegistry.registerHeadlessTask('PrayerAlarmAction', () => prayerAlarmActionTask);

// HeadlessJS task started by the app-update broadcast (Android): the prayer
// alerts the previous version scheduled are written again, and the widget
// payload with them, without waiting for the app to be opened. Dispatched by
// AlertsResyncHeadlessService; must match its task name.
AppRegistry.registerHeadlessTask('AlertsResync', () => alertsResyncTask);

// HeadlessJS task for "My location" kept up while the app is closed
// (Android, optional): the phone has moved twenty kilometres or more, and
// the place, the widgets and the alerts follow. Started by
// LocationMovedWorker (BackgroundLocation.kt); must match its task name.
AppRegistry.registerHeadlessTask('LocationMoved', () => locationMovedTask);

// The iPhone's side of the same (a preview): iOS wakes or starts the app
// itself for a move, and this listens for it (BackgroundLocation.swift).
startBackgroundMoveListener();
