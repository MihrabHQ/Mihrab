/**
 * Home's single "today" card (design review 2a).
 *
 * Replaces four floating slabs — hero, day table, carousel dots, month link —
 * with one object, in the order a person actually reads it:
 *
 *   how long have I got  →  which day am I looking at  →  the times
 *
 * That ordering is the whole point of the change. The old hero answered the
 * wrong question (64pt "12:59", a 14pt "in 3h 24m" pill) and then the table
 * repeated the same prayer one row down; the day switcher was six 6-px dots
 * wedged between two cards, which nobody swipes because they cannot see its
 * edge.
 *
 * The hero adapts rather than lies: a countdown only means something for
 * today, so on any other day that slot becomes the date, the hijri date and
 * the day's first prayer — same position, honest content. For the same
 * reason the next-prayer highlight and its rail appear only on today; on
 * Saturday nothing is next, so nothing is emphasised.
 *
 * Both gestures drive one selection: tap a chip, or swipe the card body the
 * way the carousel used to work.
 */
import { useWebScrollSettle } from '../../hooks/useWebScrollSettle';
import { useMinimalOffered } from '../../settings/useMinimalOffered';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Platform,
  Pressable,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type HostInstance,
} from 'react-native';
import { useWindowSize } from '../../responsive/windowSize';
import { MinimalGlyph } from './MinimalGlyph';
import { useTranslation } from 'react-i18next';
import { ConfirmModal } from '../../components/ConfirmModal';
import { applySettingsAndRestart } from '../../settings/applyAndRestart';
import { useIsOnScreen } from '../../hooks/useIsActive';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { useLaunchRunActive } from '../../boot/launchWarp';
import { holdLaunchSnapshot, setLaunchRunWanted } from '../../native/LaunchSnapshot';
import { registerPoseHero } from '../../boot/poseHero';
import { useAppPalette } from '../../hooks/useAppPalette';
import { useClockFormatter } from '../../hooks/useClockFormatter';
import { usePrayerSettings, usePrayerSettingsNow } from '../../context/PrayerSettingsContext';
import { GlassSurface } from '../../components/GlassSurface';
import { cardEdgeStyle } from '../../theme/chrome';
import { TITLE_BAND_MAX_FONT_SCALE } from '../../theme/textScale';
import {
  DISPLAY_ORDER,
  OPTIONAL_TIME_KEYS,
  displayRowsFor,
  groupDayRows,
  type DisplayPrayerKey,
} from '../../types/prayer';
import {
  DARURI_CONFIDENCE,
  DARURI_KEYS,
  daruriRowState,
  type DaruriKey,
} from '../../prayer/daruriTimes';
import type { TimingsMap } from '../../types/prayer';
import { addDays, eventAt, onClock, onDeviceClock, startOfLocalDay } from '../../utils/prayerTimes';
import { isRtlLanguage } from '../../i18n/layoutDirection';
import { desktopLayout } from '../../responsive/breakpoints';
import {
  isSalah,
  quickLogPhase,
  useQuickLog,
  type PassedPrayerAnswer,
} from '../../journal/quickLog';
import type { JournalPrayer } from '../../journal/journal';
import { JAM_PARTNER, jamOfferAfter } from '../../journal/jam';
import { useJamOffer } from '../../journal/useJamOffer';
import { dayKey, usePracticeHistory } from '../../practice/practiceStore';
import { useExcusedFlow } from '../log/useExcusedFlow';
import { LogPassedPrayerSheet } from './LogPassedPrayerSheet';
import { useFastCheck } from './useFastCheck';
import {
  PanGestureHandler
} from 'react-native-gesture-handler';
import {
  TodayTimesSheet,
  type TimesSheetDay,
  type TimesSheetRow,
} from './TodayTimesSheet';
import { type SkyInkColors } from './skyModel';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVerticalBarActions, useVerticalBar } from '../../native/VerticalBar';
import { QiblaChip } from './QiblaChip';
import { HelpMihrabChip } from './HelpMihrabChip';
import { TilawahToggle } from './tilawah/TilawahToggle';
import { useSideBarUp } from '../../responsive/wideLayout';
import { SettingsChip } from './SettingsChip';
import { FindChip } from '../find/FindDoors';
import { ExtraTimesStrip } from './ExtraTimesStrip';
import { PrayerRow } from './PrayerRow';
import {
  clearNextAlertOverride,
} from '../../notifications/adhanMute';
import { clearNativeAlertOverride } from '../../native/MihrabLiveActivity';
import { HOME_TABLE_RADIUS } from './tokens';
import { WIDE_TABLE_GUESS, wideHeroHeight } from './widePage';
import { SPACING } from '../../theme/tokens';
import { PLAIN_SIDE } from './plainHero';
import { currentFontScale, HELP_CHIP_MAX_FONT_SCALE, HERO_FOOT_PAD, type HomeTier } from './homeBudget';
import { VerticalBarActionsBand } from '../../navigation/VerticalTabBar';

import { HeroToday, IQAMAH_WAIT, ISHA_ENDS, SUHOOR_ENDS } from './HeroToday';
import { styles } from './todayCardStyles';
import { useConst } from '../../hooks/useConst';
import { useRenderClock } from '../../hooks/useRenderClock';
import { LIST_LAID_OUT_LTR } from '../../utils/listLayout';
import { Chevron, DayBarSlot, MonthGlyph, type TodayCardProps } from './todayCardParts';
import { useSwipeUp } from './useSwipeUp';
import { useRowLog } from './useRowLog';
import { useLogMore } from './useLogMore';
import { LogMoreSheet } from './LogMoreSheet';
import { dayAt as sunnahDayAt, fieldFor, SUNNAH_UNITS } from '../../journal/sunnah';
import { useAlertModes } from './useAlertModes';
import { useDayPager } from './useDayPager';
import { useTableHeight } from './useTableHeight';
import { useSpentDay } from './useSpentDay';

export { type TodayCardProps } from './todayCardParts';

// The launch run's steps, for the onboarding preview and the tests.
export { SKY_RUN_KEYFRAMES_MAX, SKY_RUN_STEPS } from './HeroToday';

/**
 * The countdown half of the hero, isolated so the clock tick re-renders one
 * small component instead of the strip and eight rows with it — the same
 * containment `NextPrayerCard` was built for.
 *
 * ── WHY IT TICKS EVERY SECOND, AND ONLY WHEN LOOKED AT ────────────────
 *
 * It used to tick every thirty, which is all minutes need. Seconds are
 * shown now, so the interval has to match them — and a second-by-second
 * setState on a tab nobody is looking at is a wake-up per second for
 * nothing. The interval exists only while this screen has focus, and the
 * clock is re-read on the way back in so the number is never stale for a
 * frame.
 */
const noop = () => {};

/** The live page's name on Android: the kept picture fades in the frame a view called this is first drawn in (LaunchSnapshot.kt). */
const LIVE_TODAY_ID = 'mihrab-today';


