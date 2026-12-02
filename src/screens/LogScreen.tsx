/**
 * The Log — prayers and fasting on one screen (design review 2c).
 *
 * They were two screens with two visual languages recording the same act:
 * what you did today. Merged, they share one graph — green depth for
 * prayers, an amber ring for the fast — and one day column. The stats
 * trio and the two "all logged days" lists are gone: the graph already
 * shows the streak, so the number only has to name it, and a wall of
 * squares says more than a scrolling list of dates ever did.
 *
 * Everything either screen could DO is still here: the four statuses, the
 * private note per prayer, marking and unmarking a fast, the day-before
 * reminder and the sunnah calendar (behind "All upcoming", since a calendar
 * is reference, not a daily action).
 *
 * THE SCREEN SHOWS A DAY, not today. It used to be welded to `dayKey()`,
 * which meant the journal could only ever be written forward: a prayer you
 * forgot to mark last night was unreachable the next morning, and a record
 * you cannot correct is one you stop trusting. Any day back to the first
 * one you ever logged can be opened — with the arrows, or by tapping its
 * square in the graph — and every control on the screen writes to whichever
 * day is open. Forward stops at today, because a log of the future is a
 * plan, and this screen is not for plans.
 */
// tokens-ok: the owed band is the danger colour as a tint; the palette has no danger tint
import { Chip, Stepper } from '../components/ui';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useWindowSize } from '../responsive/windowSize';
import { useTranslation } from 'react-i18next';
import { useIsFocused, useNavigation, useScrollToTop } from '@react-navigation/native';
import notifee, { EventType } from '../native/Alerts';
import { JOURNAL_LOG_ACTION_ID } from '../notifications/prayerNotifications';
import { useAppPalette } from '../hooks/useAppPalette';
import { useKeyboardAwareScroll } from '../hooks/useKeyboardAwareScroll';
import { useIsActive } from '../hooks/useIsActive';
import { ConfirmModal } from '../components/ConfirmModal';
import { LogOptionsButton, LogOptionsSheet } from './log/LogOptionsSheet';
import { FillSummary } from '../components/FillSummary';
import { ResetScopePicker } from '../components/ResetScopePicker';
import { SunnahChip } from './log/SunnahChip';
import { ExcusedChip } from './log/ExcusedChip';
import { JamButton } from './log/JamButton';
import { JAM_PARTNER, jamOfferAfter } from '../journal/jam';
import { useJamOffer } from '../journal/useJamOffer';
import { quickLogPhase } from '../journal/quickLog';
import { PracticeStatsRow } from './log/PracticeStatsRow';
import { useLayoutRtl } from '../i18n/useLayoutRtl';
import { IshaExtras } from './log/IshaExtras';
import { CenteredColumn } from '../responsive/CenteredColumn';
import { useAndroidSubScreenBack } from '../navigation/useAndroidSubScreenBack';
import { usePrayerSettings } from '../context/PrayerSettingsContext';
import { usePrayerDay } from '../hooks/usePrayerDay';
import {
  durableEncryptedGet,
  durableEncryptedSet,
} from '../storage/durableWrite';
import {
  FASTING_KEY,
  JOURNAL_KEY,
  SUNNAH_KEY,
  dayKey,
  primePractice,
  usePracticeHistory,
} from '../practice/practiceStore';
import { weeksToCover } from '../practice/historyWeeks';
import { buildStrip } from '../practice/stripRecord';
import { PracticeStrip } from '../practice/PracticeStrip';
import { formatHijriLabel } from '../hijri/formatHijriLabel';
import { computePracticeStats, owedDays } from '../practice/practiceStats';
import { getCachedPrayerTimes } from '../prayer/prayerStorage';
import { getEffectiveDataProvider } from '../settings/effectiveProvider';
import { applyOffsets } from '../settings/prayerOffsets';
import { applyImsakRule } from '../providers/imsak';
import { injectNightTimes } from '../utils/nightTimes';
import type { TimingsMap } from '../types/prayer';
import {
  coerceJournalEntries,
  computeCurrentStreak,
  computeLongestStreak,
  getEntryStatus,
  clearEntry,
  clearRange,
  isLogged,
  setEntryNote,
  upsertEntry,
  type JournalEntry,
  type JournalPrayer,
  type JournalStatus,
} from '../journal/journal';
import {
  SUNNAH_UNITS,
  coerceSunnahLog,
  cycleSunnah,
  dayAt,
  fieldFor,
  setSunnah,
  type SunnahLog,
} from '../journal/sunnah';
import { upcomingPrayers } from '../journal/upcoming';
import { onDeviceClock } from '../utils/prayerTimes';
import { dragTranslation, swipeDayDelta } from '../journal/daySwipe';
import { applyBackfill, planBackfill } from '../journal/backfill';
import { compareSlots, covers, excusedFnFor, livePeriods, NEVER_EXCUSED, openPeriods, type ExcusedFn, type Slot } from '../excused/excused';
import {
  addExcusedPeriod,
  editExcusedPeriod,
  removeExcusedPeriod,
  setExcusedPreferences,
  setExcusedScope,
  setExcusedThisDeviceOnly,
  storedExcusedFn,
  switchExcusedOff,
  switchExcusedOn,
} from '../excused/excusedStore';
import { addEndInitial, currentSlot, endChoicesAt, slotConflict } from '../excused/excusedSlots';
import { needsScope, periodInRamadan, ramadanDaysToOffer, worthOffering, type OfferedDay } from '../excused/excusedRamadan';
import { addExcusedFasts, clearStaleExcusedFasts } from '../excused/excusedLink';
import { ExcusedFastsSheet } from './log/ExcusedFastsSheet';
import type { ExcusedScope, ExcusedStore } from '../excused/excused';
import { periodLabel, scopeLabel, slotLabel } from './log/slotLabel';
import { ExcusedSlotPicker } from './log/ExcusedSlotPicker';
import { applyMonthFill, planMonthFill } from '../journal/fillMonths';
import { resetPlans, type ResetPlan } from '../journal/resetLog';
import { installedOnDay } from '../journal/installDate';
import { syncEndOfDayReminderForDay } from '../notifications/endOfDayLog';
import { RamadanSummaryCard } from './ramadan/RamadanSummaryCard';
import { dropDaruriAlertsForLogged } from '../notifications/prayerNotifications';
import { loggedPrayersOn } from '../journal/loggedPrayers';
import {
  coerceFastEntries,
  findFastEntry,
  liveFasts,
  isRecommendedVoluntaryFastDay,
  ramadanDayNumber,
  fastStateOf,
  type FastEntry,
} from '../fasting/fasting';
import { writeFasted, writeFastCleared, writeNotFasted } from '../fasting/fastWrites';
import { fastBalance, makeUpCountsOn } from '../fasting/balance';
import { ODD_NIGHT_EVES } from '../ramadan/ramadanYear';
import { fastExcusedFn } from '../excused/excusedRamadan';
import { followToday } from '../journal/followToday';
import { RamadanChoiceSheet } from './ramadan/RamadanChoiceSheet';
import { cardEdgeStyle, inputChromeStyle } from '../theme/chrome';
import { tabularNumeralStyle } from '../theme/textScale';
import { useClockFormatter } from '../hooks/useClockFormatter';
import { useMinimalUi, useTabBarInset } from '../navigation/tabBarInset';
import { useTabPageTop } from '../navigation/useTabPageTop';
import { useTabBarScroll } from '../navigation/tabBarVisibility';
import { RADIUS, SPACING } from '../theme/tokens';
import { TYPE } from '../theme/typography';
import { useHijriCalendarVersion } from '../hijri/useHijriCalendarVersion';
import { solidColor } from '../theme/appPalette';
import { ramadanRows } from '../ramadan/ramadanSettings';

const PRAYERS: JournalPrayer[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const STATUSES: JournalStatus[] = ['on-time', 'late', 'missed', 'qadha'];
/** A prayer row's vertical padding: five of them and the day must fit a phone. */
const LOG_ROW_PAD = 6;
/** Under this window height the graph gives up height — see `shortScreen`. */
const LOG_DENSE_BELOW_HEIGHT = 760;
/** Where the graph choice is kept — 'prayer' (the strip) or 'day' (the grid). */
/** The heatmap's scale on such a phone. */
const HEATMAP_SHORT_SCALE = 0.8;

/**
 * A `YYYY-MM-DD` key back into a local Date, anchored at noon.
 *
 * Noon and not midnight: adding or subtracting a day around a DST boundary
 * can land on an hour that does not exist locally, and the resulting Date
 * rolls into the neighbouring day. The log would then skip 30 March or
 * repeat 26 October once a year, in exactly the countries that would never
 * think to report it.
 */
function dateFromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0);
}

/**
 * How many owed prayers get a chip of their own under the grid.
 *
 * Six fills about two rows on a narrow phone. Past that the shortcut turns
 * back into the scrolling wall of dates this screen deleted in review 2c —
 * the rest are still in the graph, and the counter says how many.
 */
const OWED_CHIP_LIMIT = 6;

/** "2 Aug" — short enough for a chip, unambiguous inside a year. */
function formatOwedDate(key: string, locale: string): string {
  return dateFromKey(key).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
  });
}

/** Oldest day with anything recorded, or null for an empty journal. */
function earliestEntryOf(entries: JournalEntry[]): string | null {
  let first: string | null = null;
  // Cleared cells do not reach back: a day the user emptied is not a day
  // the record starts on.
  for (const e of entries) {
    if (isLogged(e) && (first === null || e.date < first)) first = e.date;
  }
  return first;
}

