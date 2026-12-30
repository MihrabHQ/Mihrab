/**
 * THE HIJRI CALENDAR SETTING, and "Automatic": the calendar of the
 * authority the prayer times come from.
 *
 * Asked for in #172 (December 2026): a reader on Morocco's Habous times saw
 * 12 Rajab while the ministry printed 11. So by default the Hijri date
 * follows the source's own authority where it prints its month starts
 * (`feedCalendars.ts`), and the arithmetic calendar everywhere else.
 * A calendar picked by hand stands, wherever the reader is; the day's
 * adjustment applies on top of either.
 *
 * Resolved wherever the calendar is set from the settings (loading them, a
 * change, the widget's headless refresh), so every Hijri date — screen,
 * notification, widget — is read in the same one.
 */
import { getEffectiveDataProvider, publishedProviderFor, resolveCoordsFromSettings } from '../settings/effectiveProvider';
import type { PrayerAppSettings, PrayerDataProviderId } from '../settings/types';
import { coerceHijriCalendarId, setHijriCalendar, type HijriCalendarId } from './calendar';
import { feedCalendarFor } from './feedCalendars';
import { countryAt } from '../utils/countryAt';

export type HijriCalendarSetting = 'auto' | HijriCalendarId;

/** A stored setting: a calendar, or Automatic for anything else. */
export function coerceHijriCalendarSetting(value: unknown): HijriCalendarSetting {
  if (value === 'auto') return 'auto';
  const id = coerceHijriCalendarId(value);
  return id === value ? id : 'auto';
}

/**
 * The calendar a reader follows on Automatic: the one mihrab-methods' feed
 * names for their prayer source, else the one it names for their country
 * (`feedCalendars.ts`; a new authority, or a country's calendar, needs no
 * update) — or Kemenag's MABIMS prediction the app has carried since
 * October 2026, with the sidang isbat's announcements; the arithmetic one
 * for anyone else.
 */
export function calendarForSource(provider: PrayerDataProviderId, country?: string | null): HijriCalendarId {
  if (provider === 'kemenag') return 'mabims';
  return feedCalendarFor(provider, country) ?? 'tabular';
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
  const country = coords ? countryAt(coords.latitude, coords.longitude) : null;
  const source = getEffectiveDataProvider(settings.dataProviderAuto, settings.dataProvider, coords, settings.calculationMethod);
  // A timetable the reader loaded has prayer times and no calendar: the place's own stays.
  return calendarForSource(source === 'own_timetable' ? publishedProviderFor(coords, settings.calculationMethod === 'auto') : source, country);
}

let lastSettings: PrayerAppSettings | null = null;

/** Make the settings' calendar, and its adjustment, the one every Hijri date is read in. */
export function applyHijriCalendarSettings(settings: PrayerAppSettings): void {
  lastSettings = settings;
  setHijriCalendar(resolveHijriCalendar(settings), settings.hijriAdjustDays);
}

/** A new feed may name a calendar for the reader's source: resolve Automatic again. */
export function reapplyHijriCalendarSettings(): void {
  if (lastSettings) applyHijriCalendarSettings(lastSettings);
}
