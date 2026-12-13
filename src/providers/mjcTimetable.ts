/**
 * South Africa — the Muslim Judicial Council (MJC), on the phone: the salaah
 * times it publishes for Cape Town, by its own method (`mjcMethod.ts`, from
 * MihrabHQ/mihrab-methods): the Muslim World League's convention with the
 * PrayTimes arithmetic, then the correction list (applied in `localAdhan.ts`).
 * Offline, for any date; nothing is downloaded.
 *
 * Its Asr is at one shadow length; a Hanafi reader gets the method's at two.
 */
import { computeLocalAdhanTimes } from './localAdhan';
import { ProviderError } from './errors';
import type { PlaceClock } from './locationClock';
import { mjcPlaceAt } from '../utils/mjcRegion';
import type { PrayerTimesResult } from './types';

/** The phone's own id for the method (`localAdhan.ts`); not AlAdhan's, and not offered in the method list. */
export const MJC_METHOD_ID = 51;

/** South Africa keeps UTC+2 all year. */
export const MJC_CLOCK = { zone: 'Africa/Johannesburg' } as PlaceClock & { zone: string };

/** The MJC's times for Cape Town. @throws ProviderError('shape') more than 60 km from it. */
export async function getMjcTimes(params: { latitude: number; longitude: number; date: Date; school?: number }): Promise<PrayerTimesResult> {
  const place = mjcPlaceAt(params.latitude, params.longitude);
  if (!place) throw new ProviderError('mjc', 'shape', 'Outside Cape Town.');
  return {
    ...computeLocalAdhanTimes({
      latitude: place.lat,
      longitude: place.lon,
      date: params.date,
      calculationMethod: MJC_METHOD_ID,
      school: params.school ?? 0,
      placeClock: MJC_CLOCK,
    }),
    timezone: MJC_CLOCK.zone,
    source: 'local',
  };
}
