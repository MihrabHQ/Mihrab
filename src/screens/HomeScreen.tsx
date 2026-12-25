import {
  useFocusEffect,
  useNavigation,
  useScrollToTop,
} from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from 'react-native';
import { useWindowSize } from '../responsive/windowSize';
import notifee, {
  AndroidNotificationSetting,
  AuthorizationStatus,
} from '../native/Alerts';
import { useAllPrayerSettings } from '../context/PrayerSettingsContext';
import { useAppPalette } from '../hooks/useAppPalette';
import { useIsActive } from '../hooks/useIsActive';
import {
  dayTzFingerprint,
  markResynced,
  shouldResync,
  weekTimesKey,
} from '../utils/resyncGate';
import { onClockJump } from '../utils/clockJumps';
import { usePrayerDay } from '../hooks/usePrayerDay';
import { clearTimezoneShiftNotice } from '../prayer/timezoneShift';
import { syncBackgroundLocation } from '../location/backgroundLocation';
import { showsTravelNotice, useLocationFreshness } from '../prayer/locationFreshness';
import { zoneDataNotice, zoneDataNoticeKey } from '../prayer/zoneDataNotice';
import { refreshStoredPrayerData } from '../prayer/refreshStoredData';
import { getEffectiveDataProvider } from '../settings/effectiveProvider';
import { cityOf } from '../settings/cityName';
import { getMethodLabel } from '../settings/methods';
import { getProviderLabel } from '../settings/providersCatalog';
import { providerHidesCalculationMethod } from '../settings/providerUi';
import AsyncStorage from '../storage/appStorage';
import { useMethodCurrency } from '../hooks/useMethodCurrency';
import { methodCurrencyNote } from '../prayer/methodCurrencyNote';
import {
  PullToRefreshFrame,
  usePullToRefresh,
} from './home/PullToRefresh';
import { markFirstPaint, useAfterFirstPaint } from '../boot/firstPaint';
import { bootMark } from '../boot/bootTimeline';
import { hideLaunchSnapshot, setLaunchSnapshotEligible } from '../native/LaunchSnapshot';
import { useFullScreenAlarmSwitch } from '../notifications/useFullScreenAlarmSwitch';
import { usePrefetchSavedLocations } from '../hooks/usePrefetchSavedLocations';
import { todayAlertsJob, writeTodayAlerts } from './home/writeTodayAlerts';
import { useNextAlertOverride } from '../notifications/adhanMute';
import { syncPrayerWidget } from '../widget/syncPrayerWidget';
import { collectWidgetExtras } from '../widget/collectWidgetExtras';
import { useWidgetDataRevision } from '../widget/useWidgetDataRevision';
import { syncLiveActivity } from '../liveActivity/syncLiveActivity';
import {
  addDays,
  daysOnDeviceClock,
  getNextPrayerDisplay,
  onDeviceClock,
  readZone,
} from '../utils/prayerTimes';
import { filterOptionalTimes } from '../utils/nightTimes';
import { injectIshraq } from '../prayer/ishraqTime';
import { DISPLAY_ORDER, displayRowsFor, groupDayRows, type TimingsMap } from '../types/prayer';
import { FOOT_GAP, pickHomeTier, ramadanRowsHeight, type HomeTier } from './home/homeBudget';
import { ramadanRowsOnToday } from '../ramadan/oddNights';
import { minimalRamadan } from '../ramadan/minimalRamadan';
import { usePracticeHistory } from '../practice/practiceStore';
import { fastStateOf, findFastEntry } from '../fasting/fasting';
import { fastExcusedFn } from '../excused/excusedRamadan';
import { onRamadanAskRequest, ramadanAskRequested, takeRamadanAskRequest } from '../ramadan/askRequest';
import { ramadanToday } from '../ramadan/ramadanYear';
import { combineLocalDateAndTime as ramadanClockAt, eventAt as ramadanEventAt, startOfLocalDay as ramadanDayStart } from '../utils/prayerTimes';
import { ramadanRows as ramadanRowsInForce } from '../ramadan/ramadanSettings';
import { injectDaruriTimes, withoutMatchingDaruri } from '../prayer/daruriTimes';
import { useClockFormatter } from '../hooks/useClockFormatter';
import { qiblaBearingFrom } from '../utils/qibla';
import type { RootStackParamList } from '../navigation/types';
import { computeSeasonalTreatment } from '../seasonal/treatments';
import { TodayCard } from './home/TodayCard';
import { rememberDayWord, rememberedDayWord } from './home/dayWordsMemory';
import { LocationChip } from './home/LocationChip';
import { inCalendar, useHijriCalendarVersion } from '../hijri/useHijriCalendarVersion';
import { hijriAnnouncedStarts } from '../hijri/calendar';
import { useExcusedPrint } from '../excused/useExcusedPrint';
import { prayedAt, prayedFnFor, prayedInPrint, prayedPrint } from '../notifications/prayedStore';
import { dropDaruriAlertsForLogged } from '../notifications/prayerNotifications';
import { clearLeftoversForPrayed } from '../notifications/prayedLeftovers';
import { formatHijriLabel, formatHijriNow } from '../hijri/formatHijriLabel';
import { setHijriMaghrib } from '../hijri/hijriDayStart';
import { quiet } from '../utils/quiet';
import { QuranCard } from './home/QuranCard';
import { PermissionBanners, bringBackNotice, permissionBannersShown } from './home/PermissionBanners';
import { PracticeCard } from './home/PracticeCard';
import { MonthOnToday } from './month/MonthOnToday';
import { AyahOfDayCard } from './home/AyahOfDayCard';
import { LogCard } from './home/LogCard';
import { WIDE_TABLE_GUESS, dealCards, widePage, type WideCard } from './home/widePage';
import { HadithOfDayCard } from './home/HadithOfDayCard';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { TodaySummary } from './home/TodaySummary';
import { CenteredColumn } from '../responsive/CenteredColumn';
import {
  isDesktop,
  desktopLayout,
  isMacCatalyst,
  BREAKPOINT_REGULAR,
  MAX_CONTENT_WIDTH,
  HOME_DASHBOARD_MIN_WIDTH,
  HOME_ROOMY_MIN_HEIGHT,
} from '../responsive/breakpoints';
import { TopActivity } from '../navigation/TopActivity';
import { HomeHeaderControls } from '../navigation/HomeHeaderControls';
import { MihrabHeaderTitle } from '../navigation/MihrabHeaderTitle';
import { RamadanCountdownCard } from './home/RamadanCountdownCard';
import type { HeroNight } from './home/HeroNightChip';
import { isRtlLanguage } from '../i18n/layoutDirection';
import { useIqamahWait } from '../prayer/useIqamahWait';
import { OddNightRows } from './home/OddNightRows';
import { RamadanChoiceSheet } from './ramadan/RamadanChoiceSheet';
import { edgeQuestionTitle, useRamadanQuestion } from './ramadan/useRamadanQuestion';
import { announcedSentence } from '../ramadan/announcedSentence';
import { EidScreenHost } from './ramadan/EidScreen';
import { useNonReadyPhaseElement } from './home/usePhaseRouting';
import { HOME_SCREEN_PADDING } from './home/tokens';
import { useMinimalUi, useTabBarInset } from '../navigation/tabBarInset';
import { useTabBarScroll } from '../navigation/tabBarVisibility';
import { HomeStatusBand } from './home/HomeStatusBand';
import { BarFadeContext } from './home/UnderBarFade';
import { setVerticalBarActions, useVerticalBar, useVerticalBarInsets } from '../native/VerticalBar';
import { QiblaChip } from './home/QiblaChip';
import { SettingsChip } from './home/SettingsChip';
import { rescheduleEndOfDayLogReminders } from '../notifications/endOfDayLog';
import { windowEdges } from '../notifications/snoozeWindow';
import {
  rememberLogTiming,
  windowsFromEdges,
  withPreferredEnds,
} from '../journal/logTiming';
import { firstWindowEnd } from '../journal/quickLog';
import { syncPrayerSilence } from '../notifications/prayerSilence';
import { rescheduleDuaReminders } from '../notifications/duaReminders';
import { rescheduleRamadanAlerts } from '../notifications/ramadanAlerts';
import { HomeFeaturesOffer } from '../home/HomeFeaturesOffer';
import { WebBookmarkOffer } from '../home/WebBookmarkOffer';
import { SkyThemeOffer } from '../home/SkyThemeOffer';
import { InstagramOffer } from '../home/InstagramOffer';
import {
  ChangelogSheet,
  pendingChangelog,
} from '../polish/ChangelogSheet';
import { SPACING } from '../theme/tokens';
import { useFoldPosture } from '../native/FoldPosture';
import type { HostInstance } from 'react-native';
import { solidColor } from '../theme/appPalette';
import { useConst } from '../hooks/useConst';
import { useKeepLatest } from '../hooks/useLatest';
import { useRenderClock } from '../hooks/useRenderClock';
import { useFontScale } from '../hooks/useFontScale';


/** The calculation note last dismissed on Today (`state:to`). */
const METHOD_NOTE_DISMISSED_KEY = 'home.methodNote.dismissed.v1';
/** The stale-zone-data note dismissed on Today (#82) — the zone and its lag. */
const ZONE_NOTE_DISMISSED_KEY = 'home.zoneNote.dismissed.v1';
/**
 * HomeScreen orchestrator — task #8 split.
 *
 * Owns hooks, effects, and orchestration; delegates rendering to children
 * under `src/screens/home/`. Two big perf wins land here:
 *
 *  1. The 30-second clock tick lives inside `TodayCard`'s hero (the only
 *     component that displays the countdown). Previously the tick triggered
 *     `setNow(...)` in this file, forcing an 800-line tree to re-render every
 *     30 seconds. Now only the countdown re-renders — not even the day strip
 *     or the eight prayer rows beside it.
 *
 *  2. `nextInfo` (the next prayer's name + Date) is recomputed only when a
 *     prayer actually passes — not every tick. The local "watchdog" effect
 *     polls every 30s but only calls `setNextInfo(...)` when the result has
 *     genuinely changed, so the day table re-renders only when the
 *     highlighted row should move.
 *
 * Anything else this file does (notification sync, widget sync, last-fetched
 * coord persistence, locale-aware day labels) is unchanged behavior — same
 * effects, same call shapes, just lifted out of the rendering hot path.
 */
/** How long after a prayer's instant the hero moves on to the next (the watchdog's flip). */
const FLIP_AFTER_MS = 300;
/** Gate keys — see src/utils/resyncGate.ts. */
const EOD_RESYNC_KEY = 'home.endOfDayReminders';
const DUA_RESYNC_KEY = 'home.duaReminders';
const RAMADAN_RESYNC_KEY = 'home.ramadanAlerts';
const SILENCE_RESYNC_KEY = 'home.prayerSilence';

/** Today reads whether full-screen alerts are refused; it never changes the switch. */
const noFullScreenChange = () => {};

