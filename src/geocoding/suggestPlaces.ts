/**
 * Places suggested while a name is typed, from what the app already carries:
 * no request, no waiting, and the same without a connection.
 *
 * WHY NOT THE SERVICE. The search used to ask OpenStreetMap's Nominatim at
 * every pause in the typing, and its policy forbids exactly that ("no
 * auto-complete"; https://operations.osmfoundation.org/policies/nominatim/).
 * An app that does it is blocked, and every reader with it. The service is
 * asked when Search is pressed; this is what answers before that.
 *
 * Three lists, in this order: the cities most looked for, under the names
 * people type (`bigCities.ts`); Sweden's and Morocco's, in our own spelling;
 * and the places Diyanet lists in nearly two hundred countries.
 */
import { distanceKm } from '../utils/coords';
import { foldForSearch } from '../utils/foldForSearch';
import { bigCities } from './bigCities';
import type { GeocodedPlace } from './nominatim';

type Entry = {
  latitude: number;
  longitude: number;
  /** Shown to readers of Latin letters, and of Arabic ones where there is such a name. */
  name: string;
  arabic?: string;
  /** Its country, by its place in the names' list; -1 where it goes unsaid. */
  country: number;
  /** Every spelling, folded. */
  keys: string[];
  big: boolean;
};

type CountriesFile = { isos: string[]; runs: number[][]; names: Record<string, string[]> };

/** Folded, with the letters NFD leaves whole made plain: "kobenhavn", "gaziantep", "lodz". */
export const foldPlace = (s: string): string =>
  foldForSearch(s)
    .replace(/ø/g, 'o')
    .replace(/ł/g, 'l')
    .replace(/ı/g, 'i')
    .replace(/ß/g, 'ss')
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe');

let countries: CountriesFile | null = null;
const countriesFile = (): CountriesFile => {
  countries ??= require('./data/placeCountries.json') as CountriesFile;
  return countries;
};

let entries: Entry[] | null = null;

/** Built at the first letter typed, not when the app starts: it folds nine thousand names. */
function allPlaces(): Entry[] {
  if (entries) return entries;
  const { isos, runs } = countriesFile();
  const at = new Map(isos.map((iso, i) => [iso, i]));
  const countryOfId = new Map<number, number>();
  runs.forEach((r, i) => {
    for (let k = 0; k + 1 < r.length; k += 2) {
      const first = r[k] ?? 0;
      for (let n = 0; n < (r[k + 1] ?? 0); n++) countryOfId.set(first + n, i);
    }
  });

  const out: Entry[] = bigCities().map(c => ({
    latitude: c.latitude,
    longitude: c.longitude,
    name: c.name,
    arabic: c.arabic,
    country: c.iso ? (at.get(c.iso) ?? -1) : -1,
    keys: [c.name, c.arabic, ...c.also].map(foldPlace),
    big: true,
  }));
  // The same town under another list's spelling is not a second place.
  const near = (latitude: number, longitude: number, km: number) =>
    out.some(
      e =>
        Math.abs(e.latitude - latitude) < 0.3 &&
        distanceKm(e.latitude, e.longitude, latitude, longitude) < km,
    );
  const own = (name: string, latitude: number, longitude: number, iso: string) => {
    if (near(latitude, longitude, 5)) return;
    out.push({ latitude, longitude, name, country: at.get(iso) ?? -1, keys: [foldPlace(name)], big: false });
  };
  const sweden = require('../providers/islamiskaForbundetCoords.json') as Record<string, { lat: number; lng: number }>;
  for (const [name, p] of Object.entries(sweden)) own(name, p.lat, p.lng, 'SE');
  const morocco = require('../providers/data/moroccoCities.json') as { name: string; lat: number; lng: number }[];
  for (const p of morocco) own(p.name, p.lat, p.lng, 'MA');

  const { diyanetPlaces } =
    require('../providers/diyanetMethod') as typeof import('../providers/diyanetMethod');
  const sweden_ = at.get('SE');
  const heads = out.filter(e => e.big || e.country === sweden_);
  for (const p of diyanetPlaces()) {
    const country = countryOfId.get(Number(p.id)) ?? -1;
    if (
      heads.some(
        e =>
          Math.abs(e.latitude - p.lat) < 0.1 && distanceKm(e.latitude, e.longitude, p.lat, p.lon) < 6,
      )
    ) {
      continue;
    }
    out.push({ latitude: p.lat, longitude: p.lon, name: p.name, country, keys: [foldPlace(p.name)], big: false });
  }
  entries = out;
  return out;
}

/** How many are shown: what fits over a keyboard on a small phone. */
export const SUGGESTIONS = 6;

/**
 * The places whose name begins with what was typed, then those with a later
 * word that does. A big city goes first in each; after it the shorter name,
 * which is the one meant.
 */
export function suggestPlaces(query: string, language: string): GeocodedPlace[] {
  const q = foldPlace(query);
  // One Chinese character is half a name already.
  if (q.length < 2 && !/[\u4E00-\u9FFF]/.test(q)) return [];
  const found: { e: Entry; rank: number }[] = [];
  for (const e of allPlaces()) {
    let rank = 9;
    for (const key of e.keys) {
      if (key === q) rank = Math.min(rank, 0);
      else if (key.startsWith(q)) rank = Math.min(rank, 1);
      else if (key.includes(` ${q}`)) rank = Math.min(rank, 2);
    }
    if (rank < 9) found.push({ e, rank: rank * 2 + (e.big ? 0 : 1) });
  }
  found.sort((a, b) => a.rank - b.rank || a.e.name.length - b.e.name.length || a.e.name.localeCompare(b.e.name));

  const lang = language.split('-')[0] ?? 'en';
  const arabicLetters = lang === 'ar' || lang === 'ur';
  const names = countriesFile().names;
  const countryNames = names[lang] ?? names.en ?? [];
  const shown = found.slice(0, SUGGESTIONS).map(({ e }) => ({
    latitude: e.latitude,
    longitude: e.longitude,
    parts: [
      arabicLetters && e.arabic ? e.arabic : e.name,
      e.country >= 0 ? (countryNames[e.country] ?? '') : '',
    ].filter(Boolean),
  }));
  // Two of one name in one country (America has many): told apart by where they lie.
  return shown.map(p => {
    const label = p.parts.join(', ');
    const twin = shown.some(o => o !== p && o.parts.join(', ') === label);
    return {
      latitude: p.latitude,
      longitude: p.longitude,
      displayName: twin ? `${label}, ${p.latitude.toFixed(1)}°, ${p.longitude.toFixed(1)}°` : label,
    };
  });
}
