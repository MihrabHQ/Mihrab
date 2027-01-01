/**
 * The settings a crash report carries: the ones that decide which code
 * runs, by name — a list, so that a setting added tomorrow is not in a
 * report until somebody has decided it may be.
 *
 * Not here, and never to be: coordinates, place names and labels, saved
 * places, colours picked by hand, anything typed.
 */
import type { PrayerAppSettings } from '../settings/types';

const KEYS = [
  'language',
  'appearance',
  'pureBlackDark',
  'skyVariant',
  'heroLook',
  'minimalUi',
  'launchAnimation',
  'showTilawahOnToday',
  'clockFormat',
  'locationMode',
  'dataProvider',
  'dataProviderAuto',
  'calculationMethod',
  'school',
  'madhab',
  'highLatitudeRule',
  'alatauUsualMargin',
  'hijriCalendar',
  'notificationsEnabled',
  'liveActivityEnabled',
  'quranReadingMode',
  'quranVerseByVerseEnabled',
  'readingTextScale',
  'showPracticeOnHome',
] as const satisfies readonly (keyof PrayerAppSettings)[];

export const CRASH_SETTINGS_KEYS: readonly string[] = KEYS;

export function crashSettingsSummary(settings: PrayerAppSettings): string {
  const parts: string[] = [];
  for (const key of KEYS) {
    const value = settings[key];
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      parts.push(`${key}=${value}`);
    } else if (value === null) {
      parts.push(`${key}=null`);
    }
  }
  // How many, never which.
  parts.push(`savedPlaces=${settings.locationPresets?.length ?? 0}`);
  return parts.join(' ');
}
