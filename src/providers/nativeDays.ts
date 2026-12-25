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
import { getDatasetPrayerDayOrNull } from '../prayer/preparedTimetables';
import { authorityOfMethod, onCalculation, type LocalAdhanParams } from './localAdhan';
import { METHOD_REVISION } from './methodRevisions';
import { packListInUse } from './methodPackUse';
import { pointList, type Corrections, type CorrectionAuthority } from './swedenCorrections';
import { clockFor } from './locationClock';
import { DEVICE_CLOCK } from '../utils/prayerTimes';
import { jordanZoneAt } from './ministryPlaces';
import { tatarstanDipAt } from './russiaPlaces';

/**
 * The authorities the native side may answer for. NONE YET: NativeDays.kt says
 * when one goes on the list, and __tests__/nativeDays.test.ts holds the three
 * lists to one another. A debug build answers for all of them, to be tried.
 */
export const NATIVE_DAYS: readonly CorrectionAuthority[] = [];

const mayAnswer = (a: CorrectionAuthority): boolean => __DEV__ || NATIVE_DAYS.includes(a);

/** A place as the native copies of the methods take it (`Place` in Api.kt and Api.swift). */
export type NativePlace = {
  authority: CorrectionAuthority; revision: number; lat: number; lon: number; tz: string;
  /** The first shadow length, or the Hanafi one. */
  asrShadow: 1 | 2;
  dipDeg?: number; dipMaghribDeg?: number; fajrMinutes?: number;
  highland?: boolean; twilightDip?: boolean; afternoon?: readonly [number, number];
  /** The corrections at this point, `YYYY-MM-DD prayer ±1`, and the dates the list covers. */
  corrections: Pick<Corrections, 'from' | 'to'> & { entries: readonly string[] };
};

/** Of its own point alone. The rest have figures of their own, or are not handed over yet. */
const POINT_ONLY: ReadonlySet<CorrectionAuthority> = new Set([
  'sweden', 'algeria', 'egypt', 'kuwait', 'qatar', 'kazakhstan', 'brunei', 'cdum', 'albania', 'bulgaria',
  'saudi', 'norway', 'oman', 'mjc', 'wifaq', 'tehran', 'banuri',
]);

/** The authority's own figures for the point, or null where they are not handed over. */
function figures(a: CorrectionAuthority, p: LocalAdhanParams): Partial<NativePlace> | null {
  if (POINT_ONLY.has(a)) return {};
  if (a === 'morocco') return p.horizonDipDeg === undefined ? null : { dipDeg: p.horizonDipDeg, dipMaghribDeg: p.horizonDipMaghribDeg };
  if (a === 'indonesia') return { highland: (p.horizonMin ?? 0) > 0, twilightDip: p.twilightDip === true, afternoon: p.afternoonPoint };
  if (a === 'tatarstan') return { dipDeg: tatarstanDipAt(p.latitude, p.longitude) };
  if (a === 'jordan') {
    const z = jordanZoneAt(p.latitude, p.longitude);
    return { dipDeg: z?.dipEast, dipMaghribDeg: z?.dipWest, fajrMinutes: z?.fajrMinutes };
  }
  return null;
}

/** The place behind a source's days, or null where the native side may not answer. */
export async function nativePlaceFor(source: Omit<Parameters<typeof getDatasetPrayerDayOrNull>[0], 'date'>, date: Date): Promise<NativePlace | null> {
  let asked: { params: LocalAdhanParams; methodId: number } | null = null;
  const stop = onCalculation((params, methodId) => {
    asked = { params, methodId };
  });
  try {
    if (!(await getDatasetPrayerDayOrNull({ ...source, date }))) return null;
  } finally {
    stop();
  }
  const { params, methodId } = (asked ?? {}) as { params?: LocalAdhanParams; methodId?: number };
  const authority = methodId === undefined ? undefined : authorityOfMethod(methodId);
  // A pack is JavaScript: the days it made are not the native method's.
  if (!params || !authority || !mayAnswer(authority) || packListInUse(authority)) return null;
  const own = figures(authority, params);
  if (!own) return null;
  const { latitude: lat, longitude: lon } = params;
  const { zone } = clockFor(params.placeClock);
  return {
    authority, revision: METHOD_REVISION[authority], lat, lon,
    // The day's own zone, for the Asr of its declination alone; the instants are the point's.
    tz: zone !== DEVICE_CLOCK && zone ? zone : Intl.DateTimeFormat().resolvedOptions().timeZone,
    asrShadow: params.school === 1 ? 2 : 1,
    ...own,
    corrections: pointList(authority, lat, lon),
  };
}
