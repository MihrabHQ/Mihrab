/**
 * Which country-specific source covers which coordinates.
 *
 * This was an `if (isCoordinateInSweden(...))` inside
 * `getEffectiveDataProvider`, which was honest while Sweden was the only
 * regional source and became a liability the moment Morocco arrived: the
 * automatic branch and the manual-pin guard each hardcoded the same country
 * and would have needed editing in step for every new one.
 *
 * A table instead. Adding a country is now: a region predicate, an entry
 * here, a provider case, and its dataset — and nothing in the resolution
 * logic changes at all.
 *
 * ORDER MATTERS only where two regions overlap: the first match wins, and
 * the more specific region is listed first. Algeria and Morocco overlap;
 * see below.
 */
import { isCoordinateInAlgeria } from '../utils/algeriaRegion';
import { isCoordinateInKyrgyzstan } from '../utils/kyrgyzstanRegion';
import { isCoordinateInLondon } from '../utils/londonRegion';
import { isCoordinateInIndonesia } from '../utils/indonesiaRegion';
import { isCoordinateInMalaysia } from '../utils/malaysiaRegion';
import { isCoordinateInSingapore } from '../utils/singaporeRegion';
import { isCoordinateInMorocco } from '../utils/moroccoRegion';
import { isCoordinateInTajikistan } from '../utils/tajikistanRegion';
import { isCoordinateInDagestan } from '../utils/dagestanRegion';
import { isCoordinateInBashkortostan } from '../utils/bashkortostanRegion';
import { isCoordinateInTatarstan } from '../utils/tatarstanRegion';
import { isNearCdumCity } from '../providers/russiaPlaces';
import { isCoordinateInAlbania } from '../utils/albaniaRegion';
import { isCoordinateInBulgaria } from '../utils/bulgariaRegion';
import { isCoordinateInEgypt } from '../utils/egyptRegion';
import { isCoordinateInKuwait } from '../utils/kuwaitRegion';
import { isCoordinateInQatar } from '../utils/qatarRegion';
import { isCoordinateInJordan } from '../utils/jordanRegion';
import { isCoordinateInKazakhstan } from '../utils/kazakhstanRegion';
import { isCoordinateInBrunei } from '../utils/bruneiRegion';
import { isCoordinateInPakistan } from '../utils/pakistanRegion';
import { isCoordinateInUae } from '../utils/uaeRegion';
import { isCoordinateInIran } from '../utils/iranRegion';
import { isCoordinateInWifaqTown } from '../utils/wifaqRegion';
import { isCoordinateInTunisiaPlace } from '../utils/tunisiaRegion';
import { isCoordinateInSaudiArabia } from '../utils/saudiRegion';
import { isCoordinateInOman } from '../utils/omanRegion';
import { isCoordinateInNorway } from '../utils/norwayRegion';
import { isCoordinateInMaldives } from '../utils/maldivesRegion';
import { isCoordinateInSrilanka } from '../utils/srilankaRegion';
import { isCoordinateInMjcCapeTown } from '../utils/mjcRegion';
import { isCoordinateInTurkmenistan } from '../utils/turkmenistanRegion';
import { isCoordinateInSweden } from '../utils/swedenRegion';
import { isCoordinateInTurkey } from '../utils/turkeyRegion';
import {
  countryAt,
  memoByCoordinate,
  nationalMethodCountryAt,
} from '../utils/countryAt';
import { nearestDiyanetPlace } from '../providers/diyanetMethod';
import { isInCountry } from '../utils/countryAt';
import { autoMethodAheadOfListedPlace } from '../providers/autoMethod';
import { ownTimetableCovers } from './ownTimetable';
import type { PrayerDataProviderId } from './types';

export type RegionalProviderRegion = {
  id: PrayerDataProviderId;
  /** Does this coordinate fall inside the country this source publishes for? */
  covers: (latitude: number, longitude: number) => boolean;
  /**
   * Automatic passes this source over when the reader has chosen a
   * calculation method by hand: its own fixed method would set theirs aside
   * without a word, so AlAdhan (or the phone) computes their method instead.
   */
  yieldsToChosenMethod?: boolean;
};

