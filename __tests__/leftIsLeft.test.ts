/**
 * `left` is left on every phone: React Native is told not to turn
 * `left`/`right` into `start`/`end` on a right-to-left device.
 *
 * 2026-11-30. On a phone that is itself right-to-left — the system, or the
 * app's language in Android's settings, set to Arabic or Urdu — React
 * Native swaps the two by default. This app mirrors itself, by a Yoga
 * `direction` on its root that follows the language chosen in the app
 * (i18n/useLayoutRtl.ts), and writes `left`/`right` only where a side is
 * physical. With the swap on, those were mirrored a second time on exactly
 * those phones and on none the app is developed on: Today's sky stopped
 * short of the screen's edges, and the muṣḥaf's rail drew its knob at the
 * end the finger was not on.
 *
 * Checked by pictures, not here: 38 screens of a release build on an API 37
 * emulator, once as an English phone with the app in Arabic and once with
 * the app set to Arabic in Android's settings — the same but for the native
 * header, which follows the phone on purpose (TabBackButton.tsx).
 *
 * What a Jest run can hold is that the switch is thrown on both platforms,
 * and before React Native starts — it is read once, when the first surface
 * is made.
 */
import { readFileSync } from 'fs';
import path from 'path';

const root = path.join(__dirname, '..');
const android = readFileSync(path.join(root, 'android/app/src/main/java/com/prayer_times/MainApplication.kt'), 'utf8');
const ios = readFileSync(path.join(root, 'ios/PrayerApp/AppDelegate.swift'), 'utf8');

describe('the left/right swap is off', () => {
  it('Android: before React Native is loaded', () => {
    const off = android.indexOf('I18nUtil.instance.swapLeftAndRightInRTL(this, false)');
    expect(off).toBeGreaterThan(-1);
    expect(off).toBeLessThan(android.indexOf('\n    loadReactNative(this)'));
    expect(off).toBeLessThan(android.indexOf('reactHost.start()'));
  });

  it('iOS: at launch, before anything can start React Native', () => {
    const off = ios.indexOf('RCTI18nUtil.sharedInstance().swapLeftAndRight(inRTL: false)');
    expect(off).toBeGreaterThan(-1);
    // In didFinishLaunching, ahead of the two things that can start the
    // engine: a window connecting, and a start with no window at all.
    expect(off).toBeGreaterThan(ios.indexOf('didFinishLaunchingWithOptions'));
    expect(off).toBeLessThan(ios.indexOf('MihrabBackgroundLocation.shared.needsEngine'));
    expect(off).toBeLessThan(ios.indexOf('startReactNative'));
  });

  it('and nothing turns the phone’s own direction on or off: the header still follows it', () => {
    for (const source of [android, ios]) expect(source).not.toMatch(/allowRTL|forceRTL/);
  });
});
