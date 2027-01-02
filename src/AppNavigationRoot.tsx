import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { leaveMoment } from './moments/momentStore';
import { layoutDirectionFor } from './i18n/layoutDirection';
import { useEffect, useMemo, useRef } from 'react';
import {
  Appearance,
  AppState,
  Platform,
  StatusBar,
  View,
} from 'react-native';
import { useAllPrayerSettings } from './context/PrayerSettingsContext';
import { useSystemColorScheme } from './hooks/useSystemColorScheme';
import { MIHRAB_SCHEME, linking } from './navigation/linking';
import type { RootStackParamList } from './navigation/types';
import {
  noteLeft,
  noteNavigationState,
  readResumeState,
} from './navigation/resumeWhereLeft';
import { noteCrashRoute } from './crash/crashRecorder';
import { RootNavigator } from './navigation/RootNavigator';
import { BesideSideBar, noteSideBarPlace } from './navigation/SideBar';
import { SystemNavigationScrim } from './navigation/SystemNavigationScrim';
import { useSystemBarSurface } from './navigation/systemBarSurface';
import {
  restartApp as nativeRestartApp,
  setNavigationBarStyle,
} from './native/SystemTheme';
import {
  resolveAppPalette,
} from './theme/appPalette';
import { restoreSkyTheme, useSkyTheme } from './theme/skyTheme';
import { buildNavigationTheme } from './theme/navigationTheme';
import { useSyncWidgetUiHints } from './widget/syncWidgetUiHints';
import { useSyncGarminAccent } from './native/useSyncGarminAccent';
import { evictLegacyFallbacks } from './storage/durableWrite';
import { SENSITIVE_KEYS } from './storage/sensitiveKeys';
import { onWidgetQueueChanged } from './native/WidgetQueueWatcher';
import { syncWidgetLogQueue } from './widget/syncWidgetLogQueue';
import { syncWidgetTasbihQueue } from './widget/syncWidgetTasbihQueue';
import {
  republishWidgetPayload,
  startWidgetPayloadSync,
} from './widget/republishWidgetPayload';
import { afterFirstPaint, startAfterFirstPaint } from './boot/firstPaint';
import { hideLaunchSnapshot, lookKeyOf, setLaunchSnapshotLook } from './native/LaunchSnapshot';
import { getPrayerLiveActivityModule } from './native/PrayerLiveActivity';
import { rescheduleAyahOfDay } from './notifications/ayahOfDay';
import { rescheduleHadithOfDay, rescheduleHadithPlanReminder } from './notifications/hadithReminders';
import { hadithLanguageFor } from './hadith/hadithLang';
import { rescheduleFastingReminders } from './notifications/fastingReminders';
import { rescheduleDhikrReminders } from './notifications/dhikrReminders';
import { dhikrFingerprint } from './dhikr/dhikrReminders';
import { rescheduleSurahReminders } from './notifications/surahReminders';
import {
  rescheduleKhatmahReminder,
  watchKhatmahReminder,
} from './notifications/khatmahReminder';
import {
  rescheduleHifzReminder,
  watchHifzReminder,
} from './notifications/hifzReminder';
import {
  getQuranState,
  hydrateQuranState,
  subscribeQuranState,
} from './quran/quranState';
import { reconcileMushafAssets } from './quran/mushafAssets';
import { clearStaleDownloadNotification } from './quran/downloadNotification';
import { startDownloadResumeWatch } from './quran/quranDownloadResume';
import { startTajweedAutoDownload } from './quran/tajweedAutoDownload';
import { startAutoSync } from './sync/autoSync';
import {
  dayTzFingerprint,
  markResynced,
  shouldResync,
} from './utils/resyncGate';
import {
  activeHijriCalendar,
  hijriOverridesUpdated,
  subscribeHijriCalendar,
} from './hijri/calendar';
import { loadCachedHijriOverrides, refreshHijriOverrides } from './hijri/overrides';
import { loadCachedHijriFeed, refreshHijriFeed } from './hijri/feed';
import { loadCachedAnnouncements, refreshAnnouncements } from './hijri/announcements';
import { resyncAfterUpdate } from './notifications/afterUpdate';
import { useSettingsShortcut, type SettingsShortcutTarget } from './navigation/useSettingsShortcut';
import { refreshMethodCurrency } from './providers/methodCurrency';