export const REGIONAL_PROVIDER_REGIONS: readonly RegionalProviderRegion[] = [
  { id: 'islamiska_forbundet', covers: isCoordinateInSweden },
  // Before Morocco, and the one overlap there is: Morocco's rectangle takes
  // in a strip of western Algeria (Tlemcen, Maghnia, Tindouf), while
  // `isCoordinateInAlgeria` already gives anything nearer a Moroccan
  // ministry city back to Morocco.
  { id: 'marw', covers: isCoordinateInAlgeria },
  { id: 'habous', covers: isCoordinateInMorocco },
  // Singapore before Malaysia: the island sits inside the peninsula's box.
  // These three, like Diyanet in Türkiye, give way to a method chosen by
  // hand (`yieldsToChosenMethod`).
  { id: 'muis', covers: isCoordinateInSingapore, yieldsToChosenMethod: true },
  { id: 'jakim', covers: isCoordinateInMalaysia, yieldsToChosenMethod: true },
  {
    id: 'kemenag',
    covers: isCoordinateInIndonesia,
    yieldsToChosenMethod: true,
  },
  // London's mosques pray by one agreed timetable; within the city it comes
  // before Diyanet's London, which Automatic would otherwise take.
  { id: 'london', covers: isCoordinateInLondon, yieldsToChosenMethod: true },
  { id: 'kmdb', covers: isCoordinateInKyrgyzstan, yieldsToChosenMethod: true },
  { id: 'shuro', covers: isCoordinateInTajikistan, yieldsToChosenMethod: true },
  { id: 'dagestan', covers: isCoordinateInDagestan, yieldsToChosenMethod: true },
  { id: 'bashkortostan', covers: isCoordinateInBashkortostan, yieldsToChosenMethod: true },
  // Tatarstan's own Administration inside the republic; then the Central
  // Muftiate's eighteen cities, each with its near suburbs. Elsewhere in
  // Russia Automatic stays the calculated 16° / 15°.
  { id: 'dumrt', covers: isCoordinateInTatarstan, yieldsToChosenMethod: true },
  { id: 'cdum', covers: isNearCdumCity, yieldsToChosenMethod: true },
  // Albania's and Bulgaria's own timetables, each inside its country,
  // before Diyanet's places there.
  { id: 'kmsh', covers: isCoordinateInAlbania, yieldsToChosenMethod: true },
  { id: 'grandmufti', covers: isCoordinateInBulgaria, yieldsToChosenMethod: true },
  // Six more national timetables, each inside its country's outline.
  { id: 'egypt', covers: isCoordinateInEgypt, yieldsToChosenMethod: true },
  { id: 'kuwait', covers: isCoordinateInKuwait, yieldsToChosenMethod: true },
  { id: 'qatar', covers: isCoordinateInQatar, yieldsToChosenMethod: true },
  { id: 'jordan', covers: isCoordinateInJordan, yieldsToChosenMethod: true },
  { id: 'kazakhstan', covers: isCoordinateInKazakhstan, yieldsToChosenMethod: true },
  { id: 'brunei', covers: isCoordinateInBrunei, yieldsToChosenMethod: true },
  // Pakistan: Jamia Banuri Town's own method, the one the country's "Karachi" angles are named after.
  { id: 'banuri', covers: isCoordinateInPakistan, yieldsToChosenMethod: true },
  // The United Arab Emirates: the Authority's own timetable, zone by zone.
  { id: 'uae', covers: isCoordinateInUae, yieldsToChosenMethod: true },
  // Iran: the Institute of Geophysics' own method, the one the "Tehran" angles are named after.
  { id: 'tehran', covers: isCoordinateInIran, yieldsToChosenMethod: true },
  // The United Kingdom outside London: Wifaqul Ulama's timetable, in the towns it prints one for.
  // After London's own (above): Wifaqul Ulama's London districts are a reader's to choose there.
  { id: 'wifaq', covers: isCoordinateInWifaqTown, yieldsToChosenMethod: true },
  // Tunisia: the Institut National de la Météorologie's own times, in the places its method is held to.
  { id: 'tunisia', covers: isCoordinateInTunisiaPlace, yieldsToChosenMethod: true },
  // Saudi Arabia: the Umm al-Qura calendar's own method — the one AlAdhan's "Umm al-Qura" is named after — throughout the country.
  { id: 'saudi', covers: isCoordinateInSaudiArabia, yieldsToChosenMethod: true },
  // Norway: Islamsk Råd Norge's own calendar, municipality by municipality, throughout the country.
  { id: 'norway', covers: isCoordinateInNorway, yieldsToChosenMethod: true },
  // The Maldives: the Ministry of Islamic Affairs' table, island group by island group.
  { id: 'maldives', covers: isCoordinateInMaldives, yieldsToChosenMethod: true },
  // Sri Lanka: the All Ceylon Jamiyyathul Ulama's table, zone by zone.
  { id: 'srilanka', covers: isCoordinateInSrilanka, yieldsToChosenMethod: true },
  // South Africa: the Muslim Judicial Council's Cape Town times, within 60 km of the city.
  { id: 'mjc', covers: isCoordinateInMjcCapeTown, yieldsToChosenMethod: true },
  // Oman: the Ministry of Endowments and Religious Affairs' own method, the arithmetic of its app, throughout the country.
  { id: 'oman', covers: isCoordinateInOman, yieldsToChosenMethod: true },
];

