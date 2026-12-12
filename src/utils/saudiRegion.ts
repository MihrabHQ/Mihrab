/**
 * Saudi Arabia — where the Umm al-Qura calendar's method answers, and the
 * listed city a reader is in. Kept apart from the timetable itself so that
 * the routing can ask without loading the calculation.
 *
 * The country is as `nationalMethodCountryAt` already draws it for the
 * method AlAdhan computed there, so the two never disagree about a border
 * town; and the calendar's own cities (`data/saudiCities.json`, from
 * MihrabHQ/mihrab-methods) are in whatever the rough outline says —
 * Alharth and Al Kharkhir on the Yemeni border fall just outside it.
 */
import cities from '../providers/data/saudiCities.json';
import { memoByCoordinate, nationalMethodCountryAt } from './countryAt';

export type SaudiCity = { id: number; name: string; nameAr: string; lat: number; lon: number };
export const SAUDI_CITIES: readonly SaudiCity[] = cities as SaudiCity[];

/**
 * How far from a city's point its times are taken as the reader's. Riyadh
 * and Jeddah are fifty kilometres across; further out the method is
 * computed for the reader's own spot.
 */
export const SAUDI_CITY_KM = 25;
/** How near a listed city a point outside the outline must be to count as the city's. */
const BORDER_CITY_KM = 10;

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

export function nearestSaudiCity(latitude: number, longitude: number): (SaudiCity & { distanceKm: number }) | null {
  let best: (SaudiCity & { distanceKm: number }) | null = null;
  for (const c of SAUDI_CITIES) {
    const d = distanceKm(latitude, longitude, c.lat, c.lon);
    if (!best || d < best.distanceKm) best = { ...c, distanceKm: d };
  }
  return best;
}

export const isCoordinateInSaudiArabia = memoByCoordinate((latitude: number, longitude: number): boolean => {
  // The cheap box first: this is asked on every settings read.
  if (latitude < 16.0 || latitude > 32.3 || longitude < 34.4 || longitude > 55.8) return false;
  if (nationalMethodCountryAt(latitude, longitude) === 'SA') return true;
  const near = nearestSaudiCity(latitude, longitude);
  return near !== null && near.distanceKm <= BORDER_CITY_KM;
});
