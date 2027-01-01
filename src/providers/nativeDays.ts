/**
 * What the native side needs to work out an authority's days itself
 * (NativeDays.kt, NativeDays.swift): whose method, at which of its places and
 * with which of its corrections. For the alerts of days the app has not made
 * (src/notifications/alertPattern.ts).
 *
 * WHERE THE PLACE COMES FROM. Each source picks the point its table is
 * computed at in its own way, so the point is not looked up again here: the
 * source is asked for one day and what it then asks of the calculation is
 * listened to (`onCalculation`). Whatever is handed over is proved on the
 * native side before it is used: its method has to give the days made here
 * again, to the minute.
 */
import { noted } from '../utils/quiet';
import { getCalculationPreferences } from '../prayer/calculationPreferences';
import { alatauHasChoice } from './ministryTimetables';
import { getDatasetPrayerDayOrNull } from '../prayer/preparedTimetables';
import type { PrayerDay } from '../prayer/prayerCacheSlots';
import { DEVICE_CLOCK } from '../utils/prayerTimes';
import { fetchPrayerTimesUnified } from './fetchPrayerTimes';
import { onCalculation, type Heard } from './calculationHeard';
import { METHOD_REVISION } from './methodRevisions';
import { packListInUse } from './methodPackUse';
import { pointList, type Corrections, type CorrectionAuthority } from './swedenCorrections';
import { jordanZoneAt } from './ministryPlaces';
import { tatarstanDipAt } from './russiaPlaces';
import { uaeZoneAt } from './uaeTimetable';
import { tunisiaPlaceAt } from '../utils/tunisiaRegion';
import { maldivesGroupAt } from '../utils/maldivesRegion';
import { srilankaZoneAt } from '../utils/srilankaRegion';
import { diyanetIshaDeg, nearestDiyanetPlace } from './diyanetMethod';

/**
 * The authorities the native side may answer for: all of them whose method it
 * has (NativeDays.kt says what each was held to first, and
 * __tests__/nativeDays.test.ts holds the three lists to one another).
 */
export const NATIVE_DAYS: readonly CorrectionAuthority[] = ['sweden', 'diyanet', 'morocco', 'algeria', 'indonesia', 'tatarstan', 'cdum', 'albania', 'bulgaria', 'egypt', 'kuwait', 'qatar', 'jordan', 'kazakhstan', 'brunei', 'banuri', 'uae', 'tehran', 'wifaq', 'tunisia', 'saudi', 'norway', 'maldives', 'oman', 'srilanka', 'mjc', 'iggo'];

const mayAnswer = (a: CorrectionAuthority): boolean => NATIVE_DAYS.includes(a);

/** A place as the native copies of the methods take it (`Place` in Api.kt and Api.swift). */
export type NativePlace = {
  authority: CorrectionAuthority; revision: number; lat: number; lon: number; tz: string;
  /** The first shadow length, or the Hanafi one; 1 where the method has the printed one alone. */
  asrShadow: 1 | 2;
  dipDeg?: number; dipMaghribDeg?: number; fajrMinutes?: number;
  highland?: boolean; twilightDip?: boolean; afternoon?: readonly [number, number];
  prayerMinutes?: readonly number[];
  dipDegEarlier?: number; dipDegUntil?: number; dipDegFrom?: number;
  /** Diyanet's: the angle of Isha, the table's own clock, and for each year the six points (lat, lon, in one row). */
  ishaDeg?: number; clock?: ReadonlyArray<readonly [string, number]>; prayerPoints?: Readonly<Record<string, readonly number[]>>;
  /** The corrections at this point, `YYYY-MM-DD prayer ±1`, and the dates the list covers. */
  corrections: Pick<Corrections, 'from' | 'to'> & { entries: readonly string[] };
};

/** Of its own point alone. */
const POINT_ONLY: ReadonlySet<CorrectionAuthority> = new Set([
  'sweden', 'algeria', 'egypt', 'kuwait', 'qatar', 'kazakhstan', 'brunei', 'cdum', 'albania', 'bulgaria',
  'saudi', 'norway', 'oman', 'mjc', 'wifaq', 'tehran', 'banuri',
]);

/** Whose method has one Asr, the one its table prints, whatever is asked: it is asked as the table has it. */
const AS_PRINTED: ReadonlySet<CorrectionAuthority> = new Set(['kazakhstan', 'tatarstan', 'cdum', 'banuri', 'norway', 'wifaq']);
/**
 * Where the app has another Asr besides, of its own reckoning (banuri) or by a
 * list of its own: the reader of that one is not answered for.
 */
const ONE_ASR: Readonly<Partial<Record<CorrectionAuthority, 1 | 2>>> = { banuri: 2, wifaq: 2, srilanka: 1 };

