/**
 * The sources whose times are a table on the phone, or computed here as an
 * authority does: a day of theirs is read first, needs no network, and is never
 * put in the cache (prayerStorage.ts).
 */
import { getIslamiskaForbundetDatasetTimes } from '../providers/islamiskaForbundetDataset';
import { getHabousDatasetTimes } from '../providers/habousDataset';
import { getMarwDatasetTimes } from '../providers/marwDataset';
import { getCdumTimes, getTatarstanTimes } from '../providers/russiaMuftiates';
import { getAlbaniaTimes, getBulgariaTimes } from '../providers/balkanTimetables';
import { MINISTRY_TIMETABLES, isMinistryTimetable } from '../providers/ministryTimetables';
import { getBanuriTimes } from '../providers/banuriTimetable';
import { getUaeTimes } from '../providers/uaeTimetable';
import { getTehranTimes } from '../providers/tehranTimetable';
import { getWifaqTimes } from '../providers/wifaqTimetable';
import { getTunisiaTimes } from '../providers/tunisiaTimetable';
import { getSaudiTimes } from '../providers/saudiTimetable';
import { getNorwayTimes } from '../providers/norwayTimetable';
import { getMaldivesTimes } from '../providers/maldivesTimetable';
import { getSrilankaTimes } from '../providers/srilankaTimetable';
import { getMjcTimes } from '../providers/mjcTimetable';
import { getOmanTimes } from '../providers/omanTimetable';
import { getOwnTimetableTimes } from '../providers/ownTimetableDay';
import type { PrayerTimesResult } from '../providers/types';
import { publishedProviderFor } from '../settings/effectiveProvider';
import { nationalTableFor, nationalTablePlaceId } from '../providers/nationalTables';
import { getNamazvaktiTimes } from '../providers/namazvakti';
import { inPrayerOrder } from '../providers/validateTimings';
import type { PrayerDataProviderId } from '../settings/types';
import type { TimingsMap } from '../types/prayer';
import { DEVICE_CLOCK } from '../utils/prayerTimes';
import { isCoordinateInAlgeria } from '../utils/algeriaRegion';
import { quiet } from '../utils/quiet';
import { type PrayerDay, type StoredPrayerData, awaitMethodCurrency } from './prayerCacheSlots';

/** Providers backed by a prepared, server-built dataset. */
/** Does this provider serve an authority's published table (with the phone's method behind it)? */
export function isTableProvider(provider: PrayerDataProviderId): boolean {
  return hasPreparedDataset(provider);
}

export function hasPreparedDataset(provider: PrayerDataProviderId): boolean {
  return (
    provider === 'islamiska_forbundet' ||
    provider === 'habous' ||
    provider === 'marw' ||
    provider === 'dumrt' ||
    provider === 'cdum' ||
    provider === 'kmsh' ||
    provider === 'grandmufti' ||
    isMinistryTimetable(provider) ||
    provider === 'banuri' ||
    provider === 'uae' ||
    provider === 'tehran' ||
    provider === 'wifaq' ||
    provider === 'tunisia' ||
    provider === 'saudi' ||
    provider === 'norway' ||
    provider === 'maldives' ||
    provider === 'srilanka' ||
    provider === 'mjc' ||
    provider === 'oman' ||
    // The timetable the reader loaded: read from the settings, never cached.
    provider === 'own_timetable' ||
    nationalTableFor(provider) != null ||
    // Not a dataset of times but the same arrangement: a published year
    // held on the phone that overtakes any day cached from a fallback.
    provider === 'namazvakti'
  );
}

/**
 * That provider's dataset answer for one day (throws on a miss).
 *
 * Checked like every other source's answer: a day from a downloaded table
 * reached the screens unexamined, and an empty or impossible time there
 * ("", "25:99") is the crash of issue #61 by another door. A bad day is a
 * miss, and the chain below answers it.
 */
export async function datasetTimesFor(
  provider: PrayerDataProviderId,
  params: { latitude: number; longitude: number; date: Date; school: number; calculationMethod?: StoredPrayerData['calculationMethod'] },
  offline = false,
) {
  // What was last downloaded for the methods — a newer correction list, a
  // method pack — is what computes, from the first day asked for. This path
  // answers before the cache is read, so it did not wait as the cache's
  // reads do: in the first moments of a start it could compute a day with
  // the bundled list, or the build's method where a pack is held, and the
  // screen kept that day. A resolved promise once the start's read is done.
  await awaitMethodCurrency();
  const ds = await rawDatasetTimesFor(provider, params, offline);
  for (const key of DAY_KEYS) {
    const v = ds.timings[key];
    if (typeof v !== 'string' || !CLOCK.test(v)) {
      throw new Error(`dataset day: ${key} is ${JSON.stringify(v)}`);
    }
  }
  // A national table's day is the authority's, built and checked on the
  // server; one out of order here is damage on the way, not a far-north
  // day (those are namazvakti's, whose own Fajr can fall the evening before).
  if (nationalTableFor(provider) && !inPrayerOrder(ds.timings)) {
    throw new Error('dataset day: out of order');
  }
  return ds;
}
const DAY_KEYS = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
/** A time a clock can show: 00:00–23:59. */
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

