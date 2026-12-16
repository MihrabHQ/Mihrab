/**
 * Open Mihrab's Instagram account: in the Instagram app when the phone
 * has it, in the browser when it does not.
 *
 * The web address alone left that to the phone, and a phone does not
 * always hand an https link to the app that owns it (the person may have
 * turned that off, or the browser keeps it). So the app's own address is
 * tried first. Opening it fails at once when nothing on the phone answers
 * it, and then the web address is opened instead.
 *
 * It is tried, not asked about: asking whether another app is installed
 * needs that app declared in advance on both platforms, and the answer is
 * only ever used to do what trying does anyway.
 *
 * Phones only. On a Mac, on Windows and Linux and in the browser there is
 * no Instagram app to hand it to, and an address nothing answers can put
 * up the system's own error there.
 */
import { Linking, Platform } from 'react-native';
import { MIHRAB_INSTAGRAM, MIHRAB_INSTAGRAM_APP } from '../config/links';
import { isMacCatalyst } from '../responsive/breakpoints';

/** Where it was opened, for the tests; never throws. */
export async function openInstagram(): Promise<'app' | 'browser' | 'nowhere'> {
  const phone = (Platform.OS === 'android' || Platform.OS === 'ios') && !isMacCatalyst;
  if (phone) {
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
