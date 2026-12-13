/**
 * South Africa — the place the Muslim Judicial Council publishes its salaah
 * times for (`data/mjcPlaces.json`, from MihrabHQ/mihrab-methods): Cape Town.
 * Kept apart from the timetable so that the routing can ask without loading
 * the calculation.
 *
 * A reader within 60 km of Cape Town — the metropole and its towns — takes
 * the MJC's times, as mihrab-methods' `defaultAuthorityFor` does; the rest
 * of South Africa is not the MJC's.
 */
import places from '../providers/data/mjcPlaces.json';
import { memoByCoordinate } from './countryAt';

export type MjcPlace = { id: string; name: string; lat: number; lon: number };
export const MJC_PLACES: readonly MjcPlace[] = places as MjcPlace[];

/** How far from Cape Town the MJC's times are taken. */
export const MJC_PLACE_KM = 60;

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

/** The MJC's place the reader is at: the nearest within 60 km; or null. */
export function mjcPlaceAt(latitude: number, longitude: number): (MjcPlace & { distanceKm: number }) | null {
  let best: (MjcPlace & { distanceKm: number }) | null = null;
  for (const p of MJC_PLACES) {
    const d = distanceKm(latitude, longitude, p.lat, p.lon);
    if (!best || d < best.distanceKm) best = { ...p, distanceKm: d };
  }
  return best && best.distanceKm <= MJC_PLACE_KM ? best : null;
}

/** Is the reader in the MJC's Cape Town? Asked on every settings read, so kept. */
export const isCoordinateInMjcCapeTown = memoByCoordinate((latitude: number, longitude: number): boolean => mjcPlaceAt(latitude, longitude) !== null);
