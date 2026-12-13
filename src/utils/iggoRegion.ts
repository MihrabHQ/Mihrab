/**
 * Austria — the nine cities IGGÖ (the Islamische Glaubensgemeinschaft in
 * Österreich) publishes its unified prayer times for (`data/iggoCities.json`,
 * from MihrabHQ/mihrab-methods), each at the point Diyanet's program
 * computes it at — IGGÖ's times are Diyanet's tables. Linz's point is
 * Diyanet's Leonding, not Diyanet's Linz.
 *
 * A reader in Austria takes the nearest of the nine, as a mosque there prints
 * its province's capital's times.
 */
import cities from '../providers/data/iggoCities.json';
import { isInCountry } from './countryAt';

export type IggoCity = { id: string; name: string; lat: number; lon: number; ishaDeg: number };
export const IGGO_CITIES: readonly IggoCity[] = cities as IggoCity[];

const inAustria = isInCountry('AT');

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

/** The IGGÖ city a reader in Austria takes: the nearest of the nine; null outside Austria. */
export function iggoCityAt(latitude: number, longitude: number): (IggoCity & { distanceKm: number }) | null {
  if (!inAustria(latitude, longitude)) return null;
  let best: (IggoCity & { distanceKm: number }) | null = null;
  for (const c of IGGO_CITIES) {
    const d = distanceKm(latitude, longitude, c.lat, c.lon);
    if (!best || d < best.distanceKm) best = { ...c, distanceKm: d };
  }
  return best;
}
