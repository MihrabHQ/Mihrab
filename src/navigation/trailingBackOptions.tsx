import { I18nManager, Platform } from 'react-native';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { TabBackButton } from './TabBackButton';

/**
 * iOS, app in Arabic or Urdu: the back chevron on the RIGHT of a pushed
 * page's native header, where the rest of the app has it.
 *
 * The app mirrors itself with a Yoga `direction` rather than
 * `I18nManager.forceRTL` (see `i18n/useLayoutRtl`), so the pages whose bar
 * is drawn in JS — every settings page, the Duas category view — put the
 * arrow at the trailing edge of the device and point it that way. A native
 * stack header is laid out by UIKit by the DEVICE's direction, which stays
 * left-to-right, so Tilawah and Khatmah had their arrow on the left: the
 * same control on the opposite side from one page to the next.
 *
 * Used as route options in RootNavigator (Tilawah, Khatmah, downloads,
 * the tajwīd guide), so a screen does not need a navigation context of
 * its own for it. In a right-to-left app the system back control is hidden and
 * `TabBackButton` stands in `headerRight`, glyph flipped by the app's
 * direction (not `inNativeHeader`, which would follow the device's and
 * point it away from the edge it sits on). The swipe-back gesture is
 * the system's and is untouched.
 *
 * Not used by the muṣḥaf reader on purpose: its header is the page's, with
 * the riwayah beside the arrow on the left, and stays as it is.
 *
 * On Android the toolbar places its arrow by the phone's direction too: with
 * the phone in English and the app in Arabic, Month, Qibla, Fasting, Hifz and
 * Tilawah had it on the left, Settings and the duas on the right. Where the
 * two directions differ, ours stands in the toolbar's far slot; where they
 * agree, the toolbar's own is right already.
 *
 * In Electron and the browser the header is drawn by React Navigation, which
 * mirrors it with the page but pointed its arrow by the computer's direction:
 * in Arabic it stood on the right and pointed left. There the button is ours
 * in either direction, the one every other page has.
 */
export function trailingBackOptions(
  navigation: { goBack(): void },
  rtl: boolean,
): NativeStackNavigationOptions {
  if (Platform.OS === 'web') {
    return { headerBackVisible: false, headerLeft: () => <TabBackButton onPress={() => navigation.goBack()} /> };
  }
  const ours = Platform.OS === 'ios' ? rtl : Platform.OS === 'android' && rtl !== I18nManager.isRTL;
  if (!ours) return {};
  return {
    headerBackVisible: false,
    headerLeft: () => null,
    headerRight: () => <TabBackButton inSystemBar onPress={() => navigation.goBack()} />,
  };
}
