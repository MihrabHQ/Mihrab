import { Platform } from 'react-native';
import NativePrayerBuildInfo from './native/specs/NativePrayerBuildInfo';
import { nativeConstants } from './native/nativeModule';

type PrayerBuildInfoNative = {
  distribution?: string;
};

export type AndroidDistribution = 'play' | 'fdroid' | 'github';

/**
 * Android: which store (or none) the running APK came from — `play`,
 * `fdroid`, or `github` (the Releases APK Obtainium installs). iOS reports
 * `play`, which nothing on iOS reads.
 */
export function getAndroidDistribution(): AndroidDistribution {
  if (Platform.OS !== 'android') {
    return 'play';
  }
  const m = nativeConstants(NativePrayerBuildInfo, 'PrayerBuildInfo') as PrayerBuildInfoNative | undefined;
  const d = m?.distribution;
  return d === 'fdroid' || d === 'github' ? d : 'play';
}

/**
 * Android: the channel as the build itself reports it, or null where it
 * does not — not Android, or the native constants could not be read. For a
 * question whose safe answer is "unknown" (`methodPackUse.ts`: a consent is
 * not assumed where the build cannot say it is not F-Droid's).
 */
export function readAndroidDistribution(): AndroidDistribution | null {
  if (Platform.OS !== 'android') return null;
  const m = nativeConstants(NativePrayerBuildInfo, 'PrayerBuildInfo') as PrayerBuildInfoNative | undefined;
  const d = m?.distribution;
  return d === 'play' || d === 'fdroid' || d === 'github' ? d : null;
}

/**
 * There is no `showDonationsUi` any more.
 *
 * The tip jar is gone — the in-app purchase, the About-card section, the
 * `react-native-iap` dependency and the Play Billing override with it. What
 * remains of the flavor split is the thing it was always really for: F-Droid
 * ships without Google Play Services, so `rateApp` has no Play Store to open.
 */