/** The authority's own figures for the point, or null where they are not handed over. */
function figures(a: CorrectionAuthority, p: Heard): Partial<NativePlace> | null {
  if (POINT_ONLY.has(a)) return {};
  const { latitude: lat, longitude: lon } = p;
  switch (a) {
    case 'morocco':
      return p.horizonDipDeg === undefined ? null : { dipDeg: p.horizonDipDeg, dipMaghribDeg: p.horizonDipMaghribDeg };
    case 'indonesia':
      return { highland: (p.horizonMin ?? 0) > 0, twilightDip: p.twilightDip === true, afternoon: p.afternoonPoint };
    case 'tatarstan':
      return { dipDeg: tatarstanDipAt(lat, lon) };
    case 'jordan': {
      const z = jordanZoneAt(lat, lon);
      return z ? { dipDeg: z.dipEast, dipMaghribDeg: z.dipWest, fajrMinutes: z.fajrMinutes } : null;
    }
    case 'uae': {
      const z = uaeZoneAt(lat, lon);
      return z ? { dipDeg: z.dipEast, dipMaghribDeg: z.dipWest, fajrMinutes: z.morningMinutes } : null;
    }
    case 'tunisia': {
      const z = tunisiaPlaceAt(lat, lon);
      return z ? { dipDeg: z.dip, dipMaghribDeg: z.dipSunset, dipDegEarlier: z.dipEarlier, dipDegFrom: z.dipEarlierFrom, dipDegUntil: z.dipEarlierUntil } : null;
    }
    case 'maldives':
      return minutesOf(maldivesGroupAt(lat, lon));
    case 'srilanka':
      return minutesOf(srilankaZoneAt(lat, lon));
    case 'diyanet':
    case 'iggo': {
      // Away from every listed place the method is worked at the reader's own spot.
      const place = nearestDiyanetPlace(lat, lon);
      return { ishaDeg: place?.ishaDeg ?? diyanetIshaDeg(lat, lon), clock: place?.clock, prayerPoints: place?.years };
    }
  }
  return null;
}
const minutesOf = (z: { minutes: readonly number[] } | null | undefined): Partial<NativePlace> | null => (z ? { prayerMinutes: z.minutes } : null);

type Source = Omit<Parameters<typeof getDatasetPrayerDayOrNull>[0], 'date'>;
/** Diyanet's method answers for these as it is asked, with no prepared table (fetchPrayerTimes.ts); nothing is fetched. */
const DIYANETS: ReadonlySet<string> = new Set(['diyanet', 'igmg', 'iggo']);

/** The source's day as the app has it, where the phone itself works it out; else null. */
export async function dayWorkedOut(source: Source, date: Date): Promise<PrayerDay | null> {
  if (!DIYANETS.has(source.provider)) return getDatasetPrayerDayOrNull({ ...source, date });
  const day = await fetchPrayerTimesUnified({ ...source, date }).catch(noted('providers/nativeDays', null));
  return day && { timings: day.timings, clock: day.clock ?? DEVICE_CLOCK };
}

/** The place behind a source's days, or null where the native side may not answer. */
export async function nativePlaceFor(source: Source, date: Date): Promise<NativePlace | null> {
  let asked: { params: Heard; authority: CorrectionAuthority | undefined } | null = null;
  const stop = onCalculation((params, authority) => {
    asked = { params, authority };
  });
  try {
    if (!(await dayWorkedOut(source, date))) return null;
  } finally {
    stop();
  }
  const { params, authority } = (asked ?? {}) as { params?: Heard; authority?: CorrectionAuthority };
  // A pack is JavaScript: the days it made are not the native method's.
  if (!params || !authority || !mayAnswer(authority) || packListInUse(authority)) return null;
  // Nor is Alatau's usual margin, where the reader keeps it: the native method has the printed one alone.
  if (authority === 'kazakhstan' && getCalculationPreferences().alatauUsualMargin && alatauHasChoice(params.latitude, params.longitude, date)) return null;
  const asrShadow = params.school === 1 ? 2 : 1;
  if ((ONE_ASR[authority] ?? asrShadow) !== asrShadow) return null;
  const own = figures(authority, params);
  if (!own) return null;
  // The day's own zone, for the Asr of its declination alone; the instants are the point's. One written by its minutes is nobody's but ours.
  const tz = params.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (tz.includes(':')) return null;
  const { latitude: lat, longitude: lon } = params;
  return {
    authority, revision: METHOD_REVISION[authority], lat, lon,
    tz,
    asrShadow: AS_PRINTED.has(authority) ? 1 : asrShadow,
    ...own,
    corrections: pointList(authority, lat, lon),
  };
}
