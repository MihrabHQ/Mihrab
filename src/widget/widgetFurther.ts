/**
 * What the widgets' payload says of the days after its last: whose method they
 * are by, at which of its places (`nativePlaceFor`), and the last day it may
 * be asked for. The payload carries thirty days; for someone who looks at the
 * widget and never opens the app they run out, and the native side then goes
 * on with these (FurtherDays.kt, FurtherDays.swift) — once its method has
 * given the last ten days of the payload again, to the minute.
 *
 * It travels as `further` in the payload's own JSON, beside the contract's
 * fields and outside its types: what is stored is one string, so the days and
 * the place they were made at can never be of two different writes.
 *
 * Null where the times are a published table's or a general convention's: the
 * widget then asks for the app when its days have run out, as it always did.
 */
import type { DayWindowParams } from '../prayer/widgetDayWindow';
import { nativePlaceFor, type NativePlace } from '../providers/nativeDays';
import { repeatsFrom } from '../providers/swedenCorrections';
import { getEffectiveDataProvider } from '../settings/effectiveProvider';
import { loadSettings } from '../settings/storage';
import { quiet } from '../utils/quiet';
import { contractDateKey } from './wallClock';

export type WidgetFurther = {
  place: NativePlace;
  /** The last day of the correction list; null where the list stands for every year. */
  to: string | null;
};

/** Asked at every bead and every page turned: the answer is the day's. */
let kept: { key: string; answer: Promise<WidgetFurther | null> } | null = null;

export async function widgetFurther(coords: { lat: number; lng: number }, now: Date): Promise<WidgetFurther | null> {
  try {
    const s = await loadSettings();
    const at = { latitude: coords.lat, longitude: coords.lng };
    const source: DayWindowParams = {
      provider: getEffectiveDataProvider(s.dataProviderAuto, s.dataProvider, at, s.calculationMethod),
      ...at,
      calculationMethod: s.calculationMethod,
      school: s.school,
    };
    const key = JSON.stringify([source, contractDateKey(now)]);
    if (kept?.key !== key) kept = { key, answer: furtherFor(source, now) };
    return await kept.answer;
  } catch (quietError) {
    quiet('widget/widgetFurther', quietError);
    kept = null;
    return null;
  }
}

export async function furtherFor(source: DayWindowParams, now: Date): Promise<WidgetFurther | null> {
  const place = await nativePlaceFor(source, now);
  return place && { place, to: repeatsFrom(place.authority) ? null : place.corrections.to };
}
