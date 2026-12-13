/**
 * Sri Lanka — the 13 zones the All Ceylon Jamiyyathul Ulama prints its table
 * for (`data/srilankaZones.json`, from MihrabHQ/mihrab-methods), and which
 * of them a reader is in. Kept apart from the timetable itself so that the
 * routing can ask without loading the calculation.
 *
 * Each zone's times are its own: the method at the zone's point with the
 * zone's own minutes added. A reader on the island takes the nearest zone's
 * point — as mihrab-methods' `nearestPlace` does. The zones are groups of
 * districts; near a boundary the nearest point can be the neighbouring
 * zone's, a minute or two apart.
 */
import zones from '../providers/data/srilankaZones.json';
import { memoByCoordinate } from './countryAt';

export type SrilankaZone = {
  id: number;
  name: string;
  lat: number;
  lon: number;
  /** Minutes ACJU's table adds for the zone: fajr, sunrise, dhuhr, Shafi'i asr, maghrib, isha, Hanafi asr. */
  minutes: readonly number[];
};
export const SRILANKA_ZONES: readonly SrilankaZone[] = zones as SrilankaZone[];

/** How far from a zone's point a reader is taken to be in that zone: the whole island. */
export const SRILANKA_ZONE_KM = 150;

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

/** The zone the reader is in: the nearest, on the island; or null. */
export function srilankaZoneAt(latitude: number, longitude: number): (SrilankaZone & { distanceKm: number }) | null {
  // The island's box: Dondra Head to Point Pedro, Mannar to Sangaman Kanda —
  // and not India's coast across the Palk Strait (Rameswaram is west of it).
  if (!(latitude > 5.8 && latitude < 9.9 && longitude > 79.45 && longitude < 82.0)) return null;
  let best: (SrilankaZone & { distanceKm: number }) | null = null;
  for (const z of SRILANKA_ZONES) {
    const d = distanceKm(latitude, longitude, z.lat, z.lon);
    if (!best || d < best.distanceKm) best = { ...z, distanceKm: d };
  }
  return best && best.distanceKm <= SRILANKA_ZONE_KM ? best : null;
}

/** Is the reader in Sri Lanka? Asked on every settings read, so kept. */
export const isCoordinateInSrilanka = memoByCoordinate((latitude: number, longitude: number): boolean => srilankaZoneAt(latitude, longitude) !== null);
