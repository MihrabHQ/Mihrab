/**
 * @format
 */

import './src/i18n';
import './src/config/geolocationInit';
import { useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppNavigationRoot } from './src/AppNavigationRoot';
import { PrayerSettingsProvider } from './src/context/PrayerSettingsContext';
import { bootMark } from './src/boot/bootTimeline';
import { beginLaunchWindow } from './src/boot/launchWarp';
import { KeepInsets, launchMetrics } from './src/boot/launchInsets';
import { WindowSizeProvider } from './src/responsive/windowSize';
import { takeLaunchCrash } from './src/crash/crashRecorder';
import { CrashAtLaunchScreen } from './src/crash/CrashAtLaunchScreen';
import { CrashReportOffer } from './src/crash/CrashReportOffer';

function AppTree() {
  // Once per mount of the root, before anything below renders: the root
  // mounts once per window, and a window is a launch (src/boot/launchWarp.ts,
  // "A window, not a process").
  useState(beginLaunchWindow);
  const [metrics] = useState(launchMetrics);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={metrics}>
        <KeepInsets />
        <WindowSizeProvider>
          <PrayerSettingsProvider>
            <AppNavigationRoot />
          </PrayerSettingsProvider>
          <CrashReportOffer />
        </WindowSizeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/**
 * The root. One question before the app: did the last run die within
 * moments of starting, with nobody told yet? Then the report is offered
 * first, on a screen that uses nothing of the app — an app that crashes at
 * every launch would otherwise never get as far as offering it
 * (`takeLaunchCrash`). Asked once per crash; every other launch goes
 * straight through.
 */
function App() {
  bootMark('app');
  const [launchCrash, setLaunchCrash] = useState(takeLaunchCrash);
  if (launchCrash) {
    return <CrashAtLaunchScreen crash={launchCrash} onContinue={() => setLaunchCrash(null)} />;
  }
  return <AppTree />;
}

export default App;