/** Gate key for the daily notification reschedules — see utils/resyncGate. */
const DAILY_RESYNC_KEY = 'root.dailyReschedules';

const navigationRef = createNavigationContainerRef<RootStackParamList>();

/**
 * The place the app was left at, when it was left within the half hour
 * (navigation/resumeWhereLeft.ts). Read once, here: the container takes
 * its first state when it mounts and never again, and a state that
 * arrived a frame later would be Today flashing first. Undefined — the
 * ordinary start on Today — almost always.
 */
const RESUME_STATE = readResumeState();

/**
 * A start that was SENT somewhere still goes there. React Navigation
 * takes a given first state over the launch link's, so with a place
 * restored the link is asked for here and followed, as the container
 * would have followed it.
 */
function followLaunchLink(): void {
  const ask = linking.getInitialURL;
  const read = linking.getStateFromPath;
  if (!ask || !read) return;
  void Promise.resolve(ask())
    .then(url => {
      if (!url || !url.startsWith(MIHRAB_SCHEME) || !navigationRef.isReady()) return;
      const state = read(url.slice(MIHRAB_SCHEME.length), linking.config as never);
      if (state) navigationRef.resetRoot(state as never);
    })
    .catch(() => {
      /* then the restored place stands */
    });
}

/**
 * The container asks for the launch link whether or not it will use it,
 * and the alerts' engine hands a pressed notification over ONCE. With a
 * place restored the container's asking is answered "none", so the one
 * answer goes to `followLaunchLink`.
 */
const CONTAINER_LINKING: typeof linking = RESUME_STATE
  ? { ...linking, getInitialURL: async () => null }
  : linking;

function onNavigationReady(): void {
  if (RESUME_STATE) {
    // The kept picture is of Today (native/LaunchSnapshot.ts), and Today
    // is not what this start opens on: it comes down now rather than
    // when a Today that may never mount says so.
    hideLaunchSnapshot();
    followLaunchLink();
  }
  if (navigationRef.isReady()) onNavigationState(navigationRef.getRootState());
}

/** Where the person is: kept for the next launch, and for a crash report's "Screen". */
function onNavigationState(state: unknown): void {
  noteNavigationState(state);
  noteSideBarPlace(state);
  noteCrashRoute(state);
  // A dua opened after a log belongs to the page it was opened on.
  leaveMoment();
}

