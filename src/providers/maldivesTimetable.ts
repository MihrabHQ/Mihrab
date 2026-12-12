/**
 * The Maldives — the Ministry of Islamic Affairs, on the phone: the prayer
 * times of the table it prints again every year for 42 island groups, by
 * its own method (`maldivesMethod.ts`, from MihrabHQ/mihrab-methods).
 *
 * A reader gets their island group's times: the method at the group's
 * point with the group's own minutes added, then the correction list for
 * the few times on the other side of a minute (applied in `localAdhan.ts`).
 * The table is the same every year, by the month and the day, and so is
 * the list. Offline, for any date; nothing is downloaded.
 *
 * The table's Asr is at one shadow length; a Hanafi reader's is the
 * method's at two.
 */
import { computeLocalAdhanTimes } from './localAdhan';
import { ProviderError } from './errors';
import type { PlaceClock } from './locationClock';
import { maldivesGroupAt } from '../utils/maldivesRegion';
import type { PrayerTimesResult } from './types';

/** The phone's own id for the method (`localAdhan.ts`); not AlAdhan's, and not offered in the method list. */
export const MALDIVES_METHOD_ID = 48;

/** The Maldives keep UTC+5 all year. */
export const MALDIVES_CLOCK = { zone: 'Indian/Maldives' } as PlaceClock & { zone: string };

/** The Ministry's times for the island group the reader is in. @throws ProviderError('shape') outside the Maldives. */
export async function getMaldivesTimes(params: { latitude: number; longitude: number; date: Date; school?: number }): Promise<PrayerTimesResult> {
  const group = maldivesGroupAt(params.latitude, params.longitude);
  if (!group) throw new ProviderError('maldives', 'shape', 'Outside the Maldives’ island groups.');
  return {
    ...computeLocalAdhanTimes({
      latitude: group.lat,
      longitude: group.lon,
      date: params.date,
      calculationMethod: MALDIVES_METHOD_ID,
      school: params.school ?? 0,
      placeClock: MALDIVES_CLOCK,
    }),
    timezone: MALDIVES_CLOCK.zone,
    source: 'local',
  };
}
