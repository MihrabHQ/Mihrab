/**
 * The Maldives — the 42 island groups the Ministry of Islamic Affairs
 * prints its table for (`data/maldivesGroups.json`, from
 * MihrabHQ/mihrab-methods), and which of them a reader is in. Kept apart
 * from the timetable itself so that the routing can ask without loading
 * the calculation.
 *
 * Each group's times are its own: the method at the group's point with the
 * group's own minutes added. A reader takes the nearest group — as
 * mihrab-methods' `nearestPlace` does — within `MALDIVES_GROUP_KM`, which
 * reaches every inhabited island (the furthest is 33 km from its group's
 * point). Where two groups' islands lie side by side the nearest point can
 * be the neighbouring group's, a minute apart at most.
 */
import groups from '../providers/data/maldivesGroups.json';
import { memoByCoordinate } from './countryAt';

export type MaldivesGroup = {
  id: number;
  name: string;
  atoll: string;
  lat: number;
  lon: number;
  /** Minutes the Ministry adds for the group, in the order fajr, sunrise, dhuhr, asr, maghrib, isha. */
  minutes: readonly number[];
};
export const MALDIVES_GROUPS: readonly MaldivesGroup[] = groups as MaldivesGroup[];

/** How far from a group's point a reader is taken to be in that group. */
export const MALDIVES_GROUP_KM = 40;

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

/** The island group the reader is in: the nearest, within `MALDIVES_GROUP_KM`; or null. */
export function maldivesGroupAt(latitude: number, longitude: number): (MaldivesGroup & { distanceKm: number }) | null {
  // The cheap box first: Thuraakunu to Addu, the western to the eastern atolls.
  if (!(latitude > -1.0 && latitude < 7.5 && longitude > 72.4 && longitude < 74.0)) return null;
  let best: (MaldivesGroup & { distanceKm: number }) | null = null;
  for (const g of MALDIVES_GROUPS) {
    const d = distanceKm(latitude, longitude, g.lat, g.lon);
    if (!best || d < best.distanceKm) best = { ...g, distanceKm: d };
  }
  return best && best.distanceKm <= MALDIVES_GROUP_KM ? best : null;
}

/** Is the reader in the Maldives (in one of its island groups)? Asked on every settings read, so kept. */
export const isCoordinateInMaldives = memoByCoordinate((latitude: number, longitude: number): boolean => maldivesGroupAt(latitude, longitude) !== null);
