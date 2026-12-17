/**
 * Open Mihrab's Instagram PAGE: in the Instagram app when the phone opens
 * Instagram links there, in the browser when it does not. The page — never
 * just the app.
 *
 * ANDROID. The page's own https address, opened the ordinary way, and the
 * phone decides who shows it: the Instagram app where it is the app the
 * phone keeps for instagram.com links (it is, by default, wherever the app
 * came from a store), the browser everywhere else. Both end on the page.
 *
 * Two other ways were shipped and both failed on a Pixel 10 Pro
 * (2026-12-16 and -17). `instagram://user?username=mihrabhq` opened the
 * app on its home feed. Handing the https address to the Instagram app BY
 * NAME did the same there, or showed nothing at all: that copy of the app
 * answers every link by coming to the front and going nowhere, and a start
 * that "succeeds" gives Mihrab no way to tell. So the app is never named.
 * A phone whose Instagram cannot open a link is not sent to it by the
 * system either, and the browser shows the page.
 *
 * iOS. The app's own address (`instagram://user?username=…`) is the one
 * Instagram documents for a profile there. Opening it fails at once when
 * nothing on the phone answers it, and then the web address is opened.
 *
 * On a Mac, on Windows and Linux and in the browser there is no Instagram
 * app to hand it to: the web address, and nothing else.
 */
import { Linking, Platform } from 'react-native';
import { MIHRAB_INSTAGRAM, MIHRAB_INSTAGRAM_APP } from '../config/links';
import { isMacCatalyst } from '../responsive/breakpoints';

/**
 * Where it was sent, for the tests; never throws. `'link'` is the page's
 * web address: the phone's own choice of app or browser.
 */
export async function openInstagram(): Promise<'app' | 'link' | 'nowhere'> {
  if (Platform.OS === 'ios' && !isMacCatalyst) {
    try {
      await Linking.openURL(MIHRAB_INSTAGRAM_APP);
      return 'app';
    } catch {
      // No Instagram app here: the web address, below.
    }
  }
  try {
    await Linking.openURL(MIHRAB_INSTAGRAM);
    return 'link';
  } catch {
    return 'nowhere';
  }
}
