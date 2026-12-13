/**
 * Oman — where the Ministry of Endowments and Religious Affairs' method
 * answers, and the listed place a reader is in. Kept apart from the
 * timetable itself so that the routing can ask without loading the
 * calculation.
 *
 * The country is as `nationalMethodCountryAt` already draws it for the
 * method AlAdhan computed there (Musandam included), so the two never
 * disagree about a border town; and the Ministry's own places
 * (`data/omanPlaces.json`, from MihrabHQ/mihrab-methods) count wherever the
 * rough outline puts them.
 */
import places from '../providers/data/omanPlaces.json';
import { memoByCoordinate, nationalMethodCountryAt } from './countryAt';

export type OmanPlace = { id: number; name: string; nameAr: string; lat: number; lon: number; point: string };
export const OMAN_PLACES: readonly OmanPlace[] = places as OmanPlace[];

/**
 * How far from a place's point its times are taken as the reader's. Muscat
 * runs some forty kilometres along the coast; further out the method is
 * computed for the reader's own spot, as the Ministry's app does.
 */
export const OMAN_PLACE_KM = 25;
/** How near a listed place a point outside the outline must be to count as the place's. */
const BORDER_PLACE_KM = 10;

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

export function nearestOmanPlace(latitude: number, longitude: number): (OmanPlace & { distanceKm: number }) | null {
  let best: (OmanPlace & { distanceKm: number }) | null = null;
  for (const p of OMAN_PLACES) {
    const d = distanceKm(latitude, longitude, p.lat, p.lon);
    if (!best || d < best.distanceKm) best = { ...p, distanceKm: d };
  }
  return best;
}

export const isCoordinateInOman = memoByCoordinate((latitude: number, longitude: number): boolean => {
  // The cheap box first: this is asked on every settings read.
  if (latitude < 16.5 || latitude > 26.6 || longitude < 51.8 || longitude > 60.0) return false;
  if (nationalMethodCountryAt(latitude, longitude) === 'OM') return true;
  const near = nearestOmanPlace(latitude, longitude);
  return near !== null && near.distanceKm <= BORDER_PLACE_KM;
});