function TodayCardImpl({
  week,
  past,
  nextInfo,
  resetKey,
  getDayLabel,
  getDayDate,
  getHijriDate,
  getWeekday,
  onOpenMonth,
  qiblaBearing,
  onOpenQibla,
  onHelpMihrab,
  onTilawah,
  onOpenSettings,
  fullBleed = false,
  bannerAbove = false,
  roomy = false,
  wide,
  tier = 'comfortable',
  daruriBelow = false,
  onDaruriWrap,
  heroHeight,
  sideInset = 0,
  renderLocation,
  skyTimings,
  latitude,
  longitude,
  dayClock,
  minimal: minimalWanted = false,
  footer,
  footInset = 0,
  placeLabel,
  onOpenPlace,
  timesSource,
  onFooterPress,
  captionLead,
  heroNight,
  suhoorEndsAt,
  iqamahWait,
  timesSheetExtra,
}: TodayCardProps) {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — currentFontScale() (PixelRatio.getFontScale); quickLogPhase() (new Date()); daruriRowState() (new Date())
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  // The time as of this render, as a value the React Compiler sees change
  // (hooks/useRenderClock.ts): the clock read here directly is kept stale.
  const renderClock = useRenderClock();
  // Only the phone's full-bleed page has a minimal face; the dashboard
  // and the book keep their cards.
  const minimal = minimalWanted && fullBleed && !roomy;
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const clock = useClockFormatter();
  const { settings, updateSettings } = usePrayerSettings(
    'todayTurn', 'notificationsEnabled', 'prayerAlertModes', 'notificationSound', 'ramadanConfirmEdges', 'hijriUserMonthStarts', 'launchAnimation', 'showDataStats', 'useSystemDynamicTheme', 'minimalUi', 'appearance', 'skyVariant', 'heroLook',
    'ishraqEnabled',
    'ishraqRule',
  );
  const settingsNow = usePrayerSettingsNow();
  // The day bar's shortcut into Minimal: not on the Mac, nor beside an
  // iPhone's vertical bar, where Minimal stands down (useMinimalOffered).
  const minimalOffered = useMinimalOffered();
  /**
   * The prayer the user aimed the countdown at, or null for "whatever is
   * next".
   *
   * Null is not the same as pointing it at the next prayer: the next prayer
   * moves on its own, and someone who never chose should keep getting the
   * one that moves.
   */
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const rtl = isRtlLanguage(i18n.language);
  /**
   * What the page's measured sizes depend on, as one key for the sizes
   * kept from launch to launch (todayLayoutMemory.ts): the layout, the
   * window and its insets, the system text size, the language (an Arabic
   * line is taller than a Latin one), and the rows the day has. A launch
   * whose key matches the last opens on the sizes it settled on; one that
   * does not measures afresh.
   */
  const layoutWindow = useWindowSize();
  const layoutInsets = useSafeAreaInsets();
  const layoutToday: TimingsMap = week[0] ?? ({} as TimingsMap);
  const layoutRows = DISPLAY_ORDER.filter(key => layoutToday[key]);
  const layoutDaruri = DISPLAY_ORDER.filter(key => layoutToday[`${key}Daruri` as keyof TimingsMap]);
  const layoutKey = fullBleed
    ? [
        minimal ? 'minimal' : 'full',
        roomy ? 'roomy' : tier,
        `${Math.round(layoutWindow.width)}x${Math.round(layoutWindow.height)}`,
        `${Math.round(layoutInsets.top)}/${Math.round(layoutInsets.bottom)}`,
        currentFontScale().toFixed(2),
        i18n.language,
        bannerAbove ? 'b' : '',
        `${sideInset}/${footInset}`,
        layoutRows.join(','),
        layoutDaruri.join(','),
      ].join('|')
    : undefined;
  // Minimal: the day's times, in a sheet, on the day it is turned to —
  // today when opened, a day behind or ahead by its chevrons.
  const [timesOpen, setTimesOpen] = useState(false);
  // The layout shortcut's change, awaiting the confirm Settings asks with:
  // on Android a change of layout is a restart (settings/applyAndRestart.ts),
  // and a shortcut that did it in place left the app on the navigator
  // Fabric does not survive being traded. Elsewhere, at once.
  const [pendingLayout, setPendingLayout] = useState<boolean | null>(null);
  const switchLayout = (on: boolean) => {
    if (Platform.OS === 'android') setPendingLayout(on);
    else updateSettings({ minimalUi: on });
  };
  const [sheetOffset, setSheetOffset] = useState(0);
  // The day the sheet opens on: the one the full page's table is on —
  // tomorrow once today has nothing left in it (`landing`, below). The
  // countdown turns to tomorrow's Fajr the moment the day's last time
  // passes, and the sheet opened on today all evening: the page counting
  // to 05:07 over a sheet whose Fajr said 05:05.
  const landingRef = useRef(0);
  const onOpenTimes = useCallback(() => {
    setSheetOffset(landingRef.current);
    setTimesOpen(true);
  }, []);
  const onCloseTimes = useCallback(() => setTimesOpen(false), []);
  // The sheet's rise, 0..1, owned here so the page recedes with it — and
  // so a drag up on the page can start the retreat before the sheet is
  // there (MinimalSheet).
  const sheetProgress = useConst(() => new Animated.Value(0));
  // The turn of the face.
  // An aim outlives the face it was taken on: the full page's rows aim
  // the countdown (`aimAt`), and the eyebrow says "· chosen" with a tap to
  // let it go. Minimal has neither — its sheet's rows log, they do not
  // aim — so an aim taken on the full page and carried into Minimal
  // would count to a prayer the page never says it chose, with no way
  // back but waiting for it. The turn to Minimal lets the aim go.
  // The other way, the sheet goes with the face it belongs to, and the
  // rise it owns is put back at rest: left at 1 (Minimal turned off from
  // the sheet's own door), the next Minimal page came up receded.
  useEffect(() => {
    if (minimal) {
      setChosenKey(null);
    } else {
      setTimesOpen(false);
      sheetProgress.stopAnimation();
      sheetProgress.setValue(0);
    }
  }, [minimal, sheetProgress]);
  // The sheet goes with Today. It is a Modal — on Android a window of its
  // own, over everything — so it stayed up over the Month page and the
  // Qibla its own buttons open, and over whichever tab a swipe or a dot
  // turned to from under it, taking the taps meant for that page. Focus
  // alone, not the foreground: the app put away and brought back keeps
  // the sheet it had.
  const todayFocused = useIsOnScreen();
  useEffect(() => {
    if (!todayFocused) setTimesOpen(false);
  }, [todayFocused]);
  const lastSheetRows = useRef<TimesSheetRow[]>([]);
  const lastSheetDays = useRef<TimesSheetDay[]>([]);
  const reduceMotion = useReduceMotion();

  /**
   * The pages, in the order they are swiped: the past, oldest first, then
   * today and the week ahead. `selected` is an OFFSET from today — negative
   * behind it — so every rule below that says "offset === 0" still means
   * today; only the pager translates between offsets and page indices.
   */
  const pastDays = useMemo(() => past ?? [], [past]);
  const pages = useMemo(
    () => pastDays.slice().reverse().concat(week),
    [pastDays, week],
  );
  const pagesReversed = useMemo(() => pages.slice().reverse(), [pages]);
  const todayIndex = pastDays.length;
  const dayAt = useCallback(
    (offset: number): TimingsMap | undefined =>
      offset < 0 ? pastDays[-offset - 1] : week[offset],
    [pastDays, week],
  );

  /**
   * ── THE DAY THE CARD LANDS ON ─────────────────────────────────────
   *
   * Today, until today is over, and then tomorrow.
   *
   * The hero has always done this: the countdown looks at tomorrow too, so
   * the instant Ishāʾ passes it is pointed at tomorrow's Fajr. The table
   * was not, and stayed on the calendar day until midnight — so for the
   * whole evening the top of the screen counted down to a time the rows
   * beneath it did not contain, and the times anyone would actually plan
   * around were a swipe away with nothing saying so.
   *
   * "Over" is the LAST row of the card, which is not always Ishāʾ — with
   * #14's toggle on, the First Third of the night sits a couple of hours
   * after it. `dayIsSpent` takes the latest instant rather than the last
   * key, which also keeps the two pre-dawn night times (already behind us
   * on this card) from answering. It is not a setting: the way back is the
   * bar below, which says "Back to today" in the accent and is one tap.
   */
  const [spentTick, setSpentTick] = useState(0);
  const quickLog = useQuickLog();
  const { todayTurn, ishaDoneNow, ishaEnd, spent, landing } = useSpentDay({ settings, renderClock, quickLog, week, dayClock, landingRef, setSpentTick, spentTick });

  /**
   * Where the card is turned to. Starts where the day says; a reader who
   * chooses a day keeps it.
   */
  const landedAtMount = useRef(landing).current;
  const [selected, setSelected] = useState(landedAtMount);
  // Turned to another day, the table is not the one a launch opens on:
  // not a screen to keep for the next launch's first frame.
  const turnedAway = selected !== landing;
  useEffect(() => {
    holdLaunchSnapshot('day-pager', turnedAway);
    return () => holdLaunchSnapshot('day-pager', false);
  }, [turnedAway]);
  /**
   * Whether a human has picked the day on show — a chevron, the swipe, or
   * the way back. Nothing below may move the table under someone who has.
   *
   * Set from the DRAG rather than from the settle: the pager reports a
   * programmatic scroll the same way it reports a finger, so reading the
   * settle would have the card's own turn count as the reader's choice and
   * pin it there.
   */
  const chose = useRef(false);
  const prevLanding = useRef(landing);
  // A new city (or a fresh week of data) forgets the choice, so the effect
  // below can put the table back where the day says.
  useEffect(() => {
    chose.current = false;
  }, [resetKey]);
  useEffect(() => setChosenKey(null), [resetKey]);
  // Never leave the selection pointing off either end. Clamped rather than
  // reset: a week that grew or shrank must not also undo the day the card
  // landed on.
  useEffect(() => {
    setSelected(s =>
      Math.max(-pastDays.length, Math.min(week.length - 1, s)),
    );
  }, [week.length, pastDays.length]);

  /**
   * The days are PAGES under one hero.
   *
   * The card used to swap its whole body for the chosen day — the sky and
   * the countdown for a date and a "first prayer" pill — which turned the
   * one living thing on the screen into a dead panel the moment anyone
   * looked at Wednesday. Now the hero is always today, and only the table
   * under the strip turns: a paged list, one day per page, that the strip
   * selects and tracks. Swiping the rows is the gesture the carousel
   * taught; tapping a chip scrolls there.
   *
   * The pager needs the width of a page, which is the width of the table,
   * so it is measured; until it is (the first frame, and in a test
   * renderer) today's table is drawn on its own.
   */
  const [pageWidth, setPageWidth] = useState(0);
  const { paintedOnce, pagerMayMount, onTableLayout, onPageLayout, tableHeight } = useTableHeight({ setPageWidth, layoutKey, landedAtMount });
  const { pagerRef, pagePosition, scrollToDay, openingOffset, beingResized } = useDayPager({ pages, rtl, pageWidth, todayIndex, selected, pagerMayMount });
  const onPageSettled = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (pageWidth <= 0 || beingResized()) return;
      const position = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
      const offset = pagePosition(position) - todayIndex;
      setSelected(Math.max(-pastDays.length, Math.min(week.length - 1, offset)));
    },
    [pageWidth, todayIndex, pastDays.length, week.length, pagePosition, beingResized],
  );
  // A browser sends no momentum end: settle on the scroll coming to rest.
  const webSettle = useWebScrollSettle(onPageSettled);
  const pageLayout = useCallback(
    (_: unknown, index: number) => ({
      length: pageWidth,
      offset: pageWidth * index,
      index,
    }),
    [pageWidth],
  );

  // Today's times, which the hero, the countdown and the check column all
  // work from whatever day the table is turned to. Memoised because the
  // aim-and-countdown memos below depend on it.
  const timings = useMemo(() => week[0] ?? {}, [week]);

  const { alertModeOf, cycleAlertMode, visibleRows, override, overrideKeyFor } = useAlertModes({ settings, updateSettings, timings, dayClock });
  /**
   * What the row is set to when nobody has overridden it — what reset
   * puts back. Read the same way the cycling control reads it, master
   * switch included, so the word this promises matches the word that
   * appears once it is pressed.
   */
  const standingModeOf = alertModeOf;
  const resetOverride = useCallback(async () => {
    // Both copies. JS holds the one the scheduler reads; native holds the
    // one the card's button labels itself from, so clearing only this
    // side would leave the button still saying "· once" for a prayer the
    // app had just put back.
    await clearNextAlertOverride();
    await clearNativeAlertOverride();
  }, []);
  /**
   * The longest time on this card, which sizes the time column on all of
   * its rows — see `timeSample` in PrayerRow.
   *
   * Length is the comparison because two times in the same locale and
   * clock format differ only in how many digits they carry — but that
   * stands in for WIDTH only while the numerals really are tabular, and
   * `fontVariant: ['tabular-nums']` is a request a font is free to
   * ignore. A row therefore falls back to its own time when this sample
   * is no longer than it (issue #26, and the long note in PrayerRow).
   */
  const timeSampleFor = useCallback(
    (dayTimings: TimingsMap, rows: readonly string[]) =>
      rows.reduce((widest, key) => {
        const shown = clock(dayTimings[key] ?? '');
        return shown.length > widest.length ? shown : widest;
      }, ''),
    [clock],
  );
  /**
   * Every time on the card: `timePeers` in PrayerRow. All of them, not the
   * longest ones — in Arabic a shorter time can be the wider ("6:01 ص"
   * against "12:57 م", #71).
   */
  const timePeersFor = useCallback(
    (dayTimings: TimingsMap, rows: readonly string[]) => [...new Set(rows.map(key => clock(dayTimings[key] ?? '')))],
    [clock],
  );
  /** Which way the day bar can step, and whether it is on today. */
  const onToday = selected === 0;
  const canGoBack = selected > -pastDays.length;
  const canGoForward = selected < week.length - 1;
  const handleSelect = useCallback(
    (offset: number) => {
      chose.current = true;
      setSelected(offset);
      scrollToDay(offset, true);
    },
    [scrollToDay],
  );
  /**
   * Put the table where the day says, and take the pager with it.
   *
   * Three occasions, one rule: the first frame, a new city or a fresh week
   * (`resetKey`), and the moment the last time of the day passes. Never
   * once a human has chosen a day — the `chose` guard above — because a
   * table that moved under a reader looking at Thursday would be the card
   * overruling them to show them something they did not ask for.
   */
  useEffect(() => {
    if (chose.current) return;
    const wasHere = prevLanding.current === landing;
    prevLanding.current = landing;
    setSelected(landing);
    // Animated only when the day turned under someone watching it, which
    // is the one case `spentTick` counts. Arriving already past the hour —
    // opening the app at midnight, or the week loading a beat after the
    // first frame — should simply BE on tomorrow rather than slide there.
    scrollToDay(landing, !wasHere && spentTick > 0);
  }, [landing, resetKey, scrollToDay, spentTick]);

  /**
   * What the hero counts down to, and which rows can be aimed at.
   *
   * Only today has either. A row is aimable only while it is still ahead —
   * counting down to a time that has passed is a negative number dressed up
   * as information — and the set is recomputed whenever the next prayer
   * changes, which is the moment one of them stops being ahead.
   */
  const now = nextInfo ? new Date(renderClock) : null;
  const aimable = useMemo(() => {
    const out = new Set<string>();
    if (!now) return out;
    for (const key of visibleRows) {
      const raw = timings[key];
      if (!raw) continue;
      if (eventAt(key, timings, now, dayClock).getTime() > now.getTime()) {
        out.add(key);
      }
    }
    return out;
    // `now` is deliberately not a dependency: it is re-read on every render
    // this memo would run for anyway, and adding it would defeat the memo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timings, visibleRows.join(','), nextInfo?.name, dayClock]);

  const target = useMemo(() => {
    if (!nextInfo) return null;
    if (!chosenKey) return nextInfo;
    const raw = timings[chosenKey];
    if (!raw) return nextInfo;
    return {
      name: chosenKey,
      at: eventAt(chosenKey, timings, new Date(), dayClock),
    };
  }, [nextInfo, chosenKey, timings, dayClock]);

  /**
   * WHAT THE HERO COUNTS TO: the target, or the end of Suhoor before it.
   *
   * Where Imsak is set before Fajr the fast begins at a moment that is no
   * row of the table. Once Fajr is next — not while one of the night's
   * times still is, and not when the reader aimed at a row — the hero
   * counts to that moment, and from it to Fajr. The table's emphasis stays
   * on Fajr throughout (`target`): the row is the prayer's.
   */
  const [, suhoorPassed] = useState(0);
  const suhoorAhead =
    suhoorEndsAt != null &&
    chosenKey === null &&
    target?.name === 'Fajr' &&
    renderClock < suhoorEndsAt &&
    suhoorEndsAt < target.at.getTime();
  useEffect(() => {
    if (!suhoorAhead || suhoorEndsAt == null) return undefined;
    // Nothing above re-renders at Imsak: it is not a prayer.
    const id = setTimeout(() => suhoorPassed(n => n + 1), Math.max(0, suhoorEndsAt - Date.now()) + 250);
    return () => clearTimeout(id);
  }, [suhoorAhead, suhoorEndsAt]);
  // The iqamah's wait comes first: it is minutes long and already begun.
  const iqamahOn = iqamahWait != null && chosenKey === null && target != null && renderClock < iqamahWait.at;
  /**
   * While ʿIshāʾ is the evening's business — it has begun, it is not
   * logged, its chosen time is not over — the hero counts to the end of
   * that time ("ʿIshāʾ ends in"), not to tomorrow's Fajr: the page under it
   * is still today's (`dayTurnsAt`). Not where the reader has the page turn
   * as ʿIshāʾ begins, nor over an aim, an iqamah's wait, or a row of the
   * night that comes first (the First Third, Islamic Midnight).
   */
  const ishaAt = useMemo(() => {
    const day = week[0];
    if (!day?.Isha) return null;
    try {
      return eventAt('Isha', day, startOfLocalDay(new Date()), dayClock).getTime();
    } catch {
      return null;
    }
  }, [week, dayClock]);
  const ishaEndsAhead =
    todayTurn !== 'isha-begins' &&
    !ishaDoneNow &&
    chosenKey === null &&
    target != null &&
    ishaAt != null &&
    ishaEnd != null &&
    renderClock >= ishaAt &&
    renderClock < ishaEnd.getTime() &&
    ishaEnd.getTime() < target.at.getTime();
  const heroTarget = useMemo(
    () =>
      iqamahOn && iqamahWait
        ? { name: IQAMAH_WAIT, at: new Date(iqamahWait.at), label: iqamahWait.label }
        : ishaEndsAhead && ishaEnd
          ? { name: ISHA_ENDS, at: ishaEnd }
          : suhoorAhead && suhoorEndsAt != null
            ? { name: SUHOOR_ENDS, at: new Date(suhoorEndsAt) }
            : target,
    [iqamahOn, iqamahWait, ishaEndsAhead, ishaEnd, suhoorAhead, suhoorEndsAt, target],
  );

  /**
   * The check beside each salāh — see quickLog.ts. Today only: a tap on
   * tomorrow's Fajr has nothing to record, and yesterday is the Log's.
   */
  /**
   * Excused periods (docs/ramadan-excused-plan.md §4.6). A prayer inside
   * one takes no log from this page: its check opens the period instead —
   * to end it after or before that prayer, or at an earlier one, while it
   * is still on; to change or remove it when it is a past one. The same
   * sheets, and the same consequences, as on the Log (`useExcusedFlow`).
   */
  const practice = usePracticeHistory();
  const todayOnPhoneClock = useMemo(
    () => (timings ? onDeviceClock(timings, startOfLocalDay(new Date()), dayClock) : undefined),
    [timings, dayClock],
  );
  const { periodAt: excusedPeriodAt, openPeriodSheet: openExcusedPeriod, sheets: excusedSheets } = useExcusedFlow({
    store: practice.excused,
    fasts: practice.fasts,
    confirmEdges: settings.ramadanConfirmEdges,
    userMonthStarts: settings.hijriUserMonthStarts,
    today: dayKey(new Date(renderClock)),
    todayTimes: todayOnPhoneClock,
    tick: Math.floor(renderClock / 60000),
    askWhenDue: false,
  });
  /**
   * Jamʿ (`journal/jam.ts`): for ten seconds after Ẓuhr or Maghrib is
   * ticked in its own time today, a greyed "+ Jamʿ" by ʿAṣr or ʿIshāʾ
   * ticks that one too.
   */
  const jam = useJamOffer();
  const offerJam = useCallback(
    (prayer: JournalPrayer, day: Date, status: PassedPrayerAnswer | null, inOwnWindow: boolean) => {
      const partner = JAM_PARTNER[prayer];
      if (!partner) return;
      jam.show(
        jamOfferAfter({
          prayer,
          status,
          date: dayKey(day),
          today: dayKey(),
          inOwnWindow,
          partnerStatus: quickLog.statusOf(partner, day),
          partnerExcused: quickLog.excusedOn(partner, day),
        }),
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [jam.show, quickLog],
  );
  /** The "+ Jamʿ" for this row, while its offer stands — today only. */
  const jamFor = (key: string, day: Date, offset: number) => {
    const o = jam.offer;
    if (!o || offset !== 0 || o.prayer !== key || o.date !== dayKey(day)) return undefined;
    if (quickLog.statusOf(o.prayer, day) != null) return undefined;
    return {
      with: o.with,
      onPress: () => {
        jam.show(null);
        void quickLog.record(o.prayer, day, 'on-time');
      },
    };
  };
  const tomorrow = week[1];
  /**
   * The sky's day and tomorrow's Fajr on the PHONE's clock: the sky places
   * the sun by the phone's own clock, which a saved place in another zone
   * is not written on. The same objects when the days are on the phone's.
   */
  const skyDay = useMemo(() => {
    const day = skyTimings ?? timings;
    const base = startOfLocalDay(new Date());
    return onClock(day, base, dayClock, undefined);
  }, [skyTimings, timings, dayClock]);
  const skyTomorrowFajr = useMemo(() => {
    if (!tomorrow?.Fajr) return undefined;
    const base = addDays(startOfLocalDay(new Date()), 1);
    return onClock({ Fajr: tomorrow.Fajr }, base, dayClock, undefined).Fajr;
  }, [tomorrow?.Fajr, dayClock]);
  const logNow = new Date(renderClock);
  // The day's fast beside Maghrib, in Ramadan (`ramadan/fastCheck.ts`).
  const fastCheck = useFastCheck(logNow, dayClock);
  const { question, hint, toggleLog, answerPassed, dismissQuestion, notYet } = useRowLog({ quickLog, excusedPeriodAt, openExcusedPeriod, dayAt, dayClock, offerJam, jam, t });
  // A long press on a check: everything that can be logged with the prayer.
  const logMore = useLogMore({
    quickLog,
    excusedPeriodAt,
    openExcusedPeriod,
    dayAt,
    dayClock,
    place: latitude != null && longitude != null ? { latitude, longitude } : null,
    ishraq: { on: settings.ishraqEnabled, rule: settings.ishraqRule },
    fastOffer: fastCheck.fastOffer,
    offerJam,
    refuse: notYet,
  });
  /** What a check says beside its own status (LogCheck): how much of its sunnah is logged, and what it is of. */
  const checkOf = (key: JournalPrayer, day: Date) => {
    const date = dayKey(day);
    const field = fieldFor(key);
    const done = field ? (sunnahDayAt(practice.sunnah, date)[field] as number) : 0;
    return {
      sunnah: done === 0 ? ('none' as const) : done >= SUNNAH_UNITS[key] ? ('all' as const) : ('some' as const),
      logKey: `${date}|${key}`,
    };
  };

  /**
   * Re-render at the instant a preferred window closes today, so the
   * line under that row turns from "first time until" to "second time
   * until" AT the boundary — issue #38 (2). Two of the five boundaries
   * are prayer rows and the card re-renders for those anyway; the isfār
   * and iṣfirār angles are not, and without this the line would sit on
   * a boundary already behind it until the next prayer came in. One
   * timeout to the nearest boundary ahead, re-armed when it fires; the
   * card carries no per-second clock, and this does not add one.
   */
  const [daruriTick, setDaruriTick] = useState(0);
  useEffect(() => {
    const today = week[0];
    if (!today) return undefined;
    const nowMs = Date.now();
    let next = Infinity;
    for (const k of DARURI_KEYS) {
      const clockOf = today[k];
      if (!clockOf) continue;
      try {
        const at = eventAt(k, today, new Date(nowMs), dayClock).getTime();
        if (at > nowMs && at < next) next = at;
      } catch {
        /* a malformed boundary is a line not drawn, not a timer */
      }
    }
    if (!Number.isFinite(next)) return undefined;
    const id = setTimeout(
      () => setDaruriTick(n => n + 1),
      Math.min(next - nowMs + 250, 0x7fffffff),
    );
    return () => clearTimeout(id);
  }, [week, daruriTick, dayClock]);

  const clearChosen = useCallback(() => setChosenKey(null), []);
  const aimAt = useCallback(
    (key: string) => setChosenKey(current => (current === key ? null : key)),
    [],
  );

  const insets = useSafeAreaInsets();
  /**
   * iPhone Duo: the card runs the full width so its sky reaches under the
   * vertical bar's column — the one thing allowed there — while the hero's
   * content (the chips, the countdown) and the table keep clear of it.
   */
  const vbar = useVerticalBar();
  const sideBar = useSideBarUp();
  const wideInset = fullBleed && !roomy && !vbar ? Math.max(0, sideInset) : 0;
  const columnPad =
    fullBleed && !roomy && vbar
      ? vbar.side === 'right'
        ? { paddingRight: vbar.width } // rtl-safe: the vertical bar is on a physical side
        : { paddingLeft: vbar.width } // rtl-safe: the vertical bar is on a physical side
      : wideInset > 0
        ? { paddingHorizontal: wideInset }
        : null;
  const heroColumnPad =
    fullBleed && !roomy && vbar
      ? vbar.side === 'right'
        ? { paddingRight: SPACING.xl + vbar.width } // rtl-safe: the vertical bar is on a physical side
        : { paddingLeft: SPACING.xl + vbar.width } // rtl-safe: the vertical bar is on a physical side
      : wideInset > 0
        ? { paddingHorizontal: SPACING.xl + wideInset }
        : null;
  // How far the sky reaches past the hero's box, each side.
  const skySide = SPACING.xl + wideInset;
  const windowHeight = useWindowSize().height;
  // Full-bleed: the hero's top padding clears the status bar; the sky
  // bleeds up under it. The card chrome — radius, edge, glass — is gone:
  // the hero is a panel of the page, and the rows sit on the page.
  // Roomy: the hero is a panel inside the page, so it takes the page's
  // own top padding rather than clearing the status bar.
  // Under the status bar only when the hero is the top of the page: a
  // full-bleed phone layout with nothing above it.
  const underStatusBar = fullBleed && !roomy && !bannerAbove;
  const heroTop = underStatusBar ? insets.top + SPACING.md : SPACING.lg;
  // The posed twin's place and pose: the real hero's box in the wrap, and
  // the interval it counts (boot/poseHero.ts).
  const [heroBox, setHeroBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [interval, setInterval_] = useState<{ fromAt: number; targetAt: number } | null>(null);
  const poseRef = useRef<HostInstance>(null);
  const onRealHeroLayout = useCallback((e: LayoutChangeEvent) => {
    const { x, y, width, height } = e.nativeEvent.layout;
    setHeroBox(prev =>
      prev && prev.x === x && prev.y === y && prev.w === width && prev.h === height
        ? prev
        : { x, y, w: width, h: height },
    );
  }, []);
  const onInterval = useCallback((fromAt: number, targetAt: number) => {
    setInterval_(fromAt > 0 && targetAt > fromAt ? { fromAt, targetAt } : null);
  }, []);
  // Not while the launch run draws: the twin would be drawn for nothing.
  // Nor before the launch's first paint and the run are over: the twin's
  // sky is a second SVG to mount, 70–100 ms of JS right where the run's
  // first frames go. Nor with the run turned off: nothing would run from
  // the pose, and a twin is a second hero to lay out and draw on every tick.
  const fullBleedRunHeld = useLaunchRunActive();
  const twinMayMount = paintedOnce;
  const runWanted = settings.launchAnimation;
  useEffect(() => setLaunchRunWanted(runWanted), [runWanted]);
  const twinUp = !!(
    target && heroBox && interval && chosenKey === null && !fullBleedRunHeld && twinMayMount && runWanted
    // The web and the desktop keep no launch picture (launchWarp.ts).
    && Platform.OS !== 'web'
  );
  useEffect(() => {
    if (!twinUp || !interval) return undefined;
    registerPoseHero({ ref: poseRef, fromAt: interval.fromAt, targetAt: interval.targetAt });
    return () => registerPoseHero(null);
  }, [twinUp, interval]);
  /**
   * The hero's height on a roomy page: about a third of the window, never
   * under 300 and never over 460. A third keeps the sky the backdrop it
   * is meant to be while leaving the sun or the moon somewhere to sit;
   * the floor is the countdown block plus a strip of sky, and the ceiling
   * stops a 13-inch iPad from turning the hero back into the page.
   */
  // The column's share of the posed twin's box, by physical side.
  const columnActions = useVerticalBarActions();
  const twinBarLeft = columnPad && vbar && vbar.side === 'left' ? vbar.width : 0;
  const twinBarRight = columnPad && vbar && vbar.side === 'right' ? vbar.width : 0;
  const roomyHeroHeight = roomy
    ? heroHeight != null
      ? Math.round(heroHeight)
      : Math.round(Math.min(Math.max(windowHeight * 0.34, 300), 460))
    : undefined;
  // The wide page: the times' own height, and what it leaves the sky.
  const [wideTable, setWideTable] = useState(WIDE_TABLE_GUESS);
  const onWideTable = useCallback((e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    setWideTable(prev => (Math.abs(prev - h) > 1 ? h : prev));
  }, []);
  // …and the row's, with the cards beside them.
  const [wideRow, setWideRow] = useState(WIDE_TABLE_GUESS);
  const onWideRow = useCallback((e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    setWideRow(prev => (Math.abs(prev - h) > 1 ? h : prev));
  }, []);
  const widePanel = wide ? wideHeroHeight(wide.page, wideTable, wideRow) : 0;
  const wideTier: HomeTier = widePanel < 240 ? 'compact' : 'comfortable';
  const heroTier: HomeTier = fullBleed ? tier : wide ? wideTier : 'comfortable';
  const heroExpanded = !!wide && !wide.page.beside && widePanel >= 280 && wide.page.width >= 720;
  const heroFill = fullBleed || !!wide;
  const Outer = fullBleed || wide ? View : GlassSurface;
  // Minimal: the sky runs on under the dots at the page's foot, so the
  // hero's foot takes the bar's inset as well as its own padding.
  const footPad = HERO_FOOT_PAD[heroTier] + (minimal ? footInset : 0);
  const { swipeUpEvent, onSwipeUpState, recess, HeroWrap } = useSwipeUp({ sheetProgress, reduceMotion, onOpenTimes, minimal });
  const compact = fullBleed && tier === 'compact';
  const skyTheme = settings.appearance === 'sky';
  // In the hero's corner, on every page and in every theme; the iPhone Duo's is in the bar's column. On a Mac
  // there is no compass screen to open, and the chip is a readout: the bearing is as true there.
  const renderQiblaPill = (ink: SkyInkColors, sky?: string, ground?: string) =>
    qiblaBearing != null && !(fullBleed && vbar) ? <QiblaChip bearing={qiblaBearing} onPress={onOpenQibla} ink={ink} sky={sky} pill={ground} /> : null;
  // The sides of the hero's block (plainHero.ts): in from the page's edges, or the panel's own on a roomy page. A card has its own edge.
  const blockSide = !fullBleed ? undefined : roomy ? 0 : skySide - SPACING.xl + PLAIN_SIDE;
  // Not at a large text size: the heart's line would open across the
  // eyebrow's words. Help Mihrab is still in Settings → About.
  const renderHelp = (ink: SkyInkColors, left?: boolean) =>
    onHelpMihrab && currentFontScale() < HELP_CHIP_MAX_FONT_SCALE ? (
      <HelpMihrabChip ink={ink} onPress={onHelpMihrab} left={left} />
    ) : null;
  const renderTilawah = onTilawah
    ? (ink: SkyInkColors, sky?: string, ground?: string) => <TilawahToggle color={ink.text} sky={sky} ground={ground} onPress={onTilawah} />
    : undefined;
  const renderSettings = (ink: SkyInkColors) =>
    // Not twice: a wide window has Settings in the bar at its side.
    onOpenSettings && !sideBar ? (
      <View style={styles.heroDoors}>
        {minimal ? null : <FindChip ink={ink} />}
        <SettingsChip ink={ink} onPress={onOpenSettings} />
      </View>
    ) : null;

  /**
   * One day's table. Today's rows carry the live things — the next-prayer
   * emphasis, the aim, the alert bells, the check column; another day's
   * rows carry the times and the Mālikī boundaries and nothing that
   * pretends a tap on Thursday changes Thursday.
   */
  const renderDay = (offset: number) => {
    const dayTimings = dayAt(offset) ?? {};
    const isToday = offset === 0;
    // A day behind us: every prayer on it has come, and each one can be
    // recorded — that is what the table turns back for. Nothing else
    // that is live on today's rows belongs on it.
    const isPast = offset < 0;
    const loggable = isToday || isPast;
    const day = addDays(startOfLocalDay(logNow), offset);
    const nextDay = dayAt(offset + 1);
    const rows = displayRowsFor(dayTimings);
    const overrideKey = overrideKeyFor(offset, dayTimings, rows);
    // The prayers are rows; each run of optional times is one thin strip
    // (`groupDayRows`). Only the rows have a time column to size.
    const groups = groupDayRows(rows);
    const fullRows = groups.flatMap(g => (g.kind === 'row' ? [g.key] : []));
    const timeSample = timeSampleFor(dayTimings, fullRows);
    const timePeers = timePeersFor(dayTimings, fullRows);
    const daruriRows: Record<
      string,
      { phase: 'first' | 'second'; at: string; approx: boolean; hidden?: boolean } | null
    > = {};
    for (const key of rows) {
      const daruriKey = `${key}Daruri` as DaruriKey;
      if (!dayTimings[daruriKey]) continue;
      const first = {
        phase: 'first' as const,
        at: dayTimings[daruriKey],
        approx: DARURI_CONFIDENCE[daruriKey] === 'modelled',
      };
      // TODAY'S PAGE KEEPS THE ROOM OF A TAG THAT HAS GONE. Today's tags
      // follow the clock and leave once their window has closed; every
      // other day's are all there. Where the tags sit under the names (a
      // narrow phone, large type) each one is a line, so today's page
      // lost a line per prayer as the day went on and the table changed
      // height as the days were swiped. `hidden` draws nothing and says
      // nothing, and takes the same room.
      daruriRows[key] = isToday
        ? daruriRowState(
            week,
            logNow,
            daruriKey,
            logNow,
            isSalah(key) && quickLog.statusOf(key) != null,
            dayClock,
          ) ?? { ...first, hidden: true }
        : first;
    }
    // Fajr's tag rides on Sunrise's strip once the tags have left the
    // names' line: the strip is there either way, so Fajr's row need not
    // grow a second line for it. Fajr's alone — not Isha's.
    const fajrTag = daruriRows.Fajr;
    const fajrTagInStrip = (at: number) =>
      daruriBelow &&
      !!fajrTag &&
      groups[at]?.kind === 'row' &&
      (groups[at] as { key: DisplayPrayerKey }).key === 'Fajr' &&
      groups[at + 1]?.kind === 'strip' &&
      (groups[at + 1] as { keys: DisplayPrayerKey[] }).keys.includes('Sunrise');
    const prayerRow = (key: DisplayPrayerKey, isLast: boolean, daruriInStrip = false) => (
      <PrayerRow
        key={key}
        prayerKey={key}
        rawTime={dayTimings[key] ?? ''}
        // Only today can have one — on Thursday nothing is next, and an
        // emphasis that means nothing is just decoration. It follows the
        // hero rather than the clock: see PrayerRow.
        isNext={isToday && target?.name === key}
        isChosen={isToday && chosenKey === key}
        onSelect={isToday && aimable.has(key) ? () => aimAt(key) : undefined}
        isSecondary={(OPTIONAL_TIME_KEYS as readonly string[]).includes(key)}
        isLast={isLast}
        // Mālikī second times (issue #19). The boundaries ride in the
        // same map under keys nothing else iterates, so a row that has
        // one shows it and every other row is unchanged. On today's card
        // the line follows the clock — first window, then second, then
        // nothing (issue #38); another day's card states the first
        // boundary and leaves it at that.
        daruriAt={daruriRows[key]?.at}
        daruriPhase={daruriRows[key]?.phase}
        daruriApprox={daruriRows[key]?.approx}
        daruriHidden={daruriRows[key]?.hidden}
        // Only on today's card. On yesterday's or tomorrow's the
        // control would still change a setting for every day, which
        // is not what a tap on a past row looks like it does.
        // The bell shows what will ACTUALLY happen at this time, which
        // is the override when there is one. A row that showed the
        // standing setting while the card showed something else would
        // be the app holding two answers about one prayer — the thing
        // the alert-mode button exists to stop.
        alertMode={
          isToday
            ? overrideKey === key && override
              ? override.mode
              : alertModeOf(key)
            : undefined
        }
        onCycleAlertMode={isToday ? () => cycleAlertMode(key) : undefined}
        // No room held for the bell on another day's ROW: the second time's
        // tag sat beside an empty place in the middle of the row, where
        // today's bell is. Without it the tag stands next to the time. A
        // row's height does not depend on its width, so the page is as
        // tall; the strips still keep the bells' room, since they wrap.
        // Not gated on `isToday`: this one belongs to an instant, and
        // after Isha that instant is on tomorrow's card.
        overrideMode={overrideKey === key ? override?.mode : undefined}
        standingAlertMode={overrideKey === key ? standingModeOf(key, offset) : undefined}
        onResetAlertMode={overrideKey === key ? resetOverride : undefined}
        timeSample={timeSample}
        timePeers={timePeers}
        daruriBelow={daruriBelow}
        onDaruriWrap={onDaruriWrap}
        daruriInStrip={daruriInStrip}
        log={
          loggable && isSalah(key)
            ? {
                status: quickLog.statusOf(key, day),
                excused: quickLog.excusedOn(key, day),
                phase: quickLogPhase(key, dayTimings, logNow, nextDay, day, dayClock),
                // Until the journal has been read there is nothing to
                // show and nothing safe to record: the ring at a whisper,
                // exactly as for a prayer whose time has not come — and
                // nothing to answer a tap with either, so that one state
                // alone takes no press.
                ready: quickLog.hydrated,
                jam: jamFor(key, day, offset),
                ...checkOf(key, day),
              }
            : undefined
        }
        onToggleLog={
          loggable && isSalah(key)
            ? () => void toggleLog(key, dayTimings, offset)
            : undefined
        }
        onLogMore={loggable && isSalah(key) ? () => logMore.open(key, offset) : undefined}
        fast={fastCheck.fastFor(key, offset, dayTimings)}
        // NO CHECK COLUMN ON A DAY AHEAD: it has nothing to check until it
        // is today, and the held column was a gap at the start of every
        // row. The names and tags take that room. The page still stands
        // as tall as today's: a row's height does not depend on its
        // width, and the strips keep today's width (`checkRoomAtEnd`).
        hasCheckColumn={loggable}
        tier={fullBleed ? tier : 'comfortable'}
      />
    );
    return groups.map((group, index) => {
      const last = index === groups.length - 1;
      if (group.kind === 'row') {
        // No hairline between a prayer and the strip under it: Sunrise
        // belongs with Fajr, the night's marks with Isha.
        return prayerRow(group.key, last || groups[index + 1]?.kind === 'strip', fajrTagInStrip(index));
      }
      return (
        <ExtraTimesStrip
          key={group.keys.join('+')}
          lead={
            fajrTag && fajrTagInStrip(index - 1)
              ? {
                  prayerKey: 'Fajr',
                  hidden: fajrTag.hidden,
                  text: t(fajrTag.phase === 'second' ? 'prayer.secondTimeShort' : 'prayer.firstTimeShort', {
                    time: `\u2068${fajrTag.approx ? '~' : ''}${clock(fajrTag.at)}\u2069`,
                    interpolation: { escapeValue: false },
                  }),
                  label: `${t('prayer.Fajr')}, ${t(
                    fajrTag.phase === 'second' ? 'prayer.secondTimeUntil' : 'prayer.firstTimeUntil',
                    {
                      time: fajrTag.approx
                        ? `${t('prayer.approx', { defaultValue: 'approx.' })} ${clock(fajrTag.at)}`
                        : clock(fajrTag.at),
                    },
                  )}`,
                }
              : undefined
          }
          hasCheckColumn={loggable}
          // The column's width, kept at the strip's END on a day ahead: with
          // the whole line to itself a strip that takes two lines today took
          // one tomorrow, and the table changed height as the day was paged.
          checkRoomAtEnd={!loggable}
          isLast={last}
          tier={fullBleed ? tier : 'comfortable'}
          items={group.keys.map(key => ({
            key,
            name: t(`prayer.${key}`),
            time: clock(dayTimings[key] ?? ''),
            isNext: isToday && target?.name === key,
            isChosen: isToday && chosenKey === key,
            onSelect: isToday && aimable.has(key) ? () => aimAt(key) : undefined,
            // As on a row: the bell shows what will happen at this time,
            // which is the one-off override when there is one.
            alertMode: isToday ? (overrideKey === key && override ? override.mode : alertModeOf(key)) : undefined,
            onCycleAlertMode: isToday ? () => cycleAlertMode(key) : undefined,
            emphasised: overrideKey === key && !!override,
            // Another day has no bells; it keeps their room, or today's
            // strip wraps where the others do not.
            bellRoom: !isToday,
          }))}
        />
      );
    });
  };


  /**
   * The minimal sheet's rows for a day: the same record `renderDay` draws,
   * with the check beside each salāh on today and the days behind, so a
   * tap on it logs as a tap on the row would — and asks the same question
   * about a prayer that has passed (`toggleLog`).
   */
  const sheetRows = (offset: number): TimesSheetRow[] => {
    const dayTimings = dayAt(offset) ?? {};
    const loggable = offset <= 0;
    const day = addDays(startOfLocalDay(logNow), offset);
    const nextDay = dayAt(offset + 1);
    const rows = displayRowsFor(dayTimings);
    const isToday = offset === 0;
    // The bells, as the full page's rows have them: what will happen at
    // each time today — the one-off override where there is one.
    const overrideKey = overrideKeyFor(offset, dayTimings, rows);
    // Mālikī second times, where the reader has them on: Fajr's, ʿAṣr's
    // and Ishāʾ's — the three that are not another row of the sheet
    // (Ẓuhr's is ʿAṣr, Maghrib's is Ishāʾ). As on the full page, today's
    // follow the clock (first window, then second, then nothing) and
    // another day's states the first boundary.
    const secondTime = (key: 'Fajr' | 'Asr' | 'Isha') => {
      const daruriKey = `${key}Daruri` as DaruriKey;
      if (!dayTimings[daruriKey]) return undefined;
      const first = { phase: 'first' as const, at: dayTimings[daruriKey] as string, approx: DARURI_CONFIDENCE[daruriKey] === 'modelled' };
      // A tag that has gone from today keeps its room, as on the full page.
      const shown = isToday
        ? daruriRowState(week, logNow, daruriKey, logNow, quickLog.statusOf(key) != null, dayClock)
        : first;
      const state = shown ?? first;
      return {
        hidden: !shown,
        text: t(state.phase === 'second' ? 'prayer.secondTimeShort' : 'prayer.firstTimeShort', {
          time: `\u2068${state.approx ? '~' : ''}${clock(state.at)}\u2069`,
          interpolation: { escapeValue: false },
        }),
        label: `${t(`prayer.${key}`)}, ${t(state.phase === 'second' ? 'prayer.secondTimeUntil' : 'prayer.firstTimeUntil', {
          time: state.approx ? `${t('prayer.approx', { defaultValue: 'approx.' })} ${clock(state.at)}` : clock(state.at),
        })}`,
      };
    };
    const fajrTime = secondTime('Fajr');
    // Fajr's rides on Sunrise's line, first on it; on Fajr's own row only
    // where Sunrise is not shown.
    const sunriseShown = rows.includes('Sunrise');
    return rows.map(key => ({
      key,
      name: t(`prayer.${key}`),
      time: clock(dayTimings[key] as string),
      secondary: (OPTIONAL_TIME_KEYS as readonly string[]).includes(key),
      lit: offset === 0 && target?.name === key,
      tag: key === 'Asr' || key === 'Isha' ? secondTime(key) : key === 'Fajr' && !sunriseShown ? fajrTime : undefined,
      lead: key === 'Sunrise' ? fajrTime : undefined,
      alert: isToday
        ? {
            mode: overrideKey === key && override ? override.mode : alertModeOf(key),
            onCycle: () => cycleAlertMode(key),
            emphasised: overrideKey === key && !!override,
          }
        : undefined,
      log:
        loggable && isSalah(key)
          ? {
              status: quickLog.statusOf(key, day),
              excused: quickLog.excusedOn(key, day),
              phase: quickLogPhase(key, dayTimings, logNow, nextDay, day, dayClock),
              ready: quickLog.hydrated,
              onToggle: () => void toggleLog(key, dayTimings, offset),
              onMore: () => logMore.open(key, offset),
              ...checkOf(key, day),
              jam: jamFor(key, day, offset),
            }
          : undefined,
      fast: fastCheck.fastFor(key, offset, dayTimings),
    }));
  };

  // The sheet's rows only while it is open: they were rebuilt every second
  // with the countdown — five log phases worked out for a sheet nobody
  // could see. Closed, it keeps the last rows it showed, so the sheet
  // still has them as it slides away.
  const liveSheetRows = minimal && timesOpen ? sheetRows(sheetOffset) : null;
  if (liveSheetRows) lastSheetRows.current = liveSheetRows;
  const sheetRowsShown = liveSheetRows ?? lastSheetRows.current;
  // …and every day's, for the sheet's pager: the full page's pages, swiped
  // the same way. Built on the same terms — only while the sheet is open.
  const liveSheetDays =
    minimal && timesOpen
      ? pages.map((_, index) => {
          const offset = index - todayIndex;
          return { offset, rows: offset === sheetOffset && liveSheetRows ? liveSheetRows : sheetRows(offset) };
        })
      : null;
  if (liveSheetDays) lastSheetDays.current = liveSheetDays;
  const sheetDaysShown = liveSheetDays ?? lastSheetDays.current;

  // The day's bar and its times.
  const table = (
      <View style={[fullBleed ? styles.tableBleed : null, columnPad]}>
        {/* THE DAY LINE, where the week strip was. The strip put seven
            chips where the eye lands under the hero and answered "which
            day am I looking at" with a highlighted 9 — and could not look
            back. This says it in words: the weekday, the two dates, and
            on the trailing edge a mark that reads "Today" while the table
            shows today and becomes the way back once it has been swiped
            off it. The days themselves are the swipe, both ways. */}
        {/* THE DAY BAR.
            A drawn chevron at each edge steps a day; the block between
            them says which day is on show, in both calendars, and is the
            way back to today once the table has been turned off it.

            It replaced a line of type with a dot at the end, which said
            what day it was and offered nothing to do about it: the only
            way to another day was a swipe nobody could see. Nothing here
            is in a box — the chevrons are ink with a hit slop, and "back
            to today" is a word in the accent rather than a tinted pill,
            because every other control on this page reads that way. */}
        <View style={[styles.dayBar, compact && styles.dayBarCompact, { backgroundColor: wide ? 'transparent' : palette.bg }]}>
          {/* The chevrons at the edges, where a thumb finds them; beside the
              day, its doors: the month's calendar on the trailing side and
              — with the data statistics on, a diagnostic setting — the way
              into Minimal on the leading one, a quick switch for someone
              working on the two faces, not a control everyone needs. */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('log.previousDay', 'Previous day')}
            accessibilityState={{ disabled: !canGoBack }}
            disabled={!canGoBack}
            onPress={() => handleSelect(selected - 1)}
            hitSlop={14}
            style={({ pressed }) => [
              styles.dayStep,
              !canGoBack && styles.dayStepOff,
              pressed && canGoBack && styles.dayStepPressed,
            ]}>
            <Chevron back={!rtl} color={palette.mutedSolid} />
          </Pressable>

          {/* Under the Sky theme, which Minimal belongs to (minimalOn). Not
              under the system's colours either: Minimal takes them
              off, which Settings only does with a restart (#110) — a
              shortcut that did it in place left the mounted surfaces in
              the colours the setting no longer said. */}
          {settings.showDataStats && minimalOffered && settings.appearance === 'sky' && !settings.useSystemDynamicTheme ? (
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel={t('settings.minimalUi', 'Minimal')}
              accessibilityState={{ checked: settings.minimalUi }}
              onPress={() => switchLayout(!settings.minimalUi)}
              hitSlop={14}
              style={({ pressed }) => [styles.dayStep, pressed && styles.dayStepPressed]}>
              <MinimalGlyph color={palette.mutedSolid} />
            </Pressable>
          ) : onOpenMonth ? (
            // An empty slot the calendar's size, so the day stands in the
            // middle of the bar whichever doors are offered.
            <DayBarSlot />
          ) : null}
          <Pressable
            accessibilityRole={onToday ? 'header' : 'button'}
            accessibilityLabel={
              onToday
                ? `${getDayLabel(selected)} — ${getDayDate(selected)}`
                : `${getDayLabel(selected)} — ${getDayDate(selected)}. ${t('home.backToToday', 'Back to today')}`
            }
            disabled={onToday}
            onPress={() => handleSelect(0)}
            style={({ pressed }) => [
              styles.dayFace,
              pressed && !onToday && styles.dayStepPressed,
            ]}>
            <View style={styles.dayFaceLine}>
              {onToday ? (
                <View
                  style={[styles.todayDot, { backgroundColor: palette.accentSolid }]}
                />
              ) : null}
              <Text
                style={[styles.dayWeekday, { color: palette.text }]}
                numberOfLines={1}
                maxFontSizeMultiplier={TITLE_BAND_MAX_FONT_SCALE}>
                {/* "Tomorrow", not "Monday", for the one day the card
                    turned to by itself — otherwise the bar would announce
                    a change of day with the same words it uses for every
                    other day, and the reader would have to work out from
                    the date that the table had moved. A weekday everywhere
                    else, including tomorrow reached by a swipe on an
                    ordinary afternoon, so the word means exactly one
                    thing. */}
                {spent && selected === 1
                  ? getDayLabel(1)
                  : getWeekday(selected)}
                <Text style={[styles.dayDate, { color: palette.muted }]}>
                  {'  '}
                  {getDayDate(selected)}
                </Text>
              </Text>
              {/* The dot's twin, unseen, on the other side: the words are
                  centred on the bar, not the words and the dot. */}
              {onToday ? <View style={styles.todayDot} /> : null}
            </View>
            {/* One line, two things it may say: the day's Hijri date, or
                — for a moment after a tap that could not be recorded —
                why. Never both, and never a line of different height:
                the table below must not move under the thumb. */}
            <Text
              style={[
                styles.dayHijri,
                compact && styles.dayHijriCompact,
                { color: hint ? palette.accent : palette.muted },
              ]}
              numberOfLines={1}
              maxFontSizeMultiplier={TITLE_BAND_MAX_FONT_SCALE}>
              {hint ?? (getHijriDate ? getHijriDate(selected) : '')}
              {onToday || hint ? null : (
                <Text style={[styles.dayBack, { color: palette.accent }]}>
                  {'   '}
                  {t('home.backToToday', 'Back to today')}
                </Text>
              )}
            </Text>
          </Pressable>

          {onOpenMonth ? (
            <Pressable
              testID="today-month"
              accessibilityRole="button"
              accessibilityLabel={t('home.monthTimesLink')}
              accessibilityHint={t('a11y.openMonth')}
              onPress={onOpenMonth}
              hitSlop={14}
              style={({ pressed }) => [styles.dayStep, pressed && styles.dayStepPressed]}>
              <MonthGlyph color={palette.mutedSolid} />
            </Pressable>
          ) : settings.showDataStats && minimalOffered && settings.appearance === 'sky' && !settings.useSystemDynamicTheme ? (
            <DayBarSlot />
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('log.nextDay', 'Next day')}
            accessibilityState={{ disabled: !canGoForward }}
            disabled={!canGoForward}
            onPress={() => handleSelect(selected + 1)}
            // Not towards the month's button, which stands against it: this one
            // is over it, and took half its taps for "next day".
            hitSlop={onOpenMonth ? { top: 14, bottom: 14, [rtl ? 'left' : 'right']: 14 } : 14}
            style={({ pressed }) => [
              styles.dayStep,
              !canGoForward && styles.dayStepOff,
              pressed && canGoForward && styles.dayStepPressed,
            ]}>
            <Chevron back={rtl} color={palette.mutedSolid} />
          </Pressable>
          {/* THE MONTH, as a glyph at the bar's trailing end. It was a row
              of its own under the table — "Prayer times for the whole
              month →", 42 dp for one line of text, 330 dp away from the
              bar that already holds the calendar's other controls. The
              bar is where the days are stepped; the month is the same
              thing, further. Its own hit slop, the chevrons' size. */}
        </View>

        <View onLayout={onTableLayout}>
          {pageWidth > 0 && pagerMayMount ? (
            <FlatList
              ref={pagerRef}
              horizontal
              {...LIST_LAID_OUT_LTR}
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              bounces={false}
              // Two weeks of pages, all light: mount them all so a swipe
              // never lands on a blank page mid-render — and open on
              // today, which is not the first of them any more.
              initialNumToRender={pages.length}
              // …and on the day the card is on — the day it landed on
              // (after the last time of the night, tomorrow), or the one a
              // chevron turned to before the pager was mounted. Read once,
              // at mount, which is the only time this prop is.
              initialScrollIndex={pagePosition(todayIndex + selected)}
              // And the scroll view OPENS there. `initialScrollIndex` alone
              // mounts the pages after a spacer the width of the days
              // before today and only then scrolls to them, so the pager's
              // first frames — six of them on a Pixel (2.35) — were the
              // spacer: a table that blanked out for a fifth of a second as
              // the plain day under it was swapped for the pager.
              // Not the day on show: see "WHERE THE PAGER OPENS".
              contentOffset={openingOffset}
              // Left to right whatever the language: see `pagerPosition`.
              style={[styles.pager, tableHeight != null && { height: tableHeight }]}
              contentContainerStyle={styles.pagerContent}
              data={rtl ? pagesReversed : pages}
              keyExtractor={(_, position) =>
                String(pagePosition(position) - todayIndex)
              }
              getItemLayout={pageLayout}
              onMomentumScrollEnd={onPageSettled}
              {...webSettle}
              // A finger on the pager is a choice of day, and the card
              // stops turning itself from here on. The settle cannot say
              // this: a programmatic scroll settles identically.
              onScrollBeginDrag={() => {
                chose.current = true;
              }}
              // Nested in the page's vertical scroll: this one owns only
              // clearly horizontal drags.
              nestedScrollEnabled
              renderItem={({ index }) => {
                const offset = pagePosition(index) - todayIndex;
                return (
                  <View
                    onLayout={e => onPageLayout(offset, e)}
                    style={[
                      { width: pageWidth },
                      rtl ? styles.pageRtl : styles.pageLtr,
                    ]}>
                    {renderDay(offset)}
                  </View>
                );
              }}
            />
          ) : (
            // Before the page has been measured (the first frame, and a
            // test renderer) there is no pager — so draw the day the card
            // is on, not today, or an evening open would show today's
            // rows for a frame under a bar already saying tomorrow.
            //
            // AT ITS OWN HEIGHT, never the height kept from the last
            // launch. It was held to that for a build (`minHeight`), and
            // the kept height is only as good as the launch it came from:
            // one written when the table was taller — by a build that
            // counted the carried fast in the page, 48 dp on a Pixel 10
            // Pro — stood as a blank band under Isha for the whole of the
            // launch run, until the pager mounted and measured. The pages
            // are one height now, so the day standing in is already the
            // pager's height; and where it is not, the table growing a
            // line when the pager arrives is the smaller fault.
            renderDay(selected)
          )}
        </View>
      </View>
  );

  /**
   * The questions a row can ask. ONE WINDOW CANNOT OPEN BESIDE ANOTHER ON AN
   * IPHONE: with Minimal's sheet up they are drawn inside it, or a tap on a
   * passed prayer there asked nothing at all.
   */
  const sheetUp = minimal && timesOpen;
  const questions = (
    <>
      {excusedSheets}
      {/* The question a tap on a passed prayer opens — from the rows, or
          from the minimal sheet's checks. */}
      <LogPassedPrayerSheet
        question={
          question
            ? {
                prayer: t(`prayer.${question.prayer}`),
                day: `${getDayLabel(question.offset)} · ${getDayDate(question.offset)}`,
                answers: question.answers,
                secondOpen: question.secondOpen,
              }
            : null
        }
        onAnswer={answerPassed}
        onCancel={dismissQuestion}
      />
      <LogMoreSheet
        actions={logMore}
        day={logMore.more ? `${getDayLabel(logMore.more.offset)} · ${getDayDate(logMore.more.offset)}` : ''}
      />
      {/* The question a tap on the fast check can ask (Ramadan). */}
      {fastCheck.sheet}
    </>
  );
  return (
    <Outer
      style={
        fullBleed
          ? roomy
            ? styles.cardRoomy
            : styles.cardBleed
          : wide
            ? [styles.widePage, { gap: wide.page.gap }, wide.page.beside && styles.wideBeside]
            : [styles.card, { borderRadius: HOME_TABLE_RADIUS, ...cardEdgeStyle(palette) }]
      }>
      {/* Full-bleed, the hero GROWS: the card fills the page and the hero
          takes whatever the table leaves, so the sky ends at the tab bar
          and the page has no band of nothing under the rows. */}
      <PanGestureHandler
        enabled={minimal}
        activeOffsetY={-14}
        failOffsetX={[-18, 18]}
        onGestureEvent={swipeUpEvent}
        onHandlerStateChange={onSwipeUpState}>
      <HeroWrap
        // A REAL VIEW, ALWAYS. The handler above is bound to this view by
        // its tag, and a view with nothing to draw is one Fabric is free to
        // flatten out of the native tree — leaving the handler the tag of
        // a view that is not there. MinimalSwipe's views carry the same
        // prop for the same reason.
        collapsable={false}
        nativeID={LIVE_TODAY_ID}
        // Minimal: the whole hero is the way to the day's times — by the
        // drag up above, and for a screen reader by its prayer's line.
        {...(minimal
          ? {
              // Not an element of its own: as one it swallowed the page —
              // the figures, the prayer's line, the footer and the heart
              // inside it were one "button" that said none of them. Its
              // children are read instead, and the prayer's line is the
              // screen reader's way to the times (HeroToday, `onOpenTimes`).
              accessible: false,
            }
          : {})}
        style={[
          styles.heroWrap,
          { paddingBottom: footPad },
          heroColumnPad,
          { paddingTop: heroTop },
          fullBleed && !roomy && styles.heroWrapBleed,
          // Tabletop (a foldable half open, flat on a table): the hero
          // stands to the hinge, not to the page's slack — see `heroHeight`.
          fullBleed && !roomy && heroHeight != null && { flexGrow: 0, height: Math.round(heroHeight) },
          roomy && [styles.heroWrapRoomy, { height: roomyHeroHeight }],
          wide && [styles.heroWrapWide, cardEdgeStyle(palette), wide.page.beside ? styles.heroWrapBeside : { height: widePanel }],
          // Full-bleed, the sky IS the wrap's ground — a tint under it
          // would show as a band wherever the two disagreed by a pixel.
          { backgroundColor: heroFill ? 'transparent' : palette.accentBg },
        ]}>
        {/* The posed twin, under the real hero and never seen: what the
            kept launch picture shows instead of the hero as it is —
            boot/poseHero.ts. Only when there is an interval to pose at,
            nothing chosen, and no launch run drawing. */}
        {twinUp && interval && heroBox && target ? (
          // THE CAPTURED BOX IS THE SKY'S, NOT THE HERO'S. The twin is
          // drawn to a file by its ref (poseHero.ts, view-shot), and the
          // file is the ref's own bounds: the hero's box, which its sky
          // bleeds out of — under the status bar and out to the edges.
          // Captured at the box, the picture lost the bleed, and the
          // kept launch picture drew the posed hero into a frame of the
          // real hero's sky as it was when the picture was taken: under
          // the Sky theme, where the sky moves through a prayer, a dark
          // square of Fajr inside the dawn's rose. So the ref is a view
          // the size of the sky, and the hero sits inside it at the
          // bleed's inset — the same box as before, drawn whole.
          <View
            ref={poseRef}
            collapsable={false}
            pointerEvents="none"
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            // Beside a vertical bar the sky also runs on under the column
            // (HeroSky), so the box takes that in too — cut at the hero's
            // edge, the picture showed the column's strip of sky as it was
            // when kept, beside the posed one.
            style={{
              position: 'absolute',
              left: heroBox.x - skySide - twinBarLeft,
              top: heroBox.y - heroTop,
              width: heroBox.w + skySide * 2 + twinBarLeft + twinBarRight,
              height: heroBox.h + heroTop + SPACING.lg,
            }}>
            {vbar && (twinBarLeft || twinBarRight) ? (
              <View
                style={[
                  styles.twinColumn,
                  twinBarRight ? { right: 0 } : { left: 0 }, // rtl-safe: the vertical bar is on a physical side
                  {
                    width: vbar.width,
                    top: vbar.occludedTo + SPACING.md - (heroBox.y - heroTop),
                  },
                ]}>
                <VerticalBarActionsBand actions={columnActions} />
              </View>
            ) : null}
            <View
              collapsable={false}
              style={{
                position: 'absolute',
                left: skySide + twinBarLeft,
                top: heroTop,
                width: heroBox.w,
                height: heroBox.h,
              }}>
            <HeroToday
              target={heroTarget ?? target}
              chosen={false}
              onExpire={noop}
              today={timings}
              skyToday={skyDay}
              latitude={latitude}
              longitude={longitude}
              tomorrowFajr={skyTomorrowFajr}
              dayClock={dayClock}
              expanded={heroExpanded}
              tier={heroTier}
              bleed={{ horizontal: skySide, top: heroTop, bottom: footPad }}
              statusBarInset={underStatusBar ? insets.top : 0}
              fill={heroFill}
              topRow={fullBleed ? (minimal ? { renderHelp, renderSettings } : { renderLocation, renderSettings }) : undefined}
              renderTilawah={renderTilawah}
            blockSide={blockSide}
            renderQiblaPill={renderQiblaPill}
              minimal={minimal}
              footer={footer}
              night={minimal ? null : heroNight}
              captionLead={captionLead}
              frozenAt={interval.fromAt}
              skyTheme={skyTheme}
              skyVariant={settings.skyVariant}
              heroLook={settings.heroLook}
              band={desktopLayout}
              panel={!!wide}
            />
            </View>
          </View>
        ) : null}
        {target ? (
          <HeroToday
            target={heroTarget ?? target}
            chosen={chosenKey !== null}
            onExpire={clearChosen}
            onInterval={onInterval}
            onLayout={onRealHeroLayout}
            launchRun={runWanted}
            skyTheme={skyTheme}
            skyVariant={settings.skyVariant}
            heroLook={settings.heroLook}
            band={desktopLayout}
              panel={!!wide}
            today={timings}
            skyToday={skyDay}
            latitude={latitude}
            longitude={longitude}
            tomorrowFajr={skyTomorrowFajr}
            dayClock={dayClock}
            layoutKey={layoutKey}
            expanded={heroExpanded}
            tier={heroTier}
            bleed={{ horizontal: skySide, top: heroTop, bottom: footPad }}
            statusBarInset={underStatusBar ? insets.top : 0}
            fill={heroFill}
            topRow={fullBleed ? (minimal ? { renderHelp, renderSettings } : { renderLocation, renderHelp, renderSettings }) : undefined}
            renderTilawah={renderTilawah}
            blockSide={blockSide}
            renderQiblaPill={renderQiblaPill}
            minimal={minimal}
            recess={recess}
            footer={footer}
            onFooterPress={onFooterPress}
            night={minimal ? null : heroNight}
            captionLead={captionLead}
            onOpenTimes={minimal ? onOpenTimes : undefined}
            // Not on a roomy page: the hero is not under the status bar
            // there, so the bar takes the page's ink like every other tab.
            ownsStatusBar={underStatusBar}
          />
        ) : null}
      </HeroWrap>
      </PanGestureHandler>

      {/* Minimal: no table — the day’s times are a drag up away (HomeScreen's
          sheet), and the hero has the page. */}
      {minimal ? null : wide ? (
        <View onLayout={onWideRow} style={[styles.wideRow, { gap: wide.page.gap }, wide.page.beside && styles.wideRowBeside]}>
          <View
            style={[
              { gap: wide.page.gap },
              wide.page.sides === 2 ? styles.wideDayOfThree : wide.page.sides === 1 ? styles.wideDayOfTwo : styles.wideDayAlone,
            ]}>
            <GlassSurface onLayout={onWideTable} style={[styles.card, { borderRadius: HOME_TABLE_RADIUS, ...cardEdgeStyle(palette) }]}>
              {table}
            </GlassSurface>
            {wide.under}
          </View>
          {wide.sides}
        </View>
      ) : (
        table
      )}
      {sheetUp ? null : questions}
      {minimal ? (
        <TodayTimesSheet
          visible={timesOpen}
          over={sheetUp ? questions : null}
          progress={sheetProgress}
          onClose={onCloseTimes}
          title={`${getDayLabel(sheetOffset)} · ${getDayDate(sheetOffset)}`}
          subtitle={getHijriDate ? getHijriDate(sheetOffset) : undefined}
          hint={hint}
          rows={sheetRowsShown}
          days={sheetDaysShown}
          offset={sheetOffset}
          onTurn={setSheetOffset}
          isToday={sheetOffset === 0}
          onPrev={dayAt(sheetOffset - 1) ? () => setSheetOffset(o => o - 1) : undefined}
          onNext={dayAt(sheetOffset + 1) ? () => setSheetOffset(o => o + 1) : undefined}
          onBackToToday={() => setSheetOffset(0)}
          onMonth={onOpenMonth}
          qibla={qiblaBearing != null ? { bearing: qiblaBearing, onPress: onOpenQibla } : undefined}
          place={placeLabel ? { label: placeLabel, onPress: onOpenPlace } : undefined}
          source={timesSource}
          // On the day the sheet opens on — today, or after Isha tomorrow,
          // where Today has already gone: Ramadan's rows are about now.
          extra={
            sheetOffset === 0 || sheetOffset === landingRef.current
              ? timesSheetExtra?.(onCloseTimes)
              : undefined
          }
        />
      ) : null}
      <ConfirmModal
        visible={pendingLayout !== null}
        title={t('settings.themeRestartTitle', 'Restart required')}
        message={t('settings.layoutRestartBody')}
        confirmLabel={t('settings.themeRestartConfirm', 'Restart')}
        cancelLabel={t('common.cancel', 'Cancel')}
        onCancel={() => setPendingLayout(null)}
        onConfirm={() => {
          const on = pendingLayout;
          setPendingLayout(null);
          if (on !== null) applySettingsAndRestart(settingsNow(), { minimalUi: on }, updateSettings, t);
        }}
      />
    </Outer>
  );
}

export const TodayCard = memo(TodayCardImpl);
