import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import type { PrayerAppSettings } from '../../settings/types';
import { useMemo, useCallback } from 'react';
import { isDesktop } from '../../responsive/breakpoints';
import { qiblaBearingFrom } from '../../utils/qibla';
import { useVerticalBar } from '../../native/VerticalBar';

/** The buttons round Today: Qibla, Help Mihrab, Settings, and the column beside an iPhone Duo's bar. */
export function useHomeDoors({
  navigation,
  settings,
}: {
  navigation: NativeStackNavigationProp<RootStackParamList>;
  settings: PrayerAppSettings;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  /**
   * Undefined on a Mac, where the compass screen is not registered at all
   * — see `RootNavigator`. The chip still renders; it just stops being a
   * button rather than pushing a route that does not exist.
   */
  const handleOpenQibla = useMemo(
    () =>
      isDesktop
        ? undefined
        : () => {
            navigation.navigate('Compass');
          },
    [navigation],
  );
  // The heart above the countdown: Settings → About → Help Mihrab.
  const handleOpenHelpMihrab = useCallback(
    () => navigation.navigate('SettingsHelpMihrab'),
    [navigation],
  );
  // The cog at the end of the hero's top row: Settings is not a tab.
  const handleOpenSettings = useCallback(() => navigation.navigate('Settings'), [navigation]);

  /**
   * The Qibla bearing for wherever we are, for the hero chip.
   *
   * Null until there is a fix, so the chip shows nothing rather than a
   * confident bearing computed from a placeholder coordinate — 0,0 is in
   * the Atlantic and its Qibla is a real number that would be wrong
   * everywhere.
   */
  const qiblaBearing = useMemo(() => {
    const lat =
      settings.locationMode === 'automatic'
        ? settings.lastFetchedLatitude
        : settings.manualLatitude;
    const lng =
      settings.locationMode === 'automatic'
        ? settings.lastFetchedLongitude
        : settings.manualLongitude;
    if (lat == null || lng == null) return null;
    return qiblaBearingFrom(lat, lng);
  }, [
    settings.locationMode,
    settings.lastFetchedLatitude,
    settings.lastFetchedLongitude,
    settings.manualLatitude,
    settings.manualLongitude,
  ]);

  /**
   * iPhone Duo: the location and the Qibla stand in the vertical bar's
   * column, under the clock, while Today is the page on show — handed to
   * the tab bar, which owns the column (VerticalTabBar). The hero shows no
   * top row then (TodayCard).
   */
  const vbar = useVerticalBar();
  return { handleOpenQibla, handleOpenHelpMihrab, handleOpenSettings, qiblaBearing, vbar };
}