/**
 * Worldwide sources that are also the authority's own throughout a country,
 * and what Automatic picks there, near a listed place or not: Diyanet in
 * Türkiye and Northern Cyprus. Add a country here where its mosques pray by
 * Diyanet's tables as a whole. Unlike the national sources above these
 * answer everywhere, so they are never "out of region" and a pinned one is
 * never redirected — this list only decides where Automatic (and "Fits
 * where you are") lands on them.
 */
export const HOME_PROVIDER_REGIONS: readonly RegionalProviderRegion[] = [
  // Austria: the Islamische Glaubensgemeinschaft in Österreich's unified
  // calendar, which is Diyanet's tables for its nine cities to the minute —
  // served as Diyanet's are, under the name Austria's mosques print it with.
  { id: 'iggo', covers: isInCountry('AT'), yieldsToChosenMethod: true },
  { id: 'diyanet', covers: isCoordinateInTurkey, yieldsToChosenMethod: true },
  // Turkmenistan. Its Muftiate publishes no timetable to follow, and Diyanet
  // prints one for some thirty of its towns — Ashgabat, Mary, Türkmenabat,
  // Daşoguz, Türkmenbaşy, Balkanabat — which Automatic already gave near
  // them. The rest of the country had the worldwide default, another
  // convention from the next town's; it has Diyanet's method too now, for
  // the reader's own spot.
  { id: 'diyanet', covers: isCoordinateInTurkmenistan, yieldsToChosenMethod: true },
];

