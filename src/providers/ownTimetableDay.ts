/**
 * A day of the timetable the reader loaded (`settings/ownTimetable.ts`), as a
 * source answers one: the printed minutes, on the place's clock.
 *
 * Where the table repeats every year, a day is read from another year's: the
 * summer hour begins on another date there, so a day on the other side of it
 * is moved by the difference between the two dates' clocks.
 */
import { OWN_KEYS, keyOfDay, dayOfKey, ownDayAt, ownIndexFor, ownTimetable, ownTimetableCovers } from '../settings/ownTimetable';
import type { TimingsMap } from '../types/prayer';
import { zoneOffsetMinutes } from '../utils/zoneClock';
import { ProviderError } from './errors';
import { computeImsak, DEFAULT_IMSAK_OFFSET_MINUTES } from './imsak';
import { clockFor, placeCivilDay, type PlaceClock } from './locationClock';
import { placeZoneFor } from './placeZone';
import type { PrayerTimesResult } from './types';

/** The place's clock ahead of UTC at noon of a date. */
function offsetOn(key: string, clock: PlaceClock | undefined): number {
  const [y = NaN, m = NaN, d = NaN] = key.split('-').map(Number);
  const noon = new Date(y, m - 1, d, 12);
  const zone = clock && (clock.away ?? clock.zone);
  return (zone ? zoneOffsetMinutes(zone, noon) : null) ?? -noon.getTimezoneOffset();
}

const moved = (time: string, by: number): string => {
  const [h = NaN, m = NaN] = time.split(':').map(Number);
  const total = (h * 60 + m + by + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

/** @throws ProviderError('shape') away from its place, and on a day it does not have. */
export async function getOwnTimetableTimes(p: { latitude: number; longitude: number; date: Date }): Promise<PrayerTimesResult> {
  const t = ownTimetable();
  if (!t || !ownTimetableCovers(p.latitude, p.longitude)) throw new ProviderError('own_timetable', 'shape', 'No timetable for this place.');
  const clock = placeZoneFor(p.latitude, p.longitude, p.date, { zone: t.zone });
  const day = placeCivilDay(p.date, clock);
  const n = ownIndexFor(t, day.y, day.m + 1, day.d);
  const row = n === null ? null : ownDayAt(t, n);
  if (n === null || !row) throw new ProviderError('own_timetable', 'shape', 'Past the timetable.');
  const asked = `${day.y}-${String(day.m + 1).padStart(2, '0')}-${String(day.d).padStart(2, '0')}`;
  const printed = keyOfDay(dayOfKey(t.from) + n);
  const by = asked === printed ? 0 : offsetOn(asked, clock) - offsetOn(printed, clock);
  const timings = {} as TimingsMap;
  for (const k of OWN_KEYS) timings[k] = by === 0 ? row[k] : moved(row[k], by);
  timings.Imsak = computeImsak(timings.Fajr!, DEFAULT_IMSAK_OFFSET_MINUTES);
  return { timings, source: 'own', clock: clockFor(clock).zone };
}
