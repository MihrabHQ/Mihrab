import type { PrayerDayState } from '../../hooks/prayerDayState';
import type { PrayerAppSettings } from '../../settings/types';
import { useMemo, useRef } from 'react';
import type { TimingsMap } from '../../types/prayer';
import { injectIshraq } from '../../prayer/ishraqTime';
import { addDays, getNextPrayerDisplay, readZone, daysOnDeviceClock, onDeviceClock } from '../../utils/prayerTimes';
import { filterOptionalTimes } from '../../utils/nightTimes';
import { injectDaruriTimes, withoutMatchingDaruri } from '../../prayer/daruriTimes';
import { useKeepLatest } from '../../hooks/useLatest';

/** The days as Today draws them, as the alerts read them and on the phone's own clock, and what comes next. */
export function useTodayView({
  state,
  settings,
  nextInfoState,
}: {
  state: PrayerDayState;
  settings: PrayerAppSettings;
  nextInfoState: { name: string; at: Date; } | null;
}) {
  // Left as written, as the screen it was part of is (babel.reactCompiler.js).
  'use no memo';
  // Reactive gating of the optional non-prayer entries, so flipping a toggle
  // updates the surfaces immediately without a re-fetch. usePrayerDay always
  // derives Sunrise + the three night times into the raw `week`; here we strip
  // by the user's toggles, the same four for every surface — table,
  // notifications, Live Activity and widget alike.
  //
  // The widget used to keep Sunrise whatever the toggle said, and to carry the
  // night times as rows its headline was not allowed to name. Both are gone: a
  // toggle that means "remind me about the Last Third" means the widget counts
  // down to it too, and one turned off means the row is not there to explain
  // away. The only surface-level difference left is the window — the widget
  // gets the long one, because it has to stay true while the app is closed.
  const view = useMemo(() => {
    if (state.phase !== 'ready') return null;
    // Ishrāq (issue #157), derived here for the reason the Mālikī second
    // times below are: the toggle and the rule must change the card at
    // once, and the device can work it out from the day's own Sunrise.
    // Before the optional rows are filtered — it follows Sunrise whether
    // or not that row is shown — and its presence in the map is its
    // toggle, so the card, the alerts, the widget and the Live Activity
    // all carry it or none does.
    const ishraq = (day: TimingsMap, offset: number) =>
      settings.ishraqEnabled
        ? injectIshraq(
            [day],
            addDays(state.baseDate, offset),
            settings.ishraqRule,
            { latitude: state.latitude, longitude: state.longitude },
            state.clock,
          )[0] ?? day
        : day;
    const today = ishraq(state.today, 0);
    const tomorrow = state.tomorrow ? ishraq(state.tomorrow, 1) : undefined;
    const week = state.week.map(ishraq);
    // Nearest first: the day before today, then the one before that.
    const past = (state.past ?? []).map((day, i) => ishraq(day, -(i + 1)));
    const mk = (tg: {
      Sunrise: boolean;
      Midnight: boolean;
      Lastthird: boolean;
      Firstthird: boolean;
    }) => ({
      today: filterOptionalTimes(today, tg),
      tomorrow: tomorrow ? filterOptionalTimes(tomorrow, tg) : undefined,
      week: week.map(d => filterOptionalTimes(d, tg)),
      past: past.map(d => filterOptionalTimes(d, tg)),
    });
    const table = mk({
      Sunrise: settings.sunriseEnabled,
      Midnight: settings.islamicMidnightEnabled,
      Lastthird: settings.lastThirdEnabled,
      Firstthird: settings.firstThirdEnabled,
    });
    // Mālikī second times (issue #19), derived HERE rather than in
    // `usePrayerDay` for the same reason the toggles above are: flipping
    // the setting must change the card at once, and making the fetch
    // depend on it would cost a round trip to learn something the device
    // can work out from coordinates and a date. The table only — the
    // widget and the alert schedule do not carry these yet, and a payload
    // grown by fields nothing reads is size for nothing.
    // Computed whenever the FEATURE is on, not whenever the rows are.
    // The alert schedule reads the boundaries out of this same week, so
    // gating the injection on the rows meant the only way to be told
    // about a boundary was to also draw it — which is what #19's reporter
    // asked not to have. `malikiSecondTimeRows` decides the drawing; the
    // week below always carries them so the schedule can find them.
    // Injected over the whole span the table can turn to — the past
    // days first, in date order, then the week — since each day's Ishāʾ
    // boundary reads the next day's Fajr; then split back apart.
    const span = settings.malikiSecondTimesEnabled
      ? injectDaruriTimes(
          table.past.slice().reverse().concat(table.week),
          addDays(state.baseDate, -table.past.length),
          state.latitude,
          state.longitude,
          // `school` is 1 for Ḥanafī ʿAṣr (the 2:1 shadow), 0 otherwise.
          settings.school === 1 ? 2 : 1,
          // on the days' own clock, as their rows are written
          state.clock,
        )
      : null;
    const tableWithDaruri = span ? span.slice(table.past.length) : null;
    const pastWithDaruri = span
      ? span.slice(0, table.past.length).reverse()
      : null;
    const drawDaruri =
      tableWithDaruri != null && settings.malikiSecondTimeRows;
    // What is DRAWN may leave out a second time that is the next prayer's
    // own time (`withoutMatchingDaruri`); the alert week below never does.
    const drawn = (days: TimingsMap[]) =>
      settings.malikiSecondTimeHideMatching ? days.map(withoutMatchingDaruri) : days;
    const drawnWeek = tableWithDaruri ? drawn(tableWithDaruri) : null;
    return {
      table: drawDaruri && drawnWeek
        ? {
            today: drawnWeek[0] ?? table.today,
            tomorrow: drawnWeek[1],
            week: drawnWeek,
            past: pastWithDaruri ? drawn(pastWithDaruri) : table.past,
          }
        : table,
      /**
       * The week the ALERT schedule reads, which is not always the one
       * the card draws: with the rows off these two differ by exactly the
       * five boundaries, and that difference is the whole feature.
       */
      alertWeek: tableWithDaruri ?? table.week,
      /** The day before `alertWeek`, for an ʿIshāʾ of last night still ahead. */
      alertYesterday: (pastWithDaruri ?? table.past)[0] as
        | TimingsMap
        | undefined,
      la: mk({
        Sunrise: settings.sunriseEnabled,
        Midnight: settings.islamicMidnightEnabled,
        Lastthird: settings.lastThirdEnabled,
        Firstthird: settings.firstThirdEnabled,
      }),
      // The widget gets the LONG window, not the carousel's week — its copy
      // has to stay true across however long the app goes unopened.
      widget: {
        ...mk({
          Sunrise: settings.sunriseEnabled,
          Midnight: settings.islamicMidnightEnabled,
          Lastthird: settings.lastThirdEnabled,
          Firstthird: settings.firstThirdEnabled,
        }),
        // (`ishraq` again over a `week` that has it is the same answer.)
        week: (state.widgetWeek ?? week).map((d, i) =>
          filterOptionalTimes(ishraq(d, i), {
            Sunrise: settings.sunriseEnabled,
            Midnight: settings.islamicMidnightEnabled,
            Lastthird: settings.lastThirdEnabled,
            Firstthird: settings.firstThirdEnabled,
          }),
        ),
      },
    };
  }, [
    state,
    settings.sunriseEnabled,
    settings.islamicMidnightEnabled,
    settings.lastThirdEnabled,
    settings.firstThirdEnabled,
    settings.ishraqEnabled,
    settings.ishraqRule,
    settings.malikiSecondTimesEnabled,
    settings.malikiSecondTimeRows,
    settings.malikiSecondTimeHideMatching,
    settings.school,
  ]);

  /**
   * The next prayer for the first render that has the times, worked out
   * in the render itself. The watchdog below used to be its only source,
   * and an effect runs after the commit: the launch's first frame had the
   * table and no hero (`target` null in TodayCard), the hero came on the
   * frame after and pushed the table down — the page settling into place
   * in front of the reader (2.35; a Pixel 10 Pro, two frames of it on an
   * emulator). Here it is on the first frame; from then on the watchdog's
   * answer, which keeps this very object while it is the same prayer.
   */
  const firstNext = useMemo(
    () =>
      state.phase === 'ready' && view
        ? getNextPrayerDisplay(view.table.today, view.table.tomorrow, new Date(), state.clock, view.table.past[0])
        : null,
    [state, view],
  );
  const firstNextRef = useRef(firstNext);
  useKeepLatest(firstNextRef, firstNext);
  const nextInfo = nextInfoState ?? firstNext;

  /**
   * The same days on the PHONE's clock, for everything that writes them out
   * of the app or reads them as instants without being told a clock — the
   * alert schedule and its reminders, the quiet windows, the widget, the
   * Live Activity, the late-log windows, the Ramadan countdown. A saved
   * place in another zone is drawn on its own clock (`state.clock`); its
   * alarms and the widgets' countdowns must still land on the right
   * instants, and native code reads every time on the phone's clock. The
   * very same objects when the days are on the phone's clock already.
   */
  // The settings the alerts are written from, as one value: Today's two
  // writers (the effect and the focus callback) hand it on unchanged.
  const alertSettings = useMemo(
    () => ({
      notificationsEnabled: settings.notificationsEnabled,
      prePrayerReminderMinutes: settings.prePrayerReminderMinutes,
      prePrayerReminderSoundToken: settings.prePrayerReminderSoundToken,
      notificationSound: settings.notificationSound,
      adhanUsesAlarmStream: settings.adhanUsesAlarmStream,
      adhanKeepsPlaying: settings.adhanKeepsPlaying,
      prayerAlertFullScreen: settings.prayerAlertFullScreen,
      prayerAlertStay: settings.prayerAlertStay,
      malikiSecondTimesEnabled: settings.malikiSecondTimesEnabled,
      malikiSecondTimeAlerts: settings.malikiSecondTimeAlerts,
      malikiSecondTimeAlertMinutes: settings.malikiSecondTimeAlertMinutes,
      malikiSecondTimeEndAlerts: settings.malikiSecondTimeEndAlerts,
      malikiSecondTimeAlertsSilent: settings.malikiSecondTimeAlertsSilent,
      iqamahEnabled: settings.iqamahEnabled,
      iqamahMinutes: settings.iqamahMinutes,
      iqamahAlertsEnabled: settings.iqamahAlertsEnabled,
      iqamahAlertLeadMinutes: settings.iqamahAlertLeadMinutes,
      prayerAlertModes: settings.prayerAlertModes,
      journalNotificationActionsEnabled: settings.journalNotificationActionsEnabled,
      tintedSurfaces: settings.tintedSurfaces,
    }),
    [
      settings.notificationsEnabled,
      settings.prePrayerReminderMinutes,
      settings.prePrayerReminderSoundToken,
      settings.notificationSound,
      settings.adhanUsesAlarmStream,
      settings.adhanKeepsPlaying,
      settings.prayerAlertFullScreen,
      settings.prayerAlertStay,
      settings.malikiSecondTimesEnabled,
      settings.malikiSecondTimeAlerts,
      settings.malikiSecondTimeAlertMinutes,
      settings.malikiSecondTimeEndAlerts,
      settings.malikiSecondTimeAlertsSilent,
      settings.iqamahEnabled,
      settings.iqamahMinutes,
      settings.iqamahAlertsEnabled,
      settings.iqamahAlertLeadMinutes,
      settings.prayerAlertModes,
      settings.journalNotificationActionsEnabled,
      settings.tintedSurfaces,
    ],
  );
  const phoneView = useMemo(() => {
    if (state.phase !== 'ready' || !view) return null;
    const clock = state.clock;
    const base = state.baseDate;
    if (!readZone(clock)) {
      const withYesterday = <T extends { past: TimingsMap[] }>(v: T) => ({
        ...v,
        yesterday: v.past[0] as TimingsMap | undefined,
      });
      return {
        ...view,
        table: withYesterday(view.table),
        la: withYesterday(view.la),
        widget: withYesterday(view.widget),
        windowWeek: state.week,
        today: state.today,
        tomorrow: state.tomorrow,
      };
    }
    const tomorrowBase = addDays(base, 1);
    /**
     * A week regrouped on the phone's days (`phoneDaysOf`), with the day
     * before it where there is one — its times that fall on the phone's
     * today come from it rather than from an estimate, and its own ʿIshāʾ
     * past midnight is still ahead in the small hours.
     */
    const regroup = (week: TimingsMap[], before?: TimingsMap) => {
      if (!before) {
        return {
          yesterday: undefined,
          week: daysOnDeviceClock(week, base, clock),
        };
      }
      const all = daysOnDeviceClock(
        [before, ...week],
        addDays(base, -1),
        clock,
      );
      return { yesterday: all[0], week: all.slice(1) };
    };
    // Today and tomorrow are the regrouped week's first two phone days:
    // a time of the place's that falls on the phone's evening before is
    // the phone's, not the place's date's.
    const set = (v: {
      today: TimingsMap;
      tomorrow?: TimingsMap;
      week: TimingsMap[];
      past: TimingsMap[];
    }) => {
      const { yesterday, week } = regroup(v.week, v.past[0]);
      return {
        ...v,
        yesterday,
        today: week[0] ?? onDeviceClock(v.today, base, clock),
        tomorrow: v.tomorrow
          ? week[1] ?? onDeviceClock(v.tomorrow, tomorrowBase, clock)
          : undefined,
        week,
      };
    };
    const windowWeek = regroup(state.week, state.past?.[0]).week;
    const alerts = regroup(view.alertWeek, view.alertYesterday);
    return {
      table: set(view.table),
      alertWeek: alerts.week,
      alertYesterday: alerts.yesterday,
      la: set(view.la),
      widget: set(view.widget),
      windowWeek,
      today: windowWeek[0] ?? onDeviceClock(state.today, base, clock),
      tomorrow: state.tomorrow
        ? windowWeek[1] ?? onDeviceClock(state.tomorrow, tomorrowBase, clock)
        : undefined,
    };
  }, [state, view]);
  return { view, firstNextRef, nextInfo, alertSettings, phoneView };
}
