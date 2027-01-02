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
  Animated,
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
import '../native/Alerts';
import { useAppPalette } from '../hooks/useAppPalette';
import { useKeyboardAwareScroll } from '../hooks/useKeyboardAwareScroll';
import { useIsActive } from '../hooks/useIsActive';
import { ConfirmModal } from '../components/ConfirmModal';
import { LogOptionsButton, LogOptionsSheet } from './log/LogOptionsSheet';
import { FillSummary } from '../components/FillSummary';
import { ResetScopePicker } from '../components/ResetScopePicker';
import { DuhaChip, SunnahChip } from './log/SunnahChip';
import { ExcusedChip } from './log/ExcusedChip';
import { JamButton } from './log/JamButton';
import { JAM_PARTNER, jamOfferAfter } from '../journal/jam';
import { useJamOffer } from '../journal/useJamOffer';
import { quickLogPhase } from '../journal/quickLog';
import { UpcomingFasts } from './log/UpcomingFasts';
import { PracticeStatsRow } from './log/PracticeStatsRow';
import { IshaExtras } from './log/IshaExtras';
import { SPLIT_GAP, useSplit } from '../responsive/wideLayout';
import { CenteredColumn } from '../responsive/CenteredColumn';
import { useAndroidSubScreenBack } from '../navigation/useAndroidSubScreenBack';
import { useAllPrayerSettings } from '../context/PrayerSettingsContext';
import { usePrayerDay } from '../hooks/usePrayerDay';
import {
  durableEncryptedSet,
} from '../storage/durableWrite';
import {
  SUNNAH_KEY,
  dayKey,
  primePractice
} from '../practice/practiceStore';
import { PracticeStrip, StripLegend } from '../practice/PracticeStrip';
import { formatHijriLabel } from '../hijri/formatHijriLabel';
import { owedDays } from '../practice/practiceStats';
import {
  getEntryStatus,
  clearEntry,
  clearRange,
  isLogged,
  setEntryNote,
  upsertEntry,
  inCongregation,
  setCongregation,
  type JournalEntry,
  type JournalPrayer,
  type JournalStatus
} from '../journal/journal';
import {
  dayAt,
  fieldFor,
  type SunnahLog,
} from '../journal/sunnah';
import { isDuhaUpcoming, upcomingPrayers } from '../journal/upcoming';
import { onDeviceClock } from '../utils/prayerTimes';
import { excusesFast, excusesPrayer, livePeriods } from '../excused/excused';
import { setExcusedPreferences, setExcusedThisDeviceOnly } from '../excused/excusedStore';
import { useExcusedFlow } from './log/useExcusedFlow';
import { resetPlans, type ResetPlan } from '../journal/resetLog';
import { RamadanSummaryCard } from './ramadan/RamadanSummaryCard';
import {
  findFastEntry,
  isNoFastDate,
  isRecommendedVoluntaryFastDay,
  ramadanDayNumber,
  fastStateOf,
  type FastEntry,
  markFasted,
  type FastType,
} from '../fasting/fasting';
import { writeFasted, writeFastCleared, writeNotFasted } from '../fasting/fastWrites';
import { fastBalance, makeUpCountsOn } from '../fasting/balance';
import { ODD_NIGHT_EVES } from '../ramadan/ramadanYear';
import { fastLocked, touchesDay } from '../excused/excusedRamadan';
import { followToday } from '../journal/followToday';
import { RamadanChoiceSheet } from './ramadan/RamadanChoiceSheet';
import { cardEdgeStyle, inputChromeStyle } from '../theme/chrome';
import { tabularNumeralStyle } from '../theme/textScale';
import { useClockFormatter } from '../hooks/useClockFormatter';
import { useTabBarInset } from '../navigation/tabBarInset';
import { useTabPageTop } from '../navigation/useTabPageTop';
import { useTabBarScroll } from '../navigation/tabBarVisibility';
import { useHijriCalendarVersion } from '../hijri/useHijriCalendarVersion';
import { solidColor } from '../theme/appPalette';
import { ramadanRows } from '../ramadan/ramadanSettings';
import { keyUnder } from '../i18n/textKey';
import {
  PRAYERS,
  STATUSES,
  LOG_DENSE_BELOW_HEIGHT,
  dateFromKey,
  OWED_CHIP_LIMIT,
  formatOwedDate,
  earliestEntryOf,
  styles,
} from './log/logScreenParts';
import { type PendingFill, useBackfill } from './log/useBackfill';
import { useLogDayTimes } from './log/useLogDayTimes';
import { useLogStats } from './log/useLogStats';
import { Burst } from '../moments/Burst';
import { useAnnounce } from '../moments/announce';
import { pulse } from '../moments/momentStore';
import { useSunnahTaps } from './log/useSunnahTaps';
import { useLogRecords } from './log/useLogRecords';
import { useDaySwipe } from './log/useDaySwipe';
import { MosqueIcon, PenIcon } from '../theme/icons';
import { useFontScale } from '../hooks/useFontScale';
import { dateLocale } from '../i18n/dateLocale';

