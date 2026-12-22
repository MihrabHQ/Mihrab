/**
 * THE HIJRI CALENDAR SETTING, and "Automatic": the calendar of the
 * authority the prayer times come from.
 *
 * Asked for in #172 (December 2026): a reader on Morocco's Habous times saw
 * 12 Rajab while the ministry printed 11. So by default the Hijri date
 * follows the source's own authority where it prints its month starts
 * (`authorityCalendars.ts`), and the arithmetic calendar everywhere else.
 * A calendar picked by hand stands, wherever the reader is; the day's
 * adjustment applies on top of either.
 *
 * Resolved wherever the calendar is set from the settings (loading them, a
 * change, the widget's headless refresh), so every Hijri date — screen,
 * notification, widget — is read in the same one.
 */
import { getEffectiveDataProvider, resolveCoordsFromSettings } from '../settings/effectiveProvider';
import type { PrayerAppSettings, PrayerDataProviderId } from '../settings/types';
import { coerceHijriCalendarId, setHijriCalendar, type HijriCalendarId } from './calendar';

export type HijriCalendarSetting = 'auto' | HijriCalendarId;

/** A stored setting: a calendar, or Automatic for anything else. */
export function coerceHijriCalendarSetting(value: unknown): HijriCalendarSetting {
  if (value === 'auto') return 'auto';
  const id = coerceHijriCalendarId(value);
  return id === value ? id : 'auto';
}

/**
 * The calendar each source's authority prints. Kemenag's is the MABIMS
 * prediction the app has carried since October 2026, with the sidang
 * isbat's announcements.
 */
const SOURCE_CALENDAR: Partial<Record<PrayerDataProviderId, HijriCalendarId>> = {
  habous: 'habous',
  saudi: 'ummalqura',
  kemenag: 'mabims',
  diyanet: 'diyanet',
  jakim: 'jakim',
  brunei: 'brunei',
  mjc: 'mjc',
  banuri: 'banuri',
  kmsh: 'kmsh',
};

/** The calendar a source's authority prints, or the arithmetic one. */
export function calendarForSource(provider: PrayerDataProviderId): HijriCalendarId {
  return SOURCE_CALENDAR[provider] ?? 'tabular';
}

/** The calendar in force for these settings. */
export function resolveHijriCalendar(
  settings: Pick<
    PrayerAppSettings,
    'hijriCalendar' | 'dataProviderAuto' | 'dataProvider' | 'calculationMethod' | 'locationMode' | 'manualLatitude' | 'manualLongitude' | 'lastFetchedLatitude' | 'lastFetchedLongitude'
  >,
): HijriCalendarId {
  const setting = coerceHijriCalendarSetting(settings.hijriCalendar);
  if (setting !== 'auto') return setting;
  const coords = resolveCoordsFromSettings(settings as PrayerAppSettings);
  return calendarForSource(
    getEffectiveDataProvider(settings.dataProviderAuto, settings.dataProvider, coords, settings.calculationMethod),
  );
}

/** Make the settings' calendar, and its adjustment, the one every Hijri date is read in. */
export function applyHijriCalendarSettings(settings: PrayerAppSettings): void {
  setHijriCalendar(resolveHijriCalendar(settings), settings.hijriAdjustDays);
}
