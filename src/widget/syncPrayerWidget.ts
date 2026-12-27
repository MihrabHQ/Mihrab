import { Platform } from 'react-native';
import { placeClockShiftMinutes } from '../utils/prayerTimes';
import type { TimingsMap } from '../types/prayer';
import {
  buildWidgetPayload,
  type WidgetCoords,
  type WidgetSeasonalFlags,
} from './buildWidgetPayload';
import { getPrayerWidgetModule } from '../native/PrayerWidget';
import type { WidgetExtras } from './widgetBlocks';
import { widgetFurther } from './widgetFurther';
import { widgetPayloadV2FromV1 } from './widgetPayloadV2';
import { contractClock } from './wallClock';
import { activeClock } from '../utils/activeClock';
import { widgetSinceAdhanMinutes } from './sinceAdhanSetting';
import i18n from '../i18n';
import { setGarminFahrenheit } from '../native/GarminWatch';
import { usesFahrenheitAt } from '../utils/temperatureUnit';
import { quiet } from '../utils/quiet';

/**
 * Updates home-screen widget data (Android + iOS when native module is linked).
 *
 * @param coords Optional. When provided and both lat and lng are exactly 0,
 * `buildWidgetPayload` throws — this is the (0, 0) gate. Callers with coords
 * SHOULD pass them; the gate is the only thing standing between a corrupted
 * coord pipeline and Ghana-coast prayer times reaching the user's home screen.
 */
export async function syncPrayerWidget(
  today: TimingsMap,
  tomorrow: TimingsMap | undefined,
  now: Date = new Date(),
  locationName?: string,
  coords?: WidgetCoords,
  seasonal?: WidgetSeasonalFlags,
  /** Consecutive days starting today — drives the multi-day rollover. */
  week?: TimingsMap[],
  /** Practice / today / reading / hijri / tasbih blocks. */
  extras?: WidgetExtras,
  /** The day before `today`: last night's ʿIshāʾ past midnight is still ahead. */
  yesterday?: TimingsMap,
  /**
   * The clock the PLACE's times are written on (`PrayerTimesResult.clock`),
   * where it is not the phone's. The days above are on the phone's clock
   * either way; this is only how they are written (`Clock.shiftMinutes`).
   */
  placeClock?: string | null,
): Promise<void> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    return;
  }
  const mod = getPrayerWidgetModule();
  if (!mod) {
    return;
  }
  const payload = buildWidgetPayload(
    today,
    tomorrow,
    now,
    locationName,
    coords,
    seasonal,
    week,
    extras,
    yesterday,
  );
  const json = JSON.stringify(payload);
  if (Platform.OS === 'android' && coords) {
    // The Garmin watch's weather in the place's own unit; written before
    // the payload, whose write is what sends to the watch.
    await setGarminFahrenheit(usesFahrenheitAt(coords.lat, coords.lng));
  }
  if (mod.setDataV2) {
    try {
      const v2 = widgetPayloadV2FromV1(payload, {
        clock: contractClock(activeClock().hour12, i18n.language, placeClockShiftMinutes(placeClock, now)),
        now,
        sinceAdhanMinutes: widgetSinceAdhanMinutes(),
      });
      // v2 ALONE (step 1.7): the empty v1 tells the native side to drop the
      // v1 key, so nothing is left for a renderer to parse a time out of.
      // The natives still read a v1 left by the app before this update,
      // until the first write here replaces it.
      const further = coords ? await widgetFurther(coords, now) : null;
      // `further` has a position in it, and LAST is where each side looks for
      // it: both cut it off the end and keep it out of what a backup carries
      // (WidgetPayloadSource.kt, PrayerWidget.mm). So it is put on as text.
      const json = JSON.stringify(v2);
      await mod.setDataV2('', further ? `${json.slice(0, -1)},"further":${JSON.stringify(further)}}` : json);
      return;
    } catch (quietError) {
      quiet('widget/syncPrayerWidget', quietError);
      // Whatever went wrong with v2, v1 alone still reaches the widgets —
      // and `setData` clears the v2 that would otherwise outrank it.
    }
  }
  try {
    await mod.setData(json);
  } catch (quietError) {
    quiet('widget/syncPrayerWidget', quietError);
    /* widget is best-effort */
  }
}
