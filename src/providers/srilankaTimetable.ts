/**
 * Sri Lanka — the All Ceylon Jamiyyathul Ulama (ACJU), on the phone: the
 * prayer times of the table it prints again every year for 13 zones, by its
 * own method (`srilankaMethod.ts`, from MihrabHQ/mihrab-methods).
 *
 * A reader gets their zone's times: the method at the zone's point with the
 * zone's own minutes added, then the correction list for the times on the
 * other side of a minute (applied in `localAdhan.ts`). The table is the same
 * every year, by the month and the day, and so is the list. Offline, for any
 * date; nothing is downloaded.
 *
 * The table's Asr is the Shafi'i one, at one shadow length; it prints the
 * Hanafi Asr beside it, and a Hanafi reader gets the method's at two, with
 * the zone's own minute for it.
 */
import { computeLocalAdhanTimes } from './localAdhan';
import { ProviderError } from './errors';
import type { PlaceClock } from './locationClock';
import { srilankaZoneAt } from '../utils/srilankaRegion';
import type { PrayerTimesResult } from './types';

/** The phone's own id for the method (`localAdhan.ts`); not AlAdhan's, and not offered in the method list. */
export const SRILANKA_METHOD_ID = 50;

/** Sri Lanka keeps UTC+5:30 all year. */
export const SRILANKA_CLOCK = { zone: 'Asia/Colombo' } as PlaceClock & { zone: string };

/** ACJU's times for the zone the reader is in. @throws ProviderError('shape') outside Sri Lanka. */
export async function getSrilankaTimes(params: { latitude: number; longitude: number; date: Date; school?: number }): Promise<PrayerTimesResult> {
  const zone = srilankaZoneAt(params.latitude, params.longitude);
  if (!zone) throw new ProviderError('srilanka', 'shape', 'Outside Sri Lanka.');
  return {
    ...computeLocalAdhanTimes({
      latitude: zone.lat,
      longitude: zone.lon,
      date: params.date,
      calculationMethod: SRILANKA_METHOD_ID,
      school: params.school ?? 0,
      placeClock: SRILANKA_CLOCK,
    }),
    timezone: SRILANKA_CLOCK.zone,
    source: 'local',
  };
}