export function LogScreen() {
  // Past this size four words do not share a phone's row ("Miss…").
  const wrapChips = useFontScale() > 1.35;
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
  const split = useSplit();
  // A width and not `flex: 1`: a window made wide keeps the basis a column had before it (noChangingFlexBasis.test.ts).
  const half = { width: (split.width - SPLIT_GAP) / 2 };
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
  const [optionsOpen, setOptionsOpen] = useState(false);
  // The bar gets out of the way while reading — see tabBarVisibility.ts.
  const tabBarScroll = useTabBarScroll();
  const navigation = useNavigation();
  const {
    settings,
    hydrated: settingsHydrated,
    updateSettings,
  } = useAllPrayerSettings();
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

  const { stepDay, panX, panWidth, panResponder } = useDaySwipe({ setSelected, today, canGoForward, setActionTargetPrayer });

  const { hydratedRef, store, excused, persistJournal } = useLogRecords({ setEntries, setFasts, setSunnahLog, setHydrated, t, hydrated, selectedRef, entries });


  const announce = useAnnounce();
  const persistSunnah = useCallback(
    async (next: SunnahLog, prayer: JournalPrayer | null) => {
      if (!hydratedRef.current) return;
      const prev = sunnah;
      setSunnahLog(next);
      primePractice({ sunnah: next });
      announce({ journal: entries, sunnah: prev, fasts }, { journal: entries, sunnah: next, fasts }, selectedRef.current, prayer);
      try {
        await durableEncryptedSet(SUNNAH_KEY, JSON.stringify(next));
      } catch (e) {
        console.warn('LogScreen sunnah persist failed', e);
        setSunnahLog(prev);
        primePractice({ sunnah: prev });
      }
    },
    [sunnah, hydratedRef, announce, entries, fasts],
  );
  /** A change to the prayers, written and answered (`moments/announce.ts`). */
  const logPrayers = useCallback(
    (next: JournalEntry[], prayer: JournalPrayer) => {
      if (!hydratedRef.current || next === entries) return;
      announce({ journal: entries, sunnah, fasts }, { journal: next, sunnah, fasts }, selected, prayer);
      void persistJournal(next);
    },
    [hydratedRef, entries, sunnah, fasts, selected, announce, persistJournal],
  );
  /** The day fasted, written and answered. */
  const logFast = useCallback(
    (type: FastType) => {
      announce({ journal: entries, sunnah, fasts }, { journal: entries, sunnah, fasts: markFasted(fasts, selected, type) }, selected, null);
      void writeFasted(selected, type);
    },
    [entries, sunnah, fasts, selected, announce],
  );

  /** The day on screen, as sunnah counts. Never undefined. */
  const sunnahToday = dayAt(sunnah, selected);

  const { onSunnahTap, onToggleWitr, onToggleDuha, onAddQiyam, onResetQiyam } = useSunnahTaps({ sunnahToday, persistSunnah, sunnah, selected, hydrated, entries, setDraftNotes, setOpenNote });

  /**
   * Jamʿ (`journal/jam.ts`): for ten seconds after Ẓuhr or Maghrib is
   * logged as prayed in its own time today, "+ Jamʿ" by ʿAṣr's or
   * ʿIshāʾ's time logs that one too.
   */
  const jam = useJamOffer();
  const todayTimesForJam = todayOnPhoneClock;
  const onMark = useCallback(
    (prayer: JournalPrayer, status: JournalStatus) => {
      // Excused: the chips are greyed out, and this is the second lock.
      if (excused(selected, prayer)) return;
      // Tapping the selected status again clears it — the only way to undo
      // a mis-tap.
      if (getEntryStatus(entries, selected, prayer) === status) {
        logPrayers(clearEntry(entries, selected, prayer), prayer);
        // Un-logging the first prayer takes its offer with it.
        if (jam.offer?.with === prayer) jam.show(null);
        return;
      }
      logPrayers(upsertEntry(entries, selected, prayer, status), prayer);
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
    [entries, selected, logPrayers, jam.offer, jam.show, isToday, today, todayTimesForJam, excused],
  );
  /** Prayed in congregation, said or taken back. */
  const onCongregation = useCallback(
    (prayer: JournalPrayer) => {
      if (excused(selected, prayer)) return;
      logPrayers(setCongregation(entries, selected, prayer, !inCongregation(entries, selected, prayer)), prayer);
    },
    [entries, selected, logPrayers, excused],
  );
  /** "+ Jamʿ": the offered prayer, on time; the offer is spent. */
  const onJam = useCallback(
    (prayer: JournalPrayer) => {
      jam.show(null);
      if (getEntryStatus(entries, selected, prayer) != null) return;
      logPrayers(upsertEntry(entries, selected, prayer, 'on-time'), prayer);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entries, selected, logPrayers, jam.show],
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
      logFast('ramadan');
      return;
    }
    // Asked only where a make-up fast would pay a day: not on a date
    // before the Ramadan it is owed from had ended.
    if (makeUpCountsOn(makeUp, selected)) {
      setAskFastKind(true);
      return;
    }
    logFast('voluntary');
  }, [selected, dayFastState, selectedRamadanDay, makeUp, hydratedRef, logFast]);
  /** "Fasted" on a day already marked not fasted: the other answer, in one tap. */
  const markFastedInstead = useCallback(() => {
    if (!hydratedRef.current) return;
    logFast('ramadan');
  }, [logFast, hydratedRef]);
  /** A Ramadan day not fasted: owed (`fasting/balance.ts`). */
  const markNotFasted = useCallback(() => {
    if (!hydratedRef.current) return;
    void writeNotFasted(selected);
  }, [selected, hydratedRef]);

  const { showMore, stripDays, stats } = useLogStats({ entries, fasts, selected, today, sunnah, excused });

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

  const { lat, lon, dayTimes } = useLogDayTimes({ state, isToday, settings, selected });

  const maghrib = dayTimes?.Maghrib;
  const isSunnahDay = isRecommendedVoluntaryFastDay(selectedDate);
  // An Eid or a day of Tashriq: no fast is kept, and the row offered one —
  // "Iftar 18:12", "Mark as fasted" — on the morning of Eid al-Fitr.
  const noFastDay = isNoFastDate(selectedDate);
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

  const duhaUpcoming = useMemo(
    () =>
      isDuhaUpcoming(
        isToday ? todayOnPhoneClock : dayTimes,
        new Date(),
        isToday,
        settings.ishraqEnabled,
        settings.ishraqRule,
        lat != null && lon != null ? { latitude: lat, longitude: lon } : null,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isToday, dayTimes, todayOnPhoneClock, settings.ishraqEnabled, settings.ishraqRule, lat, lon, minuteTick],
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
   * "Fasted / Not fasted", as Today's check already stands down — whatever
   * was recorded for the day before, which is kept and shows again when
   * the period no longer covers it.
   */
  //
  // IN RAMADAN ONLY. Outside it no fast is owed, so there is none to
  // excuse: a voluntary fast stays loggable through a period, which at
  // that time of year is about the prayers. In Ramadan the period's own
  // answer decides (`ExcusedScope`): "fasting" or "both" greys the fast
  // out, "prayer only" leaves it to be logged — as "fasting only" leaves
  // the prayers (`excusedFn` drops such a period).
  const dayFastExcused = useMemo(
    () => fastLocked(excusedStore, selected, ramadanDay != null),
    [excusedStore, selected, ramadanDay],
  );
  /** The period that excuses the day's fast: its line opens it, as a prayer's chip does. */
  const dayFastPeriod = useMemo(
    () =>
      dayFastExcused
        ? livePeriods(excusedStore.periods).find(p => excusesFast(p) && touchesDay(p, selected)) ?? null
        : null,
    [dayFastExcused, excusedStore, selected],
  );
  const [checkInOpen, setCheckInOpen] = useState(false);
  /**
   * Starting, ending, changing and removing a period, its pickers and
   * sheets, the Ramadan question and the fasts to make up: one hook, which
   * Today uses too (`log/useExcusedFlow.tsx`).
   */
  const excusedFlow = useExcusedFlow({
    store: excusedStore,
    fasts: store.fasts,
    confirmEdges: settings.ramadanConfirmEdges,
    userMonthStarts: settings.hijriUserMonthStarts,
    today,
    todayTimes: todayOnPhoneClock,
    tick: minuteTick,
    askWhenDue: useIsFocused(),
  });
  const openPeriod = excusedFlow.openPeriod;
  /**
   * The Excused chip on a prayer's row. Inside a period: that period, with
   * ending it at this prayer among what its sheet offers. Otherwise a
   * period starting here.
   */
  const onExcusedChip = useCallback(
    (prayer: JournalPrayer, periodId: string | null) => {
      const slot = { date: selected, prayer };
      if (periodId) excusedFlow.openPeriodSheet(periodId, slot);
      else excusedFlow.startAt(slot);
    },
    [selected, excusedFlow],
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
    if (next === entries) return;
    // Every row filled answers; what is said is of the last of them.
    const filled = PRAYERS.filter(p => !getEntryStatus(entries, selected, p) && getEntryStatus(next, selected, p));
    pulse(...filled.slice(0, -1).map(p => `${selected}|${p}`));
    const last = filled[filled.length - 1];
    if (last) logPrayers(next, last);
  }, [entries, selected, logPrayers, upcoming, excused]);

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
  const [pendingFill, setPendingFill] = useState<PendingFill | null>(null);
  /** A dialog that reports rather than asks — nothing to fill, or refused. */
  /** The scope sheet, and the plan it handed back for confirmation. */
  const [resetOpen, setResetOpen] = useState(false);
  const [pendingReset, setPendingReset] = useState<ResetPlan | null>(null);

  const { notice, setNotice, resetRangeLabel, runBackfill, runMonthFill } = useBackfill({ i18n, t, persistJournal, backfilling, hydrated, setBackfilling, earliestEntry, setPendingFill });

  /** "Sunday 2 August" — the day's own name, not a raw key. */
  const selectedLabel = useMemo(
    () =>
      selectedDate.toLocaleDateString(dateLocale(i18n.language), {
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
      <CenteredColumn innerStyle={styles.stack} style={styles.stack} maxWidth={split.on ? split.width : undefined}>
        {/* After Eid, once (T9): the month's record, to the Fasting page. */}
        <RamadanSummaryCard />
        {/* ── The graph ─────────────────────────────────────────────── */}
        {/* On the page, not in a card: four numbers and a graph need no box
            to say what they are, and the box was the outer of three nested
            containers (redesign-plan P3). */}
        {/* The graph and the day, one over the other; side by side in a wide window. */}
        <View style={split.on ? styles.beside : styles.stack}>
        <View style={[styles.graphBlock, split.on && half]}>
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
          <PracticeStrip
            days={stripDays}
            selectedKey={selected}
            emphasise={showOwed ? owedDaySet : undefined}
            onSelectDay={onSelectDayFromGrid}
            onReachOldest={showMore}
          />
          {/* Beside the day, on a wide page: what the colours are, and the fasts ahead, where there was nothing. */}
          {split.on ? <StripLegend showExcused={excusedStore.enabled} /> : null}
          {split.on ? <UpcomingFasts /> : null}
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
            split.on && half,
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
              subtitleLines={6}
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
                      {`${t('log.allUpcoming', 'All upcoming')} ›`}
                    </Text>
                  </Pressable>
                </View>
                {/* The night that begins at this day's Maghrib is one of
                    the odd nights of the last ten — the evenings Today
                    says it (`ODD_NIGHT_EVES`; it was the day after). */}
                {ODD_NIGHT_EVES.includes(ramadanDay) ? (
                  <Text style={[styles.notYet, { color: palette.muted }]}>
                    {t('ramadan.oddNight', 'An odd night of the last ten nights')}
                  </Text>
                ) : null}
                {dayFastExcused ? (
                  // Opens the period that excuses it: in a "fasting only"
                  // period this is the way to it from the day, since the
                  // prayers' rows carry no chip for a period that does not
                  // excuse them.
                  <Pressable
                    accessibilityRole="button"
                    disabled={!dayFastPeriod}
                    onPress={() => dayFastPeriod && excusedFlow.openPeriodSheet(dayFastPeriod.id, null)}
                    hitSlop={8}>
                    <Text style={[styles.notYet, { color: palette.muted }]}>
                      {t('excused.fastExcusedRow', 'The fast: excused')}
                    </Text>
                  </Pressable>
                ) : (
                <>
                {/* Two answers, like a prayer's four: a day not fasted is a
                    fast owed. The chosen one, tapped again, takes it back. */}
                <Burst plain size={0} color={palette.accentSolid} on={`${selected}|fast`}>
                <View style={styles.statusRow}>
                  <Chip
                    grow
                    compact
                    label={t('ramadan.fastCheckFasted', 'Fasted')}
                    selected={dayFastState === 'fasted'}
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
                </Burst>
                </>
                )}
              </View>
            ) : null}
            {PRAYERS.map((prayer, index) => {
              const current = getEntryStatus(entries, selected, prayer);
              // Inside a period, logged before or not: excused. The row is
              // greyed out — the statuses, the sunnah, joining, the night
              // prayers — and takes nothing until the Excused chip is used
              // to end or change the period. What was logged before is
              // kept, shown dimmed, and counts again when the period goes.
              const prayerExcused = excused(selected, prayer);
              // The live period this prayer falls in: the header's Excused
              // chip opens it rather than starting another. (A fasting-only
              // period in Ramadan covers the prayer without excusing it.)
              const inPeriod = excusedFlow.periodAt(selected, prayer);
              const draft = draftNotes[prayer] ?? '';
              const together = inCongregation(entries, selected, prayer);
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
                    {jam.offer && jam.offer.prayer === prayer && jam.offer.date === selected && !current && !prayerExcused ? (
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
                        prayer still to come that no period covers — nor on
                        one inside a "fasting only" period, which does not
                        excuse it and where no other period can start: that
                        period is opened from the fast's line. */}
                    {excusedStore.enabled && (inPeriod ? excusesPrayer(inPeriod) : !notYet) ? (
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
                      notYet={sunnahNotYet || prayerExcused}
                      logKey={`${selected}|${prayer}|sunnah`}
                      onPress={() => onSunnahTap(prayer)}
                    />
                    {prayer === 'Fajr' ? (
                      <DuhaChip
                        done={sunnahToday.duha}
                        palette={palette}
                        notYet={(duhaUpcoming && !sunnahToday.duha) || prayerExcused}
                        logKey={`${selected}|duha`}
                        onPress={onToggleDuha}
                      />
                    ) : null}
                    {/* In congregation: a fact about a prayer that was
                        prayed, so it is there once one is logged. A mark, as
                        the note's is, for the line has no room for words; what
                        it says is its label, and the notice it brings. */}
                    {current && current !== 'missed' ? (
                      <Burst plain size={0} color={palette.accentSolid} on={`${selected}|${prayer}|congregation`}>
                        <Pressable
                          accessibilityRole="switch"
                          accessibilityLabel={`${t(`prayer.${prayer}`)}, ${t('moments.congregation')}`}
                          accessibilityState={{ checked: together, disabled: prayerExcused }}
                          disabled={prayerExcused}
                          onPress={() => onCongregation(prayer)}
                          hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }} // rtl-safe: the same on both sides
                          style={styles.noteToggle}
                        >
                          <MosqueIcon size={17} color={together ? palette.accent : palette.muted} />
                        </Pressable>
                      </Burst>
                    ) : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t(
                        'journal.noteLabel',
                        'Personal note (private, encrypted)',
                      )}
                      onPress={() =>
                        setOpenNote(cur => (cur === prayer ? null : prayer))
                      }
                      hitSlop={14}
                      style={styles.noteToggle}
                    >
                      <PenIcon size={15} color={savedNote ? palette.accent : palette.muted} />
                    </Pressable>
                  </View>
                  {/* A prayer whose time has not come cannot be recorded —
                      in either direction — and used to show four dead chips
                      saying so. One quiet line says it better, and the row
                      stops shouting about the future (redesign-plan B.7.3).
                      Anything already recorded keeps the chips, so a mis-tap
                      stays undoable. */}
                  {notYet && !current ? (
                    // Once, on the first of them: five rows each saying it was a
                    // morning's whole page.
                    prayer === PRAYERS.find(p => upcoming.has(p)) ? (
                      <Text style={[styles.notYet, { color: palette.muted }]}>
                        {t('journal.notYet', 'Not yet — its time has not come')}
                      </Text>
                    ) : null
                  ) : (
                    <Burst plain size={0} color={palette.accentSolid} on={`${selected}|${prayer}`}>
                    <View style={[styles.statusRow, wrapChips && styles.statusWrap]}>
                      {STATUSES.map(s => (
                        <Chip
                          key={s}
                          grow
                          half={wrapChips}
                          fit
                          compact
                          label={t(keyUnder('journal.statusShort', s))}
                          accessibilityLabel={t(keyUnder('journal.status', s))}
                          selected={current === s}
                          disabled={notYet || prayerExcused}
                          onPress={() => onMark(prayer, s)}
                        />
                      ))}
                    </View>
                    </Burst>
                  )}
                  {/* Witr and Qiyam hang off Isha because that is when they
                      are prayed — not in a section of their own, where they
                      would read as unrelated to the night. */}
                  {prayer === 'Isha' ? (
                    <IshaExtras
                      witr={sunnahToday.witr}
                      qiyam={sunnahToday.qiyam}
                      palette={palette}
                      date={selected}
                      // Both are night prayers, so they follow Isha's clock.
                      // Anything already recorded keeps the panel live, for
                      // the same reason the chips do: a mis-tap has to be
                      // undoable even before the prayer's time arrives.
                      notYet={
                        prayerExcused ||
                        (upcoming.has('Isha') &&
                          !current &&
                          !sunnahToday.witr &&
                          sunnahToday.qiyam === 0)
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
          {/* Not drawn on an Eid or a day of Tashriq either, unless a fast
              was recorded on it by mistake: then it is there to unmark. */}
          {ramadanDay != null || (noFastDay && dayFastState === 'blank') ? null : (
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
              <Text style={[styles.fastState, { color: palette.text }]}>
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
              <Text style={[styles.fastMeta, { color: palette.accent }]}>
                {maghrib
                  ? `${t('log.iftarAt', {
                      defaultValue: 'Iftar {{time}}',
                      time: clock(maghrib),
                    })} · ${t('log.allUpcoming', 'All upcoming')} ›`
                  : `${t('log.allUpcoming', 'All upcoming')} ›`}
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
            <Burst plain size={0} color={palette.accentSolid} on={`${selected}|fast`}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                dayFastState !== 'blank' ? t('log.unmarkFasted') : t('log.markFasted')
              }
              // Never greyed out by an excused period: this row is the
              // voluntary fast's (it is not drawn in Ramadan), and a fast
              // that is not owed has nothing to be excused from.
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
            </Burst>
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
                {`${t('fasting.makeUpLine', { count: makeUp.remaining })} ›`}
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
              if (hydratedRef.current) logFast(kind);
            }}
            onCancel={() => setAskFastKind(false)}
          />
        </Animated.View>
        </View>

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
            onStartNow: excusedFlow.startNow,
            onStartEarlier: excusedFlow.startEarlier,
            onEndNow: excusedFlow.endNow,
            onEndEarlier: excusedFlow.endEarlier,
            onEnabled: v => void setExcusedPreferences({ enabled: v }),
            onThisDeviceOnly: v => void setExcusedThisDeviceOnly(v),
            // The alerts are written again after the change (`excusedStore.afterChange`).
            onPauseAlerts: v => void setExcusedPreferences({ pauseAlerts: v }),
            onCheckIn: () => setCheckInOpen(true),
            onEdit: id => excusedFlow.openPeriodSheet(id, null),
            onAdd: excusedFlow.addPast,
          }}
          reminderOn={settings.endOfDayLogReminderEnabled}
          onReminderChange={v => updateSettings({ endOfDayLogReminderEnabled: v })}
        />

        {excusedFlow.sheets}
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

