/**
 * Putting a mosque's timetable in use, or its place back on the app's own
 * times: the settings that change, for the page in Settings and for the
 * location sheet on Today alike.
 */
import { getEffectiveDataProvider, resolveCoordsFromSettings } from '../settings/effectiveProvider';
import { addPreset } from '../settings/locationPresets';
import { SAME_PLACE_KM, kmBetween, noteOwnTimetables, tableAt, withTable, type OwnTimetable } from '../settings/ownTimetable';
import type { PrayerAppSettings } from '../settings/types';

type Place = Parameters<typeof resolveCoordsFromSettings>[0];
type Source = Pick<PrayerAppSettings, 'ownTimetables' | 'dataProvider' | 'dataProviderAuto' | 'calculationMethod'>;

/** The table of the place on show, and whether its times are the ones in use there. */
export function tableHere(s: Place & Source, now: Date): { table: OwnTimetable | null; used: boolean } {
  const coords = resolveCoordsFromSettings(s);
  return {
    table: coords && tableAt(s.ownTimetables, coords, now),
    used: !!coords && getEffectiveDataProvider(s.dataProviderAuto, s.dataProvider, coords, s.calculationMethod) === 'own_timetable',
  };
}

/** The tables with one changed, told to whoever asks for a day before the settings are: the screens that answer to them find it. */
export function tableChange(all: readonly OwnTimetable[] | undefined, table: OwnTimetable): Pick<PrayerAppSettings, 'ownTimetables'> {
  const ownTimetables = withTable(all, table);
  noteOwnTimetables(ownTimetables);
  return { ownTimetables };
}

/**
 * A table switched on or off for its place. Automatic takes one that is on;
 * the source is named as well, for the screens that watch it.
 */
export function switched(all: readonly OwnTimetable[] | undefined, table: OwnTimetable, on: boolean, now: number): Partial<PrayerAppSettings> {
  return {
    ...tableChange(all, { ...table, off: on ? undefined : true, loadedAt: now }),
    dataProvider: on ? 'own_timetable' : 'aladhan',
    dataProviderAuto: true,
  };
}

/**
 * The place of a table loaded just now, kept among the saved locations, so
 * that there is a way back to it: the timetable comes and goes with the
 * location. Nothing where one is saved near it, or the list is full.
 */
export function savedPlace(
  s: Pick<PrayerAppSettings, 'locationMode' | 'locationPresets' | 'activeLocationPresetId' | 'manualLocationLabel'>,
  table: OwnTimetable,
): Partial<PrayerAppSettings> {
  if (s.locationPresets.some(p => kmBetween(p, table) <= SAME_PLACE_KM)) return {};
  const locationPresets = addPreset(s.locationPresets, { name: table.place || table.name, latitude: table.latitude, longitude: table.longitude, label: s.manualLocationLabel });
  const added = locationPresets.length > s.locationPresets.length ? locationPresets[locationPresets.length - 1] : undefined;
  if (!added) return {};
  // A place set by hand is the saved one now; one followed by the phone stays followed.
  return { locationPresets, ...(s.locationMode === 'manual' ? { activeLocationPresetId: added.id } : {}) };
}
