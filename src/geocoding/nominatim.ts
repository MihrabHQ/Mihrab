import i18n from '../i18n';
import { APP_SOURCE_REPO_URL, httpUserAgent } from '../config/httpIdentity';
import { fetchWithRetry } from '../utils/fetchWithRetry';

export type GeocodedPlace = {
  latitude: number;
  longitude: number;
  displayName: string;
};

type NominatimHit = {
  lat: string;
  lon: string;
  display_name: string;
};

const USER_AGENT = httpUserAgent('OpenStreetMap Nominatim');

const MIN_QUERY = 2;

/**
 * Photon (komoot) is an alternative OSM-backed geocoder we fall through
 * to when Nominatim refuses, rate-limits, or times out. Same data corpus,
 * different infrastructure — so a Nominatim outage doesn't strand the
 * user. No User-Agent restriction; CC-licensed; no API key needed.
 */
type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    name?: string;
    city?: string;
    locality?: string;
    district?: string;
    county?: string;
    state?: string;
    country?: string;
    countrycode?: string;
    osm_value?: string;
    type?: string;
    postcode?: string;
  };
};

/** All that Photon answers in; any other `lang` is a 400. */
const PHOTON_LANGS = new Set(['en', 'de', 'fr']);

function photonLangParam(acceptLanguage?: string): string {
  const lang = (acceptLanguage || '').slice(0, 2).toLowerCase();
  return PHOTON_LANGS.has(lang) ? `&lang=${lang}` : '';
}

async function searchPhoton(
  q: string,
  acceptLanguage?: string,
): Promise<GeocodedPlace[]> {
  // Photon supports a subset of languages for localized names; falls back
  // to default otherwise. Pass only when in the supported set so we don't
  // silently confuse the API.
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(
    q,
  )}&limit=10${photonLangParam(acceptLanguage)}`;
  const res = await fetchWithRetry(
    url,
    {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
    },
    { maxAttempts: 2, baseDelayMs: 500, timeoutMs: 6000 },
  );
  if (!res.ok) {
    throw new Error(`Photon search failed (${res.status})`);
  }
  const json = (await res.json()) as { features?: PhotonFeature[] };
  if (!Array.isArray(json?.features)) {
    return [];
  }
  return json.features
    .map(f => {
      const c = f.geometry?.coordinates;
      if (!Array.isArray(c) || c.length < 2) return null;
      const longitude = c[0];
      const latitude = c[1];
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return null;
      }
      const p = f.properties || {};
      const parts = [p.name, p.city, p.state, p.country].filter(
        (x): x is string => !!x && !!x.trim(),
      );
      const displayName = parts.length > 0 ? parts.join(', ') : 'Unnamed place';
      return { latitude, longitude, displayName };
    })
    .filter((x): x is GeocodedPlace => x !== null);
}

/**
 * Search Nominatim for places matching the user's typed query.
 *
 * #125: tightened the budget so an interactive type-ahead doesn't sit
 * for ~36 s before the user sees a result. Two attempts at 6 s each is
 * snappy enough for live search and still survives a single transient
 * 5xx without giving up. `acceptLanguage` is forwarded so the displayed
 * names match the user's i18n locale ("Köln" vs. "Cologne", etc.).
 *
 * #125 follow-up: Nominatim has been known to refuse RN traffic from
 * certain regions and to wedge-rate-limit on noisy networks. Falls
 * through to Photon (also OSM-backed) on any failure or zero-result
 * response, so the user sees something actionable instead of "no
 * results" silence.
 */
export async function searchPlaces(
  query: string,
  acceptLanguage?: string,
): Promise<GeocodedPlace[]> {
  const q = query.trim();
  if (q.length < MIN_QUERY) {
    return [];
  }
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
    q,
  )}&format=json&limit=10&addressdetails=0`;
  const headers: Record<string, string> = {
    'User-Agent': USER_AGENT,
    Accept: 'application/json',
    Referer: APP_SOURCE_REPO_URL,
  };
  if (acceptLanguage && acceptLanguage.trim()) {
    headers['Accept-Language'] = acceptLanguage.trim();
  }

  // Try Nominatim first.
  let nominatimResults: GeocodedPlace[] | null = null;
  let nominatimError: unknown;
  try {
    const res = await fetchWithRetry(
      url,
      { headers },
      { maxAttempts: 2, baseDelayMs: 600, timeoutMs: 6000 },
    );
    if (res.ok) {
      const data = (await res.json()) as NominatimHit[];
      if (Array.isArray(data)) {
        nominatimResults = data
          .map(row => {
            const latitude = parseFloat(row.lat);
            const longitude = parseFloat(row.lon);
            if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
              return null;
            }
            return {
              latitude,
              longitude,
              displayName: row.display_name,
            };
          })
          .filter((x): x is GeocodedPlace => x !== null);
      }
    } else {
      nominatimError = new Error(`Place search failed (${res.status})`);
    }
  } catch (e) {
    nominatimError = e;
  }

  // Got hits from the primary geocoder — done.
  if (nominatimResults && nominatimResults.length > 0) {
    return nominatimResults;
  }

  // Nominatim failed OR returned zero results — try Photon as a fallback.
  // Zero-results from Nominatim is a soft fallback signal: some regional
  // queries that Nominatim doesn't index do return rows from Photon.
  try {
    const photon = await searchPhoton(q, acceptLanguage);
    if (photon.length > 0) {
      return photon;
    }
  } catch (e) {
    if (__DEV__) {
      console.warn('Photon fallback failed:', e);
    }
    // If both failed, surface the original Nominatim error so the user
    // sees the more familiar message; otherwise propagate Photon's.
    if (nominatimError) {
      throw nominatimError;
    }
    throw e;
  }

  // Both geocoders responded but neither found matches → empty result.
  return nominatimResults ?? [];
}

