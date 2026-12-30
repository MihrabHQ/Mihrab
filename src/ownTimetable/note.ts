/**
 * What Today says of a timetable the reader loaded: that its last days have
 * come, so the next can be loaded in time, and that it is over. Nothing in
 * between, and nothing away from its place.
 */
import type { TFunction } from 'i18next';
import { dateLocale } from '../i18n/dateLocale';
import { OWN_TIMETABLE_KM, dateOfKey, standingOf } from '../settings/ownTimetable';
import type { PrayerAppSettings } from '../settings/types';

/** Said for this long after the last day; then it is an old table and not news. */
const OVER_DAYS = 30;

export function ownTimetableNote(
  settings: Pick<PrayerAppSettings, 'ownTimetable'>,
  at: { latitude: number; longitude: number } | null | undefined,
  now: number,
  t: TFunction,
  language: string,
): { key: string; text: string } | null {
  const own = settings.ownTimetable;
  if (!own?.days || !at) return null;
  // Its place or near it: a degree of latitude is 111 km.
  const near = OWN_TIMETABLE_KM / 111;
  if (Math.abs(own.latitude - at.latitude) > near || Math.abs(own.longitude - at.longitude) * Math.cos((at.latitude * Math.PI) / 180) > near) return null;
  const { state, to } = standingOf(own, new Date(now));
  if (state !== 'ending' && state !== 'over') return null;
  if (state === 'over' && now - dateOfKey(to).getTime() > OVER_DAYS * 86_400_000) return null;
  const date = dateOfKey(to).toLocaleDateString(dateLocale(language), { day: 'numeric', month: 'long' });
  const name = own.name || t('providers.own_timetable.name');
  return { key: `own-${state}:${to}`, text: t(state === 'over' ? 'ownTimetable.noteOver' : 'ownTimetable.noteEnding', { name, date }) };
}
