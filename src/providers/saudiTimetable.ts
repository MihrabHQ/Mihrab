/**
 * Saudi Arabia — the Umm al-Qura calendar, on the phone: the prayer times
 * its official service gives, by its own method (`saudiMethod.ts`, from
 * MihrabHQ/mihrab-methods).
 *
 * The calendar lists 173 cities and computes each at one point. A reader
 * in one of them gets that city's times — the printed minute, with the
 * correction list for the few times on the other side of a minute
 * (applied in `localAdhan.ts`). Elsewhere in the country the same method
 * is computed for the reader's own spot, as the calendar's service itself
 * does for any point it is asked about. Offline, for any date; nothing is
 * downloaded.
 *
 * Isha is ninety minutes after Maghrib, two hours in Ramadan as the
 * calendar dates it. The calendar's Asr is at one shadow length; a Hanafi
 * reader's is the method's at two.
 */
import { computeLocalAdhanTimes } from './localAdhan';
import { ProviderError } from './errors';
import type { PlaceClock } from './locationClock';
import { SAUDI_CITY_KM, isCoordinateInSaudiArabia, nearestSaudiCity } from '../utils/saudiRegion';
import type { PrayerTimesResult } from './types';

/** The phone's own id for the method (`localAdhan.ts`); not AlAdhan's, and not offered in the method list. */
export const SAUDI_METHOD_ID = 46;

/** Saudi Arabia keeps UTC+3 all year. */
export const SAUDI_CLOCK = { zone: 'Asia/Riyadh' } as PlaceClock & { zone: string };

/** The calendar's times: a city's inside it, the reader's own spot elsewhere in the country. @throws ProviderError('shape') outside Saudi Arabia. */
export async function getSaudiTimes(params: { latitude: number; longitude: number; date: Date; school?: number }): Promise<PrayerTimesResult> {
  if (!isCoordinateInSaudiArabia(params.latitude, params.longitude)) throw new ProviderError('saudi', 'shape', 'Outside Saudi Arabia.');
  const city = nearestSaudiCity(params.latitude, params.longitude);
  const point = city && city.distanceKm <= SAUDI_CITY_KM ? city : { lat: params.latitude, lon: params.longitude };
  return {
    ...computeLocalAdhanTimes({
      latitude: point.lat,
      longitude: point.lon,
      date: params.date,
      calculationMethod: SAUDI_METHOD_ID,
      school: params.school ?? 0,
      placeClock: SAUDI_CLOCK,
    }),
    timezone: SAUDI_CLOCK.zone,
    source: 'local',
  };
}