/**
 * Elsewhere, Automatic takes Diyanet wherever it lists a place near the
 * reader — some 8,000 worldwide, each on the printed minute of Diyanet's own
 * table (`diyanetMethod.ts`) — and the worldwide default only further from
 * any. A country's own published source still comes first, and so does a
 * country's own calculation method: in Saudi Arabia, the Gulf, Iran, Iraq,
 * Jordan, Egypt, Pakistan, India, Bangladesh, Russia, Tunisia and Portugal
 * (`nationalMethodCountryAt`) Automatic is the national method, asked of
 * AlAdhan by number (`autoMethodToAsk`), and a Diyanet place nearby — Mecca, Tehran, Cairo, Moscow — does
 * not trade it for Diyanet's.
 *
 * Nor do the United States and Canada, where Automatic computes the 15° and
 * 15° their mosques print, nor South Africa (`autoMethodAheadOfListedPlace`):
 * Durban, Pietermaritzburg and Newcastle are on Diyanet's list, but the
 * province's own timetable is the Jamiatul Ulama KwaZulu-Natal's, and
 * Automatic computes its angles there; Johannesburg, Cape Town and the rest
 * take the Muslim World League's, which the Muslim Judicial Council's Cape
 * Town timetable is to the minute.
 *
 * Nor does the Republic of Cyprus (`NOT_NEAR_DIYANET`): Diyanet lists
 * Northern Cyprus's districts, and Nicosia south of the line, Larnaca and
 * Limassol are within reach of them — but the Republic's mosques do not pray
 * by Diyanet's tables, and its Automatic is AlAdhan's.
 */
const NOT_NEAR_DIYANET: ReadonlySet<string> = new Set(['CY']);

export const NEAR_LISTED_PLACE_REGIONS: readonly RegionalProviderRegion[] = [
  {
    id: 'diyanet',
    // The country first: it is the cheaper question, and in the countries
    // with a method of their own it saves the walk through 8,000 places.
    covers: (latitude, longitude) =>
      nationalMethodCountryAt(latitude, longitude) === null &&
      !autoMethodAheadOfListedPlace(latitude, longitude) &&
      !NOT_NEAR_DIYANET.has(countryAt(latitude, longitude) ?? '') &&
      nearestDiyanetPlace(latitude, longitude) !== null,
    yieldsToChosenMethod: true,
  },
];

const ALL_REGIONS: readonly RegionalProviderRegion[] = [
  ...REGIONAL_PROVIDER_REGIONS,
  ...HOME_PROVIDER_REGIONS,
  ...NEAR_LISTED_PLACE_REGIONS,
];

/** The first region covering these coordinates — asked on every settings read, so kept. */
const firstRegionAt = memoByCoordinate(
  (latitude: number, longitude: number): RegionalProviderRegion | null =>
    ALL_REGIONS.find(region => region.covers(latitude, longitude)) ?? null,
);

/**
 * The source Automatic picks for these coordinates, or null for the worldwide
 * default. `methodIsAutomatic`: false when the reader has chosen a
 * calculation method of their own; then the sources with a fixed method of
 * their own (`yieldsToChosenMethod`: Diyanet, near a listed place or in
 * Türkiye, and MUIS, JAKIM, Kemenag and London's) are passed over, since they would set
 * the chosen method aside without a word.
 */
export function regionalProviderForCoords(
  coords: { latitude: number; longitude: number } | null,
  methodIsAutomatic = true,
): PrayerDataProviderId | null {
  if (!coords) return null;
  const region = firstRegionAt(coords.latitude, coords.longitude);
  if (!region) return null;
  // In a country whose source gives way, the reader's method is computed
  // there (AlAdhan) — not the next region down, which would be Diyanet
  // near a listed place.
  return !methodIsAutomatic && region.yieldsToChosenMethod ? null : region.id;
}

/** Is this a country-specific source, i.e. one that only has data for its own region? */
export function isRegionalProvider(id: PrayerDataProviderId): boolean {
  return id === 'own_timetable' || REGIONAL_PROVIDER_REGIONS.some(r => r.id === id);
}

/** Does this regional source cover these coordinates? True for non-regional ones. */
export function regionalProviderCovers(
  id: PrayerDataProviderId,
  coords: { latitude: number; longitude: number } | null,
): boolean {
  // The reader's own is of the one place it was loaded for.
  if (id === 'own_timetable') return !coords || ownTimetableCovers(coords.latitude, coords.longitude);
  const region = REGIONAL_PROVIDER_REGIONS.find(r => r.id === id);
  if (!region) return true;
  if (!coords) return true; // unknown location: leave the user's pick alone
  return region.covers(coords.latitude, coords.longitude);
}
