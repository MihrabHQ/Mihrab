import type { PrayerAppSettings } from '../../settings/types';
import { type TimingsMap, displayRowsFor } from '../../types/prayer';
import { useCallback, useMemo } from 'react';
import { type PrayerAlertMode, shownAlertMode, cycleAlertModePatch } from '../../settings/alertModes';
import { useNextAlertOverride } from '../../notifications/adhanMute';
import { addDays, startOfLocalDay, eventAt } from '../../utils/prayerTimes';
import { ymdLocal } from '../../notifications/scheduling';

/** Each row's alert, as its button shows it and turns it, for good or for once. */
export function useAlertModes({
  settings,
  updateSettings,
  timings,
  dayClock,
}: {
  settings: Pick<PrayerAppSettings, 'notificationSound' | 'notificationsEnabled' | 'prayerAlertModes'>;
  updateSettings: (patch: Partial<PrayerAppSettings>) => void;
  timings: TimingsMap;
  dayClock: string | undefined;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  /**
   * How each row announces itself, and the tap that cycles it — v2.14.5.
   *
   * Read through `alertModeFor` rather than straight from the map: the
   * map is sparse, and an absent row means "whatever the app did before
   * this control existed", which depends on whether an adhan is chosen.
   * Writing is a merge for the same reason — one row's answer must not
   * become an answer for all five.
   */
  /**
   * The row and the master switch cannot disagree — see `shownAlertMode`
   * and `cycleAlertModePatch`, which is where the rule lives and where it
   * is tested. Both directions: off silences every row without forgetting
   * what it was, and switching a row on turns the master back on.
   *
   * On the day of the card: `offset` 0 is today's, 1 tomorrow's. A prayer
   * may have a mode of its own on one weekday (Prayer sounds), and the row
   * shows — and its press changes — the one that is in force today.
   */
  const alertsEnabled = settings.notificationsEnabled;
  const alertModeOf = useCallback(
    (key: string, offset = 0): PrayerAlertMode =>
      shownAlertMode(
        key,
        settings.prayerAlertModes,
        settings.notificationSound !== 'default',
        alertsEnabled,
        addDays(startOfLocalDay(new Date()), offset).getDay(),
      ),
    [alertsEnabled, settings.prayerAlertModes, settings.notificationSound],
  );
  const cycleAlertMode = useCallback(
    (key: string) => {
      updateSettings(
        cycleAlertModePatch(
          key,
          alertModeOf(key),
          settings.prayerAlertModes,
          alertsEnabled,
          new Date().getDay(),
        ),
      );
    },
    [alertModeOf, alertsEnabled, settings.prayerAlertModes, updateSettings],
  );
  const visibleRows = useMemo(
    () => displayRowsFor(timings),
    [timings],
  );
  /**
   * The one occurrence the Live Activity's button has put on a different
   * alert — and which row of THIS day, if any, that is.
   *
   * Matched on the event AND the day it falls on, which is what an
   * occurrence is: silencing tonight's Ishāʾ says nothing about
   * tomorrow's, and the name alone would put the marker on both.
   *
   * The day comes from `eventAt`, the scheduler's own answer to "when
   * does this row happen" — not from the card's date. The First Third of
   * the night belongs to the evening it starts in, so at a long summer
   * latitude it sits on this card while its instant is tomorrow's; asking
   * any other way named a different occurrence than the one the alert was
   * written against, and the marker never appeared for it at all.
   *
   * It follows the occurrence onto whichever card holds it, which after
   * Ishāʾ is tomorrow's.
   */
  const override = useNextAlertOverride();
  const overrideKeyFor = useCallback(
    (offset: number, dayTimings: TimingsMap, rows: readonly string[]): string | null => {
      if (!override) return null;
      // WITH NOTIFICATIONS OFF THERE IS NOTHING TO EXPLAIN. The master
      // switch has already made every row silent, so a line promising
      // "Alert just this once" would be promising an alert that cannot
      // happen. The override is inert, not gone: turn the switch back on
      // before that instant and the line returns with it.
      if (!alertsEnabled) return null;
      const base = addDays(startOfLocalDay(new Date()), offset);
      for (const key of rows) {
        if (key !== override.name) continue;
        if (ymdLocal(eventAt(key, dayTimings, base, dayClock)) !== override.date) continue;
        // AND ONLY WHEN IT STILL DIFFERS FROM THE ROW. An override is
        // written against an instant and the standing setting can move
        // under it: silence one Fajr from the card, then set the Fajr row
        // to silent here, and the two now say the same thing. Calling that
        // "just this once" would tell the reader their permanent change had
        // not taken. The card drops its own marker on the same test, and
        // the two must not disagree about whether anything is temporary.
        return override.mode === alertModeOf(key, offset) ? null : key;
      }
      return null;
    },
    [override, alertsEnabled, alertModeOf, dayClock],
  );
  return { alertModeOf, cycleAlertMode, visibleRows, override, overrideKeyFor };
}
