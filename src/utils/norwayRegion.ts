/**
 * Norway — where Islamsk Råd Norge's method answers, and the municipality
 * a reader is near. Kept apart from the timetable itself so that the
 * routing can ask without loading the calculation.
 *
 * The country is its own outline (`data/norwayShape.json`: Natural Earth's
 * 1:10m admin-0 shape, public domain, as mihrab-methods' `locate` draws
 * it), mainland, islands, Svalbard and Jan Mayen, or near one of the
 * calendar's 358 municipalities (`data/norwayPlaces.json`, from
 * MihrabHQ/mihrab-methods): Utsira, Røst, Træna and the other outer
 * islands are too small for the outline to draw. And the sea along its
 * coast, within `NORWAY_COAST_KM`, where the coarse outline leaves out an
 * island a town stands on (Tromsøya, with Tromsø's centre) — unless the
 * app's own outlines put the point in Sweden, Finland or Russia.
 */
import places from '../providers/data/norwayPlaces.json';
import { countryAt, edgeKm, inRing, memoByCoordinate, ring, type Ring } from './countryAt';

export type NorwayPlace = { id: string; name: string; lat: number; lon: number };
export const NORWAY_PLACES: readonly NorwayPlace[] = places as NorwayPlace[];

/**
 * How far from a municipality's point its times are taken as the reader's.
 * Further out the method is computed for the reader's own spot, which in a
 * municipality the size of Kautokeino's is the nearer answer.
 */
export const NORWAY_PLACE_KM = 15;

/** How far off the outline's coast a point is still Norway's. */
export const NORWAY_COAST_KM = 20;
const NEIGHBOURS: ReadonlySet<string> = new Set(['SE', 'FI', 'RU']);

// Read when a point is first inside the box below: every launch asks, and most readers are not.
const outline = () => require('./data/norwayShape.json') as { scale: number; polys: number[][][] };
let polys: { outer: Ring; holes: Ring[] }[] | null = null;

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

export function nearestNorwayPlace(latitude: number, longitude: number): (NorwayPlace & { distanceKm: number }) | null {
  let best: (NorwayPlace & { distanceKm: number }) | null = null;
  for (const p of NORWAY_PLACES) {
    const d = distanceKm(latitude, longitude, p.lat, p.lon);
    if (!best || d < best.distanceKm) best = { ...p, distanceKm: d };
  }
  return best;
}

export const isCoordinateInNorway = memoByCoordinate((latitude: number, longitude: number): boolean => {
  // The cheap box first: Lindesnes to Svalbard, Jan Mayen to Grense Jakobselv. This is asked on every settings read.
  if (latitude < 57.7 || latitude > 81.0 || longitude < -9.2 || longitude > 35.0) return false;
  polys ??= outline().polys.map(p => ({ outer: ring(p[0] ?? [], outline().scale), holes: p.slice(1).map(r => ring(r, outline().scale)) }));
  if (polys.some(p => inRing(p.outer, longitude, latitude) && !p.holes.some(h => inRing(h, longitude, latitude)))) return true;
  const near = nearestNorwayPlace(latitude, longitude);
  if (near !== null && near.distanceKm <= NORWAY_PLACE_KM) return true;
  if (NEIGHBOURS.has(countryAt(latitude, longitude) ?? '')) return false;
  return polys.some(p => edgeKm(p.outer, longitude, latitude) <= NORWAY_COAST_KM);
});