function rawDatasetTimesFor(
  provider: PrayerDataProviderId,
  params: { latitude: number; longitude: number; date: Date; school: number; calculationMethod?: StoredPrayerData['calculationMethod'] },
  offline = false,
): Promise<PrayerTimesResult> {
  const q = {
    latitude: params.latitude,
    longitude: params.longitude,
    date: params.date,
  };
  if (provider === 'own_timetable') {
    return getOwnTimetableTimes(q).catch((miss: unknown) => {
      // A day it does not have, as `fetchPrayerTimesUnified` answers it — here where that is a table too.
      const other = publishedProviderFor(q, params.calculationMethod === 'auto');
      if (!hasPreparedDataset(other)) throw miss;
      return rawDatasetTimesFor(other, params, offline);
    });
  }
  if (provider === 'namazvakti') {
    return getNamazvaktiTimes({ ...q, school: params.school, offline });
  }
  // Morocco's rectangle takes in western Algeria (Tlemcen, Maghnia): there the
  // Algerian Ministry's day, as `fetchPrayerTimesUnified` answers — not Oujda's.
  if (provider === 'habous') {
    return isCoordinateInAlgeria(q.latitude, q.longitude) ? getMarwDatasetTimes(q) : getHabousDatasetTimes(q);
  }
  if (provider === 'marw') return getMarwDatasetTimes(q);
  if (provider === 'dumrt') return getTatarstanTimes(q);
  if (provider === 'cdum') return getCdumTimes(q);
  if (provider === 'kmsh') return getAlbaniaTimes({ ...q, school: params.school });
  if (provider === 'grandmufti') return getBulgariaTimes({ ...q, school: params.school });
  if (isMinistryTimetable(provider)) return MINISTRY_TIMETABLES[provider]({ ...q, school: params.school });
  if (provider === 'banuri') return getBanuriTimes({ ...q, school: params.school });
  if (provider === 'uae') return getUaeTimes({ ...q, school: params.school });
  if (provider === 'tehran') return getTehranTimes({ ...q, school: params.school });
  if (provider === 'wifaq') return getWifaqTimes({ ...q, school: params.school });
  if (provider === 'tunisia') return getTunisiaTimes({ ...q, school: params.school });
  if (provider === 'saudi') return getSaudiTimes({ ...q, school: params.school });
  if (provider === 'norway') return getNorwayTimes({ ...q, school: params.school });
  if (provider === 'maldives') return getMaldivesTimes({ ...q, school: params.school });
  if (provider === 'srilanka') return getSrilankaTimes({ ...q, school: params.school });
  if (provider === 'mjc') return getMjcTimes({ ...q, school: params.school });
  if (provider === 'oman') return getOmanTimes({ ...q, school: params.school });
  const table = nationalTableFor(provider);
  if (table) return table.getTimes({ ...q, placeId: nationalTablePlaceId(provider, params.school) });
  return getIslamiskaForbundetDatasetTimes(q);
}

/**
 * The prepared dataset's answer for one day, or null: null for a provider
 * that has no dataset, and null for a day the dataset does not cover.
 * The dataset half of `getStoredPrayerTimes`, on its own so a caller with
 * a run of days can ask it per day (it is memoised in memory) and go to
 * the cache ONCE for the rest, instead of per day for both.
 */
export async function getDatasetPrayerTimesOrNull(
  params: Omit<StoredPrayerData, 'months'> & { date: Date },
): Promise<TimingsMap | null> {
  const day = await getDatasetPrayerDayOrNull(params);
  return day ? day.timings : null;
}

/** `getDatasetPrayerTimesOrNull`, with the clock the day is written on. */
export async function getDatasetPrayerDayOrNull(
  params: Omit<StoredPrayerData, 'months'> & { date: Date },
): Promise<PrayerDay | null> {
  if (!hasPreparedDataset(params.provider)) return null;
  try {
    const ds = await datasetTimesFor(params.provider, params, true);
    return { timings: ds.timings, clock: ds.clock ?? DEVICE_CLOCK };
  } catch (quietError) {
    quiet('prayer/prayerStorage', quietError);
    /* dataset miss — the cache may still have it */
    return null;
  }
}
