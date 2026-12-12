/**
 * Norway — Islamsk Råd Norge, on the phone: the prayer times its calendar
 * gives for every municipality, by its own method (`norwayMethod.ts`, from
 * MihrabHQ/mihrab-methods).
 *
 * The calendar computes each of 358 municipalities at one point. A reader
 * near one gets that municipality's times — the printed minute, with the
 * correction list for the few times on the other side of a minute
 * (applied in `localAdhan.ts`). Elsewhere in Norway the same method is
 * computed for the reader's own spot. Offline, for any date; nothing is
 * downloaded.
 *
 * The method is two: south of 63.5° N Fajr at 16° and Isha at the red
 * twilight's end; north of it, and on Svalbard, Fajr and Isha kept near
 * midnight and Makkah's intervals through the light nights and the polar
 * night. Its Asr is the calendar's own — one shadow length while the clock
 * is on summer time and two otherwise in the south, half-way from noon to
 * sunset in the north — so there is no Hanafi Asr to choose.
 */
import { computeLocalAdhanTimes } from './localAdhan';
import { ProviderError } from './errors';
import type { PlaceClock } from './locationClock';
import { NORWAY_PLACE_KM, isCoordinateInNorway, nearestNorwayPlace } from '../utils/norwayRegion';
import type { PrayerTimesResult } from './types';

/** The phone's own id for the method (`localAdhan.ts`); not AlAdhan's, and not offered in the method list. */
export const NORWAY_METHOD_ID = 47;

/** Norway's clock: CET, with summer time. */
export const NORWAY_CLOCK = { zone: 'Europe/Oslo' } as PlaceClock & { zone: string };

/** The calendar's times: a municipality's near its point, the reader's own spot elsewhere in Norway. @throws ProviderError('shape') outside Norway. */
export async function getNorwayTimes(params: { latitude: number; longitude: number; date: Date; school?: number }): Promise<PrayerTimesResult> {
  if (!isCoordinateInNorway(params.latitude, params.longitude)) throw new ProviderError('norway', 'shape', 'Outside Norway.');
  const place = nearestNorwayPlace(params.latitude, params.longitude);
  const point = place && place.distanceKm <= NORWAY_PLACE_KM ? place : { lat: params.latitude, lon: params.longitude };
  return {
    ...computeLocalAdhanTimes({
      latitude: point.lat,
      longitude: point.lon,
      date: params.date,
      calculationMethod: NORWAY_METHOD_ID,
      school: 0,
      placeClock: NORWAY_CLOCK,
    }),
    timezone: NORWAY_CLOCK.zone,
    source: 'local',
  };
}