export type ReverseLocality = {
  city: string;
  countryCode: string;
  /**
   * Named by the second service, while the first was down. Good enough to
   * call a new place by; not to rename one the reader is already in, whose
   * name in another language would read as another town
   * (`resolveActiveCity`), nor to stop asking for the first one's.
   */
  secondary?: true;
};

/**
 * Which language to ask OpenStreetMap for a place name in.
 *
 * Without this Nominatim answers in whatever the object's default `name`
 * tag holds, and in Morocco that is often several scripts at once —
 * Casablanca came back as `Casablanca ⵜⵓⵏⵏⵓⵄⵜ ⵜⵖ…`, Latin followed by
 * Tifinagh, which the home screen then truncated into nonsense. The same
 * is true anywhere a place is officially multilingual.
 *
 * The app's own language comes first, because someone reading Mihrab in
 * Arabic wants الدار البيضاء and not Casablanca. French follows for the
 * Maghreb, then English: between them they cover almost every OSM object
 * that carries a Latin name at all.
 */
function localityLanguages(): string {
  const app = (i18n.language || 'en').split('-')[0];
  const chain = [app, 'fr', 'en'].filter((v, i, a) => a.indexOf(v) === i);
  return chain.join(',');
}

/** Scripts a place name may be padded with, that the app never displays in. */
const TIFINAGH = /[\u2D30-\u2D7F]/;

/**
 * Take the one name out of what OSM returned.
 *
 * `accept-language` fixes most of this at the source, but some objects
 * still answer with a compound — `Casablanca / الدار البيضاء`, or a Latin
 * name with a Tifinagh tail — because the tag itself is written that way.
 * A label is one place, so keep the first segment and drop any run in a
 * script the app has no interface language for.
 */
export function cleanLocalityName(raw: string): string {
  let name = (raw.split(/\s*[/|–—]\s*/)[0] ?? raw).trim();
  if (TIFINAGH.test(name)) {
    name = name
      .split(/\s+/)
      .filter(word => !TIFINAGH.test(word))
      .join(' ')
      .trim();
  }
  return name.replace(/[\s,;·]+$/, '').trim() || raw.trim();
}

/**
 * How precisely a fix is sent to be named: two decimals, about a kilometre.
 *
 * The lookup only has to answer "which town", and it runs on its own with
 * automatic location — nobody asked to send their position. So it is sent
 * no finer than a town needs: a grid of about 1.1 km, a neighbourhood, never
 * the doorstep the GPS fix can point at. The fix itself is not changed; the
 * prayer times are computed for it on the phone or by the provider.
 */
export const REVERSE_LOOKUP_DECIMALS = 2;
export const coarseForLookup = (degrees: number): string =>
  degrees.toFixed(REVERSE_LOOKUP_DECIMALS);

function firstNonEmptyString(...values: unknown[]): string {
  for (const v of values) {
    if (typeof v === 'string' && v.trim()) return v;
  }
  return '';
}

async function reverseNominatim(
  latitude: number,
  longitude: number,
): Promise<ReverseLocality> {
  const url = `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(
    coarseForLookup(latitude),
  )}&lon=${encodeURIComponent(
    coarseForLookup(longitude),
  )}&format=json&addressdetails=1&accept-language=${encodeURIComponent(
    localityLanguages(),
  )}`;
  const res = await fetchWithRetry(
    url,
    {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
        'Accept-Language': localityLanguages(),
      },
    },
    // Once: the second service is the retry, and Nominatim allows one
    // request a second.
    { maxAttempts: 1, timeoutMs: 4000 },
  );
  if (!res.ok) {
    throw new Error(`Reverse geocode failed (${res.status})`);
  }
  const json = (await res.json()) as {
    address?: {
      city?: unknown;
      town?: unknown;
      village?: unknown;
      municipality?: unknown;
      county?: unknown;
      state?: unknown;
      country_code?: unknown;
    } | null;
  } | null;
  const addr = json && typeof json === 'object' ? json.address : null;
  if (!addr || typeof addr !== 'object') {
    throw new Error('Reverse geocode returned no address.');
  }
  const city = firstNonEmptyString(
    addr.city,
    addr.town,
    addr.village,
    addr.municipality,
    addr.county,
    addr.state,
  );
  if (!city) {
    throw new Error('Could not determine a city name for this location.');
  }
  const countryCode = firstNonEmptyString(addr.country_code).toUpperCase();
  return { city: cleanLocalityName(city), countryCode };
}