export function HomeScreen() {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — bootMark() (reported)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  // The system's text size, from a subscription (hooks/useFontScale.ts).
  const fontScale = useFontScale();
  // The time as of this render, as a value the React Compiler sees change
  // (hooks/useRenderClock.ts): the clock read here directly is kept stale.
  const clock = useRenderClock();
  // A fast the hero says nothing about: excused, or answered "not fasting".
  const practiceForHero = usePracticeHistory();
  const skipFastInHero = useMemo(() => {
    const excused = fastExcusedFn(practiceForHero.excused);
    return (date: string) =>
      excused(date) || fastStateOf(findFastEntry(practiceForHero.fasts, date)) === 'not-fasted';
  }, [practiceForHero.excused, practiceForHero.fasts]);
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t, i18n } = useTranslation();
  const { settings, hydrated, updateSettings } = useAllPrayerSettings();
  // The Hijri calendar picked in Settings: the heading's Hijri date, the
  // widget's and the Live Activity's all have to follow it.
  const hijriVersion = useHijriCalendarVersion();
  const { state, retry } = usePrayerDay(settings, hydrated);
  /**
   * The first frame with real times on it is the moment the app's boot-time
   * bookkeeping may begin — see src/boot/firstPaint.ts for what waits and
   * why. Committed is not painted: the commit hands the tree to the UI
   * thread, and the frame after that is when it is on the glass, so the
   * mark waits one animation frame and one tick beyond the commit.
   */
  const firstPaintMarked = useRef(false);
  bootMark('home');
  if (state.phase === 'ready') bootMark(state.provisional ? 'ready' : 'ready-cache');
  // The first committed frame with times on it is the live screen the
  // kept launch picture (Android) fades into. Committed is enough: the UI
  // thread mounts it whatever JS does next, and the native side waits a
  // frame or two before the fade begins.
  //
  // Not only `ready`: a launch that lands on a location error, a refused
  // permission or no location at all is a different screen from the
  // picture, and the person should see it now rather than the picture for
  // the four seconds the fallback would take. `idle` is the state before
  // the first load has begun, not an answer.
  useLayoutEffect(() => {
    if (state.phase === 'idle' || state.phase === 'loading') return;
    if (state.phase === 'ready') bootMark('commit');
    hideLaunchSnapshot();
  });
  useEffect(() => {
    if (state.phase !== 'ready' || firstPaintMarked.current) return undefined;
    firstPaintMarked.current = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const frame = requestAnimationFrame(() => {
      bootMark('raf');
      timer = setTimeout(() => markFirstPaint(), 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      if (timer) clearTimeout(timer);
      // Unmounted before the frame — the fallback timer covers it.
    };
  }, [state.phase]);
  const afterFirstPaint = useAfterFirstPaint();
  // Moves when a prayer is logged, a page is turned or a bead is counted —
  // none of which changes a prayer time, all of which change the widget.
  const widgetRevision = useWidgetDataRevision();
  // Background prefetch of 12 months for every saved location preset, so
  // switching presets is instant and doesn't wipe the previously-cached
  // months — task #145. Runs serially in the background, never blocks the
  // home render.
  usePrefetchSavedLocations();
  const { palette } = useAppPalette();
  /**
   * Tapping the tab you are already on returns this screen to the top —
   * the standard idiom on both platforms, and the only way back up a
   * long page without a lot of swiping. `useScrollToTop` listens for
   * `tabPress` and acts only while this screen is focused, so pressing a
   * DIFFERENT tab still just navigates.
   */
  const scrollRef = useRef<ScrollViewInstance>(null);
  useScrollToTop(scrollRef);
  // The RESOLVED clock, not the stored preference. On 'auto' the answer
  // moves when the device's 12/24 switch does, and that has to re-sync
  // the widget, the Live Activity and the alert copy exactly as an
  // explicit change would — the screens already follow it through the
  // store, and a widget still saying "17:31" beside a Today card saying
  // "5:31 PM" is the split this dependency exists to prevent.
  const clockFormatter = useClockFormatter();
  const clockHour12 = clockFormatter.hour12;
  /**
   * Whether the Mālikī tags sit under the names instead of beside them.
   *
   * A row finds out by being laid out: its tag did not fit on the name's
   * line and wrapped. One row wrapping is the whole card's answer — a
   * table with the tag beside some names and under others is two layouts
   * in one — so it is held here and handed to every row, and the page's
   * budget counts the taller rows. It is asked again whenever what
   * decided it changes: the width, the text size, the language, the
   * clock.
   */
  const fontScaleForWrap = useFontScale();
  const { width: widthForWrap } = useWindowSize();
  const wrapSig = `${widthForWrap}|${fontScaleForWrap}|${i18n.language}|${clockHour12}`;
  const [wrapped, setWrapped] = useState<string | null>(null);
  const daruriBelow = wrapped === wrapSig;
  const onDaruriWrap = useCallback(() => setWrapped(wrapSig), [wrapSig]);
  /**
   * The Live Activity's one-occurrence override.
   *
   * Read here only so the notification resync can see it move. It is not
   * a setting and it is not written in this process — the card's action
   * button writes it from a broadcast, and the row that shows it writes
   * the clearing — so nothing else in this screen's dependency graph
   * changes when it does. Without this, pressing reset would put the row
   * right and leave the alarm exactly as the card had set it.
   */
  const alertOverride = useNextAlertOverride();
  const alertOverridePrint = alertOverride
    ? `${alertOverride.epoch}-${alertOverride.name}-${alertOverride.mode}`
    : '';
  // The excused periods (§4.6, T13): the second-time alerts take an excused
  // prayer as answered and the end-of-day prompt skips a day all excused, so
  // switching a period on, off or editing it rewrites both. Empty while the
  // feature is off or nothing is recorded.
  const excusedSchedulePrint = useExcusedPrint();
  // Which prayers are already prayed, for the schedules that leave a prayed
  // prayer's reminder, iqamah alert and quiet out (`prayedStore`).
  const prayedSchedulePrint = useMemo(
    () => prayedPrint(settings.clearAlertsWhenPrayed, practiceForHero.journal),
    [settings.clearAlertsWhenPrayed, practiceForHero.journal],
  );
  // The writers of the journal clear a prayed prayer's leftovers as they
  // write (`prayedLeftovers.ts`). A log that came another way — a sync
  // round from another device, a restored backup — is seen here, as the
  // print changing, and treated the same. Off, the print names nothing.
  useEffect(() => {
    if (!practiceForHero.hydrated) return;
    for (const { date, prayers } of prayedInPrint(prayedSchedulePrint)) {
      void clearLeftoversForPrayed(date, prayers);
      // …and their second-time alerts, the shown ones included.
      void dropDaruriAlertsForLogged(date, prayers).catch(() => {});
    }
  }, [practiceForHero.hydrated, prayedSchedulePrint]);
  const { width: screenWidth, height: screenHeight } = useWindowSize();
  // Cap the day-card width to the centered content column so the carousel
  // doesn't overflow the capped column on iPad/Mac windows.
  // Must equal the width the SIBLING cards actually render at — i.e. the
  // CenteredColumn inner width. The old `contentColumnWidth(w) - padding`
  // subtracted the screen padding AFTER the 720pt cap, so in the regular
  // band (window ≥ ~750pt) the day table came out 32pt narrower than the
  // hero/shortcut cards above and below it ("weird margins", Mac
  // 2026-07-16). The screen padding only eats into the column while the
  // window is narrower than cap + padding.
  // Expanded (wide iPad landscape / Mac window): lay Home out as a two-column
  // dashboard — a fixed "today" main column beside a flexible tools sidebar —
  // so the cards fill the window and fit without scrolling. The day carousel
  // is sized to the fixed main column so its pages stay crisp and aligned.
  // 1180 (not the 1100 'expanded' edge): below that the sidebar drops
  // under ~440pt and the tools grid crams — the centered single column
  // reads far better in that band (Mac audit 2026-07-16, plan v2 §B4).
  const isDashboard = screenWidth >= HOME_DASHBOARD_MIN_WIDTH;
  /**
   * A FOLDABLE HALF OPEN.
   *
   * As a book (the hinge down the screen), the single column sat on the
   * crease — prayer names on one page, their times on the other. Today
   * becomes two pages instead: the day on one, the Quran shortcut and the
   * day's summary on the other, the gutter on the hinge.
   *
   * In tabletop (the hinge across), the hero fills the upright half down
   * to the hinge and the day's rows lie on the flat half, where a thumb
   * reaches them.
   *
   * Android only, and only half open; flat or folded, nothing changes.
   */
  const posture = useFoldPosture();
  const book = posture?.kind === 'book' ? posture.hinge : null;
  const tabletop = posture?.kind === 'tabletop' ? posture.hinge : null;
  const [tableTop, setTableTop] = useState<number | null>(null);
  const tableWrapRef = useRef<HostInstance>(null);
  const measureTable = useCallback(() => {
    tableWrapRef.current?.measureInWindow((_x: number, y: number) => {
      if (Number.isFinite(y)) setTableTop(prev => (prev === y ? prev : y));
    });
  }, []);
  const tabletopHeroHeight =
    tabletop && tableTop != null
      ? Math.max(260, tabletop.top - tableTop - SPACING.md)
      : undefined;
  /**
   * A tablet held upright: wide enough to be one, tall enough that the
   * day does not fill the page. The hero stops growing and the column
   * centres itself — see `HOME_ROOMY_MIN_HEIGHT`.
   */
  const isRoomy =
    !isDashboard &&
    !desktopLayout &&
    screenWidth >= BREAKPOINT_REGULAR &&
    screenHeight >= HOME_ROOMY_MIN_HEIGHT;
  /**
   * A foldable open (Android, both sides 600dp or more, not tall enough
   * to be roomy): the page's column stops at the phone's measure, and the
   * hero — the page's own top, edge to edge on a phone — was cut off at
   * it, a sky with a strip of page down either side. The column runs the
   * full width now; the sky goes to the edges, and the hero's content,
   * the table and the cards under it keep to the measure in the middle.
   * Held as a book the page is laid out by its two halves instead.
   */
  const wideInset =
    Platform.OS === 'android' &&
    !isDashboard &&
    !isRoomy &&
    !book &&
    Math.min(screenWidth, screenHeight) >= 600 &&
    screenWidth > MAX_CONTENT_WIDTH
      ? Math.round((screenWidth - MAX_CONTENT_WIDTH) / 2)
      : 0;
  /**
   * THE WIDE PAGE: a desktop window at every size, and a tablet on its
   * side (`home/widePage.ts`). Planned from the window and from the height
   * the page itself has — under the top bar, over the tabs — so the sky
   * takes what the day's times leave and the times stay in the window.
   */
  const [scrollH, setScrollH] = useState(0);
  const onScrollLayout = useCallback((e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    setScrollH(prev => (prev === h ? prev : h));
  }, []);
  const isWidePage = desktopLayout || isDashboard;
  const page = widePage(screenWidth, scrollH > 0 ? scrollH : screenHeight - 120);
  // Past the page's own width a larger window is filled by zooming the
  // page, bounded by both axes ("still a lot of empty space", 2026-07-16).
  const dashScale = isWidePage ? page.scale : 1;
  /**
   * How far the Mac top bar has to start below the window's own top.
   *
   * The Catalyst scene extends UNDER the window's title bar — the band the
   * red/yellow/green buttons live in. The navigation bar knew that and laid
   * its contents out below it; a plain view of ours does not, so the first
   * attempt drew the wordmark behind the traffic lights, with the window's
   * "Mihrab" title showing through it (reported 2026-08-24).
   *
   * The safe-area inset is the honest measure of that band, with a floor
   * under it: a scene that reports no top inset would put us straight back
   * behind the buttons, and a title bar is never shorter than this. 28
   * AppKit points over Catalyst's 0.77 canvas scale ≈ 36.
   */
  const insets = useSafeAreaInsets();
  const macTopBarInset = isMacCatalyst
    ? Math.max(insets.top, 36) + 6
    : Platform.OS === 'web'
      ? 10
      : 0;
  /**
   * The scaled dashboard's real height, so the row above it survives.
   *
   * `transform: scale` does not change layout: the box still occupies its
   * UNSCALED height and the extra paints outside it, half above and half
   * below, over whatever is there. At 1.16× a ~700pt dashboard reaches
   * 55pt past its own top — straight over the Mac top bar, which is why
   * the wordmark and location chip vanished on wide windows and stayed
   * put on narrow ones (reported 2026-08-24).
   *
   * Measuring the row and spending the overflow as margin puts the box
   * back around what is actually painted: nothing overlaps, the vertical
   * centring is centring the real thing, and the bottom edge stops
   * running under the tab bar for the same reason.
   */
  const [dashRowH, setDashRowH] = useState(0);
  const dashOverflow =
    dashScale > 1 && dashRowH > 0 ? ((dashScale - 1) * dashRowH) / 2 : 0;
  const onDashRowLayout = useCallback((e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    // Sub-pixel jitter would re-render forever; a whole point is finer
    // than anything this margin needs to be right about.
    setDashRowH(prev => (Math.abs(prev - h) > 1 ? h : prev));
  }, []);
  const [exactAlarmDenied, setExactAlarmDenied] = useState(false);
  const [notifPermDenied, setNotifPermDenied] = useState(false);
  // Full-screen alerts asked for here and refused by the system: said on
  // Today, not only under the switch (PermissionBanners). Looked at on
  // every return to the app, so it goes when the system's switch is on.
  const { blocked: fullScreenRefused } = useFullScreenAlarmSwitch(
    settings.notificationsEnabled && settings.prayerAlertFullScreen,
    noFullScreenChange,
  );
  const fullScreenBlocked = settings.notificationsEnabled && settings.prayerAlertFullScreen && fullScreenRefused;
  /**
   * Whether anything is drawn above the hero — the three banner
   * conditions `PermissionBanners` knows (a provider that fell back,
   * exact alarms revoked, notifications denied).
   *
   * It decides who is under the status bar: the sky, or a notice. Both
   * cannot be, and the notice wins because it is on top.
   */
  /**
   * The clocks changed where this reader is, and the times below moved
   * with them (issue #56). Dismissal is keyed by WHEN it was noticed, so
   * reading one notice does not silence the next change — a reader who
   * dismisses Morocco's September shift still hears about the next one.
   */
  const [tzNoticeDismissedAt, setTzNoticeDismissedAt] = useState<number | null>(
    null,
  );

  /**
   * PULL THE PAGE DOWN TO REFRESH THE TIMES.
   *
   * The same action as the month table's button and the row in Settings
   * (`refreshStoredPrayerData`): re-download the published table, drop
   * this month's stored rows and fetch them again. Not a re-render — a
   * repair, for the case where what is stored is wrong rather than
   * missing, which is what issue #56 turned out to be.
   *
   * Then `retry()`, because the cache being right is not the same as the
   * screen showing it: the page is holding times it read before the
   * refresh, and nothing else would go back for them.
   *
   * Never on Catalyst — a pull is a thumb (`PullToRefresh`).
   */
  const pullEnabled = !isDesktop && state.phase === 'ready';
  const refreshParams =
    state.phase === 'ready'
      ? {
          provider: getEffectiveDataProvider(
            settings.dataProviderAuto,
            settings.dataProvider,
            { latitude: state.latitude, longitude: state.longitude },
            settings.calculationMethod,
          ),
          latitude: state.latitude,
          longitude: state.longitude,
          calculationMethod: settings.calculationMethod,
          school: settings.school,
        }
      : null;
  const refreshParamsRef = useRef(refreshParams);
  useKeepLatest(refreshParamsRef, refreshParams);
  const onPullRefresh = useCallback(
    async (report: (current: number, total: number) => void) => {
      const params = refreshParamsRef.current;
      if (!params) return;
      await refreshStoredPrayerData(params, { onProgress: report });
      retry(true);
    },
    [retry],
  );
  // A store, not state: it is the same object on every render, and nothing
  // a pull does to it re-renders this screen (`PullToRefresh`).
  // Where the page runs to the top edge, under the status bar, the pull
  // comes down by the bar's height as well, so its words and its bar park
  // below the bar and not behind the camera cut-out (`pullGesture.ts`).
  const pullInset = !isDashboard && !desktopLayout ? insets.top : 0;
  const pull = usePullToRefresh(onPullRefresh, pullInset);
  const timezoneShift =
    state.phase === 'ready' &&
    state.timezoneShift &&
    state.timezoneShift.at !== tzNoticeDismissedAt
      ? state.timezoneShift
      : null;
  // A computed authority's calculation that is not current (`methodCurrency.ts`):
  // said once on Today, until dismissed; a change of state says it again.
  const currency = useMethodCurrency(
    refreshParams?.provider ?? 'aladhan',
    refreshParams ? { latitude: refreshParams.latitude, longitude: refreshParams.longitude } : null,
    settings.calculationMethod,
  );
  const currencyKey =
    currency && currency.state !== 'current'
      ? `${currency.state}:${currency.state === 'beyond' ? currency.to : ''}`
      : null;
  const [currencyDismissed, setCurrencyDismissed] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    AsyncStorage.getItem(METHOD_NOTE_DISMISSED_KEY)
      .then(v => setCurrencyDismissed(v))
      .catch(() => setCurrencyDismissed(null));
  }, []);
  const methodNote =
    currency && currencyKey && currencyDismissed !== undefined && currencyKey !== currencyDismissed
      ? methodCurrencyNote(t, currency, i18n.language)
      : null;
  const dismissMethodNote = useCallback(() => {
    if (!currencyKey) return;
    setCurrencyDismissed(currencyKey);
    AsyncStorage.setItem(METHOD_NOTE_DISMISSED_KEY, currencyKey).catch(() => undefined);
  }, [currencyKey]);
  /**
   * A phone in Morocco whose zone data still runs it at GMT+1, on network
   * time (#82) — or in a zone that keeps one offset all year now, on data
   * that still moves the clock (#117): its clock, and the times here written on it, read an hour
   * ahead of the ministry's. The settings card says so too, but that is
   * not where a reader who sees 06:09 for the mosque's 05:09 looks. Said
   * once, with the one thing that puts it right on a phone that will get
   * no zone-data update — the reporter's own finding.
   */
  const zoneKey = zoneDataNoticeKey(clock);
  const [zoneDismissed, setZoneDismissed] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    AsyncStorage.getItem(ZONE_NOTE_DISMISSED_KEY)
      .then(v => setZoneDismissed(v))
      .catch(() => setZoneDismissed(null));
  }, []);
  const zoneNote =
    zoneKey && zoneDismissed !== undefined && zoneKey !== zoneDismissed
      ? zoneDataNotice(t, 'home', clock)
      : null;
  const dismissZoneNote = useCallback(() => {
    if (!zoneKey) return;
    setZoneDismissed(zoneKey);
    AsyncStorage.setItem(ZONE_NOTE_DISMISSED_KEY, zoneKey).catch(() => undefined);
  }, [zoneKey]);
  // "My location" has not found the phone since it travelled: the times
  // are still the last place's, and the page says so (locationFreshness.ts).
  const freshness = useLocationFreshness();
  const travelNotice =
    settings.locationMode !== 'manual' &&
    state.phase === 'ready' &&
    showsTravelNotice(freshness);
  const locationNote = travelNotice
    ? t('home.locationMovedNotice', {
        defaultValue:
          'You seem to have travelled. These times are still for {{city}}; your new location has not been found yet.',
        city: (state.phase === 'ready' ? state.cityName : undefined) || settings.autoLocationLabel || '',
      })
    : null;
  useEffect(() => {
    // Found (or a place chosen): a later journey's notice is news again.
    if (freshness.status === 'ok') bringBackNotice('location');
  }, [freshness.status]);
  const retryLocation = useCallback(() => retry(true), [retry]);
  const [nextInfoState, setNextInfo] = useState<{ name: string; at: Date } | null>(
    null,
  );

  // First-run feature walkthrough: shown once after onboarding completes.
  // Focus-scoped (not mount-scoped) so the Settings "Show the app tour"
  // replay — which clears the flag and pops back here — re-triggers it.
  const tabBarInset = useTabBarInset();
  // Minimal, as the navigator reads it (one answer: tabBarInset.ts).
  const minimalUi = useMinimalUi();
  const vbarPad = useVerticalBarInsets();
  // The bar gets out of the way while reading — see tabBarVisibility.ts.
  const tabBarScroll = useTabBarScroll();
  /**
   * The page's scroll offset, for the band behind the status bar — see
   * `HomeStatusBand`. An Animated.Value rather than state: the band's
   * colour and its fade are the only things that follow the scroll, and
   * re-rendering the whole page sixty times a second to move them would
   * be a poor trade. Not the native driver, because a colour is what is
   * being animated.
   */
  const scrollY = useConst(() => new Animated.Value(0));
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: false,
        // The tab bar hides itself from the same gesture; it was here
        // first and keeps its handler.
        listener: tabBarScroll.onScroll,
      }),
    [scrollY, tabBarScroll.onScroll],
  );
  // Focus + foreground; see the watchdog effect below and useIsActive.
  const homeActive = useIsActive();
  /**
   * Whether this screen, as it is now, is what the next cold start should
   * open on (Android: native/LaunchSnapshot.ts). Only the settled screen,
   * at the top: a picture scrolled halfway down would fade into a page
   * that starts at the top. Kept current all the time, because the copy is
   * taken the moment the app is left and JS has no say in that moment.
   */
  const [atTop, setAtTop] = useState(true);
  const atTopRef = useRef(true);
  const noteScrollTop = useCallback((y: number) => {
    const top = y < 8;
    if (top === atTopRef.current) return;
    atTopRef.current = top;
    setAtTop(top);
  }, []);
  const snapshotWorthy =
    homeActive &&
    afterFirstPaint &&
    atTop &&
    state.phase === 'ready' &&
    !state.provisional;
  useEffect(() => {
    setLaunchSnapshotEligible(snapshotWorthy);
    return () => setLaunchSnapshotEligible(false);
  }, [snapshotWorthy]);
  /**
   * What changed since this user last opened the app.
   *
   * This used to be the four-slide feature tour, shown once per install
   * on the first focus after onboarding — a second welcome immediately
   * after the first. The remake's last screen does that job with the
   * user's own times, so what is left here is the surface the app never
   * had: release notes, on the first launch after an update, to people
   * who already use it.
   *
   * A fresh install returns null and gets its version stamped, so the
   * NEXT update is an upgrade rather than a first sighting.
   *
   * What is held here is the version this phone last RAN, not a list of
   * notes: the sheet shows the whole changelog either way and uses this
   * to decide how much of it to mark new.
   */
  const [changelogSince, setChangelogSince] = useState<string | null>(null);
  // The what's-new sheet and the features offer never share a launch.
  // State, not a ref: it is read while rendering (the offers below), and a
  // ref read there keeps the React Compiler out of this whole screen.
  const [changelogShown, setChangelogShown] = useState(false);
  if (changelogSince !== null && !changelogShown) setChangelogShown(true);
  useFocusEffect(
    useCallback(() => {
      if (!settings.onboardingComplete) return;
      let cancelled = false;
      void pendingChangelog().then(since => {
        if (!cancelled && since) setChangelogSince(since);
      });
      return () => {
        cancelled = true;
      };
    }, [settings.onboardingComplete]),
  );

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
  // The wait for the iqamah, for the hero (`prayer/useIqamahWait.ts`).
  const iqamahNow = useIqamahWait(
    phoneView?.alertYesterday,
    phoneView?.table.today ?? (state.phase === 'ready' ? state.today : undefined),
    phoneView ? phoneView.table.tomorrow : state.phase === 'ready' ? state.tomorrow : undefined,
    state.phase === 'ready' ? state.baseDate : undefined,
  );
  // Not for a prayer already logged as prayed (`prayedStore`): the hero goes
  // back to what comes next, as the iqamah's alert is taken away.
  const iqamahPrayed = useMemo(() => {
    if (!iqamahNow || !settings.clearAlertsWhenPrayed) return false;
    const adhanAt = iqamahNow.at - (settings.iqamahMinutes[iqamahNow.key] ?? 0) * 60_000;
    return prayedAt(prayedFnFor(practiceForHero.journal), iqamahNow.key, adhanAt);
  }, [iqamahNow, settings.clearAlertsWhenPrayed, settings.iqamahMinutes, practiceForHero.journal]);
  const iqamahWait = useMemo(
    () =>
      iqamahNow && !iqamahPrayed
        ? { at: iqamahNow.at, label: t('iqamah.rowName', { prayer: t(`prayer.${iqamahNow.key}`) }) }
        : null,
    [iqamahNow, iqamahPrayed, t],
  );
  /**
   * RAMADAN'S QUESTION, AS A NOTICE (PermissionBanners, `ramadanNote`):
   * asked once for the page, its sheet drawn here, and opened by the
   * notice's button or by a tapped question notification (`askRequest`).
   */
  const ramadanQ = useRamadanQuestion(phoneView?.today ?? (state.phase === 'ready' ? state.today : undefined));
  const { askable: ramadanAskable, open: openRamadanQuestion } = ramadanQ;
  useEffect(() => {
    if (!ramadanAskable) return undefined;
    const take = () => {
      if (ramadanAskRequested() && takeRamadanAskRequest()) openRamadanQuestion();
    };
    take();
    return onRamadanAskRequest(take);
  }, [ramadanAskable, openRamadanQuestion]);
  // The offer of the odd-nights reminder, the same way (OddNightRows, `notice`).
  const [openOddAsk, setOpenOddAsk] = useState<(() => void) | null>(null);
  const onOddAsk = useCallback((open: (() => void) | null) => setOpenOddAsk(() => open), []);
  const oddNightNote = openOddAsk
    ? {
        text: t('ramadan.oddAskTitle', 'The last ten nights are near'),
        action: t('ramadan.rowAnswer', 'Answer'),
        onAction: openOddAsk,
      }
    : null;
  const ramadanNote = ramadanQ.question
    ? {
        text: edgeQuestionTitle(ramadanQ.question, t),
        action: t('ramadan.rowAnswer', 'Answer'),
        onAction: openRamadanQuestion,
        question: true,
      }
    : ramadanQ.announced
      ? {
          text: announcedSentence(ramadanQ.announced, t, i18n.language),
          action: t('ramadan.announcedChange', 'Change'),
          onAction: openRamadanQuestion,
          question: false,
        }
      : null;
  const hasBanner =
    locationNote != null ||
    (state.phase === 'ready' && state.usingLocalFallback === true) ||
    exactAlarmDenied ||
    notifPermDenied ||
    fullScreenBlocked ||
    timezoneShift != null ||
    methodNote != null ||
    zoneNote != null ||
    ramadanNote != null ||
    oddNightNote != null;
  /**
   * On the phone the notices are cards OVER the page, under the status
   * bar (PermissionBanners, `floating`): the sky stays under the bar and
   * nothing on the page moves for them. In the column above the hero —
   * where they still stand on a dashboard, a desktop window and a folded
   * book, which have the room — a notice pushed the whole page down by
   * its height.
   */
  const floatBanners = !isDashboard && !desktopLayout && !isRoomy && !book;
  const bannerInFlow = hasBanner && !floatBanners;
  // The hero's lines fade as they come up under the status bar — only
  // where the hero runs under it: the phone's full-bleed page, with no
  // notice in the flow above it (the conditions `HomeStatusBand` has).
  const barFade = useMemo(
    () =>
      !isDashboard && !desktopLayout && !bannerInFlow && insets.top > 0
        ? { scrollY, insetTop: insets.top }
        : null,
    // `desktopLayout` is a module constant: it never changes, so it is no input.
    [isDashboard, bannerInFlow, insets.top, scrollY],
  );

  const loadedDateKeyRef = useRef<string | null>(null);
  const loadedTzOffsetRef = useRef<number | null>(null);

  // Track the loaded date+tz so the watchdog interval can detect a day or
  // time-zone shift since the last successful fetch and trigger a retry().
  useEffect(() => {
    if (state.phase === 'ready') {
      loadedDateKeyRef.current = new Date().toDateString();
      loadedTzOffsetRef.current = new Date().getTimezoneOffset();
    }
  }, [state]);

  // Watchdog interval: detects day/tz change and recomputes nextInfo only when
  // the next prayer has actually changed. Crucially, this effect does NOT
  // schedule any per-tick state update — `now` lives inside TodayCard's hero.
  useEffect(() => {
    // The prayer's own instant, as well as the half-minute: the watchdog
    // alone left the countdown at "0m 00s" for up to thirty seconds after
    // the adhan before the hero moved on to the next prayer. Armed from
    // each tick for the prayer it found, a breath after it.
    let flip: ReturnType<typeof setTimeout> | null = null;
    function armFlip(next: { at: Date } | null) {
      if (flip) clearTimeout(flip);
      flip = null;
      if (!next || !homeActive) return;
      const delay = next.at.getTime() - Date.now() + FLIP_AFTER_MS;
      if (delay > 0 && delay < 0x7fffffff) flip = setTimeout(tick, delay);
    }
    function tick() {
      if (state.phase !== 'ready') return;
      const current = new Date();
      const dateChanged =
        loadedDateKeyRef.current !== null &&
        current.toDateString() !== loadedDateKeyRef.current;
      const tzChanged =
        loadedTzOffsetRef.current !== null &&
        current.getTimezoneOffset() !== loadedTzOffsetRef.current;
      if (dateChanged || tzChanged) {
        retry();
        return;
      }
      const next = view
        ? getNextPrayerDisplay(
            view.table.today,
            view.table.tomorrow,
            current,
            state.clock,
            view.table.past[0],
          )
        : null;
      setNextInfo(prev => {
        // The one already on screen — the watchdog's last, or the first
        // render's own (`nextInfo` below) — when it is the same prayer at
        // the same instant, so nothing downstream sees a new object.
        const shown = prev ?? firstNextRef.current;
        if (
          shown?.name === next?.name &&
          shown?.at.getTime() === next?.at.getTime()
        ) {
          return shown;
        }
        return next;
      });
      armFlip(next);
    }
    // Immediately, so nextInfo is ready on the first render after a fetch —
    // and so that returning from the background catches up in one step
    // whatever the clock did while the timer was stopped. A day that rolled
    // over, or a flight that crossed a timezone, is noticed here rather than
    // up to thirty seconds later.
    tick();
    // Only while someone is looking. This used to run every thirty seconds
    // for the life of the process, backgrounded included — and `tick()` can
    // call `retry()`, which is a GPS fix and a network fetch, so a day
    // rollover at midnight woke the phone up to do real work nobody asked
    // for (docs/design/background-power.md).
    if (!homeActive) return undefined;
    const id = setInterval(tick, 30_000);
    // And at once when the clock jumps (utils/clockJumps): a day set back
    // by hand showed a countdown of thirty-odd hours until the next look.
    const off = onClockJump(tick);
    return () => {
      clearInterval(id);
      off();
      if (flip) clearTimeout(flip);
    };
  }, [state, retry, view, homeActive]);

  /**
   * Today's Maghrib, for the Hijri date that changes at it
   * (`hijri/hijriDayStart`). The app-root republish publishes it too; this
   * is the same instant from the times Today is showing, on the phone's
   * clock, so the date line does not depend on that republish having found
   * a schedule on disk at launch. Placed on the day the times are for: a
   * card left open past midnight offers yesterday's Maghrib, which the
   * reader of it declines.
   */
  useEffect(() => {
    if (state.phase !== 'ready' || !phoneView || state.provisional) return;
    const today = phoneView.table.today;
    try {
      setHijriMaghrib(today?.Maghrib ? ramadanEventAt('Maghrib', today, state.baseDate) : null);
    } catch (quietError) {
      quiet('HomeScreen/hijriMaghrib', quietError);
      setHijriMaghrib(null);
    }
  }, [phoneView, state]);

  useEffect(() => {
    // Not on the on-device times that fill the moment after a location
    // change (`provisional`): writing those out would gate the provider's
    // times a beat later as "already done". Only a settled answer syncs.
    if (
      !hydrated ||
      state.phase !== 'ready' ||
      !view ||
      !phoneView ||
      state.provisional
    )
      return;
    // After the card is on screen, not in the same breath as drawing it.
    if (!afterFirstPaint) return;
    // Once for the same answer, whichever of this effect and the focus
    // callback below asks first (`home/writeTodayAlerts.ts`).
    writeTodayAlerts(
      todayAlertsJob({
        settings: alertSettings,
        today: phoneView.table.today,
        tomorrow: phoneView.table.tomorrow,
        yesterday: phoneView.alertYesterday,
        alertWeek: phoneView.alertWeek,
        windowWeek: phoneView.windowWeek,
        baseDate: state.baseDate,
        hour12: clockHour12,
        accentColor: palette.accentSolid,
        alertOverridePrint,
        excusedPrint: excusedSchedulePrint,
        prayedPrint: prayedSchedulePrint,
      }),
      'effect',
    );
    // The end-of-day prompt is scheduled from the same data and the same
    // moment as the prayer alerts: it needs Isha for every day it covers,
    // and this is the one place in the app that holds a week of times
    // anchored to the day they were fetched for.
    // This one DECRYPTS THE WHOLE JOURNAL on every run — its own comment in
    // endOfDayLog.ts says "this runs on every foreground resync", and it did.
    // It depends on the week's Isha times and one setting; when those are the
    // same, the seven reminders it would write are the seven already there.
    const eodPrint = dayTzFingerprint(
      new Date(),
      String(settings.endOfDayLogReminderEnabled),
      // A day all excused gets no prompt (§4.6): the periods are an input.
      excusedSchedulePrint,
      state.baseDate.getTime(),
      // The times themselves: a saved place switched to within the gap is
      // the same day, zone and setting, and must still rewrite.
      weekTimesKey(phoneView.table.week),
    );
    if (shouldResync(EOD_RESYNC_KEY, eodPrint)) {
      rescheduleEndOfDayLogReminders({
        enabled: settings.endOfDayLogReminderEnabled,
        week: phoneView.table.week,
        baseDate: state.baseDate,
      })
        .then(() => markResynced(EOD_RESYNC_KEY, eodPrint))
        .catch(e => console.warn('rescheduleEndOfDayLogReminders:', e));
    }

    // The adhkār reminders, from the same week and the same anchor.
    //
    // They belong here rather than on the Duas tab for the reason the
    // end-of-day prompt does: this is the one place in the app holding
    // real prayer times for future days, tied to the day they were
    // fetched for. A reminder whose whole definition is "after Fajr,
    // before sunrise" cannot be scheduled anywhere that does not know
    // when Fajr is.
    const duaPrint = dayTzFingerprint(
      new Date(),
      `${settings.morningDuaReminderEnabled}:${settings.eveningDuaReminderEnabled}`,
      state.baseDate.getTime(),
      weekTimesKey(phoneView.table.week),
    );
    if (shouldResync(DUA_RESYNC_KEY, duaPrint)) {
      rescheduleDuaReminders({
        morning: settings.morningDuaReminderEnabled,
        evening: settings.eveningDuaReminderEnabled,
        week: phoneView.table.week,
        baseDate: state.baseDate,
      })
        .then(() => markResynced(DUA_RESYNC_KEY, duaPrint))
        .catch(e => console.warn('rescheduleDuaReminders:', e));
    }

    // The Ramadan notices (T8), from the same week and anchor: they are
    // Maghrib, Imsak and the evening of the 29th. An answer to a question
    // changes the month, and so the print.
    const ramadanAlertSettings = {
      ramadanConfirmEdges: settings.ramadanConfirmEdges,
      hijriUserMonthStarts: settings.hijriUserMonthStarts,
      ramadanAskNotify: settings.ramadanAskNotify,
      ramadanFastLogAlert: settings.ramadanFastLogAlert,
      ramadanSuhoorAlert: settings.ramadanSuhoorAlert,
      ramadanSuhoorLeadMinutes: settings.ramadanSuhoorLeadMinutes,
      ramadanOddNightAlert: settings.ramadanOddNightAlert,
      fastMakeUpReminder: settings.fastMakeUpReminder,
      fastingReminderHour: settings.fastingReminderHour,
    };
    const ramadanPrint = dayTzFingerprint(
      new Date(),
      // An announcement that arrives (§4.10) takes the questions away.
      JSON.stringify([ramadanAlertSettings, hijriAnnouncedStarts(), excusedSchedulePrint]),
      state.baseDate.getTime(),
      weekTimesKey(phoneView.table.week),
    );
    if (shouldResync(RAMADAN_RESYNC_KEY, ramadanPrint)) {
      rescheduleRamadanAlerts({
        settings: ramadanAlertSettings,
        week: phoneView.table.week,
        baseDate: state.baseDate,
      })
        .then(() => markResynced(RAMADAN_RESYNC_KEY, ramadanPrint))
        .catch(e => console.warn('rescheduleRamadanAlerts:', e));
    }

    // The quiet windows (issue #60), from the same week and anchor: the
    // native side keeps the next few days of them and works the clock
    // itself, so this is the one place they are ever computed. The alert
    // week rather than the drawn one, for the reason the alerts use it.
    const silencePrint = dayTzFingerprint(
      new Date(),
      JSON.stringify(settings.prayerSilence),
      // A prayer prayed has no quiet left to keep.
      prayedSchedulePrint,
      String(clockHour12),
      state.baseDate.getTime(),
      weekTimesKey(phoneView.alertWeek),
    );
    if (Platform.OS === 'android' && shouldResync(SILENCE_RESYNC_KEY, silencePrint)) {
      syncPrayerSilence({
        settings: settings.prayerSilence,
        today: phoneView.table.today,
        tomorrow: phoneView.table.tomorrow,
        baseDate: state.baseDate,
        week: phoneView.alertWeek,
        hour12: clockHour12,
      })
        .then(() => markResynced(SILENCE_RESYNC_KEY, silencePrint))
        .catch(e => console.warn('syncPrayerSilence:', e));
    }
  }, [
    afterFirstPaint,
    hydrated,
    alertSettings,
    settings.notificationsEnabled,
    settings.prePrayerReminderMinutes,
    settings.notificationSound,
    settings.adhanUsesAlarmStream,
    settings.adhanKeepsPlaying,
    settings.prayerAlertFullScreen,
    clockHour12,
    palette.accentSolid,
    // Tinted surfaces recolours the shade, so re-schedule when it flips.
    settings.tintedSurfaces,
    settings.malikiSecondTimesEnabled,
    settings.malikiSecondTimeAlerts,
    settings.malikiSecondTimeAlertMinutes,
    settings.malikiSecondTimeEndAlerts,
    settings.prayerAlertModes,
    // Both directions: the card setting one while the app is open, and
    // the row clearing it.
    alertOverridePrint,
    excusedSchedulePrint,
    prayedSchedulePrint,
    settings.journalNotificationActionsEnabled,
    settings.endOfDayLogReminderEnabled,
    settings.morningDuaReminderEnabled,
    settings.eveningDuaReminderEnabled,
    settings.ramadanConfirmEdges,
    settings.hijriUserMonthStarts,
    settings.ramadanAskNotify,
    settings.ramadanFastLogAlert,
    settings.ramadanSuhoorAlert,
    settings.ramadanSuhoorLeadMinutes,
    settings.ramadanOddNightAlert,
    settings.fastMakeUpReminder,
    settings.fastingReminderHour,
    settings.prayerSilence,
    // An announcement arriving moves the Ramadan rows in force.
    hijriVersion,
    state,
    view,
    phoneView,
  ]);

  // Mark late logs as late (issue #74): the notification and widget writers
  // read the switch and the week's prayer windows from one small key, since
  // they run without settings or prayer times loaded (journal/logTiming).
  useEffect(() => {
    if (!hydrated || state.phase !== 'ready' || state.provisional) return;
    if (!afterFirstPaint) return;
    if (!phoneView) return;
    // On the phone's clock, which the writers read the windows on.
    const halves = windowsFromEdges(
      windowEdges(phoneView.windowWeek, state.baseDate),
    );
    // With the Mālikī second times on, the line is where the preferred time
    // ends; `alertWeek` is the week that carries those boundaries.
    const windows = settings.malikiSecondTimesEnabled
      ? withPreferredEnds(
          halves,
          phoneView.alertWeek,
          state.baseDate,
          firstWindowEnd,
        )
      : halves;
    rememberLogTiming(settings.logLateByClock, windows).catch(e =>
      console.warn('rememberLogTiming:', e),
    );
  }, [
    hydrated,
    state,
    phoneView,
    afterFirstPaint,
    settings.logLateByClock,
    settings.malikiSecondTimesEnabled,
  ]);

  /**
   * What the widget and Live Activity call this place.
   *
   * The reverse-geocoded city comes FIRST. It used to be absent entirely, so
   * every user on automatic location had `59.3293°, 18.0686°` sitting on
   * their home screen — coordinates to four decimal places, which is about
   * eleven metres, readable by anyone who glances at the phone. The app's own
   * header has said "Stockholm" the whole time; it just never told the widget.
   *
   * Coordinates remain the last resort rather than being dropped: before
   * geocoding resolves, a widget that says where it thinks you are is more
   * useful than one that says nothing, and a wrong city is worse than a
   * blunt number.
   */
  const locationLabel = useMemo(() => {
    if (settings.locationMode === 'manual' && settings.manualLocationLabel) {
      return settings.manualLocationLabel;
    }
    if (state.phase === 'ready') {
      if (state.cityName) return state.cityName;
      return `${state.latitude.toFixed(4)}°, ${state.longitude.toFixed(4)}°`;
    }
    return '';
  }, [settings.locationMode, settings.manualLocationLabel, state]);

  useFocusEffect(
    useCallback(() => {
      // Not on the on-device times that fill the moment after a location
      // change (`provisional`): writing those out would gate the provider's
      // times a beat later as "already done". Only a settled answer syncs.
      if (
        !hydrated ||
        state.phase !== 'ready' ||
        !view ||
        !phoneView ||
        state.provisional
      )
        return;
      if (!afterFirstPaint) return;
      // Every focus of the Today tab used to tear down and rewrite the whole
      // ~48-alarm set, plus a `getDisplayedNotifications` round-trip and a
      // cancel-diff. The schedule is a function of the times, the sound and
      // the reminder offset — so when none of those changed, neither did the
      // answer (docs/design/background-power.md; `home/writeTodayAlerts.ts`).
      writeTodayAlerts(
        todayAlertsJob({
          settings: alertSettings,
          today: phoneView.table.today,
          tomorrow: phoneView.table.tomorrow,
          yesterday: phoneView.alertYesterday,
          alertWeek: phoneView.alertWeek,
          windowWeek: phoneView.windowWeek,
          baseDate: state.baseDate,
          hour12: clockHour12,
          accentColor: palette.accentSolid,
          alertOverridePrint,
          excusedPrint: excusedSchedulePrint,
          prayedPrint: prayedSchedulePrint,
        }),
        'focus',
      );
      {
        // The widget and the Live Activity read every time on the phone's
        // clock (WallClock.kt / WallClock.swift): they are handed the days
        // on it. The widget WRITES them on the place's, as the card does
        // (`Clock.shiftMinutes`): it is told which clock that is.
        const t = computeSeasonalTreatment(
          phoneView.table.today,
          phoneView.table.tomorrow,
          new Date(),
        );
        collectWidgetExtras({ timings: phoneView.widget.today, now: new Date() })
          .then(extras =>
            syncPrayerWidget(
              phoneView.widget.today,
              phoneView.widget.tomorrow,
              new Date(),
              locationLabel,
              { lat: state.latitude, lng: state.longitude },
              { jumuah: t.jumuah, ramadan: t.ramadan, eid: t.eid },
              phoneView.widget.week,
              extras,
              phoneView.widget.yesterday,
              // Written on the place's clock, as the card above is.
              state.clock,
            ),
          )
          .catch(e => console.warn('syncPrayerWidget (focus):', e));
        // Live activity — task #128. Same cadence as the widget so the
        // notification stays in sync with what's on the home screen.
        syncLiveActivity({
          options: { enabled: settings.liveActivityEnabled },
          today: phoneView.la.today,
          tomorrow: phoneView.la.tomorrow,
          week: phoneView.la.week,
          yesterday: phoneView.la.yesterday,
          now: new Date(),
          locationName: locationLabel,
          coords: { lat: state.latitude, lng: state.longitude },
          seasonal: { jumuah: t.jumuah, ramadan: t.ramadan, eid: t.eid },
          // Use the app's actual current accent so the notification matches the
          // app exactly (standard theme → the brand emerald; system colours →
          // the live Material You colour). When systemAccent is set, the native
          // side re-resolves the live system colour on each repost.
          accentHex: palette.accentSolid,
          // Android: follow the live Material You system colour (re-resolved
          // natively on each repost) only when system colours are enabled.
          systemAccent:
            Platform.OS === 'android' &&
            settings.appearance === 'system' &&
            settings.useSystemDynamicTheme,
          // iOS Liquid Glass: let the Live Activity use the dynamic system
          // tint instead of the brand accent so it matches the system theme.
          systemTinted:
            Platform.OS === 'ios' &&
            settings.appearance === 'system' &&
            settings.useSystemDynamicTheme,
          design: settings.liveActivityDesign,
          // Tinted surfaces: colourise the Live Activity card with the accent.
          tinted: settings.tintedSurfaces,
        }).catch(e => console.warn('syncLiveActivity (focus):', e));
      }

      // The Ramadan notices run on the same alarms: with the prayer alerts
      // off and one of these on, a refused exact alarm went unsaid, and
      // the Suhoor or odd-night notice came up to an hour late.
      if (
        settings.notificationsEnabled ||
        settings.ramadanSuhoorAlert ||
        settings.ramadanOddNightAlert ||
        settings.ramadanFastLogAlert
      ) {
        notifee
          .getNotificationSettings()
          .then(s => {
            if (Platform.OS === 'android') {
              setExactAlarmDenied(
                s.android.alarm !== AndroidNotificationSetting.ENABLED,
              );
            } else if (Platform.OS === 'ios') {
              setNotifPermDenied(
                s.authorizationStatus !== AuthorizationStatus.AUTHORIZED &&
                  s.authorizationStatus !== AuthorizationStatus.PROVISIONAL,
              );
            }
          })
          .catch(e => console.warn('getNotificationSettings:', e));
      } else {
        setExactAlarmDenied(false);
        setNotifPermDenied(false);
      }
    }, [
      afterFirstPaint,
      hydrated,
      alertSettings,
      settings.notificationsEnabled,
      settings.ramadanSuhoorAlert,
      settings.ramadanOddNightAlert,
      settings.ramadanFastLogAlert,
      clockHour12,
      // Pressing reset on a row changes nothing this screen owns, so
      // without this the effect keeps its identity, the focus pass never
      // re-runs, and the alarm keeps whatever the card gave it.
      alertOverridePrint,
      excusedSchedulePrint,
      prayedSchedulePrint,
      state,
      view,
      phoneView,
      locationLabel,
      settings.liveActivityEnabled,
      // `palette.accentSolid` is derived from the accent id and its custom
      // hex, so it moves whenever either of them does — listing all three
      // said the same thing three times, and hid the linter's real
      // complaints about this hook behind an "unnecessary dependency" one.
      palette.accentSolid,
      // Tinted surfaces recolours both the shade and the Live Activity.
      settings.tintedSurfaces,
      settings.appearance,
      settings.useSystemDynamicTheme,
      settings.liveActivityDesign,
    ]),
  );

  // Push the widget payload whenever displayable data changes. We don't
  // include `now` in the deps any more — the widget doesn't need a tick-by-tick
  // refresh; it updates when the underlying data does.
  useEffect(() => {
    // Not on the on-device times that fill the moment after a location
    // change (`provisional`): writing those out would gate the provider's
    // times a beat later as "already done". Only a settled answer syncs.
    if (!hydrated || state.phase !== 'ready' || !view || state.provisional)
      return;
    if (!afterFirstPaint) return;
    if (!phoneView) return;
    // On the phone's clock, which the widgets read every time on.
    const seasonal = computeSeasonalTreatment(
      phoneView.table.today,
      phoneView.table.tomorrow,
      new Date(),
    );
    collectWidgetExtras({ timings: phoneView.widget.today, now: new Date() })
      .then(extras =>
        syncPrayerWidget(
          phoneView.widget.today,
          phoneView.widget.tomorrow,
          new Date(),
          locationLabel,
          { lat: state.latitude, lng: state.longitude },
          {
            jumuah: seasonal.jumuah,
            ramadan: seasonal.ramadan,
            eid: seasonal.eid,
          },
          phoneView.widget.week,
          extras,
          phoneView.widget.yesterday,
          // Written on the place's clock, as the card is.
          state.clock,
        ),
      )
      .catch(e => console.warn('syncPrayerWidget (effect):', e));
  }, [
    afterFirstPaint,
    hydrated,
    state,
    view,
    phoneView,
    locationLabel,
    // A prayer logged, a page turned or a bead counted changes what the
    // widget should say without changing any prayer time — so the payload
    // has to be rebuilt on those too, not only on `view`.
    widgetRevision,
    // Every name in the payload is localized — the prayers, the surah, the
    // dhikr. The Live Activity effect has always listed this and the widget
    // effect did not, so a language change left the widget in the old one
    // until something unrelated moved.
    i18n.language,
    // Every time in the payload is drawn in the user's clock format, and
    // the payload is built outside React from a mirror of the answer —
    // so the effect has to know when the answer changed.
    clockHour12,
    // The Hijri date in the payload follows the chosen calendar.
    hijriVersion,
  ]);

  // Live Activity sync — runs whenever prayer data changes OR whenever the
  // "next prayer" pointer advances (nextInfo change is detected by the 30-second
  // watchdog above). Including nextInfo here is the key fix for the countdown
  // reaching zero without advancing: when Fajr passes and nextInfo flips to
  // Dhuhr, this effect re-fires with `now: new Date()`, so syncLiveActivity
  // recomputes the correct next prayer and pushes updated content.
  useEffect(() => {
    // Not on the on-device times that fill the moment after a location
    // change (`provisional`): writing those out would gate the provider's
    // times a beat later as "already done". Only a settled answer syncs.
    if (!hydrated || state.phase !== 'ready' || !view || state.provisional)
      return;
    if (!afterFirstPaint) return;
    if (!phoneView) return;
    // On the phone's clock, which the Live Activity reads every time on.
    const seasonal = computeSeasonalTreatment(
      phoneView.table.today,
      phoneView.table.tomorrow,
      new Date(),
    );
    syncLiveActivity({
      options: { enabled: settings.liveActivityEnabled },
      today: phoneView.la.today,
      tomorrow: phoneView.la.tomorrow,
      week: phoneView.la.week,
      yesterday: phoneView.la.yesterday,
      now: new Date(),
      locationName: locationLabel,
      coords: { lat: state.latitude, lng: state.longitude },
      seasonal: {
        jumuah: seasonal.jumuah,
        ramadan: seasonal.ramadan,
        eid: seasonal.eid,
      },
      // App's actual current accent (see focus-effect note above).
      accentHex: palette.accentSolid,
      // Android: follow the live Material You system colour only when system
      // colours are enabled (re-resolved natively on each repost).
      systemAccent:
        Platform.OS === 'android' &&
        settings.appearance === 'system' &&
        settings.useSystemDynamicTheme,
      // iOS Liquid Glass: dynamic system tint instead of the brand accent.
      systemTinted:
        Platform.OS === 'ios' &&
        settings.appearance === 'system' &&
        settings.useSystemDynamicTheme,
      design: settings.liveActivityDesign,
      // Tinted surfaces: colourise the Live Activity card with the accent.
      tinted: settings.tintedSurfaces,
    }).catch(e => console.warn('syncLiveActivity (effect):', e));
  }, [
    afterFirstPaint,
    hydrated,
    state,
    view,
    phoneView,
    // nextInfo is the computed "which prayer is next right now" value.
    // The 30-second watchdog updates it whenever a prayer passes, triggering
    // this effect to re-sync the Live Activity with the new next prayer.
    nextInfo,
    locationLabel,
    settings.liveActivityEnabled,
    palette.accentSolid,
    settings.appAccentId,
    settings.appAccentCustomHex,
    settings.appearance,
    settings.useSystemDynamicTheme,
    settings.liveActivityDesign,
    // Re-push the moment Tinted surfaces is toggled so the card recolours.
    settings.tintedSurfaces,
    // Re-push the Live Activity the instant the user changes its options
    // (HomeScreen stays mounted, so this fires even from the Settings screen).
    settings.liveActivityLockButton,
    settings.liveActivityShowBeforeMinutes,
    // Re-push when the app language changes so the notification's localised
    // labels (In/At, mute toggle, Hijri month) update. Using i18n.language
    // (not settings.language) guarantees i18n has already switched before we
    // rebuild the payload via i18n.t.
    i18n.language,
    // Same reason as the widget effect: the card's times follow the clock
    // format, and the format can change without any setting changing.
    clockHour12,
    // The Hijri date in the payload follows the chosen calendar.
    hijriVersion,
  ]);

  // Persist last-fetched coords so MonthScreen and offline use can fall back to
  // them, plus the reverse-geocoded city name so the location chip can name the
  // automatic location (and keep naming it across restarts).
  const readyLat = state.phase === 'ready' ? state.latitude : undefined;
  const readyLng = state.phase === 'ready' ? state.longitude : undefined;
  const readyCity = state.phase === 'ready' ? state.cityName : undefined;
  // The load's OWN source, not the live mode. On a manual->automatic switch
  // the mode flips a render before this state catches up; trusting the mode
  // there wrote the manual city into the last-GPS-fix slot for one frame.
  const readyFromAuto = state.phase === 'ready' ? state.fromAuto === true : false;
  useEffect(() => {
    // Only a GPS-resolved load. `lastFetched*` is the last place the phone
    // was, kept across a stint on a saved location so that coming back to
    // "My location" can show it at once while a fresh fix lands. Gated on
    // the LOAD's source (`readyFromAuto`), not the live mode: the mode
    // flips a render before the ready state catches up, and gating on it
    // wrote the manual city into this slot for that one frame. Writing the
    // MANUAL coordinates here — as this used to — is what forced the mode
    // switch to wipe them, and that wipe is what left "My location" on a
    // blank screen until GPS, geocoding and a fetch had all finished.
    if (!readyFromAuto) return;
    if (readyLat == null || readyLng == null) return;
    const coordsSame =
      settings.lastFetchedLatitude === readyLat &&
      settings.lastFetchedLongitude === readyLng;
    const citySame = settings.autoLocationLabel === readyCity;
    if (coordsSame && citySame) return;
    const patch: {
      lastFetchedLatitude: number;
      lastFetchedLongitude: number;
      autoLocationLabel?: string;
    } = {
      lastFetchedLatitude: readyLat,
      lastFetchedLongitude: readyLng,
    };
    if (!citySame) patch.autoLocationLabel = readyCity;
    updateSettings(patch);
  }, [
    readyLat,
    readyLng,
    readyCity,
    readyFromAuto,
    settings.lastFetchedLatitude,
    settings.lastFetchedLongitude,
    settings.autoLocationLabel,
    updateSettings,
  ]);


  // "My location" kept up while the app is closed (Android, optional): the
  // native side listens only while the reader wishes it and the app is on
  // "My location", and is told the place a later position is measured from.
  useEffect(() => {
    void syncBackgroundLocation({
      locationMode: settings.locationMode,
      lastFetchedLatitude: settings.lastFetchedLatitude,
      lastFetchedLongitude: settings.lastFetchedLongitude,
    });
  }, [
    settings.locationMode,
    settings.lastFetchedLatitude,
    settings.lastFetchedLongitude,
  ]);

  // The day bar's words, formatted once a day and a language: every
  // `toLocaleDateString` builds a formatter (Hermes, 1–2 ms each), and the
  // card asked five times a render — a tenth of the JS thread's time
  // between the ready commit and the first frame (docs/first-frame-plan.md).
  // And kept across launches (dayWordsMemory.ts): the first formatter of
  // the process is 8 ms more, and a launch on a day already seen builds
  // none before the first frame.
  const dayWord = useCallback(
    (dayOffset: number, kind: 'weekday' | 'date'): string => {
      const date = addDays(new Date(), dayOffset);
      const key = `${kind}|${i18n.language}|${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      const kept = rememberedDayWord(key);
      if (kept !== undefined) return kept;
      const word = date.toLocaleDateString(
        i18n.language,
        kind === 'weekday' ? { weekday: 'long' } : { day: 'numeric', month: 'short' },
      );
      rememberDayWord(key, word);
      return word;
    },
    [i18n.language],
  );
  const getDayLabel = useCallback(
    (dayOffset: number): string => {
      if (dayOffset === 0) return t('home.today');
      if (dayOffset === 1) return t('home.tomorrow');
      if (dayOffset === -1) return t('home.yesterday');
      return dayWord(dayOffset, 'weekday');
    },
    [t, dayWord],
  );
  /** The weekday's name for any day, today included — the table's day line. */
  const getWeekday = useCallback(
    (dayOffset: number): string => dayWord(dayOffset, 'weekday'),
    [dayWord],
  );
  const getDayDate = useCallback(
    (dayOffset: number): string => dayWord(dayOffset, 'date'),
    [dayWord],
  );
  const getHijriDate = useCallback(
    /**
     * THE CARD'S DAY, NOT THE ISLAMIC DAY — and deliberately.
     *
     * The Islamic day begins at maghrib (`hijri/islamicDay`), so between
     * maghrib and the end of the card this label is one behind what a
     * reader would answer if asked the date. It stays anyway, because this
     * line is the TABLE's heading: the table turns to tomorrow after the
     * last time of the day (`dayRollover`, Isha or the First Third), and
     * the same `dayOffset` drives all three parts of the heading. Shifting
     * this one at maghrib made it disagree with the weekday beside it for
     * the evening, and then double-count once the table turned — the
     * heading read two days ahead of the times underneath it.
     *
     * The Islamic day governs what is COUNTED in a day (the khatmah's
     * portion) and which day an event falls on. What the table is showing
     * is a different question, and this label answers that one.
     *
     * UNLESS THE READER ASKED FOR THE DATE TO TURN AT MAGHRIB
     * (`settings.hijriDateFromMaghrib`, `hijri/hijriDayStart`). Then
     * today's page states the date NOW: tomorrow's from maghrib on. It
     * cannot double-count the way the first attempt did, because only
     * offset 0 is moved and it is moved by the clock, not by the table:
     * once the table turns (offset 1) the label is tomorrow's own date,
     * which is the same one. Every other page keeps its civil day's date.
     */
    (dayOffset: number): string =>
      dayOffset === 0
        ? formatHijriNow(new Date())
        : formatHijriLabel(addDays(new Date(), dayOffset)),
    // i18n.language drives the localised Hijri month name inside the
    // formatter; the calendar version, which calendar it reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [i18n.language, hijriVersion],
  );


  const handleOpenMonth = useCallback(
    () => navigation.navigate('MonthTimes'),
    [navigation],
  );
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
  const columnInk = useMemo(
    () => ({ text: String(palette.mutedSolid), muted: String(palette.mutedSolid) }),
    [palette.mutedSolid],
  );
  useFocusEffect(
    useCallback(() => {
      if (!vbar) return undefined;
      setVerticalBarActions(
        <>
          <LocationChip
            compactHeader
            column
            ink={columnInk}
            onAddLocation={() =>
              navigation.navigate('SettingsLocation', {
                highlight: 'savedLocations',
                activateOnAdd: true,
              })
            }
          />
          <QiblaChip bearing={qiblaBearing} onPress={handleOpenQibla} ink={columnInk} column />
          <SettingsChip onPress={handleOpenSettings} ink={columnInk} column />
        </>,
      );
      return () => setVerticalBarActions(null);
    }, [vbar, columnInk, navigation, qiblaBearing, handleOpenQibla, handleOpenSettings]),
  );
  const handleOpenQuran = useCallback(
    // The Quran is a TAB now, not a pushed page — jump to it rather than
    // stacking a second copy on top of Today (design review 2e).
    () => navigation.navigate('QuranTab' as never),
    [navigation],
  );
  /** The day's hifz revision (#121): its page, on the root stack. */
  const handleOpenHifz = useCallback(() => navigation.navigate('Hifz' as never), [navigation]);
  /** Continue reading exactly where the card says — surah, page, ayah. */
  const handleOpenQuranAt = useCallback(
    (
      surahNumber: number,
      page?: number,
      ayah?: number,
      khatmah?: boolean,
      bookmarkId?: string,
    ) =>
      navigation.navigate('QuranSurah', {
        surahNumber,
        initialPage: page,
        scrollToAyah: ayah,
        sessionKhatmah: khatmah,
        // The starred bookmark's door: the visit is the bookmark's, as it
        // is when it is opened from the bookmark list.
        sessionBookmarkId: bookmarkId,
      }),
    [navigation],
  );
  const handleOpenLog = useCallback(
    () => navigation.navigate('LogTab' as never),
    [navigation],
  );


  // The page's own height — the root view, which ends where the tab bar
  // begins — for the budget that picks the page's size (homeBudget.ts).
  const [viewport, setViewport] = useState(0);
  const onRootLayout = useCallback((e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    setViewport(prev => (prev === h ? prev : h));
  }, []);

  // ── Phase routing: any non-ready phase short-circuits here. ───────────────
  const nonReadyEl = useNonReadyPhaseElement({
    hydrated,
    locationOnboardingComplete: settings.locationOnboardingComplete,
    state,
    retry,
  });
  if (nonReadyEl) return nonReadyEl;
  if (state.phase !== 'ready' || !view) return null; // narrowing for TS

  // ── Ready layout ──────────────────────────────────────────────────────────
  const carouselResetKey = `${state.latitude}-${state.longitude}`;
  /**
   * The page's size: roomy, comfortable or compact, for every segment at
   * once — docs/archive/home-layout-plan.md §4. Only the phone's full-bleed page
   * is budgeted; the dashboard, the book and a roomy tablet have room by
   * definition. Until the root has been measured the page is comfortable,
   * which is what it was before there was a budget.
   */
  const todayMap: TimingsMap = view.table.week[0] ?? ({} as TimingsMap);
  /**
   * MINIMAL — ONE THING ON THE PAGE (settings.minimalUi).
   *
   * The phone's page is the hero alone: the sky, the countdown, the next
   * prayer's name and time, the rail, and one line at the foot saying
   * where, which day and whose times. The day bar, the rows, the Quran
   * door and the chips stand down; a drag up on the page opens the
   * day's times as a sheet. Only the phone's full-bleed page: the
   * dashboard, the book and a roomy tablet have room, and keep it — and
   * only where the navigator is Minimal too (`useMinimalUi`: not on the
   * Mac, not beside an iPhone's vertical bar), so the page and its tabs
   * never wear different faces.
   */
  const minimal = minimalUi && !isDashboard && !isRoomy && !book;
  // Short strings a render; not memoised, this far past the page's early
  // returns. The footer is where and which day — two facts, not three:
  // whose times is a fact about the times, and goes with them in the
  // sheet, where "Sweden" beside a city read as an address.
  let minimalFooter: string | undefined;
  let minimalSource: string | undefined;
  if (minimal) {
    const provider = refreshParams?.provider;
    // Whose times: the method when the reader chose one, else the source.
    minimalSource = provider
      ? providerHidesCalculationMethod(provider) || settings.calculationMethod === 'auto'
        ? getProviderLabel(provider)
        : getMethodLabel(settings.calculationMethod)
      : undefined;
    // The city alone: a saved place carries its region and country too.
    minimalFooter = [cityOf(locationLabel), getHijriDate(0)].filter(Boolean).join(' · ');
  }
  const budgeted = !isDashboard && !desktopLayout && !isRoomy && !book && !tabletop && viewport > 0;
  // Which of Ramadan's rows are on the page now: asked of the calendar
  // through `inCalendar`, so an answer re-sizes the page at once.
  const ramadanShown = inCalendar(hijriVersion, () => {
    const at = new Date(clock);
    const dayStart = ramadanDayStart(at);
    const t0 = phoneView?.today ?? state.today;
    return ramadanRowsOnToday(
      ramadanToday(
        at,
        {
          maghrib: t0?.Maghrib ? ramadanEventAt('Maghrib', t0, dayStart) : null,
          fajr: t0?.Fajr ? ramadanClockAt(dayStart, t0.Fajr) : null,
        },
        { confirmEdges: settings.ramadanConfirmEdges, rows: ramadanRowsInForce(settings.hijriUserMonthStarts) },
      ),
      settings.ramadanOddNightAlert,
    );
  });
  // Minimal has no Ramadan rows: the month changes the words already on
  // the page (`ramadan/minimalRamadan.ts`). Through `inCalendar`, as above.
  const ramadanOnMinimal = inCalendar(hijriVersion, () => {
        const at = new Date(clock);
        const dayStart = ramadanDayStart(at);
        const t0 = phoneView?.today ?? state.today;
        return minimalRamadan(
          ramadanToday(
            at,
            {
              maghrib: t0?.Maghrib ? ramadanEventAt('Maghrib', t0, dayStart) : null,
              fajr: t0?.Fajr ? ramadanClockAt(dayStart, t0.Fajr) : null,
            },
            { confirmEdges: settings.ramadanConfirmEdges, rows: ramadanRowsInForce(settings.hijriUserMonthStarts) },
          ),
          t0,
          phoneView ? phoneView.tomorrow : state.tomorrow,
          at,
          skipFastInHero,
        );
      });
  // THE HERO'S WORDS FOR THE FAST, on the full page as on Minimal
  // (`ramadan/minimalRamadan.ts` has the cases). The prayer's line takes
  // "Iftar" or "Imsak" when that is what is next; where Suhoor ends
  // before Fajr the hero counts to that moment instead (`suhoorEndsAt`),
  // and Fajr's line takes no lead.
  let heroLead: Record<string, string | undefined> | undefined;
  let suhoorEndsAt: number | undefined;
  {
    const { lead } = ramadanOnMinimal;
    if (lead?.prayer === 'Maghrib') heroLead = { Maghrib: t('ramadan.iftar', 'Iftar') };
    else if (lead?.prayer === 'Fajr') {
      if (lead.imsakAt) suhoorEndsAt = lead.imsakAt.getTime();
      else heroLead = { Fajr: t('ramadan.imsak', 'Imsak') };
    }
  }
  const oddNight = ramadanOnMinimal.night;
  const openNightDua = () =>
    (navigation as unknown as { navigate: (name: string, params: object) => void }).navigate('DhikrTab', {
      view: 'duas',
      category: 'forgiveness',
    });
  let minimalCaptionLead: Record<string, string | undefined> | undefined;
  if (minimal) {
    minimalCaptionLead = heroLead;
    // The question is a notice over the page now (`ramadanNote`).
    if (oddNight != null) {
      // The night, and the way to its Dua: the one time the footer is a door.
      minimalFooter = `★ ${t('ramadan.nightOf', { night: oddNight, defaultValue: 'Night {{night}} of Ramadan' })} · ${t('ramadan.oddNightDua', 'Dua')} ${isRtlLanguage(i18n.language) ? '←' : '→'}`;
    }
  }
  // AN ODD NIGHT OF THE LAST TEN is the hero's, not a row of the page: a
  // chip at the eyebrow's end on the full page (HeroNightChip), the footer
  // on Minimal — both open the Dua.
  const heroNight: HeroNight | null =
    oddNight != null
      ? {
          label: t('ramadan.nightOf', { night: oddNight, defaultValue: 'Night {{night}} of Ramadan' }),
          action: t('ramadan.oddNightDua', 'Dua'),
          a11y: `${t('ramadan.nightOf', { night: oddNight, defaultValue: 'Night {{night}} of Ramadan' })}. ${t(
            'ramadan.oddNightSought',
            'Laylat al-Qadr is sought in the odd nights of the last ten.',
          )} ${t('ramadan.oddNightDua', 'Dua')}`,
          onPress: openNightDua,
        }
      : null;
  const todayGroups = groupDayRows(displayRowsFor(todayMap));
  const budgetInput = {
    viewport,
    topInset: bannerInFlow ? 0 : insets.top,
    fontScale,
    // A prayer is a row; the optional times share thin strips.
    rows: todayGroups.filter(g => g.kind === 'row').length,
    stripRows: todayGroups.reduce((n, g) => n + (g.kind === 'strip' ? (g.keys.length > 2 ? 2 : 1) : 0), 0),
    // Fajr's tag is on Sunrise's strip then, not under its name (TodayCard).
    sublineRows: daruriBelow
      ? DISPLAY_ORDER.filter(
          key =>
            todayMap[`${key}Daruri` as keyof TimingsMap] &&
            !(
              key === 'Fajr' &&
              todayGroups.some(
                (g, i) =>
                  g.kind === 'row' &&
                  g.key === 'Fajr' &&
                  todayGroups[i + 1]?.kind === 'strip' &&
                  (todayGroups[i + 1] as { keys: readonly string[] }).keys.includes('Sunrise'),
              )
            ),
        ).length
      : 0,
    // A banner's height is its own; this is a notice's usual size. And
    // Ramadan's rows under the Quran door, which the budget did not know
    // about: with them counted the page drops a tier — a smaller hero —
    // before the Suhoor row goes under the fold.
    // The Suhoor / Iftar row is the hero's words now; the row is on the
    // page only as an odd night's (RamadanCountdownCard, `nightOnly`).
    extra: (bannerInFlow ? 72 : 0) + (minimal ? 0 : ramadanRowsHeight({ ...ramadanShown, question: 0, countdown: false, night: false }, fontScale)),
  };
  const tier: HomeTier = budgeted ? pickHomeTier(budgetInput) : 'comfortable';

  return (
    <View style={styles.homeRoot} onLayout={onRootLayout}>
      {/* Mac Catalyst: the app's top bar — wordmark leading, location chip
          trailing — ABOVE the scroll view, not inside it.

          Not the navigation bar, which is what a Mac would normally use: on
          Catalyst it is transparent and sits inside the window's title-bar
          DRAG REGION, where clicks were intermittently swallowed as window
          drags. That is why the chip left the header in the first place.

          Not a row of content either, which is where it went instead. Two
          things went wrong there, both only at some window sizes, which is
          what made them look like ghosts. The dashboard zooms itself with a
          centred `transform: scale`, and a transform does not change layout
          — so past ~1.1x the cards painted straight over the row above them
          and the bar disappeared. And the dashboard's content is CENTRED
          vertically to fill the window, which carried the bar down with it:
          a title bar sitting two thirds of the way down the window
          (reported 2026-08-24, both).

          Above the ScrollView it is chrome: pinned to the top, spanning the
          window rather than the card column, and unaffected by any zoom —
          held clear of the window's own title bar by `macTopBarInset`. */}
      {desktopLayout ? (
        <>
          <View style={[styles.macTopBar, { paddingTop: macTopBarInset, paddingHorizontal: page.gutter }]}>
            <MihrabHeaderTitle />
            <HomeHeaderControls />
          </View>
          {/* What is playing and downloading, which every other screen gets
              from the navigator's layout. Here it has to start BELOW the
              top bar above, so the layout's copy stands down for this tab
              on the Mac and in the browser (`TopActivity`). A line of no
              height to hang from: it takes no room from the page. */}
          <View style={styles.activityAnchor}>
            <TopActivity top={0} />
          </View>
        </>
      ) : null}
    <BarFadeContext.Provider value={barFade}>
    <PullToRefreshFrame
      store={pull}
      enabled={pullEnabled}
      top={pullInset}>
    <ScrollView
      ref={scrollRef}
      // The phone tracks the offset for the status band; everywhere else
      // the tab bar's own handler is all there is to run. The pull needs
      // to know one thing from the same event — whether the page is at
      // the top — because a drag down anywhere else is an ordinary
      // scroll and must be left alone.
      onScroll={e => {
        noteScrollTop(e.nativeEvent.contentOffset.y);
        pull.onScroll(e);
        if (!isDashboard && !desktopLayout) onScroll(e);
        else tabBarScroll.onScroll?.(e);
      }}
      scrollEventThrottle={16}
      // Minimal: the page fits, and a drag up on it opens the day's times
      // (TodayCard's pan) — a scroll view that still took the drag would
      // have it. The pull to refresh is its own handler, and keeps working.
      scrollEnabled={!minimal}
      onLayout={onScrollLayout}
      style={[styles.scroll, { backgroundColor: palette.bg }]}
      contentContainerStyle={[
        styles.scrollContent,
        // The phone's hero runs edge to edge; the rows pad themselves.
        !isDashboard && !desktopLayout && styles.scrollContentBleed,
        // Roomy: the content is a block in the middle of the page rather
        // than a page-height column.
        isRoomy && styles.scrollContentRoomy,
        // The month under it makes the page longer than the screen, so it
        // starts at the top rather than standing in the middle: clear of
        // the status bar by itself.
        isRoomy && { paddingTop: insets.top + SPACING.md },
        // Tabletop: from the top, so the hero's foot can be placed on the hinge.
        tabletop && styles.scrollContentTop,
        // Breathing room under the last card — and NOTHING for the tab
        // bar or the safe area. The bar is in flow, so the scroll view
        // already ends above it, and the bar's own bottom margin already
        // spends `insets.bottom`. Adding it here as well cost ~54pt of
        // dead air at the foot of the page, which on iPad was most of
        // the reason the dashboard overflowed and had to scroll at all.
        // Minimal: nothing under the hero — its sky runs on under the dots.
        // A budgeted page's foot is the budget's (FOOT_GAP), so the sum
        // the tier was picked by is the page's height.
        { paddingBottom: minimal ? 0 : (budgeted ? FOOT_GAP[tier] : SPACING.xl) + tabBarInset },
        // Beside a vertical bar: only clear of the home indicator (no bar
        // along the bottom then). The column is kept clear inside:
        // TodayCard pads the hero's content and the table, and the sky
        // runs under it. Anything more was a band of nothing under the
        // last card — the hero grows into that room instead.
        vbarPad && { paddingBottom: Math.max(insets.bottom, SPACING.md) },
        // The wide page keeps its own edge, and a zoomed one that is
        // shorter than the window stands in its middle.
        isWidePage && { paddingHorizontal: page.gutter, paddingTop: page.gap, paddingBottom: page.gap + tabBarInset },
        isWidePage && dashScale > 1 && styles.scrollContentDash,
      ]}
      // On the phone the hero clears the status bar itself; letting iOS add
      // the inset too would push the sky down by a status bar.
      contentInsetAdjustmentBehavior={!isDashboard && !isMacCatalyst ? 'never' : 'automatic'}>
      {/* gap must live INSIDE CenteredColumn: the wrapper collapses all
          cards into one child of the scroll container, so the container's
          own gap: SPACING.md stopped separating them (2.7.36 regression — the
          carousel dots overlapped the day table and the Quran button). */}
      <CenteredColumn
        maxWidth={isWidePage ? page.width : book || wideInset > 0 ? screenWidth : undefined}
        style={[
          styles.homeColumn,
          !isDashboard && !desktopLayout && !isRoomy && styles.fillColumn,
        ]}
        // Both wrappers: on a wide-but-not-dashboard window (a tablet held
        // upright) the column is capped and gets an inner View, and the
        // hero can only grow to the page's foot if that one grows too —
        // which is exactly what a roomy page must NOT do.
        innerStyle={[
          styles.homeColumn,
          !isDashboard && !desktopLayout && !isRoomy && styles.fillColumn,
        ]}>
      {/* A banner is the FIRST thing on the page, and on a phone the page
          runs to the top edge — so without this the notice was drawn
          through the clock and behind the camera. It takes the status
          bar's height as padding and the bar's glyphs go back to the
          page's own ink, because with a banner up there the sky is no
          longer what the clock sits on (see `bannerAbove` below). */}
      {/* Held as a book, the notices keep to the day's page too. Mounted
          only when a notice is drawn: the column has a gap, and an empty
          wrapper above the hero still took it — a strip of page colour
          across the top of the screen, above the sky. Beside the Duo's
          vertical bar they keep clear of it, as the rest of the page does:
          a notice running under the bar lost its Dismiss to it. */}
      {permissionBannersShown({
        usingLocalFallback: state.usingLocalFallback ?? false,
        exactAlarmDenied,
        notifPermDenied,
        fullScreenBlocked,
        timezoneShift,
        methodNote,
        zoneNote,
        locationNote,
        ramadanNote,
        oddNightNote,
      }) && !floatBanners ? (
        <View
          style={
            book
              ? { width: Math.max(0, book.left - HOME_SCREEN_PADDING * 2) }
              : [wideInset > 0 ? { paddingHorizontal: wideInset } : undefined, vbarPad]
          }>
          <PermissionBanners
            usingLocalFallback={state.usingLocalFallback ?? false}
            exactAlarmDenied={exactAlarmDenied}
            notifPermDenied={notifPermDenied}
            fullScreenBlocked={fullScreenBlocked}
            onRetryFetch={retry}
            timezoneShift={timezoneShift}
            methodNote={methodNote}
            onDismissMethodNote={dismissMethodNote}
            zoneNote={zoneNote}
            onDismissZoneNote={dismissZoneNote}
            locationNote={locationNote}
            onRetryLocation={retryLocation}
            ramadanNote={ramadanNote}
            oddNightNote={oddNightNote}
            onDismissTimezoneShift={() => {
              // Both halves: the module stops offering it to the next load,
              // and this screen stops drawing it now.
              clearTimezoneShiftNotice();
              setTzNoticeDismissedAt(timezoneShift?.at ?? Date.now());
            }}
            topInset={
              !isDashboard && !desktopLayout && !isRoomy && bannerInFlow ? insets.top : 0
            }
          />
        </View>
      ) : null}


      {(() => {
        // One card: countdown → day strip → times → month link (2a). The
        // hero and the table were the same data at two sizes, and the day
        // switcher was six invisible dots between them.
        // Phones: the hero runs to the top of the screen under the status
        // bar and carries the location chip; the tab's header is hidden.
        // The dashboard (iPad/Mac) keeps its card and its header.
        const fullBleed = !isDashboard && !desktopLayout;
        const ramadanRows = (bare: boolean) => (
          // Its countdown and its time are read on the phone's clock. The
          // question row above it ("Has Ramadan been announced?") draws
          // nothing outside its two evenings and the day after the 29th.
          // `bare`: rows of the phone's page, like the Quran door; cards
          // on the dashboard and the book.
          <>
            {/* The odd nights: the offer of the reminder as the last ten
                approach, and the night itself from its Maghrib. */}
            {bare ? null : <OddNightRows today={phoneView?.today ?? state.today} />}
            {/* The phone's hero says Suhoor, Iftar and the odd night
                (HeroNightChip); the card is the dashboard's and the book's. */}
            {bare ? null : (
              <RamadanCountdownCard
                today={phoneView?.today ?? state.today}
                tomorrow={phoneView ? phoneView.tomorrow : state.tomorrow}
              />
            )}
          </>
        );
        const ramadanCard = ramadanRows(false);
        const quranShortcut = (
          <QuranCard
            onOpenAt={handleOpenQuranAt}
            onOpenQuran={handleOpenQuran}
            onOpenHifz={handleOpenHifz}
            // The phone's door sits on the page under the table, in the
            // rows' own grammar; the dashboard and the book keep the card.
            bare={fullBleed}
            dense={tier === 'compact'}
          />
        );
        // Beside the day only — the dashboard's column and the book's second
        // page — never under it on a phone (HadithOfDayCard has why).
        const hadithOfDay = (
          <ErrorBoundary label="HadithOfDayCard">
            <HadithOfDayCard day={new Date().toDateString()} />
          </ErrorBoundary>
        );
        const toolsGrid = <TodaySummary onOpenLog={handleOpenLog} />;
        const practiceCard = settings.showPracticeOnHome ? (
          <ErrorBoundary label="PracticeCard">
            <PracticeCard />
          </ErrorBoundary>
        ) : null;

        // The wide page's cards, in reading order: what to open, the day's
        // two readings, the record of the day, and Ramadan's in its season.
        const today = new Date().toDateString();
        // The whole month, further down the page: a computer's, a browser's
        // and a tablet's Today. A phone's ends where its screen does.
        const month = isWidePage || isRoomy || (Platform.OS === 'ios' && Platform.isPad && !minimal && !book && screenWidth >= BREAKPOINT_REGULAR) ? (
          <ErrorBoundary label="MonthOnToday">
            <MonthOnToday day={today} stamp={JSON.stringify(view.table.week)} />
          </ErrorBoundary>
        ) : null;
        const wideCards: (WideCard<ReactNode> | null)[] = isWidePage
          ? [
              ramadanShown.countdown || ramadanShown.night || ramadanShown.question > 0
                ? { weight: 90, card: <View key="ramadan" style={styles.wideStack}>{ramadanCard}</View> }
                : null,
              { weight: 70, card: <View key="quran">{quranShortcut}</View> },
              {
                weight: 240,
                card: (
                  <ErrorBoundary key="ayah" label="AyahOfDayCard">
                    <AyahOfDayCard day={today} />
                  </ErrorBoundary>
                ),
              },
              {
                weight: 130,
                card: (
                  <ErrorBoundary key="hadith" label="HadithOfDayCard">
                    <HadithOfDayCard day={today} offer />
                  </ErrorBoundary>
                ),
              },
              {
                weight: 180,
                card: (
                  <ErrorBoundary key="log" label="LogCard">
                    <LogCard onOpenLog={handleOpenLog} />
                  </ErrorBoundary>
                ),
              },
            ]
          : [];
        // Beside the times, the first of the columns being the times' own.
        const besideTimes = page.sides > 0 ? dealCards(wideCards, page.sides + 1, WIDE_TABLE_GUESS) : [];
        const dayTable = (
          <TodayCard
            week={view.table.week}
            past={view.table.past}
            // The raw day, Sunrise included whatever the rows say: the sky
            // needs it to know where dawn ends.
            skyTimings={state.phase === 'ready' ? state.today : undefined}
            dayClock={state.phase === 'ready' ? state.clock : undefined}
            latitude={readyLat}
            longitude={readyLng}
            nextInfo={nextInfo}
            resetKey={carouselResetKey}
            getDayLabel={getDayLabel}
            getDayDate={getDayDate}
            getHijriDate={getHijriDate}
            getWeekday={getWeekday}
            onOpenMonth={handleOpenMonth}
            qiblaBearing={qiblaBearing}
            onOpenQibla={handleOpenQibla}
            onHelpMihrab={settings.showHelpMihrabOnHome ? handleOpenHelpMihrab : undefined}
            onOpenSettings={handleOpenSettings}
            minimal={minimal}
            footer={minimalFooter}
            captionLead={minimal ? minimalCaptionLead : heroLead}
            heroNight={heroNight}
            onFooterPress={minimal && oddNight != null ? openNightDua : undefined}
            suhoorEndsAt={suhoorEndsAt}
            iqamahWait={iqamahWait}
            footInset={tabBarInset}
            placeLabel={minimal && locationLabel ? cityOf(locationLabel) : undefined}
            timesSource={minimalSource}
            onOpenPlace={() => navigation.navigate('SettingsLocation', { highlight: 'savedLocations' })}
            wide={
              isWidePage
                ? {
                    page,
                    under: besideTimes[0]?.length ? besideTimes[0] : null,
                    sides: besideTimes.slice(1).map((column, i) => (
                      <View key={i} style={[styles.wideColumn, { gap: page.gap }]}>{column}</View>
                    )),
                  }
                : undefined
            }
            fullBleed={fullBleed}
            roomy={isRoomy}
            tier={tier}
            daruriBelow={daruriBelow}
            onDaruriWrap={onDaruriWrap}
            heroHeight={tabletopHeroHeight}
            sideInset={wideInset}
            // The hero is under the status bar only when nothing is above
            // it. A permission banner takes that place, and takes the
            // inset and the bar's ink with it.
            bannerAbove={bannerInFlow}
            renderLocation={
              fullBleed
                ? (ink, column) => (
                    <LocationChip
                      compactHeader
                      column={column}
                      ink={ink}
                      onAddLocation={() =>
                        navigation.navigate('SettingsLocation', {
                          highlight: 'savedLocations',
                          activateOnAdd: true,
                        })
                      }
                    />
                  )
                : undefined
            }
          />
        );

        if (isWidePage) {
          return (
            // transform-scale zoom: layout stays at the page's own size (so
            // the carousel paging math is untouched); the rendered
            // result grows around the centered box to fill the window.
            <View
              onLayout={onDashRowLayout}
              style={[
                { gap: page.gap },
                dashScale > 1 && {
                  transform: [{ scale: dashScale }],
                  // What the scale paints outside the box — see dashOverflow.
                  marginVertical: dashOverflow,
                },
              ]}>
              {dayTable}
              {page.sides === 0 ? (
                <View style={[styles.wideBelow, { gap: page.gap }]}>
                  {dealCards(wideCards, page.below).map((column, i) => (
                    <View key={i} style={[styles.wideColumn, { gap: page.gap }]}>{column}</View>
                  ))}
                </View>
              ) : null}
              {month}
            </View>
          );
        }
        /**
         * THE PHONE SHOWS WHAT IT NEEDS AND NO MORE.
         *
         * The hero, the strip and the day's times fit the screen without
         * scrolling — that is the whole design of the page (the way
         * Pillars does it). What used to follow them below the fold has
         * gone where it is looked for: the times source and the data
         * statistics to Settings → Prayer times, the day's practice
         * summary and the graph to the Log tab (which is theirs). The
         * Quran shortcut — continue reading, or start, or the khatmah's
         * next page — stays, because it fits under the table and is the
         * one thing on this page that is not about the times. The
         * Ramadan countdown stays in its season. The dashboard has the
         * room and keeps its side column.
         */
        if (book) {
          // Two pages of a book: the gutter is the hinge, plus the screen's
          // own gutter either side of it. `row` mirrors in right-to-left
          // languages, and the hinge is in the middle, so the day lands on
          // the first page either way.
          const pad = HOME_SCREEN_PADDING;
          return (
            <View style={[styles.bookRow, { gap: book.right - book.left + pad * 2 }]}>
              <View style={{ width: Math.max(0, book.left - pad * 2), gap: SPACING.md }}>
                {dayTable}
              </View>
              <View style={styles.dashSide}>
                {quranShortcut}
                {hadithOfDay}
                {toolsGrid}
                {practiceCard}
                {ramadanCard}
              </View>
            </View>
          );
        }
        return (
          <>
            <View
              ref={tableWrapRef}
              onLayout={tabletop ? measureTable : undefined}
              style={isRoomy ? undefined : styles.fillColumn}>
              {dayTable}
            </View>
            <View
              style={[
                styles.belowHero,
                tier === 'compact' && styles.belowHeroCompact,
                fullBleed && styles.belowHeroFlush,
                vbarPad,
                wideInset > 0 && { marginHorizontal: wideInset },
              ]}>
              {/* Minimal: the page is the hero; the Quran door is on its
                  own tab, and Ramadan's countdown waits for the full page. */}
              {minimal ? null : quranShortcut}
              {minimal ? null : ramadanRows(fullBleed)}
            </View>
            {month ? <View style={styles.monthBelow}>{month}</View> : null}
          </>
        );
      })()}
      </CenteredColumn>


      <HomeFeaturesOffer
        ready={
          hydrated &&
          settings.onboardingComplete &&
          changelogSince === null &&
          !changelogShown
        }
      />
      <SkyThemeOffer
        ready={
          hydrated &&
          settings.onboardingComplete &&
          changelogSince === null &&
          !changelogShown
        }
      />
      <InstagramOffer
        ready={
          hydrated &&
          settings.onboardingComplete &&
          changelogSince === null &&
          !changelogShown
        }
      />
      <WebBookmarkOffer
        ready={
          hydrated &&
          settings.onboardingComplete &&
          changelogSince === null &&
          !changelogShown
        }
      />
      <ChangelogSheet
        visible={changelogSince !== null}
        since={changelogSince}
        onClose={() => setChangelogSince(null)}
      />
    </ScrollView>
    </PullToRefreshFrame>
    </BarFadeContext.Provider>
    {/* Over the page, and only on the phone's full-bleed hero: the
        dashboard's card does not run under the status bar. */}
    {!isDashboard && !desktopLayout && !bannerInFlow ? (
      <HomeStatusBand
        scrollY={scrollY}
        insetTop={insets.top}
        pageColor={solidColor(palette, 'bg')}
      />
    ) : null}
    {/* The notices, over the page (see `floatBanners`): cards under the
        status bar, clear of the screen's edges, the page untouched under
        them and still scrolling past their sides. */}
    {floatBanners && hasBanner ? (
      <View
        pointerEvents="box-none"
        style={[
          styles.floatingNotices,
          { top: insets.top + SPACING.xs },
          // Beside the Duo's vertical bar the cards end where the page does,
          // clear of the column: running under it, a notice's Dismiss was
          // drawn under the camera and the bar's clock. Off the Duo, as it was.
          vbar
            ? vbar.side === 'right'
              ? { right: HOME_SCREEN_PADDING + vbar.width } // rtl-safe: the vertical bar is on a physical side
              : { left: HOME_SCREEN_PADDING + vbar.width } // rtl-safe: the vertical bar is on a physical side
            : null,
        ]}>
        <PermissionBanners
          floating
          usingLocalFallback={state.usingLocalFallback ?? false}
          exactAlarmDenied={exactAlarmDenied}
          notifPermDenied={notifPermDenied}
          fullScreenBlocked={fullScreenBlocked}
          onRetryFetch={retry}
          timezoneShift={timezoneShift}
          methodNote={methodNote}
          onDismissMethodNote={dismissMethodNote}
          zoneNote={zoneNote}
          onDismissZoneNote={dismissZoneNote}
          locationNote={locationNote}
          onRetryLocation={retryLocation}
          ramadanNote={ramadanNote}
          oddNightNote={oddNightNote}
          onDismissTimezoneShift={() => {
            clearTimezoneShiftNotice();
            setTzNoticeDismissedAt(timezoneShift?.at ?? Date.now());
          }}
        />
      </View>
    ) : null}
    {/* Ramadan's question, opened from its notice (`ramadanNote`). */}
    <RamadanChoiceSheet {...ramadanQ.sheet} />
    {/* The odd-nights offer on the phone: a notice, and its sheet from here. */}
    {!isDashboard && !desktopLayout ? (
      <OddNightRows bare notice={onOddAsk} today={phoneView?.today ?? state.today} />
    ) : null}
    {/* Draws nothing but on the days of Eid, once (T9) — in every layout. */}
    <EidScreenHost />
    </View>
  );
}

const styles = StyleSheet.create({
  // The notices over the page (the phone): under the status bar, clear of the edges, above everything on the page.
  floatingNotices: {
    position: 'absolute',
    left: HOME_SCREEN_PADDING,
    right: HOME_SCREEN_PADDING,
    gap: SPACING.sm,
    zIndex: 30,
    elevation: 30,
  },
  // The wide page's columns of cards, beside the times or under them.
  wideColumn: { flex: 1, minWidth: 0 },
  wideStack: { gap: SPACING.md },
  wideBelow: { flexDirection: 'row', alignItems: 'flex-start' },
  // A foldable held as a book — see `book` above.
  bookRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  monthBelow: { paddingHorizontal: HOME_SCREEN_PADDING, paddingTop: SPACING.md },
  scrollContentTop: { justifyContent: 'flex-start' },
  dashSide: {
    flex: 1,
    gap: SPACING.md,
  },
  homeRoot: { flex: 1 },
  // Mac Catalyst top bar (see the render site). `row` + `space-between`
  // rather than fixed corners, so Arabic and the other right-to-left
  // languages get the mirror of this and not the same arrangement: the
  // wordmark takes the leading edge either way.
  //
  // It spans the WINDOW, not the card column: this is the navigation bar's
  // job, and a bar that stops where the cards stop is a row, not chrome.
  // Padded to the screen's own gutter so the wordmark lines up with the
  // left edge of the cards underneath it at the widths where they meet it.
  activityAnchor: { height: 0, zIndex: 3 },
  macTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: HOME_SCREEN_PADDING,
    // paddingTop is `macTopBarInset`, applied at the render site: it depends
    // on the window's title-bar band, which is not a constant.
    paddingBottom: SPACING.sm,
    minHeight: 34,
  },
  scroll: { flex: 1 },
  // Inter-card rhythm for BOTH CenteredColumn variants (compact uses the
  // outer `style`, wide uses the capped inner column).
  homeColumn: { gap: SPACING.md },
  scrollContent: {
    padding: HOME_SCREEN_PADDING,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  // The phone: the page is the viewport. The column grows to fill it and
  // the hero takes whatever the table and the shortcut leave, so the sky
  // ends where the tab bar begins rather than above a band of nothing.
  scrollContentBleed: { paddingTop: 0, paddingHorizontal: 0, flexGrow: 1 },
  // Ramadan's rows in Minimal's times sheet: their own edge-to-edge margin
  // was cut for the page's padding, and the sheet's is wider.
  // Grow, never shrink under the content — see TodayCard's `cardBleed`.
  fillColumn: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto' },
  belowHero: { paddingHorizontal: HOME_SCREEN_PADDING, gap: SPACING.md },
  belowHeroCompact: { marginTop: -SPACING.xs, gap: SPACING.sm },
  // The phone's page: the door's hairline closes the table the way a row's
  // does, directly under the last row's own padding. The scroll content's
  // gap between its children put a second, empty 12 under Isha.
  // …and no gap between the door and the Ramadan rows under it: each is a
  // row with its own hairline, and a gap would float them apart.
  belowHeroFlush: { marginTop: -SPACING.md, gap: 0 },
  // Dashboard: let the content grow to the viewport and center it
  // vertically when shorter (§B1 — kills the dead bottom half).
  scrollContentDash: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  // Same idea as the dashboard's, for a tablet held upright: the day is a
  // block centred in the page, with air above and below it.
  scrollContentRoomy: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: SPACING.xl,
  },
});
