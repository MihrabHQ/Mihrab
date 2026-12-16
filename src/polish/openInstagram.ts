/**
 * Open Mihrab's Instagram PAGE: in the Instagram app when the phone has
 * it, in the browser when it does not. The page — never just the app.
 *
 * ANDROID. `instagram://user?username=mihrabhq` opened the Instagram app
 * on its home feed, not on Mihrab's page (reported on a Pixel 10 Pro,
 * 2026-12-16): the button sent people to Instagram, which is not what it
 * is for. The app does open a profile from the profile's own https
 * address, so that address is handed to the Instagram app by name
 * (`openUrlInApp`). When the app is not there, the same address is opened
 * the ordinary way, and the browser shows the page.
 *
 * iOS. The app's own address (`instagram://user?username=…`) is the one
 * Instagram documents for a profile there. Opening it fails at once when
 * nothing on the phone answers it, and then the web address is opened.
 *
 * It is tried, not asked about: asking whether another app is installed
 * needs that app declared in advance on both platforms, and the answer is
 * only ever used to do what trying does anyway.
 *
 * On a Mac, on Windows and Linux and in the browser there is no Instagram
 * app to hand it to: the web address, and nothing else.
 */
import { Linking, Platform } from 'react-native';
import {
  INSTAGRAM_ANDROID_PACKAGE,
  MIHRAB_INSTAGRAM,
  MIHRAB_INSTAGRAM_ANDROID,
  MIHRAB_INSTAGRAM_APP,
} from '../config/links';
import { openUrlInApp } from '../native/SystemTheme';
import { isMacCatalyst } from '../responsive/breakpoints';

/** Where it was opened, for the tests; never throws. */
export async function openInstagram(): Promise<'app' | 'browser' | 'nowhere'> {
  if (Platform.OS === 'android') {
    if (openUrlInApp(MIHRAB_INSTAGRAM_ANDROID, INSTAGRAM_ANDROID_PACKAGE)) return 'app';
  } else if (Platform.OS === 'ios' && !isMacCatalyst) {
    try {
      await Linking.openURL(MIHRAB_INSTAGRAM_APP);
      return 'app';
    } catch {
      // No Instagram app here: the browser, below.
    }
  }
  try {
    await Linking.openURL(MIHRAB_INSTAGRAM);
    return 'browser';
  } catch {
    return 'nowhere';
  }
}
