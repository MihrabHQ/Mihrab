/**
 * Oman — the Ministry of Endowments and Religious Affairs, on the phone:
 * the prayer times the Ministry publishes, by its own method
 * (`omanMethod.ts`, from MihrabHQ/mihrab-methods — the arithmetic of the
 * Ministry's own app).
 *
 * The Ministry publishes 86 places, each computed at one point. A reader
 * in one of them gets that place's times, on the minute the Ministry
 * prints; elsewhere in the country the same method is computed for the
 * reader's own spot, as the Ministry's app does for wherever it is. No
 * correction list is needed: the method is the Ministry's to the minute.
 * Offline, for any date; nothing is downloaded.
 *
 * The Ministry's Asr is at one shadow length; a Hanafi reader's is the
 * method's at two.
 */
import { computeLocalAdhanTimes } from './localAdhan';
import { ProviderError } from './errors';
import type { PlaceClock } from './locationClock';
import { OMAN_PLACE_KM, isCoordinateInOman, nearestOmanPlace } from '../utils/omanRegion';
import type { PrayerTimesResult } from './types';

/** The phone's own id for the method (`localAdhan.ts`); not AlAdhan's, and not offered in the method list. */
export const OMAN_METHOD_ID = 49;

/** Oman keeps UTC+4 all year. */
export const OMAN_CLOCK = { zone: 'Asia/Muscat' } as PlaceClock & { zone: string };

/** The Ministry's times: a listed place's inside it, the reader's own spot elsewhere in the country. @throws ProviderError('shape') outside Oman. */
export async function getOmanTimes(params: { latitude: number; longitude: number; date: Date; school?: number }): Promise<PrayerTimesResult> {
  if (!isCoordinateInOman(params.latitude, params.longitude)) throw new ProviderError('oman', 'shape', 'Outside Oman.');
  const place = nearestOmanPlace(params.latitude, params.longitude);
  const point = place && place.distanceKm <= OMAN_PLACE_KM ? place : { lat: params.latitude, lon: params.longitude };
  return {
    ...computeLocalAdhanTimes({
      latitude: point.lat,
      longitude: point.lon,
      date: params.date,
      calculationMethod: OMAN_METHOD_ID,
      school: params.school ?? 0,
      placeClock: OMAN_CLOCK,
    }),
    timezone: OMAN_CLOCK.zone,
    source: 'local',
  };
}