/** The letters each language is read in; a language not here reads Latin. */
const LETTERS = {
  latin: 'A-Za-z\u00C0-\u024F\u1E00-\u1EFF',
  arabic: '\u0600-\u06FF\u0750-\u077F',
  cyrillic: '\u0400-\u04FF',
  devanagari: '\u0900-\u097F',
  bengali: '\u0980-\u09FF',
  han: '\u4E00-\u9FFF',
};
const READS_IN: Record<string, keyof typeof LETTERS | undefined> = {
  ar: 'arabic',
  ur: 'arabic',
  ru: 'cyrillic',
  hi: 'devanagari',
  bn: 'bengali',
  zh: 'han',
};

/**
 * The part of a place name written in letters this language is read in, or
 * '' when there is none. A name with no language asked for is the place's own
 * tag, and that can be `Casablanca ⵜⴰⴷⴷⴰⵔⵜ الدار البيضاء`: Casablanca to a
 * Swedish reader, الدار البيضاء to an Arabic one.
 */
export function nameInLettersOf(raw: string, language: string): string {
  const own = new RegExp(`[${LETTERS[READS_IN[language] ?? 'latin']}]`);
  const letter = /[A-Za-z\u00C0-\u1FFF\u2C00-\uD7FF]/;
  const kept = raw
    .split(/\s+/)
    .filter(word => !letter.test(word) || own.test(word))
    .join(' ')
    .replace(/^[\s/|–—,;·-]+|[\s/|–—,;·-]+$/g, '');
  return own.test(kept) ? kept : '';
}

/** Photon's features that are a place, whose `name` is therefore one too. */
const PHOTON_PLACES = new Set(['city', 'locality', 'district', 'county', 'state']);

async function askPhoton(
  latitude: number,
  longitude: number,
  langParam: string,
): Promise<{ name: string; countryCode: string }> {
  // Ten kilometres: out of town the nearest thing on the map is further than
  // Photon's own one.
  const url = `https://photon.komoot.io/reverse?lat=${encodeURIComponent(
    coarseForLookup(latitude),
  )}&lon=${encodeURIComponent(coarseForLookup(longitude))}&radius=10${langParam}`;
  const res = await fetchWithRetry(
    url,
    {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
    },
    { maxAttempts: 2, baseDelayMs: 1000, timeoutMs: 4000 },
  );
  if (!res.ok) {
    throw new Error(`Photon reverse geocode failed (${res.status})`);
  }
  const json = (await res.json()) as { features?: PhotonFeature[] } | null;
  const props = Array.isArray(json?.features) ? json.features[0]?.properties : undefined;
  if (!props || typeof props !== 'object') {
    throw new Error('Photon reverse geocode returned no address.');
  }
  const name = firstNonEmptyString(
    props.city,
    // What Photon finds is the nearest thing on the map: a hotel, a street, a
    // postcode. Its name is the town's only when the thing is a place.
    typeof props.type === 'string' && PHOTON_PLACES.has(props.type) ? props.name : '',
    props.district,
    props.locality,
    props.county,
    props.state,
  );
  if (!name) {
    throw new Error('Could not determine a city name from Photon.');
  }
  return { name, countryCode: firstNonEmptyString(props.countrycode).toUpperCase() };
}

/**
 * Photon's answer, for when Nominatim refuses, is too busy, errs or is slow.
 * Sent the same coarse kilometre (`coarseForLookup`).
 */
async function reversePhoton(
  latitude: number,
  longitude: number,
): Promise<ReverseLocality> {
  const language = (i18n.language || 'en').split('-')[0] ?? 'en';
  const asked = photonLangParam(language);
  const first = await askPhoton(latitude, longitude, asked);
  let name = nameInLettersOf(first.name, language);
  if (!name && !asked) {
    // The place's own name is in letters this reader does not read (مكة in
    // Swedish): the English one, as Nominatim is asked to end with.
    const english = await askPhoton(latitude, longitude, '&lang=en').catch(() => null);
    name = english ? nameInLettersOf(english.name, 'en') || english.name : '';
  }
  return {
    city: cleanLocalityName(name || first.name),
    countryCode: first.countryCode,
    secondary: true,
  };
}

/**
 * Reverse geocode coordinates to a locality (sent coarse — `coarseForLookup`):
 * OpenStreetMap Nominatim, and Photon when it cannot answer.
 *
 * With neither, it fails, and says so: the caller's null is what lets the
 * city registry keep the place the reader is in, offline, instead of moving
 * them to a listed town near it (`resolveActiveCity`).
 */
export async function reverseLocality(
  latitude: number,
  longitude: number,
): Promise<ReverseLocality> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new Error('Invalid coordinates for reverse geocode.');
  }
  try {
    return await reverseNominatim(latitude, longitude);
  } catch (nominatimError) {
    try {
      return await reversePhoton(latitude, longitude);
    } catch {
      throw nominatimError;
    }
  }
}