export function LogScreen() {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const clock = useClockFormatter();
  /**
   * Tapping the tab you are already on returns this screen to the top —
   * the standard idiom on both platforms, and the only way back up a
   * long page without a lot of swiping. `useScrollToTop` listens for
   * `tabPress` and acts only while this screen is focused, so pressing a
   * DIFFERENT tab still just navigates.
   */
  const scrollRef = useRef<ScrollViewInstance>(null);
  useScrollToTop(scrollRef);
  const kb = useKeyboardAwareScroll<ScrollViewInstance>(scrollRef);
  const tabBarInset = useTabBarInset();
  const pageTop = useTabPageTop();
  /**
   * A SHORT PHONE. Under 760dp of window the page cannot hold the graph
   * and the day at their full size, so the graph gives: the stat tiles
   * drop their third line and the heatmap is drawn at four fifths,
   * reclaiming the height it no longer paints. The day's card — the
   * thing the page is for — keeps its size.
   */
  const windowHeight = useWindowSize().height;
  const shortScreen = windowHeight > 0 && windowHeight < LOG_DENSE_BELOW_HEIGHT;
  const [heatmapH, setHeatmapH] = useState(0);
  const [optionsOpen, setOptionsOpen] = useState(false);
  // The bar gets out of the way while reading — see tabBarVisibility.ts.
  const tabBarScroll = useTabBarScroll();
  const navigation = useNavigation();
  const {
    settings,
    hydrated: settingsHydrated,
    updateSettings,
  } = usePrayerSettings();
  const { state } = usePrayerDay(settings, settingsHydrated);
  /**
   * Today's times ON THE PHONE'S CLOCK, for everything that is compared
   * with "now": which prayers have come, the current prayer, the Jamʿ
   * offer. With a place set by hand in another zone the day's times are
   * that place's wall clock (Istanbul's Dhuhr reads 12:58) and `new Date()`
   * is the phone's (11:05 in Stockholm, the same instant as 13:05 there) —
   * so the Log greyed out a prayer that had begun: "Not yet — its time has
   * not come". Today has always read them this way (`phoneView`). The rows
   * still SHOW the place's own times; only the comparisons use these.
   * On the phone's own zone `onDeviceClock` returns the same object.
   */
  const todayOnPhoneClock = useMemo(
    () => (state.phase === 'ready' ? onDeviceClock(state.today, state.baseDate, state.clock) : undefined),
    [state],
  );
  useAndroidSubScreenBack();

  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [fasts, setFasts] = useState<FastEntry[]>([]);
  const [sunnah, setSunnahLog] = useState<SunnahLog>({});
  const [hydrated, setHydrated] = useState(false);
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [openNote, setOpenNote] = useState<JournalPrayer | null>(null);
  const [actionTargetPrayer, setActionTargetPrayer] =
    useState<JournalPrayer | null>(null);
  const today = dayKey();
  /**
   * The day being shown and written to. Defaults to today, and every write
   * on this screen goes here rather than to `today`.
   */
  const [selected, setSelected] = useState(today);
  // On today, the screen follows today across midnight (`followToday`); on
  // a day the user stepped to, it stays. Done in render, the way React asks
  // for state derived from a changed input: no frame of yesterday is drawn.
  const [seenToday, setSeenToday] = useState(today);
  if (seenToday !== today) {
    setSeenToday(today);
    setSelected(cur => followToday(cur, seenToday, today));
  }
  const isToday = selected === today;
  /** The day, readable from callbacks that must not be rebuilt when it
   *  changes — the pan responder, above all: rebuilding it mid-gesture
   *  drops the drag. */
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  /**
   * Ticks once a minute, only while today is on screen. It exists so a row
   * greyed out as "not yet" opens itself the minute the adhan time passes,
   * instead of the user tapping a dead chip and wondering what is broken.
   */
  const [minuteTick, setMinuteTick] = useState(0);
  // Foreground and focused, like the other clocks in the app — a minute
  // tick is small, but it was the one timer here still running in a
  // pocket (docs/design/background-power.md). Coming back re-arms it and
  // bumps once, so a row that came due while away opens at once.
  const logActive = useIsActive();
  useEffect(() => {
    if (!isToday || !logActive) return;
    setMinuteTick(n => n + 1);
    const id = setInterval(() => setMinuteTick(n => n + 1), 60000);
    return () => clearInterval(id);
  }, [isToday, logActive]);
  const selectedDate = useMemo(() => dateFromKey(selected), [selected]);
  /** Forward is barred past today — see the header comment. */
  const canGoForward = selected < today;

  const stepDay = useCallback(
    (delta: number) => {
      setSelected(cur => {
        const d = dateFromKey(cur);
        d.setDate(d.getDate() + delta);
        const next = dayKey(d);
        return next > today ? cur : next;
      });
    },
    [today],
  );

  /**
   * ── The day panel is a page you can throw sideways ──────────────────
   *
   * The arrows are precise and slow: reaching last month is thirty taps,
   * and the graph above already shows the square you want. Dragging the
   * panel is how anyone expects to move between days, and both remain —
   * the arrows for one day at a time, the drag for the habit.
   *
   * PanResponder rather than a paged ScrollView because this lives INSIDE
   * a vertical ScrollView: the responder only claims the gesture once it
   * is decisively horizontal, so scrolling the page still works with a
   * finger anywhere on the panel, including on top of it.
   *
   * The decision itself is `swipeDayDelta`, kept out of here and unit
   * tested — a gesture cannot be tested in Jest, an intent can.
   */
  const panX = useRef(new Animated.Value(0)).current;
  const panWidth = useRef(0);
  const canGoForwardRef = useRef(false);
  canGoForwardRef.current = canGoForward;
  /**
   * Which way a swipe runs — from the app's language, NOT `I18nManager`.
   *
   * The app mirrors itself with a Yoga `direction` rather than `forceRTL`,
   * so `I18nManager.isRTL` follows the phone, not the app: an English phone
   * with the app in Arabic reported `false` while the arrows either side of
   * the date were mirrored. The gesture then ran opposite to the buttons
   * doing the same job six points away. See `useLayoutRtl`.
   *
   * Held in a ref because the pan responder must NOT be rebuilt when the
   * language changes mid-gesture, and read at gesture time so a language
   * switch still takes effect on the next swipe.
   */
  const rtlLayout = useLayoutRtl();
  const rtlRef = useRef(rtlLayout);
  rtlRef.current = rtlLayout;
  const settle = useCallback(
    (delta: -1 | 0 | 1) => {
      if (delta === 0) {
        Animated.spring(panX, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 0,
          speed: 18,
        }).start();
        return;
      }
      // Out, swap the day, then in from the other side: the day being
      // replaced leaves the way the finger sent it, which is what makes it
      // read as a page rather than a redraw.
      const width = panWidth.current || 320;
      const rtl = rtlRef.current;
      const outward = (delta === -1 ? 1 : -1) * (rtl ? -1 : 1) * width;
      Animated.timing(panX, {
        toValue: outward,
        duration: 120,
        useNativeDriver: true,
      }).start(() => {
        stepDay(delta);
        panX.setValue(-outward);
        Animated.spring(panX, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 0,
          speed: 18,
        }).start();
      });
    },
    [panX, stepDay],
  );

  // As the navigator reads it (tabBarInset.ts): where the swipe is off
  // — the Mac, beside a vertical bar — the days keep their own.
  const minimalUi = useMinimalUi();
  const minimalRef = useRef(minimalUi);
  minimalRef.current = minimalUi;
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // Never on touch-down: a tap on a status chip must reach the chip.
        onStartShouldSetPanResponder: () => false,
        // Under Minimal a sideways drag turns the TAB (MinimalSwipe), so
        // the card does not take it; the chevrons still step the days.
        onMoveShouldSetPanResponder: (_e, g) =>
          !minimalRef.current && Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
        onPanResponderMove: (_e, g) => {
          panX.setValue(
            dragTranslation({
              dx: g.dx,
              canGoForward: canGoForwardRef.current,
              rtl: rtlRef.current,
            }),
          );
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_e, g) => {
          settle(
            swipeDayDelta({
              dx: g.dx,
              vx: g.vx,
              width: panWidth.current || 320,
              canGoForward: canGoForwardRef.current,
              rtl: rtlRef.current,
            }),
          );
        },
        onPanResponderTerminate: () => settle(0),
      }),
    [panX, settle],
  );

  /**
   * A press on the notification's "Log prayer" writes the entry itself —
   * `prayerLogAction` owns that, and it works with the app closed, which is
   * the only way a button on a notification is any use. This handler is the
   * cosmetic half: if the Log happens to be open, jump to the day it landed
   * on and flash the row, so the record visibly gains what was just claimed
   * rather than changing behind the user's back.
   */
  useEffect(() => {
    const sub = notifee.onForegroundEvent(({ type, detail }) => {
      if (type !== EventType.ACTION_PRESS) return;
      const id = detail.pressAction?.id ?? '';
      if (!id.startsWith(JOURNAL_LOG_ACTION_ID)) return;
      const data = detail.notification?.data as
        | Record<string, unknown>
        | undefined;
      const fromId = id.startsWith(`${JOURNAL_LOG_ACTION_ID}:`)
        ? id.slice(JOURNAL_LOG_ACTION_ID.length + 1)
        : null;
      const name = (fromId ?? data?.prayer) as JournalPrayer;
      if (!PRAYERS.includes(name)) return;
      // The day the ALERT was for, which after midnight is not today — the
      // write lands there, so the screen must follow it there.
      const date = data?.targetDate;
      setSelected(
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
          ? date
          : dayKey(),
      );
      setActionTargetPrayer(name);
      setTimeout(() => setActionTargetPrayer(null), 4000);
    });
    return sub;
  }, []);

  /**
   * Bumped by the "try again" button of the load-failed alert, so a read
   * that failed can be repeated without leaving the tab.
   */
  const [loadAttempt, setLoadAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    // STRICT reads, and a failure is a failure. These used to swallow
    // their errors into null, which read as "nothing logged yet": the
    // screen hydrated onto three empty stores, drew a blank record, and
    // the next tap wrote that blank record plus one entry back to disk
    // (issue #38). Now a store that exists and cannot be read leaves the
    // screen unhydrated — every write below refuses until it is.
    void Promise.all([
      durableEncryptedGet(JOURNAL_KEY, { strict: true }),
      durableEncryptedGet(FASTING_KEY, { strict: true }),
      durableEncryptedGet(SUNNAH_KEY, { strict: true }),
    ])
      .then(([j, f, s]) => {
        if (cancelled) return;
        if (j) setEntries(coerceJournalEntries(JSON.parse(j)));
        if (f) setFasts(coerceFastEntries(JSON.parse(f)));
        if (s) setSunnahLog(coerceSunnahLog(JSON.parse(s)));
        setHydrated(true);
      })
      .catch(e => {
        if (cancelled) return;
        console.warn('LogScreen load failed:', e);
        Alert.alert(
          t('journal.loadFailedTitle', 'Could not load journal'),
          t(
            'journal.loadFailedBody',
            'Your data is safe on disk but could not be read right now. Please try opening the journal again.',
          ),
          [
            { text: t('common.cancel', 'Cancel'), style: 'cancel' },
            {
              text: t('common.tryAgain', 'Try again'),
              onPress: () => setLoadAttempt(n => n + 1),
            },
          ],
        );
      });
    return () => {
      cancelled = true;
    };
  }, [t, loadAttempt]);

  /**
   * The one lock on every write this screen makes. `entries`, `fasts` and
   * `sunnah` start empty and fill in when the read above lands; a write
   * before that — or after a read that failed — would be "empty plus this
   * tap", and that is how a record is lost. Read through a ref so the
   * persist callbacks below need not be rebuilt for it.
   */
  const hydratedRef = useRef(hydrated);
  hydratedRef.current = hydrated;

  /**
   * Anything that writes practice data from OUTSIDE this screen — the
   * end-of-day notification's "log the day" button, most of all — lands
   * here without a reload. The screen keeps its own copy as the thing it
   * renders and writes; this only pulls in changes it did not make.
   */
  const store = usePracticeHistory();
  /**
   * Excused prayers (docs/ramadan-excused-plan.md §4.6), from the same read
   * as the journal: out of the streaks and the graph's gaps, and left alone
   * by every fill. With no periods it excuses nothing.
   */
  const excused = useMemo(() => excusedFnFor(store.excused), [store.excused]);
  const excusedRef = useRef(excused);
  excusedRef.current = excused;
  useEffect(() => {
    if (!hydrated || !store.hydrated) return;
    setEntries(cur => (cur === store.journal ? cur : store.journal));
    setFasts(cur => (cur === store.fasts ? cur : store.fasts));
    setSunnahLog(cur => (cur === store.sunnah ? cur : store.sunnah));
  }, [hydrated, store.hydrated, store.journal, store.fasts, store.sunnah]);

  const persistJournal = useCallback(
    /** `dates` names the days this write touched — one, normally; every
     *  backfilled day when the button below is used. */
    async (next: JournalEntry[], dates: string[] = [selectedRef.current]) => {
      if (!hydratedRef.current) return;
      const prev = entries;
      setEntries(next);
      // Published before the write, not after it. Encrypting and writing a
      // journal with a year in it is long enough to watch, and every other
      // surface — Home's graph, the Today summary — used to sit on the old
      // value until it finished. `primePractice` hands over the value we
      // already have rather than sending everyone back to disk for it.
      primePractice({ journal: next });
      try {
        await durableEncryptedSet(JOURNAL_KEY, JSON.stringify(next));
        // A day that is now fully recorded has answered the evening's
        // "log today's prayers?" prompt before it was asked, so the prompt
        // is retired here rather than left to fire at us tonight.
        for (const date of dates) {
          void syncEndOfDayReminderForDay(date, next, excusedRef.current);
          // Same idea, one prayer at a time: a recorded prayer's own
          // second-time alerts have nothing left to say, and saying it
          // anyway is the app contradicting its own journal.
          void dropDaruriAlertsForLogged(date, loggedPrayersOn(next, date));
        }
      } catch (e) {
        console.warn('LogScreen journal persist failed', e);
        setEntries(prev);
        primePractice({ journal: prev });
        Alert.alert(
          t('journal.saveFailedTitle', 'Could not save'),
          t('journal.saveFailedBody', 'Please try again.'),
        );
      }
    },
    [entries, t],
  );


  const persistSunnah = useCallback(
    async (next: SunnahLog) => {
      if (!hydratedRef.current) return;
      const prev = sunnah;
      setSunnahLog(next);
      primePractice({ sunnah: next });
      try {
        await durableEncryptedSet(SUNNAH_KEY, JSON.stringify(next));
      } catch (e) {
        console.warn('LogScreen sunnah persist failed', e);
        setSunnahLog(prev);
        primePractice({ sunnah: prev });
      }
    },
    [sunnah],
  );

  /** The day on screen, as sunnah counts. Never undefined. */
  const sunnahToday = dayAt(sunnah, selected);

  /**
   * One tile per prayer, cycling. The count is the tile's whole state, so
   * tapping past the last one returns to nothing rather than needing a
   * second control to undo it — the row already carries four buttons.
   */
  const onSunnahTap = useCallback(
    (prayer: JournalPrayer) => {
      const field = fieldFor(prayer);
      // Asr, whose tile is not pressable. Belt and braces.
      if (!field) return;
      const max = SUNNAH_UNITS[prayer];
      const current = sunnahToday[field] as number;
      void persistSunnah(
        setSunnah(sunnah, selected, { [field]: cycleSunnah(current, max) }),
      );
    },
    [sunnah, selected, sunnahToday, persistSunnah],
  );

  const onToggleWitr = useCallback(() => {
    void persistSunnah(
      setSunnah(sunnah, selected, { witr: !sunnahToday.witr }),
    );
  }, [sunnah, selected, sunnahToday.witr, persistSunnah]);

  const onAddQiyam = useCallback(() => {
    void persistSunnah(
      setSunnah(sunnah, selected, { qiyam: sunnahToday.qiyam + 1 }),
    );
  }, [sunnah, selected, sunnahToday.qiyam, persistSunnah]);

  const onResetQiyam = useCallback(() => {
    if (sunnahToday.qiyam === 0) return;
    void persistSunnah(setSunnah(sunnah, selected, { qiyam: 0 }));
  }, [sunnah, selected, sunnahToday.qiyam, persistSunnah]);

  /**
   * Note drafts belong to the day on screen, so they are re-read whenever
   * the day changes — not once on hydrate. Getting this wrong would carry
   * one day's private note onto another and save it there.
   */
  useEffect(() => {
    if (!hydrated) return;
    const next: Record<string, string> = {};
    for (const p of PRAYERS) {
      const e = entries.find(x => x.date === selected && x.prayer === p);
      next[p] = e?.note ?? '';
    }
    setDraftNotes(next);
    setOpenNote(null);
    // Deliberately not keyed on `entries`: re-running on every save would
    // wipe whatever the user has typed since.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, selected]);

  /**
   * Jamʿ (`journal/jam.ts`): for ten seconds after Ẓuhr or Maghrib is
   * logged as prayed in its own time today, "+ Jamʿ" by ʿAṣr's or
   * ʿIshāʾ's time logs that one too.
   */
  const jam = useJamOffer();
  const todayTimesForJam = todayOnPhoneClock;
  const onMark = useCallback(
    (prayer: JournalPrayer, status: JournalStatus) => {
      // Tapping the selected status again clears it — the only way to undo
      // a mis-tap.
      if (getEntryStatus(entries, selected, prayer) === status) {
        void persistJournal(clearEntry(entries, selected, prayer));
        // Un-logging the first prayer takes its offer with it.
        if (jam.offer?.with === prayer) jam.show(null);
        return;
      }
      void persistJournal(upsertEntry(entries, selected, prayer, status));
      const partner = JAM_PARTNER[prayer];
      if (!partner) return;
      const now = new Date();
      const phase = isToday && todayTimesForJam ? quickLogPhase(prayer, todayTimesForJam, now) : 'not-yet';
      jam.show(
        jamOfferAfter({
          prayer,
          status: status === 'cleared' ? null : status,
          date: selected,
          today,
          inOwnWindow: phase === 'in-window' || phase === 'after-first',
          partnerStatus: getEntryStatus(entries, selected, partner),
          partnerExcused: excused(selected, partner),
        }),
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entries, selected, persistJournal, jam.offer, jam.show, isToday, today, todayTimesForJam, excused],
  );
  /** "+ Jamʿ": the offered prayer, on time; the offer is spent. */
  const onJam = useCallback(
    (prayer: JournalPrayer) => {
      jam.show(null);
      if (getEntryStatus(entries, selected, prayer) != null) return;
      void persistJournal(upsertEntry(entries, selected, prayer, 'on-time'));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entries, selected, persistJournal, jam.show],
  );

  const onSaveNote = useCallback(
    (prayer: JournalPrayer) => {
      void persistJournal(
        setEntryNote(entries, selected, prayer, draftNotes[prayer] ?? ''),
      );
    },
    [draftNotes, entries, selected, persistJournal],
  );

  // Fasted, not fasted, or nothing said (`fasting/fasting.ts`).
  const dayFastState = fastStateOf(findFastEntry(fasts, selected));
  const dayFast = dayFastState === 'fasted';
  // Ramadan is a property of the DAY being logged, not of the day the
  // logging happens on — back-filling a fast in Ramadan from the week
  // after must still record it as a Ramadan fast.
  const selectedRamadanDay = ramadanDayNumber(dateFromKey(selected));
  // An announcement that arrives moves the rows in force.
  const rowsVersion = useHijriCalendarVersion();
  /** Ramadan fasts still to make up, every year together (`fasting/balance.ts`). */
  const makeUp = useMemo(
    () =>
      fastBalance(
        fasts,
        { confirmEdges: settings.ramadanConfirmEdges, rows: ramadanRows(settings.hijriUserMonthStarts) },
        today,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fasts, settings.ramadanConfirmEdges, settings.hijriUserMonthStarts, today, rowsVersion],
  );
  /** "Make-up or voluntary?" — asked when a fast outside Ramadan could pay a day owed. */
  const [askFastKind, setAskFastKind] = useState(false);
  const toggleFast = useCallback(() => {
    // The screen's own lock (above): nothing is written before its read.
    // The writer reads the store again itself (`fasting/fastWrites`).
    if (!hydratedRef.current) return;
    if (dayFastState !== 'blank') {
      void writeFastCleared(selected);
      return;
    }
    if (selectedRamadanDay != null) {
      void writeFasted(selected, 'ramadan');
      return;
    }
    // Asked only where a make-up fast would pay a day: not on a date
    // before the Ramadan it is owed from had ended.
    if (makeUpCountsOn(makeUp, selected)) {
      setAskFastKind(true);
      return;
    }
    void writeFasted(selected, 'voluntary');
  }, [selected, dayFastState, selectedRamadanDay, makeUp]);
  /** "Fasted" on a day already marked not fasted: the other answer, in one tap. */
  const markFastedInstead = useCallback(() => {
    if (!hydratedRef.current) return;
    void writeFasted(selected, 'ramadan');
  }, [selected]);
  /** A Ramadan day not fasted: owed (`fasting/balance.ts`). */
  const markNotFasted = useCallback(() => {
    if (!hydratedRef.current) return;
    void writeNotFasted(selected);
  }, [selected]);

  // ── The graph ────────────────────────────────────────────────────────
  /**
   * The oldest day with anything on it, across both stores — the graph is
   * drawn back to this and no further. Fasts count as well as prayers: a
   * Ramadan logged before the journal was ever used is still history.
   */
  const earliestLogged = useMemo(() => {
    let earliest: string | null = null;
    for (const e of entries) {
      if (!isLogged(e)) continue;
      if (earliest === null || e.date < earliest) earliest = e.date;
    }
    for (const f of liveFasts(fasts)) {
      if (earliest === null || f.date < earliest) earliest = f.date;
    }
    return earliest;
  }, [entries, fasts]);

  /**
   * The first day with a PRAYER entry — where the unaccounted marks begin.
   *
   * Deliberately not `earliestLogged`, which counts fasts as well so the
   * grid can reach back to a Ramadan logged before the journal was used.
   * Marking every day since that Ramadan as "not filled in" would be the
   * app inventing an obligation the user never took on.
   */
  const firstPrayerLogged = useMemo(() => {
    let first: string | null = null;
    for (const e of entries) {
      if (!isLogged(e)) continue;
      if (first === null || e.date < first) first = e.date;
    }
    return first;
  }, [entries]);

  /**
   * How far back the graph is drawn.
   *
   * Three inputs, because the graph has to cover everything the user can
   * reach by any route: their first entry, the day they have currently
   * open (the arrows walk into months with nothing logged in them, and a
   * graph that stopped at the first entry left the open day off its own
   * chart), and whatever they have asked for by dragging the grid back.
   */
  const [extraWeeks, setExtraWeeks] = useState(0);
  const spanWeeks =
    Math.max(weeksToCover(earliestLogged), weeksToCover(selected)) + extraWeeks;
  const showMore = useCallback(() => setExtraWeeks(w => w + 26), []);

  const stripDays = useMemo(() => {
    const fasted = new Set(liveFasts(fasts).filter(f => f.completed).map(f => f.date));
    return buildStrip(entries, fasted, new Date(), spanWeeks, sunnah, firstPrayerLogged, excused);
  }, [entries, fasts, sunnah, spanWeeks, firstPrayerLogged, excused]);

  const streak = computeCurrentStreak(entries, new Date(), excused);
  const longestStreak = computeLongestStreak(entries, excused);

  /**
   * The four headline numbers, and the owed list behind the fourth.
   *
   * `now` is left to default rather than pinned: the only thing it decides
   * is which calendar month the sunnah rate and the fast count belong to,
   * this recomputes on every write, and a pinned clock would go stale at
   * midnight on the 1st for anyone who left the screen open.
   */
  const stats = useMemo(
    () =>
      computePracticeStats({
        entries,
        fasts,
        sunnah,
        streak,
        bestStreak: longestStreak,
      }),
    [entries, fasts, sunnah, streak, longestStreak],
  );

  /**
   * Owed mode — the fourth tile's answer to "which days".
   *
   * A count of three is only half a feature if finding those three means
   * hunting 4pt dots across ninety-one squares. Turning it on dims every
   * day that owes nothing, so the ones that do are the only thing left
   * lit, and names them as chips underneath for anyone who would rather
   * read than scan.
   */
  const [showOwed, setShowOwed] = useState(false);
  const owedDaySet = useMemo(() => owedDays(stats.owed), [stats.owed]);
  /**
   * Choosing a day leaves owed mode. The dimming has done its job the
   * moment it is acted on, and a grid still greyed out behind the day you
   * just opened reads as a stuck filter rather than a hint.
   */
  const onSelectDayFromGrid = useCallback((key: string) => {
    setShowOwed(false);
    setSelected(key);
  }, []);
  const toggleOwed = useCallback(() => setShowOwed(v => !v), []);

  /**
   * The selected day's prayer times, for the row labels and the iftar line.
   *
   * Today comes straight from `usePrayerDay`, which is already loaded and
   * already carries the user's per-prayer offsets. An older day is read
   * from the local cache and put through the same two transforms, so the
   * time next to "Asr" here is the one the rest of the app would have
   * shown that day rather than a raw provider value four minutes off.
   *
   * A miss is normal and silent: the cache holds about a year, and a day
   * older than that — or one logged in another city — simply shows no
   * times. Nothing on this screen depends on them.
   */
  const [pastTimes, setPastTimes] = useState<TimingsMap | null>(null);
  const coords =
    state.phase === 'ready'
      ? { latitude: state.latitude, longitude: state.longitude }
      : null;
  const lat = coords?.latitude;
  const lon = coords?.longitude;
  useEffect(() => {
    if (isToday || lat === undefined || lon === undefined) {
      setPastTimes(null);
      return;
    }
    let cancelled = false;
    void getCachedPrayerTimes({
      provider: getEffectiveDataProvider(
        settings.dataProviderAuto,
        settings.dataProvider,
        { latitude: lat, longitude: lon },
        settings.calculationMethod,
      ),
      latitude: lat,
      longitude: lon,
      date: dateFromKey(selected),
      calculationMethod: settings.calculationMethod,
      school: settings.school,
    })
      .then(raw => {
        if (cancelled) return;
        setPastTimes(
          raw
            ? injectNightTimes([
                applyImsakRule(applyOffsets(raw, settings.prayerOffsets), settings.imsakRule, settings.prayerOffsets),
              ])[0]
            : null,
        );
      })
      .catch(() => {
        if (!cancelled) setPastTimes(null);
      });
    return () => {
      cancelled = true;
    };
  }, [
    isToday,
    selected,
    lat,
    lon,
    settings.dataProviderAuto,
    settings.dataProvider,
    settings.calculationMethod,
    settings.school,
    settings.prayerOffsets,
    settings.imsakRule,
  ]);

  const dayTimes = isToday
    ? state.phase === 'ready'
      ? state.today
      : undefined
    : pastTimes ?? undefined;

  const maghrib = dayTimes?.Maghrib;
  const isSunnahDay = isRecommendedVoluntaryFastDay(selectedDate);
  const ramadanDay = ramadanDayNumber(selectedDate);

  /**
   * Prayers that have not happened yet, and so cannot be logged.
   *
   * Only ever non-empty on today: a past day happened in full, and there is
   * no future day to be on. It is deliberately keyed on the CLOCK, not on
   * "is this the current prayer" — the honest question is whether the time
   * has come, and the honest answer at 14:00 is that Isha has not.
   *
   * A day whose times we do not have (older than the cache, or logged in
   * another city) greys out nothing. Refusing to record a prayer because
   * the app has misplaced its timetable would be the app's problem charged
   * to the user.
   */
  const upcoming = useMemo(
    () => upcomingPrayers(PRAYERS, isToday ? todayOnPhoneClock : dayTimes, new Date(), isToday),
    // `minuteTick` re-runs this as the clock passes each prayer, so a row
    // un-greys itself while the screen is open rather than on next launch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isToday, dayTimes, todayOnPhoneClock, minuteTick],
  );

  /**
   * ── Excused days (docs/ramadan-excused-plan.md §4.6, T13) ────────────
   *
   * The options sheet's section, the Excused chip on each prayer's row,
   * and the pickers behind both. All of it only while the feature is on;
   * turning it off hides the controls and keeps the periods.
   */
  const excusedStore = store.excused;
  /**
   * The selected day's fast is excused by a period (scope fast or both,
   * `excused/excusedRamadan.ts`): its row says so instead of offering
   * "Fasted / Not fasted", as Today's check already stands down. A day
   * recorded by hand keeps its answer on show.
   */
  const dayFastExcused = useMemo(() => fastExcusedFn(excusedStore)(selected), [excusedStore, selected]);
  const openPeriod = useMemo(() => openPeriods(excusedStore.periods)[0] ?? null, [excusedStore]);
  const todayTimes = todayOnPhoneClock;
  /** The current prayer, or null without today's times (then the picker). */
  const nowSlot = useMemo(
    () => currentSlot(new Date(), todayTimes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [todayTimes, minuteTick],
  );
  /** Nothing after this can be picked: the current prayer, or today's Isha without times. */
  const pickLimit = useMemo<Slot>(() => nowSlot ?? { date: today, prayer: 'Isha' }, [nowSlot, today]);
  type SlotPick = {
    kind: 'start' | 'end';
    purpose: 'on' | 'off' | 'edit' | 'add-start' | 'add-end';
    initial: Slot;
    other: Slot | null;
    id?: string;
  };
  const [slotPick, setSlotPick] = useState<SlotPick | null>(null);
  /**
   * The period whose sheet is open — and, when it was opened from a
   * prayer's Excused chip, that prayer: the sheet then offers to end the
   * period there (`endChoicesAt`).
   */
  const [editingPeriod, setEditingPeriod] = useState<{ id: string; at: Slot | null } | null>(null);
  const [checkInOpen, setCheckInOpen] = useState(false);

  /**
   * The link to Ramadan (§4.7, T14): after a period is switched off,
   * edited, added or removed, the rows the link once added that nothing
   * touches now are cleared, and the Ramadan days the changed period
   * touches are offered as fasts to make up.
   */
  const [offeredFasts, setOfferedFasts] = useState<OfferedDay[] | null>(null);
  const ramadanOpts = useMemo(
    () => ({ confirmEdges: settings.ramadanConfirmEdges, rows: ramadanRows(settings.hijriUserMonthStarts) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.ramadanConfirmEdges, settings.hijriUserMonthStarts, rowsVersion],
  );
  /**
   * The Ramadan question (what a period excuses there: the prayer, the
   * fast, or both — `ExcusedScope`). Asked once per period, when it reaches
   * a Ramadan day: right after it is made or changed — BEFORE the fasts to
   * make up are offered, so a prayer-only period offers none — or, for one
   * that ran into Ramadan, the next time the Log is looked at. Dismissed,
   * it counts as both and is not asked again this session; the period's
   * sheet can still answer it. `scopeDismissed` holds every period handled
   * this session, answered or not.
   */
  const [scopeAsk, setScopeAsk] = useState<string | null>(null);
  const scopeDismissed = useRef(new Set<string>());
  const offerAfterScope = useRef(new Set<string>());
  const focused = useIsFocused();
  /**
   * Changes still being written and offered. The question waits for them:
   * asked in between, it opened under the fasts sheet that followed the
   * last answer — two sheets at once.
   */
  const [excusedBusy, setExcusedBusy] = useState(0);
  const afterExcused = useCallback(
    async (change: Promise<ExcusedStore | null>, which: (next: ExcusedStore) => string[]) => {
      setExcusedBusy(n => n + 1);
      try {
        await offerAfter(change, which);
      } finally {
        setExcusedBusy(n => n - 1);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store.fasts, ramadanOpts, today],
  );
  /** Write, clear what no period holds, then ask or offer. `afterExcused` is its only caller. */
  const offerAfter = async (change: Promise<ExcusedStore | null>, which: (next: ExcusedStore) => string[]) => {
    const next = await change;
    if (!next) return;
    const fastsNow = (await clearStaleExcusedFasts(next)) ?? store.fasts;
    const ids = new Set(which(next));
    const unasked = next.periods.some(
      p => ids.has(p.id) && needsScope(p, ramadanOpts, today) && !scopeDismissed.current.has(p.id),
    );
    if (next.enabled && unasked) {
      // The question first; its answer runs this again for these periods.
      for (const id of ids) offerAfterScope.current.add(id);
      return;
    }
    const seen = new Set<string>();
    const offer: OfferedDay[] = [];
    for (const p of next.periods) {
      if (!ids.has(p.id) || p.deleted || p.to == null) continue;
      for (const d of ramadanDaysToOffer(p, fastsNow, ramadanOpts, today)) {
        if (!seen.has(d.date)) {
          seen.add(d.date);
          offer.push(d);
        }
      }
    }
    if (worthOffering(offer)) setOfferedFasts(offer.sort((a, b) => (a.date < b.date ? -1 : 1)));
  };
  // A period not yet asked that reaches Ramadan — just made, or one that
  // ran into it — and nothing else open on the Log: ask.
  useEffect(() => {
    if (!focused || !excusedStore.enabled || scopeAsk || slotPick || editingPeriod || offeredFasts || excusedBusy) return;
    const due = livePeriods(excusedStore.periods).find(
      p => needsScope(p, ramadanOpts, today) && !scopeDismissed.current.has(p.id),
    );
    if (due) setScopeAsk(due.id);
  }, [focused, excusedStore, ramadanOpts, today, scopeAsk, slotPick, editingPeriod, offeredFasts, excusedBusy]);
  const answerScope = useCallback(
    (id: string, scope: ExcusedScope | null) => {
      // Handled for this session either way — before the sheet closes, so
      // the check above cannot see the period unanswered again while the
      // answer is still being written, and ask a second time.
      scopeDismissed.current.add(id);
      setScopeAsk(null);
      const pending = [...offerAfterScope.current];
      offerAfterScope.current.clear();
      if (scope == null) {
        // Not answered: counts as both, as before the question existed.
        if (pending.length) void afterExcused(Promise.resolve(excusedStore), () => pending);
        return;
      }
      void afterExcused(setExcusedScope(id, scope), () => [...new Set([...pending, id])]);
    },
    [afterExcused, excusedStore],
  );
  /** Switch off, then offer what the periods that were on touched. */
  const endExcused = useCallback(
    (slot: Slot) => {
      const wasOpen = openPeriods(excusedStore.periods).map(p => p.id);
      void afterExcused(switchExcusedOff(slot), () => wasOpen);
    },
    [excusedStore, afterExcused],
  );

  /**
   * The Excused chip on a prayer's row. Inside a period: that period, with
   * ending it at this prayer among what its sheet offers.
   * With a period after this prayer (the open one, or a past one): a past
   * period starting here, whose end is asked next and may not reach it.
   * Otherwise: the start picker, on this prayer, for a period that runs on.
   */
  const onExcusedChip = useCallback(
    (prayer: JournalPrayer, periodId: string | null) => {
      if (periodId) {
        setEditingPeriod({ id: periodId, at: { date: selected, prayer } });
        return;
      }
      const slot = { date: selected, prayer };
      const later = livePeriods(excusedStore.periods).some(p => compareSlots(p.from, slot) > 0);
      setSlotPick({
        kind: 'start',
        purpose: later ? 'add-start' : 'on',
        initial: slot,
        other: null,
      });
    },
    [selected, excusedStore],
  );

  const onPickSlot = useCallback(
    (slot: Slot) => {
      const pick = slotPick;
      setSlotPick(null);
      if (!pick) return;
      if (pick.purpose === 'on') void switchExcusedOn(slot);
      else if (pick.purpose === 'off') endExcused(slot);
      else if (pick.purpose === 'add-start') {
        // Then the end, held against this start.
        setSlotPick({
          kind: 'end',
          purpose: 'add-end',
          initial: addEndInitial(excusedStore.periods, slot, pickLimit),
          other: slot,
        });
      } else if (pick.purpose === 'add-end' && pick.other) {
        const before = new Set(excusedStore.periods.map(p => p.id));
        void afterExcused(addExcusedPeriod(pick.other, slot), next =>
          next.periods.filter(p => !before.has(p.id)).map(p => p.id),
        );
      } else if (pick.purpose === 'edit' && pick.id) {
        const p = excusedStore.periods.find(x => x.id === pick.id);
        if (!p) return;
        void afterExcused(
          editExcusedPeriod(p.id, pick.kind === 'start' ? { from: slot, to: p.to } : { from: p.from, to: slot }),
          () => [p.id],
        );
      }
    },
    [slotPick, excusedStore, pickLimit, endExcused, afterExcused],
  );


  /**
   * "Mark all on time" fills the prayers that HAVE HAPPENED and no others.
   *
   * It cannot be the loophole around the greyed-out chips. A button that
   * quietly wrote "on time" against an Isha four hours away would put a
   * claim in the user's own record that they never made, and that record is
   * the entire product here.
   */
  const markAllOnTime = useCallback(() => {
    let next = entries;
    for (const p of PRAYERS) {
      if (upcoming.has(p)) continue;
      // An excused prayer was not owed: "all" means the ones that were.
      if (excused(selected, p)) continue;
      if (!getEntryStatus(next, selected, p)) {
        next = upsertEntry(next, selected, p, 'on-time');
      }
    }
    if (next !== entries) void persistJournal(next);
  }, [entries, selected, persistJournal, upcoming, excused]);

  /**
   * ── Filling in the days before you started logging ──────────────────
   *
   * Someone who has prayed for months and installed the app on Tuesday
   * opens this screen to a wall of empty squares that says, wrongly, that
   * they have done nothing. One button fills every day from the install
   * back-stop up to yesterday.
   *
   * It asks first, and the question names the exact number of days and the
   * exact range, because "fill in 214 days" and "fill in 3 days" deserve
   * different answers and only the user knows which this is. Today is
   * excluded — it still has prayers in it that have not happened — and
   * anything already recorded is left exactly as it was.
   */
  const [backfilling, setBackfilling] = useState(false);
  const earliestEntry = useMemo(() => earliestEntryOf(entries), [entries]);
  /**
   * The pending fill, held open while the user decides.
   *
   * `apply` closes over the journal AS READ FROM DISK when the button was
   * pressed, not over the screen's state: the dialog is on screen for as
   * long as the user takes to read it, and what gets written must be what
   * was described to them.
   */
  const [pendingFill, setPendingFill] = useState<{
    title: string;
    days: number;
    prayers: number;
    range: string;
    preserved: string;
    /** Days deliberately not touched — shown as a figure, not a sentence. */
    skipped?: number;
    apply: () => void;
  } | null>(null);
  /** A dialog that reports rather than asks — nothing to fill, or refused. */
  /** The scope sheet, and the plan it handed back for confirmation. */
  const [resetOpen, setResetOpen] = useState(false);
  const [pendingReset, setPendingReset] = useState<ResetPlan | null>(null);

  const [notice, setNotice] = useState<{
    title: string;
    message: string;
  } | null>(null);

  /** "13 May – 7 August", in the user's own language. */
  const formatRange = useCallback(
    (from: string, to: string) => {
      const fmt = (key: string) =>
        dateFromKey(key).toLocaleDateString(i18n.language, {
          day: 'numeric',
          month: 'long',
        });
      return from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`;
    },
    [i18n.language],
  );

  /**
   * What a reset covers, said as a span rather than as a scope name.
   *
   * "Everything" has no dates and needs none; the other three do, and a
   * user about to clear a year is owed the years' worth of dates rather
   * than the word "year".
   */
  const resetRangeLabel = useCallback(
    (plan: ResetPlan) =>
      plan.from === null || plan.to === null
        ? t('log.resetRangeAll', 'the whole log')
        : formatRange(plan.from, plan.to),
    [formatRange, t],
  );

  /** The write half, shared by both buttons: persist, or refuse loudly. */
  const commitFill = useCallback(
    (build: () => JournalEntry[], previous: JournalEntry[]) => {
      try {
        const next = build();
        if (next === previous) return;
        void persistJournal(
          next,
          // Every filled day is now complete, so each one's evening prompt
          // is retired with it.
          next.map(e => e.date).filter((d, idx, all) => all.indexOf(d) === idx),
        );
      } catch (e) {
        // The no-data-loss assertion failed, which means a bug in this app.
        // The only safe response is to write nothing at all and say so.
        console.error('LogScreen fill refused', e);
        setNotice({
          title: t('log.backfillRefusedTitle', 'Nothing was changed'),
          message: t('log.backfillRefusedBody', {
            defaultValue:
              'Filling in those days would have altered something you had already logged, so it was stopped. Your journal is untouched.',
          }),
        });
      }
    },
    [persistJournal, t],
  );

  const runBackfill = useCallback(async () => {
    if (backfilling) return;
    // Never from an unhydrated screen. `entries` starts as [] and fills in a
    // beat later; backfilling against that empty array and writing the
    // result would replace the user's whole journal with the days this
    // button invented. The button is disabled until hydration, and this is
    // the second lock on the same door.
    if (!hydrated) return;
    setBackfilling(true);
    try {
      // Read from DISK, not from the screen's copy. The screen's copy is a
      // render value: correct in every case anyone thought of, and this is
      // the one write in the app where being wrong loses a year of someone's
      // record. If the read fails we abort — a journal we could not read is
      // not one we may overwrite.
      let stored: JournalEntry[];
      let storedExcused: ExcusedFn = NEVER_EXCUSED;
      try {
        const raw = await durableEncryptedGet(JOURNAL_KEY, { strict: true });
        stored = raw ? coerceJournalEntries(JSON.parse(raw)) : [];
        // Beside the journal, as strictly: a fill that did not know which
        // prayers are excused would record prayers she did not pray.
        storedExcused = await storedExcusedFn({ strict: true });
      } catch (e) {
        console.warn('LogScreen backfill: journal unreadable', e);
        setNotice({
          title: t('journal.loadFailedTitle', 'Could not load journal'),
          message: t('log.backfillUnreadable', {
            defaultValue:
              'Your journal could not be read just now, so nothing was changed. Please try again.',
          }),
        });
        return;
      }
      const installedOn = await installedOnDay(
        earliestEntryOf(stored) ?? earliestEntry,
      );
      const plan = planBackfill(stored, installedOn, new Date(), storedExcused);
      if (!plan.from || !plan.to) {
        setNotice({
          title: t('log.backfillNothingTitle', 'Nothing to fill in'),
          message: t(
            'log.backfillNothingBody',
            'Every day before today is already recorded.',
          ),
        });
        return;
      }
      setPendingFill({
        title: t('log.backfillTitle', 'Fill in earlier days?'),
        days: plan.days,
        prayers: plan.prayers,
        range: formatRange(plan.from, plan.to),
        preserved: t('log.backfillPreserved', {
          defaultValue:
            'Days you have already logged are left alone, and today is not touched.',
        }),
        // Against `stored`, the copy read from disk and planned against —
        // not the screen's state, which may have moved on while the dialog
        // was open.
        apply: () =>
          commitFill(() => applyBackfill(stored, installedOn, new Date(), storedExcused), stored),
      });
    } finally {
      setBackfilling(false);
    }
  }, [backfilling, commitFill, earliestEntry, formatRange, hydrated, t]);

  /**
   * ── Filling three months, for a practice older than the app ─────────
   *
   * The button above stops where the app's own history stops. This one
   * reaches past it, because someone who has prayed for years did not
   * start doing so when they installed this.
   *
   * What pays for that reach is the strictness: it only writes to days
   * holding NOTHING — no status, no note, no fast. A half-described day is
   * left exactly as it was, in full, rather than having four claims added
   * next to the one the user actually made. `fillMonths` has the whole
   * argument; this is the half that asks first.
   */
  const runMonthFill = useCallback(async () => {
    if (backfilling || !hydrated) return;
    setBackfilling(true);
    try {
      let storedJournal: JournalEntry[];
      let storedFasts: FastEntry[];
      let storedExcused: ExcusedFn = NEVER_EXCUSED;
      try {
        // From disk, both stores, for the same reason as the button above:
        // planning against a stale render value is how a fill becomes a
        // replacement.
        const [j, f, ex] = await Promise.all([
          durableEncryptedGet(JOURNAL_KEY, { strict: true }),
          durableEncryptedGet(FASTING_KEY, { strict: true }),
          storedExcusedFn({ strict: true }),
        ]);
        storedJournal = j ? coerceJournalEntries(JSON.parse(j)) : [];
        storedFasts = f ? coerceFastEntries(JSON.parse(f)) : [];
        storedExcused = ex;
      } catch (e) {
        console.warn('LogScreen month fill: stores unreadable', e);
        setNotice({
          title: t('journal.loadFailedTitle', 'Could not load journal'),
          message: t('log.backfillUnreadable', {
            defaultValue:
              'Your journal could not be read just now, so nothing was changed. Please try again.',
          }),
        });
        return;
      }

      const plan = planMonthFill(storedJournal, storedFasts, new Date(), undefined, storedExcused);
      if (!plan.from || !plan.to) {
        setNotice({
          title: t('log.backfillNothingTitle', 'Nothing to fill in'),
          message: t('log.fillMonthsNothingBody', {
            defaultValue:
              'Every day in the past three months already has something logged.',
          }),
        });
        return;
      }
      setPendingFill({
        title: t('log.fillMonthsTitle', 'Fill the past three months?'),
        days: plan.days,
        prayers: plan.prayers,
        range: formatRange(plan.from, plan.to),
        // The reassurance this button most needs, and the reason it is
        // safe. The COUNT of untouched days rides in the figures block, so
        // this sentence names no numbers and needs no plural forms.
        skipped: plan.skipped,
        preserved: t('log.fillMonthsPreserved', {
          defaultValue:
            'Days already holding a status, a note or a fast are left exactly as they are. Today is not touched.',
        }),
        apply: () =>
          commitFill(
            () => applyMonthFill(storedJournal, storedFasts, new Date(), undefined, storedExcused),
            storedJournal,
          ),
      });
    } finally {
      setBackfilling(false);
    }
  }, [backfilling, commitFill, formatRange, hydrated, t]);

  /** "Sunday 2 August" — the day's own name, not a raw key. */
  const selectedLabel = useMemo(
    () =>
      selectedDate.toLocaleDateString(i18n.language, {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        // The year only when it is not the current one — it is noise for
        // the ninety percent of visits that land in the last few months.
        ...(selectedDate.getFullYear() === new Date().getFullYear()
          ? {}
          : { year: 'numeric' }),
      }),
    [selectedDate, i18n.language],
  );

  const hijriVersion = useHijriCalendarVersion();
  /**
   * The same day in the Hijri calendar — issue #23.
   *
   * The widget had it and the tracker did not, which made "did I fast on
   * the 13th?" a question you left the app to answer. On today it carries
   * the Gregorian date too, because the line above it reads "Today" and
   * says nothing about which day that is.
   */
  const selectedHijriLine = useMemo(() => {
    const hijri = formatHijriLabel(selectedDate);
    // Each on a line of its own: side by side they did not fit a phone.
    return isToday ? `${selectedLabel}\n${hijri}` : hijri;
    // hijriVersion: the calendar the date is read in.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, selectedLabel, isToday, hijriVersion]);

  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets
      ref={scrollRef}
      {...tabBarScroll}
      style={{ backgroundColor: palette.bg }}
      contentContainerStyle={[
        styles.scroll,
        { paddingTop: pageTop, paddingBottom: tabBarInset },
        kb.contentPadding,
      ]}
      contentInsetAdjustmentBehavior="never"
    >
      {/* The gap lives HERE, not on the ScrollView's content container.
          `contentContainerStyle`'s gap applies to the ScrollView's direct
          children, and there is exactly one — this column — so it separated
          nothing at all and every card on this page sat flush against the
          next. The stack is the thing whose children need spacing, so the
          spacing belongs on the stack. */}
      <CenteredColumn innerStyle={styles.stack} style={styles.stack}>
        {/* After Eid, once (T9): the month's record, to the Fasting page. */}
        <RamadanSummaryCard />
        {/* ── The graph ─────────────────────────────────────────────── */}
        {/* On the page, not in a card: four numbers and a graph need no box
            to say what they are, and the box was the outer of three nested
            containers (redesign-plan P3). */}
        <View style={styles.graphBlock}>
          {/* The caption this replaces read "5-day streak (best 12) · 0-day
              sunnah · 1 fasts" — three statistics in prose under a chart,
              with the middle one a puzzle. See PracticeStatsRow. */}
          <PracticeStatsRow
            stats={stats}
            palette={palette}
            showingOwed={showOwed}
            onToggleOwed={toggleOwed}
            compact={shortScreen}
          />
          {/* On a short phone the graph is drawn at HEATMAP_SHORT_SCALE and
              its box is pulled in by the height that no longer paints, so
              the day's card moves up by the same amount. A transform, not
              a smaller square: the square's geometry — its border, the
              sunnah ring, the marks — is fixed in the graph, and a scale
              keeps every one of those in proportion. Touch follows the
              transform. */}
          <View
            onLayout={shortScreen ? e => setHeatmapH(e.nativeEvent.layout.height) : undefined}
            style={
              shortScreen && heatmapH > 0
                ? {
                    transform: [{ scale: HEATMAP_SHORT_SCALE }],
                    marginVertical: -(heatmapH * (1 - HEATMAP_SHORT_SCALE)) / 2,
                  }
                : null
            }>
          <PracticeStrip
            days={stripDays}
            selectedKey={selected}
            emphasise={showOwed ? owedDaySet : undefined}
            onSelectDay={onSelectDayFromGrid}
            onReachOldest={showMore}
          />
          </View>
          {showOwed ? (
            <View
              style={[
                styles.owedBar,
                {
                  backgroundColor: palette.isDark ? '#3A1E1B' : '#FBEDEB',
                },
              ]}
            >
              <Text style={[styles.owedHint, { color: solidColor(palette, 'danger') }]}>
                {t('stats.owedHint', 'Tap a day to make it up')}
              </Text>
              <View style={styles.owedChips}>
                {/* Named, not hunted. Even with the grid dimmed, finding
                    three squares among ninety-one is work the app can do. */}
                {stats.owed.slice(0, OWED_CHIP_LIMIT).map(o => (
                  <Pressable
                    key={`${o.date}-${o.prayer}`}
                    accessibilityRole="button"
                    onPress={() => onSelectDayFromGrid(o.date)}
                    style={[
                      styles.owedChip,
                      {
                        backgroundColor: palette.card,
                        borderColor: solidColor(palette, 'danger'),
                      },
                    ]}
                  >
                    <Text
                      style={[styles.owedChipText, { color: palette.text }]}
                      numberOfLines={1}
                    >
                      {formatOwedDate(o.date, i18n.language)} ·{' '}
                      {t(`prayer.${o.prayer}`)}
                    </Text>
                  </Pressable>
                ))}
                {stats.owed.length > OWED_CHIP_LIMIT ? (
                  <Text style={[styles.owedMore, { color: palette.muted }]}>
                    {/* `{{more}}`, not `{{count}}` — i18next reads `count`
                        as a plural selector, and Arabic then needs six
                        forms of a string that is one glyph and a number. */}
                    {t('stats.owedMore', '+{{more}} more', {
                      more: stats.owed.length - OWED_CHIP_LIMIT,
                    })}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : null}
        </View>
        {/* ── The day, as one card you can throw sideways ───────────────
            One surface, not a stack of loose cards: the whole thing is a
            single day, it moves as a single thing, and it should look like
            a single thing. The stepper is its first line — the day it is,
            the arrows to the days beside it, the ⋯ that holds everything
            else — so the card names itself and the page spends no line
            above it. `onLayout` gives the pan responder the width it
            needs to decide what counts as a swipe. */}
        <Animated.View
          onLayout={e => {
            panWidth.current = e.nativeEvent.layout.width;
          }}
          style={[
            styles.dayPanel,
            {
              backgroundColor: palette.card,
              ...cardEdgeStyle(palette),
              transform: [{ translateX: panX }],
            },
          ]}
          {...panResponder.panHandlers}
        >
          <View
            accessibilityLabel={t('log.swipeHint', 'Swipe to change day')}
            style={styles.todayHeader}>
            <Stepper
              title={isToday ? t('journal.todayLabel') : selectedLabel}
              subtitle={selectedHijriLine}
              prevLabel={t('log.previousDay')}
              nextLabel={t('log.nextDay')}
              onPrev={() => stepDay(-1)}
              // Tomorrow is not a thing you can have prayed.
              onNext={canGoForward ? () => stepDay(1) : undefined}
              // On another day the title is the way back to this one.
              onTitlePress={isToday ? undefined : () => setSelected(today)}
              titleAccessibilityLabel={t('log.backToToday')}
              trailing={<LogOptionsButton onPress={() => setOptionsOpen(true)} />}
            />
            {/* Off today — by the chevrons, a swipe, or a tap on the graph —
                the way back, said: the title was the way back already, and
                nothing said so. A line under the stepper, in the accent. */}
            {isToday ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('log.backToToday')}
                onPress={() => setSelected(today)}
                hitSlop={6}
                style={({ pressed }) => [styles.backToToday, pressed && styles.backToTodayPressed]}>
                <Text style={[styles.backToTodayText, { color: palette.accentSolid }]}>
                  {t('log.backToToday')}
                </Text>
              </Pressable>
            )}
          </View>

          <View style={styles.panelSection}>
            {/* A Ramadan day's fast is the day's first row, in the prayers'
                own grammar: its name and Iftar where a prayer has its name
                and time, and two chips where a prayer has four. It was a
                row at the foot of the panel with a three-line label
                squeezed beside two buttons ("Ramadan · Day\n25", "Iftar
                17:26 · All u…"), and on opening the Log it sat half under
                the tab bar. Outside Ramadan the one-line row at the foot
                stays: a voluntary fast is not the day's subject. */}
            {ramadanDay != null ? (
              <View style={styles.prayerRow}>
                {/* Wraps: "Semua mendatang →" and "Все предстоящие →" ran off
                    the card's edge beside the day and Iftar, and at large
                    text every language did. The link keeps the row's end
                    when it drops to a second line. */}
                <View style={[styles.prayerHead, styles.ramadanHead]}>
                  <Text style={[styles.prayerName, { color: palette.text }]}>
                    {t('fasting.ramadanDayLabel', { day: ramadanDay })}
                  </Text>
                  {maghrib ? (
                    <Text style={[styles.prayerTime, { color: palette.muted }]}>
                      {t('log.iftarAt', { defaultValue: 'Iftar {{time}}', time: clock(maghrib) })}
                    </Text>
                  ) : null}
                  <Pressable
                    style={styles.ramadanLink}
                    accessibilityRole="button"
                    accessibilityLabel={t('log.allUpcoming', 'All upcoming')}
                    onPress={() => navigation.navigate('Fasting' as never)}
                    hitSlop={8}>
                    <Text style={[styles.prayerTime, { color: palette.accent }]}>
                      {`${t('log.allUpcoming', 'All upcoming')} →`}
                    </Text>
                  </Pressable>
                </View>
                {/* The night that begins at this day's Maghrib is one of
                    the odd nights of the last ten — the evenings Today
                    says it (`ODD_NIGHT_EVES`; it was the day after). */}
                {ODD_NIGHT_EVES.includes(ramadanDay) ? (
                  <Text style={[styles.notYet, { color: palette.muted }]} numberOfLines={1}>
                    {t('ramadan.oddNight', 'An odd night of the last ten nights')}
                  </Text>
                ) : null}
                {dayFastExcused && dayFastState === 'blank' ? (
                  <Text style={[styles.notYet, { color: palette.muted }]} numberOfLines={1}>
                    {t('excused.fastExcusedRow', 'The fast: excused')}
                  </Text>
                ) : (
                <>
                {/* Two answers, like a prayer's four: a day not fasted is a
                    fast owed. The chosen one, tapped again, takes it back. */}
                <View style={styles.statusRow}>
                  <Chip
                    grow
                    compact
                    label={t('ramadan.fastCheckFasted', 'Fasted')}
                    selected={dayFastState === 'fasted'}
                    suggested={dayFastState === 'blank'}
                    onPress={dayFastState === 'fasted' || dayFastState === 'blank' ? toggleFast : markFastedInstead}
                  />
                  <Chip
                    grow
                    compact
                    label={t('ramadan.fastNotFasted', 'Not fasted')}
                    selected={dayFastState === 'not-fasted'}
                    onPress={dayFastState === 'not-fasted' ? toggleFast : markNotFasted}
                  />
                </View>
                </>
                )}
              </View>
            ) : null}
            {PRAYERS.map((prayer, index) => {
              const current = getEntryStatus(entries, selected, prayer);
              // Inside a period and not logged: said beside the time, and
              // no "on time" suggested — nothing was owed. The chips stay,
              // so it can still be logged (§4.6).
              const prayerExcused = excusedStore.enabled && !current && excused(selected, prayer);
              // The live period this prayer falls in (logged or not): the
              // header's Excused chip opens it rather than starting another.
              const inPeriod = excusedStore.enabled
                ? livePeriods(excusedStore.periods).find(p => covers(p, { date: selected, prayer })) ?? null
                : null;
              const draft = draftNotes[prayer] ?? '';
              const savedNote = entries.find(
                e => e.date === selected && e.prayer === prayer,
              )?.note;
              const draftDirty = (savedNote ?? '') !== draft;
              const time = dayTimes?.[prayer];
              /**
               * Greyed out only while there is nothing to correct. The rule
               * exists to stop a NEW claim being made about a prayer that
               * has not happened; it must not trap one that somehow already
               * exists — from an older build, or a mis-tap before the clock
               * moved — behind four dead chips with no way to clear it.
               */
              const notYet = upcoming.has(prayer) && !current;
              const sunnahField = fieldFor(prayer);
              const sunnahDone = sunnahField
                ? (sunnahToday[sunnahField] as number)
                : 0;
              // The same rule as `notYet`, asked of the sunnah rather than of
              // the fard: a prayer whose time has not come cannot have had
              // its sunnah prayed either. Keyed on the sunnah's own count, so
              // logging the fard does not quietly unlock it — and so anything
              // already logged stays editable.
              // A prayer logged before its time (with jamʿ) has been prayed: its sunnah can be too.
              const sunnahNotYet = upcoming.has(prayer) && sunnahDone === 0 && !current;
              return (
                <View
                  key={prayer}
                  style={[
                    styles.prayerRow,
                    (index > 0 || ramadanDay != null) && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: palette.border ?? palette.muted,
                    },
                    actionTargetPrayer === prayer && {
                      backgroundColor: palette.accentBg,
                    },
                  ]}
                >
                  <View style={styles.prayerHead}>
                    <Text style={[styles.prayerName, { color: palette.text }]}>
                      {t(`prayer.${prayer}`)}
                    </Text>
                    {time ? (
                      <Text
                        style={[
                          styles.prayerTime,
                          tabularNumeralStyle,
                          { color: palette.muted },
                        ]}
                      >
                        {clock(time)}
                      </Text>
                    ) : null}
                    {/* Jamʿ: ten seconds after Ẓuhr / Maghrib is logged in its time. */}
                    {jam.offer && jam.offer.prayer === prayer && jam.offer.date === selected && !current ? (
                      <JamButton
                        prayer={prayer}
                        withPrayer={jam.offer.with}
                        palette={palette}
                        onPress={() => onJam(prayer)}
                      />
                    ) : null}
                    <View style={styles.headSpacer} />
                    {/* Excused days: filled when this prayer is excused
                        (it opens the period), outlined otherwise (it starts
                        one here). Only while the feature is on, and not on a
                        prayer still to come that no period covers. */}
                    {excusedStore.enabled && (inPeriod || !notYet) ? (
                      <ExcusedChip
                        prayer={prayer}
                        excused={prayerExcused}
                        inPeriod={inPeriod != null}
                        palette={palette}
                        onPress={() => onExcusedChip(prayer, inPeriod?.id ?? null)}
                      />
                    ) : null}
                    {/* The sunnah sits with the TIME, not with the statuses:
                        it is a count, not a choice, and mixing the two
                        grammars in one row is what made this screen read as
                        controls rather than as a prayer. Asr renders nothing
                        — see SunnahChip. */}
                    <SunnahChip
                      prayer={prayer}
                      count={sunnahDone}
                      palette={palette}
                      notYet={sunnahNotYet}
                      onPress={() => onSunnahTap(prayer)}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t(
                        'journal.noteLabel',
                        'Personal note (private, encrypted)',
                      )}
                      onPress={() =>
                        setOpenNote(cur => (cur === prayer ? null : prayer))
                      }
                      hitSlop={8}
                      style={styles.noteToggle}
                    >
                      <Text
                        style={{
                          color: savedNote ? palette.accent : palette.muted,
                          fontSize: TYPE.callout.fontSize,
                        }}
                      >
                        ✎
                      </Text>
                    </Pressable>
                  </View>
                  {/* A prayer whose time has not come cannot be recorded —
                      in either direction — and used to show four dead chips
                      saying so. One quiet line says it better, and the row
                      stops shouting about the future (redesign-plan B.7.3).
                      Anything already recorded keeps the chips, so a mis-tap
                      stays undoable. */}
                  {notYet && !current ? (
                    <Text
                      style={[styles.notYet, { color: palette.muted }]}
                      numberOfLines={1}>
                      {t('journal.notYet', 'Not yet — its time has not come')}
                    </Text>
                  ) : (
                    <View style={styles.statusRow}>
                      {STATUSES.map(s => (
                        <Chip
                          key={s}
                          grow
                          fit
                          compact
                          label={t(`journal.statusShort.${s}`)}
                          accessibilityLabel={t(`journal.status.${s}`)}
                          selected={current === s}
                          // The answer the app expects but has not been
                          // given: the light tint, not the fill.
                          suggested={!current && !prayerExcused && s === 'on-time'}
                          disabled={notYet}
                          onPress={() => onMark(prayer, s)}
                        />
                      ))}
                    </View>
                  )}
                  {/* Witr and Qiyam hang off Isha because that is when they
                      are prayed — not in a section of their own, where they
                      would read as unrelated to the night. */}
                  {prayer === 'Isha' ? (
                    <IshaExtras
                      witr={sunnahToday.witr}
                      qiyam={sunnahToday.qiyam}
                      palette={palette}
                      // Both are night prayers, so they follow Isha's clock.
                      // Anything already recorded keeps the panel live, for
                      // the same reason the chips do: a mis-tap has to be
                      // undoable even before the prayer's time arrives.
                      notYet={
                        upcoming.has('Isha') &&
                        !current &&
                        !sunnahToday.witr &&
                        sunnahToday.qiyam === 0
                      }
                      onToggleWitr={onToggleWitr}
                      onAddQiyam={onAddQiyam}
                      onResetQiyam={onResetQiyam}
                    />
                  ) : null}
                  {openNote === prayer ? (
                    <View style={styles.noteRow}>
                      <TextInput
                        accessibilityLabel={t(
                          'journal.noteLabel',
                          'Personal note (private, encrypted)',
                        )}
                        value={draft}
                        onChangeText={txt =>
                          setDraftNotes(prev => ({ ...prev, [prayer]: txt }))
                        }
                        onBlur={() => {
                          if (draftDirty) onSaveNote(prayer);
                        }}
                        placeholder={t(
                          'journal.notePlaceholder',
                          'Private note (only on this device)',
                        )}
                        placeholderTextColor={palette.mutedSolid}
                        multiline
                        style={[
                          styles.noteInput,
                          inputChromeStyle(palette),
                          { color: palette.text, backgroundColor: palette.bg },
                        ]}
                      />
                      {draftDirty ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t(
                            'journal.saveNote',
                            'Save note',
                          )}
                          onPress={() => onSaveNote(prayer)}
                          style={[
                            styles.saveNoteBtn,
                            { backgroundColor: palette.accentSolid },
                          ]}
                        >
                          <Text
                            style={[
                              styles.saveNoteLabel,
                              { color: palette.onAccent },
                            ]}
                          >
                            {t('journal.saveNote', 'Save')}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>

          {/* ── Fasting: one line of the day, not a section of its own ──
              The state and the iftar time on the left — tapping them opens
              the fasting page with every upcoming fast — and the one action
              on the right. The section title and the separate "All
              upcoming" row it had cost two lines the page no longer has. */}
          {ramadanDay != null ? null : (
          <View
            style={[
              styles.panelSection,
              styles.panelDivider,
              styles.fastRow,
              styles.fastSection,
              { borderTopColor: palette.border ?? palette.muted },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('log.allUpcoming', 'All upcoming')}
              onPress={() => navigation.navigate('Fasting' as never)}
              style={{ flex: 1 }}
            >
              <Text style={[styles.fastState, { color: palette.text }]} numberOfLines={2}>
                {dayFast
                  ? t('fasting.statusKept')
                  : dayFastState === 'not-fasted'
                  ? t('ramadan.fastNotFasted', 'Not fasted')
                  : ramadanDay != null
                  ? t('fasting.ramadanDayLabel', { day: ramadanDay })
                  : isSunnahDay
                  ? t('fasting.statusRecommended')
                  : t('log.noFastLogged')}
              </Text>
              {/* The night that begins at this day's Maghrib is one of the
                  odd nights of the last ten — the night whose Witr and
                  Qiyam are logged on this day, and the same evenings
                  Today's card says it (`ramadanToday`'s `oddNight`). It
                  was the day AFTER (the night that ended at its dawn),
                  so on the evening of the 25th the Log said "an odd
                  night" of the 26th. A plain label, nothing more
                  (docs/ramadan-excused-plan.md §4.9). */}
              {ramadanDay != null && ODD_NIGHT_EVES.includes(ramadanDay) ? (
                <Text style={[styles.fastMeta, { color: palette.muted }]} numberOfLines={1}>
                  {t('ramadan.oddNight', 'An odd night of the last ten nights')}
                </Text>
              ) : null}
              <Text style={[styles.fastMeta, { color: palette.accent }]} numberOfLines={1}>
                {maghrib
                  ? `${t('log.iftarAt', {
                      defaultValue: 'Iftar {{time}}',
                      time: clock(maghrib),
                    })} · ${t('log.allUpcoming', 'All upcoming')} →`
                  : `${t('log.allUpcoming', 'All upcoming')} →`}
              </Text>
            </Pressable>
            {/* A Ramadan day with nothing said has two answers, not one:
                a day not fasted is a fast owed. */}
            {dayFastState === 'blank' && ramadanDay != null ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('ramadan.fastNotFasted', 'Not fasted')}
                onPress={markNotFasted}
                style={[styles.fastCta, { backgroundColor: palette.controlBg }]}>
                <Text style={[styles.fastCtaLabel, { color: palette.text }]}>
                  {t('ramadan.fastNotFasted', 'Not fasted')}
                </Text>
              </Pressable>
            ) : null}
            {/* Neutral wording in both states: "Mark TODAY as fasted" was
                a lie on every day but one, now that older days open here. */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                dayFastState !== 'blank' ? t('log.unmarkFasted') : t('log.markFasted')
              }
              onPress={toggleFast}
              style={[
                styles.fastCta,
                {
                  backgroundColor: dayFastState !== 'blank'
                    ? palette.controlBg
                    : palette.accentSolid,
                },
              ]}
            >
              <Text
                style={[
                  styles.fastCtaLabel,
                  { color: dayFastState !== 'blank' ? palette.text : palette.onAccent },
                ]}
              >
                {dayFastState !== 'blank' ? t('log.unmarkFasted') : t('log.markFasted')}
              </Text>
            </Pressable>
          </View>
          )}
          {/* Ramadan days still owed, every year together — one quiet line
              while there are any, and it opens the fasting page that says
              which. */}
          {makeUp.remaining > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('fasting.makeUpLine', { count: makeUp.remaining })}
              onPress={() => navigation.navigate('Fasting' as never)}
              style={[styles.panelSection, styles.fastSection]}>
              <Text style={[styles.fastMeta, { color: palette.accent }]}>
                {`${t('fasting.makeUpLine', { count: makeUp.remaining })} →`}
              </Text>
            </Pressable>
          ) : null}
          <RamadanChoiceSheet
            question={
              askFastKind
                ? {
                    title: t('fasting.kindTitle', 'Which fast was it?'),
                    body: t('fasting.kindBody'),
                    answers: [
                      { id: 'qadha' as const, label: t('fasting.kindQadha', 'A make-up fast') },
                      { id: 'voluntary' as const, label: t('fasting.kindVoluntary', 'A voluntary fast') },
                    ],
                  }
                : null
            }
            onAnswer={kind => {
              setAskFastKind(false);
              if (hydratedRef.current) void writeFasted(selected, kind);
            }}
            onCancel={() => setAskFastKind(false)}
          />
        </Animated.View>

        {!hydrated ? (
          <Text style={[styles.hint, { color: palette.muted }]}>
            {t('common.loading')}
          </Text>
        ) : null}

        {/* Everything that was under the day — the fills, the reset, the
            end-of-day reminder, sync — behind the ⋯ on the day panel. */}
        <LogOptionsSheet
          visible={optionsOpen}
          onClose={() => setOptionsOpen(false)}
          disabled={backfilling || !hydrated}
          onMarkAllOnTime={markAllOnTime}
          onBackfill={runBackfill}
          onMonthFill={runMonthFill}
          onReset={() => setResetOpen(true)}
          showExcusedKey={store.excused.enabled}
          excused={{
            enabled: excusedStore.enabled,
            thisDeviceOnly: excusedStore.thisDeviceOnly,
            pauseAlerts: excusedStore.pauseAlerts,
            checkInDays: excusedStore.checkInDays,
            // Starting and ending a period are here, not on the page: the
            // page says "Excused" beside an excused prayer and nothing more.
            openPeriod,
            periods: livePeriods(excusedStore.periods)
              .filter(p => p.id !== openPeriod?.id)
              .reverse(),
            // A period already reaching the current prayer (ended later on
            // another device, say): the picker says which, rather than a
            // switch that silently does nothing.
            onStartNow: () =>
              nowSlot && !slotConflict(excusedStore.periods, { kind: 'start', purpose: 'on', other: null }, nowSlot)
                ? void switchExcusedOn(nowSlot)
                : setSlotPick({ kind: 'start', purpose: 'on', initial: pickLimit, other: null }),
            onStartEarlier: () => setSlotPick({ kind: 'start', purpose: 'on', initial: pickLimit, other: null }),
            onEndNow: () =>
              nowSlot
                ? endExcused(nowSlot)
                : setSlotPick({ kind: 'end', purpose: 'off', initial: pickLimit, other: openPeriod?.from ?? null }),
            onEndEarlier: () =>
              setSlotPick({ kind: 'end', purpose: 'off', initial: pickLimit, other: openPeriod?.from ?? null }),
            onEnabled: v => void setExcusedPreferences({ enabled: v }),
            onThisDeviceOnly: v => void setExcusedThisDeviceOnly(v),
            // The alerts are written again after the change (`excusedStore.afterChange`).
            onPauseAlerts: v => void setExcusedPreferences({ pauseAlerts: v }),
            onCheckIn: () => setCheckInOpen(true),
            onEdit: id => setEditingPeriod({ id, at: null }),
            onAdd: () =>
              setSlotPick({ kind: 'start', purpose: 'add-start', initial: pickLimit, other: null }),
          }}
          reminderOn={settings.endOfDayLogReminderEnabled}
          onReminderChange={v => updateSettings({ endOfDayLogReminderEnabled: v })}
        />

        {slotPick ? (
          <ExcusedSlotPicker
            visible
            kind={slotPick.kind}
            initial={slotPick.initial}
            current={pickLimit}
            other={slotPick.other}
            onPick={onPickSlot}
            onClose={() => setSlotPick(null)}
            overlap={s => slotConflict(excusedStore.periods, slotPick, s)}
          />
        ) : null}
        {editingPeriod
          ? (() => {
              const p = excusedStore.periods.find(x => x.id === editingPeriod.id);
              if (!p) return null;
              const from = slotLabel(p.from, t as never, i18n.language);
              // Opened from a prayer inside it: end it there, after that prayer or before it.
              const at = editingPeriod.at;
              const ends = at ? endChoicesAt(p, at, pickLimit) : { after: null, before: null };
              const atName = at ? t(`prayer.${at.prayer}`) : '';
              const endAt = (to: Slot) => {
                // Still on: ended as "End" ends it (every open period, its fasts then offered).
                if (p.to == null) endExcused(to);
                else void afterExcused(editExcusedPeriod(p.id, { from: p.from, to }), () => [p.id]);
              };
              return (
                <RamadanChoiceSheet
                  question={{
                    title: p.to
                      ? t('excused.periodRange', {
                          from,
                          to: slotLabel(p.to, t as never, i18n.language),
                          defaultValue: '{{from}} – {{to}}',
                        })
                      : t('excused.periodOpen', { from, defaultValue: '{{from}} – now' }),
                    body: [
                      ends.after ? t('excused.endAfterHint', { prayer: atName, defaultValue: 'After: {{prayer}} counts as excused.' }) : null,
                      ends.before ? t('excused.endBeforeHint', { prayer: atName, defaultValue: 'Before: {{prayer}} is to be logged.' }) : null,
                    ]
                      .filter(Boolean)
                      .join('\n'),
                    answers: [
                      ...(ends.after
                        ? [{ id: 'endAfter', label: t('excused.endAfter', { prayer: atName, defaultValue: 'End after {{prayer}}' }) }]
                        : []),
                      ...(ends.before
                        ? [{ id: 'endBefore', label: t('excused.endBefore', { prayer: atName, defaultValue: 'End before {{prayer}}' }) }]
                        : []),
                      { id: 'start', label: t('excused.changeStart', 'Change the start') },
                      ...(p.to ? [{ id: 'end', label: t('excused.changeEnd', 'Change the end') }] : []),
                      // In Ramadan: what it excuses there, to change.
                      ...(periodInRamadan(p, ramadanOpts, today)
                        ? [
                            {
                              id: 'scope',
                              label: t('excused.scopeChange', {
                                scope: scopeLabel(p.scope ?? 'both', t as never),
                                defaultValue: 'Excuses: {{scope}}',
                              }),
                            },
                          ]
                        : []),
                      { id: 'remove', label: t('excused.remove', 'Remove') },
                    ],
                  }}
                  onAnswer={id => {
                    setEditingPeriod(null);
                    if (id === 'endAfter' && ends.after) endAt(ends.after);
                    else if (id === 'endBefore' && ends.before) endAt(ends.before);
                    else if (id === 'scope') setScopeAsk(p.id);
                    else if (id === 'remove') void afterExcused(removeExcusedPeriod(p.id), () => []);
                    else if (id === 'start')
                      setSlotPick({ kind: 'start', purpose: 'edit', id: p.id, initial: p.from, other: p.to });
                    else if (p.to)
                      setSlotPick({ kind: 'end', purpose: 'edit', id: p.id, initial: p.to, other: p.from });
                  }}
                  onCancel={() => setEditingPeriod(null)}
                />
              );
            })()
          : null}
        {scopeAsk
          ? (() => {
              const p = excusedStore.periods.find(x => x.id === scopeAsk);
              if (!p || p.deleted) return null;
              return (
                <RamadanChoiceSheet<ExcusedScope>
                  question={{
                    title: t('excused.scopeTitle', 'What does it excuse in Ramadan?'),
                    body: `${periodLabel(p, t as never, i18n.language)}\n${t(
                      'excused.scopeBody',
                      'Some reasons excuse the prayer and the fast, some only one of them. Only what it excuses is kept, never why.',
                    )}`,
                    answers: (['both', 'prayer', 'fast'] as const).map(id => ({ id, label: scopeLabel(id, t as never) })),
                  }}
                  onAnswer={scope => answerScope(p.id, scope)}
                  onCancel={() => answerScope(p.id, null)}
                />
              );
            })()
          : null}
        <ExcusedFastsSheet
          days={offeredFasts}
          onAdd={dates => {
            setOfferedFasts(null);
            void addExcusedFasts(dates);
          }}
          onClose={() => setOfferedFasts(null)}
        />
        {checkInOpen ? (
          <RamadanChoiceSheet
            question={{
              title: t('excused.checkIn', 'Days before the check-in'),
              body: t('excused.checkInHelp'),
              answers: ['3', '7', '14', '30', '0'].map(id => ({
                id,
                label: id === '0' ? t('excused.checkInNever', 'Never') : id,
              })),
            }}
            onAnswer={id => {
              setCheckInOpen(false);
              void setExcusedPreferences({ checkInDays: Number(id) });
            }}
            onCancel={() => setCheckInOpen(false)}
          />
        ) : null}

        {/* Themed, in-app, and the same dialog the theme-restart prompt
            uses — a stock Alert cannot show the figures, and these are the
            two prompts in the app whose figures are the whole point. */}
        <ConfirmModal
          visible={pendingFill !== null}
          title={pendingFill?.title ?? ''}
          confirmLabel={t('log.backfillConfirm', 'Fill them in')}
          cancelLabel={t('common.cancel', 'Cancel')}
          onCancel={() => setPendingFill(null)}
          onConfirm={() => {
            const pending = pendingFill;
            setPendingFill(null);
            pending?.apply();
          }}
        >
          {pendingFill ? (
            <FillSummary
              days={pendingFill.days}
              daysLabel={t('log.fillSummaryDays', 'Days')}
              prayers={pendingFill.prayers}
              prayersLabel={t('log.fillSummaryPrayers', 'Prayers')}
              range={pendingFill.range}
              preservedCount={pendingFill.skipped}
              preservedLabel={t('log.fillSummaryLeftAlone', 'Left alone')}
              preserved={pendingFill.preserved}
            />
          ) : null}
        </ConfirmModal>

        <ResetScopePicker
          visible={resetOpen}
          plans={resetPlans(entries, selected)}
          dayLabel={selectedLabel}
          onCancel={() => setResetOpen(false)}
          onPick={plan => {
            setResetOpen(false);
            setPendingReset(plan);
          }}
        />

        {/* The same figures-first dialog the fills use, in the danger
            colour. What is about to go is a number, not an adjective. */}
        <ConfirmModal
          visible={pendingReset !== null}
          title={t('log.resetConfirmTitle', 'Clear these prayers?')}
          confirmLabel={t('log.resetConfirm', 'Clear them')}
          cancelLabel={t('common.cancel', 'Cancel')}
          destructive
          onCancel={() => setPendingReset(null)}
          onConfirm={() => {
            const plan = pendingReset;
            setPendingReset(null);
            if (!plan) return;
            const next = clearRange(entries, plan.from, plan.to);
            // Every day it touched, so the graph and Home reprice at once
            // rather than only the day on screen.
            const touched = [
              ...new Set(
                entries
                  .filter(
                    e =>
                      isLogged(e) &&
                      (plan.from === null || e.date >= plan.from) &&
                      (plan.to === null || e.date <= plan.to),
                  )
                  .map(e => e.date),
              ),
            ];
            void persistJournal(next, touched.length ? touched : [selected]);
          }}
        >
          {pendingReset ? (
            <FillSummary
              days={pendingReset.days}
              daysLabel={t('log.fillSummaryDays', 'Days')}
              prayers={pendingReset.prayers}
              prayersLabel={t('log.fillSummaryPrayers', 'Prayers')}
              range={resetRangeLabel(pendingReset)}
              preserved={t(
                'log.resetPreserved',
                'Fasts, sunnah prayers and dhikr are not touched. This cannot be undone.',
              )}
            />
          ) : null}
        </ConfirmModal>

        <ConfirmModal
          visible={notice !== null}
          title={notice?.title ?? ''}
          message={notice?.message}
          confirmLabel={t('common.ok', 'OK')}
          cancelLabel={t('common.cancel', 'Cancel')}
          hideCancel
          onCancel={() => setNotice(null)}
          onConfirm={() => setNotice(null)}
        />
      </CenteredColumn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: SPACING.lg, paddingBottom: SPACING.xxl },
  /** Space between every card on the page. 14 rather than 12: the day panel
   *  is now one tall card between two smaller ones, and at 12 the seams
   *  read as a rendering artefact rather than a deliberate gap. */
  stack: { gap: SPACING.md },
  card: { borderRadius: RADIUS.xl, padding: SPACING.lg },
  graphBlock: { gap: SPACING.md, paddingHorizontal: 2 },
  /**
   * The owed drawer, between the grid and "Fill in earlier days".
   *
   * It carries the same tint as the owed tile that opened it, so the two
   * read as one control that grew rather than two red things on a card,
   * and it sits UNDER the graph because its chips are shortcuts into the
   * days the graph is at that moment pointing at.
   */
  owedBar: {
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    marginTop: SPACING.sm,
    gap: SPACING.sm,
  },
  owedHint: { fontSize: TYPE.caption.fontSize, fontWeight: '500' },
  owedChips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, alignItems: 'center' },
  owedChip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  owedChipText: { fontSize: TYPE.label.fontSize, fontWeight: '400' },
  owedMore: { fontSize: TYPE.caption.fontSize, alignSelf: 'center' },
  todayHeader: {
    // Inside the day card, so it carries the card's own side padding.
    paddingHorizontal: SPACING.sm,
    paddingTop: SPACING.xs,
  },
  backToToday: { alignSelf: 'center', paddingVertical: SPACING.xs, paddingHorizontal: SPACING.sm },
  backToTodayPressed: { opacity: 0.6 },
  backToTodayText: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  /** Tighter than the settings rows: five of these and the day must fit. */
  prayerRow: { paddingVertical: LOG_ROW_PAD },
  prayerHead: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  prayerName: { fontSize: TYPE.callout.fontSize, fontWeight: '400' },
  prayerTime: { fontSize: TYPE.footnote.fontSize },
  /** Pushes the sunnah chip and the note toggle to the end of the header. */
  headSpacer: { flex: 1 },
  ramadanHead: { flexWrap: 'wrap', rowGap: SPACING.xs },
  ramadanLink: { marginStart: 'auto' },
  noteToggle: { padding: SPACING.xs },
  statusRow: { flexDirection: 'row', gap: SPACING.xs, marginTop: SPACING.xs, alignItems: 'stretch' },
  notYet: { fontSize: TYPE.footnote.fontSize, marginTop: SPACING.xs },
  /**
   * Two lines rather than an ellipsis.
   *
   * The chips say the whole word now that the sunnah tile is not taking 62pt
   * of the row, and the whole word is "С опозданием" in Russian and
   * "Kaçırılmış" in Turkish. A status truncated to "С опоз…" is worse than
   * one that wraps, and the row is `alignItems: 'stretch'` so a chip that
   * takes two lines lifts the other three with it rather than stepping out
   * of line.
   */
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  noteInput: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    fontSize: TYPE.callout.fontSize,
  },
  saveNoteBtn: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderRadius: RADIUS.md },
  saveNoteLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  fastRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  fastSection: { paddingVertical: SPACING.sm },
  fastState: { fontSize: TYPE.callout.fontSize, fontWeight: '400' },
  fastMeta: { fontSize: TYPE.footnote.fontSize, marginTop: 2 },
  fastCta: { paddingHorizontal: SPACING.lg, paddingVertical: SPACING.sm, borderRadius: RADIUS.md },
  fastCtaLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  /** The swipeable day page: one card surface holding the whole day. */
  dayPanel: { borderRadius: RADIUS.xl, overflow: 'hidden', paddingBottom: SPACING.xs },
  /** Sections inside that card carry the padding the old separate cards
   *  did, so nothing shifted visually except the seams between them. */
  panelSection: { paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md },
  // In line with the prayers below it, and no taller than its one line.
  panelDivider: { borderTopWidth: StyleSheet.hairlineWidth },
  hint: { fontSize: TYPE.footnote.fontSize, textAlign: 'center', marginTop: SPACING.sm },
});