export function AppNavigationRoot() {
  const { settings, hydrated } = useAllPrayerSettings();
  const systemScheme = useSystemColorScheme();

  useSyncWidgetUiHints();
  useSyncGarminAccent();

  // Plaintext copies that older builds left in AsyncStorage — which
  // Android's cloud backup carries — are moved out of it once, at launch;
  // the sync identity and peer list among them are taken into the
  // encrypted store or deleted. See `durableWrite.ts`.
  useEffect(() => {
    if (hydrated) void evictLegacyFallbacks(SENSITIVE_KEYS);
  }, [hydrated]);

  // The kept launch screen is only shown under the settings it was taken
  // with — see native/LaunchSnapshot.ts. Not the Sky theme's hour: the
  // look was the hour's mood too for a while, so that a picture from the
  // afternoon was not shown over a dusk — and then a launch after the
  // hour had turned had no picture at all, and opened on the skeleton
  // for half a second. A picture of the last hour fading into this one
  // over the launch's fade is the lesser thing by far; the hero runs
  // from this prayer's start under it either way (launchWarp.ts).
  // The system's night mode is part of the look only while the app
  // follows it: under an explicit theme, or the Sky theme's own hour, a
  // picture kept under the other one is still this screen.
  useEffect(() => {
    if (hydrated) setLaunchSnapshotLook(lookKeyOf(settings), settings.appearance === 'system');
  }, [hydrated, settings]);

  /**
   * Bring the Quran files on disk in line with the ones this build reads —
   * once, at launch, off the critical path.
   *
   * Here rather than in the reader because the files an update has left
   * behind are the reader's business only if the reader is opened, and the
   * whole problem is the installs where it isn't: the retired page images
   * were swept only by starting a download, so anyone who declined that once
   * kept the lot. Fonts from a superseded release are worse — nothing about
   * them looks wrong from inside the app, so nobody would ever go looking.
   */
  // After the first paint and the launch run (boot/firstPaint.ts): the
  // listing of six hundred page fonts came back, and was read, under the
  // ready commit's first frame.
  useEffect(() => {
    void afterFirstPaint()
      .then(() => reconcileMushafAssets())
      .catch(e => console.warn('mushafAssets: reconciliation failed', e));
  }, []);

  // Daily-notification resync — ayah of the day, khatmah reminder, and
  // fasting reminders keep their rolling trigger windows fresh here.
  // Re-syncs when the relevant settings change and on every foreground,
  // throttled to once per hour (each scheduler cancels + recreates its
  // own date-stable trigger ids, so re-running is idempotent).
  // Fasting reminders used to resync only from the Fasting screen,
  // which let the 60-day window silently drain (v2.7.28 fix).
  const lastDailySyncRef = useRef(0);
  useEffect(() => {
    if (!hydrated) return;
    const sync = (force: boolean) => {
      const now = Date.now();
      // Announced Hijri corrections (a sidang isbat that overruled the
      // prediction). Throttled on its own; adopting one moves the calendar,
      // which the subscription below turns into a forced resync.
      void refreshHijriOverrides();
      void refreshHijriFeed();
      // Ramadan and Eid announcements (§4.10), on the same clock; Today
      // asks more often on the evenings one is due (`useRamadanQuestion`).
      void refreshAnnouncements();
      // A newer correction list for the methods computed here (twice a day at
      // most): taking one changes the times, so the reminders are rebuilt.
      void refreshMethodCurrency().then(adopted => {
        if (adopted && live && painted) sync(true);
      });
      if (!force && now - lastDailySyncRef.current < 60 * 60 * 1000) return;
      // The hourly gate above stops it running on every single foreground.
      // This one stops the runs that DO get through from redoing work whose
      // inputs are identical — and this rebuild is not cheap: the ayah path
      // cancels fourteen notifications and recreates them with up to
      // fourteen sequential surah loads, plus a tafsir fetch each when the
      // companion is tafsir. Same day, same settings, same fourteen
      // notifications (docs/design/background-power.md).
      //
      // The day is in the fingerprint, so the sliding window still rebuilds
      // once a day; a settings change still passes `force` and changes the
      // fingerprint, so nothing a user does waits for anything.
      // Read before hydration on the first pass, so this may be the default
      // companion rather than the stored one — worth at most one extra
      // rebuild at launch, and `subscribeQuranState` below forces a sync the
      // moment the real value differs.
      const prefs = getQuranState()?.prefs;
      const dhikrPrint = dhikrFingerprint(settings.dhikrReminders);
      const dailyPrint = dayTzFingerprint(
        new Date(now),
        String(settings.ayahOfDayEnabled),
        settings.ayahOfDayHour,
        settings.ayahOfDayMinute,
        settings.quranTranslationEdition,
        settings.language,
        String(prefs?.companionMode),
        String(prefs?.tafsirEditionId),
        String(settings.khatmahReminderEnabled),
        settings.khatmahReminderHour,
        settings.khatmahReminderMinute,
        String(settings.hifzReminderEnabled),
        settings.hifzReminderHour,
        settings.hifzReminderMinute,
        String(settings.hadithOfDayEnabled),
        settings.hadithOfDayHour,
        settings.hadithOfDayMinute,
        String(settings.hadithPlanReminderEnabled),
        settings.hadithPlanReminderHour,
        settings.hadithPlanReminderMinute,
        settings.hadithLanguage,
        String(settings.fastingRemindersEnabled),
        settings.fastingReminderHour,
        String(settings.fastMakeUpReminder),
        String(settings.kahfReminderEnabled),
        settings.kahfReminderHour,
        settings.kahfReminderMinute,
        String(settings.mulkReminderEnabled),
        settings.mulkReminderHour,
        settings.mulkReminderMinute,
        // #29. The whole list, so editing any reminder — its time, its
        // days, its words — rewrites the schedule rather than reading as
        // no change until tomorrow.
        dhikrPrint,
        // Fasting reminders fall on Hijri dates: another calendar, another
        // adjustment or an announced correction moves them.
        `${activeHijriCalendar().id}|${activeHijriCalendar().adjustDays}|${hijriOverridesUpdated()}`,
      );
      if (!shouldResync(DAILY_RESYNC_KEY, dailyPrint, now)) return;
      markResynced(DAILY_RESYNC_KEY, dailyPrint, now);
      lastDailySyncRef.current = now;
      // Companion mode + tafsir edition live in the quran blob, not the
      // settings context — hydrate (idempotent) then read non-reactively so
      // page-turn writes don't re-render the navigation root (v2.7.40).
      void hydrateQuranState().then(() => {
        const hydrated = getQuranState().prefs;
        void rescheduleAyahOfDay({
          enabled: settings.ayahOfDayEnabled,
          hour: settings.ayahOfDayHour,
          minute: settings.ayahOfDayMinute,
          quranTranslationEdition: settings.quranTranslationEdition,
          language: settings.language,
          companionMode: hydrated.companionMode,
          tafsirEditionId: hydrated.tafsirEditionId,
        });
      });
      void rescheduleKhatmahReminder({
        enabled: settings.khatmahReminderEnabled,
        hour: settings.khatmahReminderHour,
        minute: settings.khatmahReminderMinute,
      });
      void rescheduleHifzReminder({
        enabled: settings.hifzReminderEnabled,
        hour: settings.hifzReminderHour,
        minute: settings.hifzReminderMinute,
      });
      void rescheduleFastingReminders({
        enabled: settings.fastingRemindersEnabled,
        hour: settings.fastingReminderHour,
        makeUp: settings.fastMakeUpReminder,
      });
      // The hadith of the day and the hadith reading plan's reminder: the
      // same rolling windows, rolled forward by this same resync.
      void rescheduleHadithOfDay({
        enabled: settings.hadithOfDayEnabled,
        hour: settings.hadithOfDayHour,
        minute: settings.hadithOfDayMinute,
        language: hadithLanguageFor(settings.language),
      });
      void rescheduleHadithPlanReminder({
        enabled: settings.hadithPlanReminderEnabled,
        hour: settings.hadithPlanReminderHour,
        minute: settings.hadithPlanReminderMinute,
        language: hadithLanguageFor(settings.language),
      });
      // Al-Kahf on Friday and Al-Mulk at night (#36). Same rolling
      // window as the others, rolled forward by this same resync.
      void rescheduleSurahReminders({
        kahfEnabled: settings.kahfReminderEnabled,
        kahfHour: settings.kahfReminderHour,
        kahfMinute: settings.kahfReminderMinute,
        mulkEnabled: settings.mulkReminderEnabled,
        mulkHour: settings.mulkReminderHour,
        mulkMinute: settings.mulkReminderMinute,
      });
      // The user's own reminders (#29) — the same rolling window, and
      // the same daily resync rolls it forward.
      void rescheduleDhikrReminders({ reminders: settings.dhikrReminders });

    };
    // At launch, after the first frame with real times on it — this is
    // the rebuild the comment above calls not cheap, and it was starting
    // while the Today card was still a skeleton. Foreground resyncs and
    // the companion/khatmah subscriptions below are untouched: the app is
    // drawn by then. See src/boot/firstPaint.ts.
    let live = true;
    let painted = false;
    void loadCachedHijriOverrides();
    void loadCachedHijriFeed();
    void loadCachedAnnouncements();
    void afterFirstPaint().then(() => {
      if (live) sync(true);
      painted = true;
    });
    // The Hijri calendar moved (Settings, or a correction from the server):
    // the fasting reminders are on Hijri dates. Not before the first frame —
    // the launch sync above runs then and reads the calendar as it is.
    const unsubHijri = subscribeHijriCalendar(() => {
      if (painted && live) sync(true);
    });
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') sync(false);
    });
    // Re-sync when the companion choice itself changes (mode or tafsir
    // edition) so tomorrow's daily-ayah body reflects the new pick. Guarded
    // by a field comparison — the quran blob also changes on every page
    // turn/bookmark, which must NOT trigger a resync.
    let lastCompanion = '';
    const unsubQuran = subscribeQuranState(() => {
      const p = getQuranState().prefs;
      const key = `${p.companionMode}|${p.tafsirEditionId}`;
      if (lastCompanion === '') {
        lastCompanion = key;
        return;
      }
      if (key !== lastCompanion) {
        lastCompanion = key;
        sync(true);
      }
    });
    // The khatmah reminder is the one daily notification whose usefulness
    // changes DURING the day: finishing the portion should silence today's,
    // and starting or finishing a plan changes whether there is anything to
    // schedule at all. Its window is written a week ahead, so without this
    // nothing would revisit today's until tomorrow — the reader who read
    // this morning still got poked this evening. Guarded on the verdict, not
    // on the state: the quran blob also changes on every page turn.
    const unsubKhatmah = watchKhatmahReminder({
      subscribe: subscribeQuranState,
      hydrate: hydrateQuranState,
      getState: getQuranState,
      onChange: () => {
        void rescheduleKhatmahReminder({
          enabled: settings.khatmahReminderEnabled,
          hour: settings.khatmahReminderHour,
          minute: settings.khatmahReminderMinute,
        });
      },
    });
    // The hifz reminder (#121) is the same kind of thing: a recitation
    // during the day should silence today's, and the first portion marked
    // is what gives it anything to say.
    const unsubHifz = watchHifzReminder({
      subscribe: subscribeQuranState,
      hydrate: hydrateQuranState,
      getState: getQuranState,
      onChange: () => {
        void rescheduleHifzReminder({
          enabled: settings.hifzReminderEnabled,
          hour: settings.hifzReminderHour,
          minute: settings.hifzReminderMinute,
        });
      },
    });
    return () => {
      live = false;
      sub.remove();
      unsubQuran();
      unsubHijri();
      unsubKhatmah();
      unsubHifz();
    };
  }, [
    hydrated,
    settings.ayahOfDayEnabled,
    settings.ayahOfDayHour,
    settings.ayahOfDayMinute,
    settings.quranTranslationEdition,
    settings.language,
    settings.khatmahReminderEnabled,
    settings.khatmahReminderHour,
    settings.khatmahReminderMinute,
    settings.hifzReminderEnabled,
    settings.hifzReminderHour,
    settings.hifzReminderMinute,
    settings.hadithOfDayEnabled,
    settings.hadithOfDayHour,
    settings.hadithOfDayMinute,
    settings.hadithPlanReminderEnabled,
    settings.hadithPlanReminderHour,
    settings.hadithPlanReminderMinute,
    settings.hadithLanguage,
    settings.fastingRemindersEnabled,
    settings.fastingReminderHour,
    settings.fastMakeUpReminder,
    settings.kahfReminderEnabled,
    settings.kahfReminderHour,
    settings.kahfReminderMinute,
    settings.mulkReminderEnabled,
    settings.mulkReminderHour,
    settings.mulkReminderMinute,
    settings.dhikrReminders,
  ]);

  // iOS: re-show the Live Activity if the user dismissed it (swipe / "Clear
  // all") while the feature is still enabled. iOS forbids starting one from the
  // background and can't prevent dismissal, so we revive it on every foreground
  // — the closest to "always shown while enabled". The native side no-ops when
  // the feature is off, a card is already showing, or there's no next prayer
  // today. (HomeScreen still re-syncs on focus; this also covers other screens.)
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const reassert = () => {
      getPrayerLiveActivityModule()?.reassert?.().catch(() => {});
    };
    reassert();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') reassert();
    });
    return () => sub.remove();
  }, []);

  // Keep the widget payload in step with the app, from the ROOT.
  //
  // This used to live in HomeScreen, which the lazy tab navigator only mounts
  // once Today has been focused — so every deep link the widgets themselves
  // fire opened the app on a screen that could not refresh them. Here it runs
  // for the whole life of the app whichever screen the user landed on.
  useEffect(() => startWidgetPayloadSync(), []);

  // The first start of a new version: the alerts the previous one scheduled
  // are written again here, before any screen — Today is where they are
  // otherwise written, and a widget's deep link may never open it. Once per
  // build (notifications/afterUpdate.ts); on Android the update broadcast
  // has usually done it already, headless.
  useEffect(() => {
    void resyncAfterUpdate();
  }, []);

  // Pull in whatever the other devices wrote, from the ROOT and for the same
  // reason: sync should already have happened by the time the user reaches
  // the screen that shows the data, whichever screen that is. Throttled and
  // silent — see autoSync.ts.
  useEffect(() => startAutoSync(), []);

  /**
   * Take down a download bar left behind by a process that is gone.
   *
   * An ongoing notification is the foreground service's own, so when the
   * app dies mid-download — a crash, a Force stop, an install over the
   * top — it is left in the shade with nothing behind it and the user
   * cannot even swipe it away. We are booting, so no download of ours is
   * running and anything under that id is a ghost.
   *
   * Here rather than at the top of the bundle: notifee may start this
   * process itself to run the service task, and the registration in
   * index.js has to have happened before anything asks the service to
   * stop.
   */
  useEffect(() => {
    void clearStaleDownloadNotification();
  }, []);

  /**
   * Pick a download back up when the wifi comes back — issue #55.
   *
   * Here for the same reason as the line above: this is where the app
   * decides what a fresh process owes a download that a dead one left
   * behind. It reads a note off the disk, so it also covers the case the
   * bar above cannot — the process that died while the phone was out of
   * range, which is most of them.
   */
  // After the first paint: each asks NetInfo, which builds its native module.
  useEffect(() => startAfterFirstPaint(startDownloadResumeWatch), []);
  useEffect(() => startAfterFirstPaint(startTajweedAutoDownload), []);

  // Write anything tapped on the Log Today widget into the journal.
  //
  // The widget queues taps rather than writing them, because the journal is
  // encrypted and its one writer lives here in JS — see widgetLogQueue.ts.
  // On foreground is where the queue almost always drains: the user taps the
  // widget, opens the app later, and the Log already agrees with what the
  // widget was showing. Runs on mount too, for a cold start from the widget.
  useEffect(() => {
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') return;
    // Republish AFTER the drain, not alongside it.
    //
    // Both drains write to the journal and the tasbih counter, and both are
    // async. Started fire-and-forget they reliably finished after the first
    // payload push of a cold start, so a tap made on the widget landed in the
    // journal and the payload that was supposed to reflect it had already been
    // written from the pre-drain values — with nothing scheduled to correct
    // it. Awaiting them costs nothing here and closes the race.
    const drain = () => {
      void Promise.allSettled([
        syncWidgetLogQueue(),
        syncWidgetTasbihQueue(),
      ]).then(() => republishWidgetPayload('queue-drain'));
    };
    // The mount-time drain waits for the first frame with real times on
    // it: it reads settings, both queues and the journal, then builds and
    // writes a payload — a fair amount of the JS thread, spent during the
    // few hundred milliseconds the reader is looking at a skeleton. On
    // foreground it runs at once, as it always has: the app is already
    // drawn then. See src/boot/firstPaint.ts.
    void afterFirstPaint().then(drain);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') drain();
    });
    // THE THIRD TRIGGER, and the one a widget tap actually produces.
    //
    // Mount and `active` are both about the app changing state, and a widget
    // tap changes nothing about the app: the intent runs in the extension and
    // does not bring anything forward. On iPhone that never showed, because
    // you cannot see a Home Screen widget while the app is in front of you —
    // the tap happens backgrounded and opening the app fires `active`. On a
    // Mac, Notification Center opens over an app that stays active, so the
    // two triggers above can go a whole session without firing. Measured
    // 2026-08-29: two taps sat in the queue with the app open throughout, and
    // only a relaunch wrote them, while the widget drew their ticks the whole
    // time. Entries are discarded after a fortnight, so that is lost data
    // rather than late data.
    const unsubscribeQueue = onWidgetQueueChanged(drain);
    return () => {
      sub.remove();
      unsubscribeQueue();
    };
  }, []);

  // Auto-restart on a system dark/light flip when dynamic colors are
  // active — task #118. Material You's PlatformColor refs resolve at
  // view-attach time, so a mid-session theme flip leaves stale tints
  // on already-rendered surfaces. The user opted into Material You so
  // they expect colour changes to be reflected; we trigger a clean
  // native restart instead of trying to reconcile the half-themed UI.
  // The previous-scheme ref prevents the effect from firing on initial
  // mount (when systemScheme transitions undefined → 'light'/'dark').
  const prevSchemeRef = useRef<typeof systemScheme | undefined>(undefined);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const prev = prevSchemeRef.current;
    prevSchemeRef.current = systemScheme;
    // Skip if this is the first time we see a real value, or if dynamic
    // colors aren't active, or if the user is forcing light/dark
    // explicitly (system follow is off).
    if (prev === undefined) return;
    if (!systemScheme) return;
    if (prev === systemScheme) return;
    if (settings.appearance !== 'system') return;
    if (!settings.useSystemDynamicTheme) return;
    nativeRestartApp();
  }, [systemScheme, settings.appearance, settings.useSystemDynamicTheme]);

  // iOS: force the window's userInterfaceStyle to the app's chosen appearance
  // so native chrome follows the in-app theme, not the system one, when they
  // differ. Without this the navigation-bar Liquid Glass / blur material behind
  // the header location-pin + Settings-gear chip resolves against the device
  // trait collection (system light/dark) while the chip's own glyphs/text use
  // the app palette — so a light-app-on-dark-system (or vice-versa) device gets
  // a mismatched header. `Appearance.setColorScheme` sets the key window's
  // overrideUserInterfaceStyle; 'system' clears the override. iOS-only: Android
  // theming already flows through the palette + native nav-bar style + the
  // dynamic-colour restart path above, and an override there would fight it.
  const sky = useSkyTheme(settings.appearance === 'sky');
  // The last sky from disk, for the moment before the hero has the day's.
  useEffect(() => {
    if (settings.appearance === 'sky') void restoreSkyTheme();
  }, [settings.appearance]);
  const palette = useMemo(
    () =>
      resolveAppPalette({
        appearance: settings.appearance,
        useSystemDynamicTheme: settings.useSystemDynamicTheme,
        systemScheme,
        pureBlackDark: settings.pureBlackDark,
        appAccentId: settings.appAccentId,
        appAccentCustomHex: settings.appAccentCustomHex,
        // Without this the root palette stays on parchment while every
        // screen via useAppPalette goes Verdant — SystemNavigationScrim
        // then paints a warm band under three-button nav (measured
        // #FAF7F2 under #D0E1CE content on the Pixel).
        tintedSurfaces: settings.tintedSurfaces,
        sky,
      }),
    [
      settings.appearance,
      settings.useSystemDynamicTheme,
      settings.pureBlackDark,
      settings.appAccentId,
      settings.appAccentCustomHex,
      settings.tintedSurfaces,
      systemScheme,
      sky,
    ],
  );
  // The palette's own answer — under the Sky theme the hour decides it.
  const isDark = palette.isDark;

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    // Under System the window is never pinned, the Mac's included. The app
    // hears of the system's change FROM the window (its traits), and a
    // window pinned to the theme it opened in has no change to tell: the
    // Mac stayed in that theme for good. Unpinned, the window and the app
    // follow the one system, so the header's material and the app agree.
    if (settings.appearance === 'system') {
      Appearance.setColorScheme('unspecified');
      return;
    }
    // The Sky theme is light or dark by its hour.
    Appearance.setColorScheme(
      settings.appearance === 'sky'
        ? isDark
          ? 'dark'
          : 'light'
        : settings.appearance,
    );
  }, [settings.appearance, isDark]);

  // The app was left: the half hour of "back where you were" counts from
  // here (navigation/resumeWhereLeft.ts).
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') noteLeft();
    });
    return () => sub.remove();
  }, []);

  const navTheme = useMemo(
    () => buildNavigationTheme(palette, isDark),
    [palette, isDark],
  );

  // Keep the Android system navigation bar in step with the app theme.
  // Re-applied whenever dark/light flips and again when the app returns
  // to the foreground (the OS can reset the inset controller across some
  // backgrounding paths). No-op on iOS.
  //
  // A screen that has claimed the bottom of the window decides this
  // instead — the muṣḥaf's night page under a light app theme wants light
  // glyphs, and the app theme cannot know that. See `systemBarSurface`.
  const barSurface = useSystemBarSurface();
  const barIsDark = barSurface ? barSurface.isDark : isDark;
  useEffect(() => {
    setNavigationBarStyle(barIsDark);
    if (Platform.OS !== 'android') return;
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') setNavigationBarStyle(barIsDark);
    });
    return () => sub.remove();
  }, [barIsDark]);

  // Every right-to-left language we ship, not just Arabic — Urdu was
  // getting an LTR layout with RTL text in it. One rule, one place:
  // see `layoutDirection.ts` for why that matters.
  const layoutDir = layoutDirectionFor(settings.language);

  useSettingsShortcut(navigationRef as unknown as SettingsShortcutTarget);

  // On the web (the browser and the Windows/Linux app) a Modal is drawn in
  // an element of its own on <body> (react-native-web's portal), outside
  // the View above, so it never inherited this direction: in Arabic every
  // sheet was laid out left to right, while react-native-web still placed a
  // switch's thumb for right to left — the thumb hung beside its track.
  // <body> carries the app's direction, and the portals inherit it.
  useEffect(() => {
    // `document` is the browser's; this project is typed without the DOM.
    const doc = (globalThis as { document?: { body?: { style: { direction: string } } } }).document;
    if (Platform.OS !== 'web' || typeof doc === 'undefined' || !doc.body) return;
    doc.body.style.direction = layoutDir;
  }, [layoutDir]);

  return (
    <View
      style={{
        flex: 1,
        direction: layoutDir,
        // Same surface the scrim paints — so a gap never flashes the
        // Material3 / window parchment behind Verdant (or any theme).
        backgroundColor: palette.bg,
      }}
    >
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <NavigationContainer
        ref={navigationRef}
        theme={navTheme}
        linking={CONTAINER_LINKING}
        initialState={RESUME_STATE}
        onReady={onNavigationReady}
        onStateChange={onNavigationState}
      >
        <BesideSideBar nav={navigationRef}>
          <RootNavigator />
        </BesideSideBar>
      </NavigationContainer>
      <SystemNavigationScrim palette={palette} />
    </View>
  );
}
