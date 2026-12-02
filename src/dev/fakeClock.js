/**
 * DEBUG BUILDS ON iOS ONLY: start the app's clock at another moment.
 *
 *   xcrun simctl launch booted com.hassan.prayerapp -MihrabFakeNow 2027-02-26T17:40:00
 *
 * The simulator runs on the Mac's clock and cannot be moved, so the
 * Ramadan screens (which depend on the date) could not be seen on an
 * iPhone at all. A launch argument lands in NSUserDefaults' argument
 * domain, which `Settings` reads; the clock then runs on from that moment.
 * Only JavaScript's clock moves: widgets, the Live Activity and anything
 * the system schedules still keep the real one. Release builds ignore it.
 */
import { Platform, Settings } from 'react-native';

if (__DEV__ && Platform.OS === 'ios') {
  let at = null;
  try {
    at = Settings.get('MihrabFakeNow');
  } catch {
    at = null;
  }
  const target = typeof at === 'string' ? Date.parse(at) : NaN;
  if (Number.isFinite(target)) {
    const RealDate = Date;
    const offset = target - RealDate.now();
    class FakeDate extends RealDate {
      constructor(...args) {
        if (args.length === 0) super(RealDate.now() + offset);
        else super(...args);
      }
      static now() {
        return RealDate.now() + offset;
      }
    }
    global.Date = FakeDate;
    console.log(`[fakeClock] the app's clock starts at ${new RealDate(target).toString()}`);
  }
}
