/**
 * Hifz — the page (#121).
 *
 * Reached from the Hifz row on the Qur'an tab. It holds what the row does
 * not: the whole stock ("By heart", each portion with when it is next due,
 * a tap into the reader, and Remove), adding surahs by tapping them on a
 * 114-surah grid — Juz' 30 and 29 as one tap each, since that is where
 * most memorisation starts — and the two settings: how long any portion
 * may wait between recitations (7, 14 or 30 days) and how many portions a
 * day's revision asks for. Today's revision is here too, the same rows as
 * on the tab, so the page is complete on its own.
 *
 * A surah held on the grid opens its RANGES (`HifzRangesSheet`, #157): the
 * stretches of it that are by heart, each added beside the others — a
 * surah is often memorised in pieces that do not meet. A tap marks the
 * whole surah, except on one that is partly held: there a tap opens the
 * ranges too, since filling it in would bury what was entered with care.
 */
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { NavigationRouteContext, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppPalette } from '../../hooks/useAppPalette';
import type { RootStackParamList } from '../../navigation/types';
import { useBreakpoint } from '../../responsive/breakpoints';
import { useTabBarInset } from '../../navigation/tabBarInset';
import { ChoiceSheet } from '../../components/ui/ChoiceSheet';
import { SectionHead } from '../../components/controls';
import {
  ackLaid,
  autoBudget,
  budgetOf,
  daysBetween,
  demotePortions,
  pauseHifz,
  rebuildStock,
  resumeHifz,
  weekAhead,
  capOf,
  dayOf,
  hifzBehind,
  hifzPace,
  recitationDays,
  restartCycle,
  runsOf,
  stockBySurah,
  surahRanges,
  setDays,
  EMPTY_HIFZ,
  HIFZ_CAPS,
  HIFZ_COLOR,
  hifzStock,
  markRange,
  markSurah,
  overdueBy,
  portionsOfSurah,
  portionSpan,
  recitedToday,
  removePortion,
  restorePortion,
  setBudget,
  setCap,
  hifzInk,
  surahMemorised,
  todaysRevision,
  unmarkRange,
  unmarkSurah,
  type HifzPortion,
  type HifzRun,
} from '../../quran/hifz';
import { HifzRangesSheet, type HifzRangesRequest } from '../../quran/HifzRangesSheet';
import { HifzRangeStrip } from '../../quran/HifzRangeStrip';
import { hifzDueLabel, hifzRunName, hifzRunSoonest, hifzStockLine, hifzSurahName } from '../../quran/hifzLabels';
import { juzCoverage, juzSpan } from '../../quran/hifzProgress';
import { TOTAL_AYAHS } from '../../quran/ayahIndex';
import { SURAHS } from '../../quran/quran';
import { setQuranPrefs, updateHifz, useQuranPrefs, useQuranHifz } from '../../quran/quranState';
import { SettingsToggleRow } from '../settings/SettingsGroup';
import { CheckIcon } from '../../theme/icons';
import { cardEdgeStyle } from '../../theme/chrome';
import { TYPE } from '../../theme/typography';
import { RADIUS, SPACING } from '../../theme/tokens';
import { reciteAll, reviewPortions, suggestedGrade, useHifzGradeChoices, useHifzLaid } from './HifzEntry';
import { clearUnconfirmed, joinSittings, useUnconfirmed } from '../../quran/recite/hifzSittings';
import { reciteAvailable } from '../../quran/recite/useReviewRecite';
import { useRenderClock } from '../../hooks/useRenderClock';
import { withArabicUi } from '../../i18n/ArabicUiScope';
import { useFontScale } from '../../hooks/useFontScale';
import { weekdayNames } from '../../utils/shortWeekdays';
import { dateLocale } from '../../i18n/dateLocale';
import { useWindowSize } from '../../responsive/windowSize';

/** Pages a day (`hifzPages.ts`). Twenty is a juz'. */
const BUDGETS = [1, 2, 3, 5, 10, 20] as const;

/** The 114 surahs, four to a row. */
const surahRows = (across: number) =>
  Array.from({ length: Math.ceil(SURAHS.length / across) }, (_, i) => SURAHS.slice(i * across, i * across + across));

/** A card's own heading: the section label without the rule and air a section head brings. */
function CardHead({ label }: { label: string }) {
  const { palette } = useAppPalette();
  return (
    <Text accessibilityRole="header" style={[styles.cardHead, { color: palette.muted }]}>
      {label}
    </Text>
  );
}

/** The surahs that make up a juz' from its first surah on — only the two whole-surah juz' are offered. */
/** The thirty ajzāʾ, the last first: that is the order they are learned in. */
const JUZ_CHIPS = Array.from({ length: 30 }, (_, i) => 30 - i);

function HifzScreenPage() {
  // Left as written, not compiled: while rendering this reads what React
  // cannot see change — resolveRiwayah() (pageCache); hifzSurahName() (i18n.language  [src/i18n/index.ts)
  // (tools/compiler-impure.ts; babel.reactCompiler.js has why that matters).
  'use no memo';
  // As many surahs side by side as their names have room for: at four, a
  // small phone cut one in ten ("Al-Muddath…"), and large text nearly all.
  const { width: windowWidth } = useWindowSize();
  const across = Math.max(2, Math.min(4, Math.floor(windowWidth / (96 * useFontScale()))));
  const rowsOfSurahs = useMemo(() => surahRows(across), [across]);
  // The time as of this render, as a value the React Compiler sees change
  // (hooks/useRenderClock.ts): the clock read here directly is kept stale.
  const clock = useRenderClock();
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const wide = useBreakpoint() !== 'compact';
  const tabBarInset = useTabBarInset();
  const quranPrefs = useQuranPrefs();
  const quranHifz = useQuranHifz();
  const hifz = quranHifz ?? EMPTY_HIFZ;
  const today = dayOf(clock);
  const revision = todaysRevision(hifz, today);
  // Rows are runs: what follows on in the muṣḥaf is one stretch, one row.
  const shown = runsOf(revision.shown);
  const asked = new Set(revision.shown.map(p => p.id));
  const more = runsOf(revision.due.filter(p => !asked.has(p.id))).length;
  const done = runsOf(recitedToday(hifz, today)).length;
  useHifzLaid();
  const stock = hifzStock(hifz);
  const cap = capOf(hifz);
  const budget = budgetOf(hifz);
  const coverage = useMemo(() => juzCoverage(hifz), [hifz]);
  const partlyKnown = useMemo(
    () => new Set(SURAHS.filter(s => portionsOfSurah(hifz, s.number).length > 0).map(s => s.number)),
    [hifz],
  );
  const known = useMemo(() => new Set(SURAHS.filter(s => surahMemorised(hifz, s.number)).map(s => s.number)), [hifz]);
  const [grading, setGrading] = useState<HifzRun | null>(null);
  /** The surah whose ranges are open (held on the grid, or tapped when partly held). */
  const [part, setPart] = useState<HifzRangesRequest | null>(null);
  /**
   * Opened ON a surah's ranges: the reader's ayah sheet pushes this page
   * with `ranges` for "Mark part of this surah" (#157). Read from the
   * context rather than `useRoute`, which throws where there is no
   * navigator — and this page is drawn without one in more than one test.
   */
  const sent = (useContext(NavigationRouteContext)?.params as RootStackParamList['Hifz'])?.ranges;
  const askedSurah = sent?.surah;
  const askedFrom = sent?.from;
  const askedTo = sent?.to;
  const askedAs = sent?.as;
  useEffect(() => {
    if (askedSurah == null) return;
    setPart({ surah: askedSurah, from: askedFrom, to: askedTo, as: askedAs });
  }, [askedSurah, askedFrom, askedTo, askedAs]);
  const gradeChoices = useHifzGradeChoices(grade => {
    if (grading) reciteAll(grading.portions.map(p => p.id), grade);
    setGrading(null);
  }, grading?.portions[0]);
  const ink = hifzInk(Boolean(palette.isDark));
  /**
   * The portion just removed, for a few seconds: Remove is one tap and a
   * portion carries weeks of schedule, so the tap can be taken back.
   */
  const [undo, setUndo] = useState<HifzRun | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const offerUndo = (p: HifzRun) => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo(p);
    undoTimer.current = setTimeout(() => setUndo(null), 6000);
  };
  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    [],
  );
  /** The stock, next due first; all of it only on request — Juz' 30 alone is 37 rows. */
  const [allShown, setAllShown] = useState(false);

  /**
   * THE GRID STAYS UNDER THE FINGER.
   *
   * The cards above the grid are made of what the grid marks: the first
   * surah tapped swaps the introduction for "Revise today", "By heart" and
   * "Progress", and each one after adds a row. All of that is above the
   * grid, so the surah just tapped slid down the screen and the next tap
   * landed on a different one. When what is above changes height because
   * of a tap in the grid, the page is scrolled by the same amount, so the
   * grid does not move.
   */
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const above = useRef<ComponentRef<typeof View>>(null);
  const scrollY = useRef(0);
  const aboveHeight = useRef<number | null>(null);
  const pickedAt = useRef(0);
  const picking = () => {
    pickedAt.current = Date.now();
  };
  useLayoutEffect(() => {
    // Synchronous on the new architecture: measured and corrected before
    // the frame is shown.
    above.current?.measure?.((_x, _y, _w, h) => {
      if (typeof h !== 'number') return;
      const before = aboveHeight.current;
      aboveHeight.current = h;
      if (before == null || h === before) return;
      // While a surah's ranges are open, every change above is the grid's own doing.
      if (part == null && Date.now() - pickedAt.current > 1500) return;
      const y = Math.max(0, scrollY.current + (h - before));
      scrollY.current = y;
      scroller.current?.scrollTo({ y, animated: false });
    });
    // Every render, not only when the stock changes: "Show all" changes the
    // height too, and a stale height made the next tap in the grid jump by
    // the whole length of the list (seen on the phone).
  });

  const toggleSurah = (n: number) => {
    // Partly held: its ranges, not a fill. One tap used to mark the rest of
    // the surah, and the ranges entered one by one were gone into it.
    if (partlyKnown.has(n) && !known.has(n)) {
      setPart({ surah: n });
      return;
    }
    picking();
    const now = Date.now();
    updateHifz(prev => (surahMemorised(prev, n) ? unmarkSurah(prev, n, now) : markSurah(prev, n, dayOf(now), now, 'known')));
  };
  /** A whole juz' by its own bounds (they rarely fall on a surah's): all of it, or — when all is held — none. */
  const toggleJuz = (juz: number) => {
    const span = juzSpan(juz);
    if (!span) return;
    picking();
    const full = coverage.find(c => c.juz === juz);
    const every = full != null && full.memorised === full.total;
    // Partly held: asked, not filled in. A tap used to mark the rest of the
    // juz', and whatever had been entered range by range was gone into it —
    // the same slip a partly held surah is now guarded against (#157).
    if (full != null && full.memorised > 0 && !every) {
      setJuzAsked(juz);
      return;
    }
    const now = Date.now();
    updateHifz(prev =>
      every ? unmarkRange(prev, span.start, span.end, now) : markRange(prev, span.start, span.end, dayOf(now), now, 'known'),
    );
  };
  /** A juz' partly held and tapped: which, while the question is open. */
  const [juzAsked, setJuzAsked] = useState<number | null>(null);
  const juzAskedCover = juzAsked != null ? coverage.find(c => c.juz === juzAsked) : undefined;
  const setJuz = (juz: number, all: boolean) => {
    const span = juzSpan(juz);
    if (!span) return;
    picking();
    const now = Date.now();
    updateHifz(prev =>
      all ? markRange(prev, span.start, span.end, dayOf(now), now, 'known') : unmarkRange(prev, span.start, span.end, now),
    );
  };
  /** The stock as the schedule has it (a row a day's stretch) or as the reader does (a row a surah). */
  const [stockView, setStockView] = useState<'day' | 'surah'>('day');
  /** A row of the stock, held: what else can be said of it than "recite". */
  const [acting, setActing] = useState<HifzRun | null>(null);
  /** Resuming after longer than a cycle away asks how the stock stands. */
  const [resuming, setResuming] = useState(false);
  /**
   * A recitation heard today and not yet graded (the reader left before the
   * sheet): one line asks for its grade (recite/hifzSittings.ts).
   */
  const unconfirmed = useUnconfirmed(today);
  const [confirming, setConfirming] = useState(false);
  const unconfirmedJoined = unconfirmed ? joinSittings(unconfirmed) : null;
  const confirmChoices = useHifzGradeChoices(
    grade => {
      if (unconfirmedJoined) reciteAll(unconfirmedJoined.ids, grade, unconfirmedJoined.missed);
      void clearUnconfirmed();
      setConfirming(false);
    },
    null,
    unconfirmedJoined ? suggestedGrade(unconfirmedJoined.missed.length, unconfirmedJoined.checked) : null,
  );
  /**
   * A row of the stock opens what the same portion opens from the Qur'an
   * page: the portion to read over, then hide and recite. Due today, that
   * is its revision; before its day it is practice, which records nothing.
   * It used to open the surah as an ordinary visit — one portion, two
   * different screens depending on which list it was tapped in.
   */
  const isDue = (run: HifzRun) => run.portions.some(p => overdueBy(p, today) >= 0);
  const open = (run: HifzRun) => reviewPortions(navigation, run.portions, !isDue(run));

  const chip = (on: boolean) => [
    styles.chip,
    on ? { backgroundColor: HIFZ_COLOR, borderColor: HIFZ_COLOR } : { borderColor: palette.border },
  ];
  const chipText = (on: boolean) => [styles.chipText, { color: on ? '#fff' : palette.text }];
  // The stock as rows: what is due on one day and follows on in the muṣḥaf
  // is one row — "Al-Mutaffifin", "Juz' 30" — the soonest day first.
  const byDay = new Map<string, HifzPortion[]>();
  for (const p of hifz.portions) byDay.set(p.due, [...(byDay.get(p.due) ?? []), p]);
  const byDue: HifzRun[] = [...byDay.keys()].sort().flatMap(day => runsOf(byDay.get(day)!.sort((a, b) => a.start - b.start)));
  const STOCK_ROWS = 5;
  // While paused, the dates are read as of the day it was paused: that is
  // what they will say once it resumes (every date moves on by the days
  // away), and a paused stock is never "34 days overdue".
  const labelDay = hifz.pausedAt ?? today;
  const week = weekAhead(hifz, today);
  const weekMost = Math.max(budget, ...week.map(w => w.pages), 0.5);
  const pace = hifzPace(hifz);
  const behind = hifzBehind(hifz, today);
  const days = recitationDays(hifz);
  const onePlace = (n: number) => (Math.round(n * 10) / 10).toLocaleString(dateLocale(i18n.language));
  const pagesText = (n: number) =>
    Number.isInteger(n) ? t('hifz.budgetPages', { defaultValue: '{{count}} pages', count: n }) : t('hifz.pagesN', { defaultValue: '{{pages}} pages', pages: onePlace(n) });
  const listed = allShown ? byDue : byDue.slice(0, STOCK_ROWS);
  const bySurah = useMemo(() => stockBySurah(hifz), [hifz]);
  const surahsListed = allShown ? bySurah : bySurah.slice(0, STOCK_ROWS);
  const rowCount = stockView === 'day' ? byDue.length : bySurah.length;
  /** "1–15, 20–30, 100–150": the ranges in figures, three at most and a mark that there are more. */
  const rangesText = (ranges: ReadonlyArray<{ from: number; to: number }>) =>
    ranges
      .slice(0, 3)
      .map(r => (r.from === r.to ? String(r.from) : `${r.from}–${r.to}`))
      .join(', ') + (ranges.length > 3 ? ' …' : '');

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
    <ScrollView
      ref={scroller}
      onScroll={e => {
        scrollY.current = e.nativeEvent.contentOffset.y;
      }}
      scrollEventThrottle={16}
      style={{ backgroundColor: palette.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[
        styles.content,
        { paddingBottom: tabBarInset + SPACING.xl },
        wide ? styles.contentWide : null,
      ]}>
      <View ref={above} collapsable={false} style={styles.above}>
      {hifz.portions.length === 0 ? (
        <Text style={[styles.intro, { color: palette.text }]}>
          {t(
            'hifz.empty',
            'Mark what you know by heart. Mihrab spreads it over the days so that each surah comes round at least once a month. What you are memorising now — marked from the reader, or after a drill — comes round every day at first, then less often as it holds.',
          )}
        </Text>
      ) : null}

      {hifz.portions.length > 0 ? (
        <View style={[styles.card, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
          <CardHead label={t('hifz.today', 'Revise today')} />
          {unconfirmed ? (
            <Pressable
              testID="hifz-confirm"
              accessibilityRole="button"
              onPress={() => setConfirming(true)}
              style={({ pressed }) => [styles.showAll, pressed && styles.pressed]}>
              <Text style={[styles.showAllText, { color: ink }]}>
                {t('recite.confirmRecitation', "Confirm today's recitation")}
              </Text>
            </Pressable>
          ) : null}
          {hifz.pausedAt ? (
            <View style={styles.behind}>
              <Text testID="hifz-paused" style={[styles.note, { color: palette.text }]}>
                {t('hifz.paused', 'Revision is paused. Nothing is asked for, and nothing falls behind.')}
              </Text>
              <Pressable
                testID="hifz-resume"
                accessibilityRole="button"
                onPress={() => {
                  const now = Date.now();
                  // Longer than a cycle away: ask how the stock stands first.
                  if (daysBetween(hifz.pausedAt!, dayOf(now)) > cap) setResuming(true);
                  else updateHifz(prev => resumeHifz(prev, dayOf(now), now));
                }}
                style={({ pressed }) => [styles.showAll, pressed && styles.pressed]}>
                <Text style={[styles.showAllText, { color: ink }]}>{t('hifz.resume', 'Resume')}</Text>
              </Pressable>
            </View>
          ) : shown.length === 0 ? (
            <Text style={[styles.note, { color: palette.muted }]}>
              {done > 0 ? t('hifz.allDone', "Today's revision done") : t('hifz.nothingDue', 'Nothing to revise today')}
            </Text>
          ) : (
            shown.map(run => {
              const name = hifzRunName(run, t, i18n.language);
              return (
                <View key={run.portions[0]?.id} style={styles.portion}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${name} — ${t('hifz.reciteFromMemory', 'Recite from memory')}`}
                    onPress={() => reviewPortions(navigation, run.portions)}
                    style={({ pressed }) => [styles.portionBody, pressed && styles.pressed]}>
                    <Text style={[styles.portionName, { color: palette.text }]} numberOfLines={1}>
                      {name}
                    </Text>
                    <Text style={[styles.note, { color: palette.muted }]} numberOfLines={1}>
                      {`${hifzDueLabel(hifzRunSoonest(run), today, t)} · ${pagesText(Math.round(run.pages * 10) / 10)}`}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('hifz.recitedA11y', { defaultValue: 'Recited {{name}}', name })}
                    accessibilityHint={t('hifz.gradeTitle', { defaultValue: 'How did {{name}} go?', name })}
                    hitSlop={8}
                    onPress={() => reciteAll(run.portions.map(p => p.id), 'fine')}
                    onLongPress={() => setGrading(run)}
                    style={({ pressed }) => [styles.tick, { borderColor: ink }, pressed && styles.pressed]}>
                    <CheckIcon color={ink} size={18} />
                  </Pressable>
                </View>
              );
            })
          )}
          {more > 0 ? (
            <Text style={[styles.note, { color: palette.muted }]}>
              {t('hifz.more', { defaultValue: '{{count}} more tomorrow', count: more })}
            </Text>
          ) : null}
          {/* By ear (recitation listening, §4.1.4–5): the whole day without a
              tap between rows, and being tested from anywhere. */}
          {reciteAvailable() && !hifz.pausedAt ? (
            <View style={styles.listenRow}>
              {shown.length > 0 ? (
                <Pressable
                  testID="hifz-recite-today"
                  accessibilityRole="button"
                  onPress={() => {
                    const all = shown.flatMap(run => run.portions);
                    const first = all[0];
                    if (!first) return;
                    const span = portionSpan(first);
                    navigation.navigate('QuranSurah', {
                      surahNumber: span.surah,
                      scrollToAyah: span.from,
                      hifzReview: first.id,
                      ...(all.length > 1 ? { hifzReviewIds: all.map(p => p.id) } : {}),
                      hifzDay: true,
                    });
                  }}
                  style={({ pressed }) => [styles.showAll, pressed && styles.pressed]}>
                  <Text style={[styles.showAllText, { color: ink }]}>{t('recite.reciteToday', "Recite today's revision")}</Text>
                </Pressable>
              ) : null}
              <Pressable
                testID="hifz-test-me"
                accessibilityRole="button"
                onPress={() => navigation.navigate('HifzTest')}
                style={({ pressed }) => [styles.showAll, pressed && styles.pressed]}>
                <Text style={[styles.showAllText, { color: ink }]}>{t('recite.testMe', 'Test me')}</Text>
              </Pressable>
            </View>
          ) : null}
          {/* The week ahead: seven days' pages, so the plan can be seen. */}
          {!hifz.pausedAt ? (
            <View
              testID="hifz-week"
              style={styles.week}
              accessibilityLabel={t('hifz.weekAhead', 'The week ahead')}>
              {week.map((w, k) => {
                const weekday = new Date(`${w.day}T12:00:00`).getDay();
                const name = weekdayNames(i18n.language, 'narrow')[weekday];
                const off = !days.includes(weekday);
                return (
                  <View
                    key={w.day}
                    style={styles.weekDay}
                    accessibilityLabel={`${weekdayNames(i18n.language, 'long')[weekday]}: ${pagesText(Math.round(w.pages * 10) / 10)}`}>
                    <View style={[styles.weekTrack, { borderColor: palette.border }]}>
                      <View
                        style={[
                          styles.weekFill,
                          { backgroundColor: k === 0 ? HIFZ_COLOR : ink, opacity: k === 0 ? 1 : 0.55, height: `${Math.round((w.pages / weekMost) * 100)}%` },
                        ]}
                      />
                    </View>
                    <Text style={[styles.weekName, { color: off ? palette.border : palette.muted }]}>{name}</Text>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}

      {hifz.portions.length > 0 ? (
        <View style={[styles.card, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
          <CardHead label={t('hifz.known', 'By heart')} />
          <Text style={[styles.note, { color: palette.muted }]}>
            {hifzStockLine(stock, t)}
          </Text>
          {/* Said once: the dates in this list have just changed, and why. */}
          {hifz.laid === 1 ? (
            <Pressable
              testID="hifz-laid-note"
              accessibilityRole="button"
              accessibilityHint={t('common.close', 'Close')}
              onPress={() => updateHifz(prev => ackLaid(prev))}
              style={[styles.laidNote, { borderColor: ink }]}>
              <Text style={[styles.note, { color: palette.text }]}>
                {t(
                  'hifz.laidNote',
                  'Your revision now goes through what you hold in the order of the muṣḥaf, a stretch a day, instead of pages from all over it. The days below have changed to fit. Tap to dismiss.',
                )}
              </Text>
            </Pressable>
          ) : null}
          <View style={styles.chips} accessibilityRole="radiogroup">
            {(['day', 'surah'] as const).map(view => (
              <Pressable
                key={view}
                testID={`hifz-stock-${view}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: stockView === view }}
                onPress={() => setStockView(view)}
                style={({ pressed }) => [...chip(stockView === view), pressed && styles.pressed]}>
                <Text style={chipText(stockView === view)}>
                  {view === 'day' ? t('hifz.byDay', 'By day') : t('hifz.bySurah', 'By surah')}
                </Text>
              </Pressable>
            ))}
          </View>
          {stockView === 'surah'
            ? surahsListed.map(row => {
                const name = hifzSurahName(row.surah, i18n.language);
                const whole = row.held === row.total;
                return (
                  <Pressable
                    key={row.surah}
                    testID={`hifz-surah-${row.surah}`}
                    accessibilityRole="button"
                    accessibilityLabel={name}
                    onPress={() => setPart({ surah: row.surah })}
                    style={({ pressed }) => [styles.surahRow, pressed && styles.pressed]}>
                    <View style={styles.surahHead}>
                      <Text style={[styles.portionName, styles.surahName, { color: palette.text }]} numberOfLines={1}>
                        {name}
                      </Text>
                      <Text style={[styles.note, { color: palette.muted }]} numberOfLines={1}>
                        {hifzDueLabel(row.soonest, labelDay, t)}
                      </Text>
                    </View>
                    <HifzRangeStrip ranges={row.ranges} total={row.total} color={HIFZ_COLOR} track={palette.border} height={5} />
                    <Text style={[styles.note, { color: palette.muted }]} numberOfLines={1}>
                      {`${t('hifz.surahHeld', { defaultValue: '{{held}} of {{total}} ayahs', held: row.held, total: row.total })}${
                        whole ? '' : ` · ${rangesText(row.ranges)}`
                      }`}
                    </Text>
                  </Pressable>
                );
              })
            : null}
          {(stockView === 'day' ? listed : []).map(run => {
            const name = hifzRunName(run, t, i18n.language);
            const soonest = hifzRunSoonest(run);
            const every = Math.min(...run.portions.map(p => p.interval));
            return (
              <View key={run.portions[0]?.id} style={styles.portion}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${name} — ${
                    isDue(run)
                      ? t('hifz.reciteFromMemory', 'Recite from memory')
                      : t('hifz.practiseAhead', "Practise before it's due")
                  }`}
                  onPress={() => open(run)}
                  onLongPress={() => setActing(run)}
                  accessibilityHint={t('hifz.rowHint', 'Hold for more')}
                  style={({ pressed }) => [styles.portionBody, pressed && styles.pressed]}>
                  <Text style={[styles.portionName, { color: palette.text }]} numberOfLines={1}>
                    {name}
                  </Text>
                  <Text style={[styles.note, { color: palette.muted }]} numberOfLines={1}>
                    {`${hifzDueLabel(soonest, labelDay, t)} · ${
                      every <= 1
                        ? t('hifz.holdsDaily', 'recited daily')
                        : t('hifz.holdsEvery', { defaultValue: 'every {{count}} days', count: every })
                    }`}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${t('hifz.remove', 'Remove')} — ${name}`}
                  hitSlop={8}
                  onPress={() => {
                    const now = Date.now();
                    updateHifz(prev => run.portions.reduce((st, p) => removePortion(st, p.id, now), prev));
                    offerUndo(run);
                  }}
                  style={({ pressed }) => [styles.remove, pressed && styles.pressed]}>
                  <Text style={[styles.removeText, { color: palette.danger }]}>{t('hifz.remove', 'Remove')}</Text>
                </Pressable>
              </View>
            );
          })}
          {rowCount > STOCK_ROWS ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setAllShown(v => !v)}
              style={({ pressed }) => [styles.showAll, pressed && styles.pressed]}>
              <Text style={[styles.showAllText, { color: ink }]}>
                {allShown
                  ? t('hifz.showFewer', 'Show fewer')
                  : t('hifz.showAll', { defaultValue: 'Show all {{count}}', count: rowCount })}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {hifz.portions.length > 0 ? (
        <View style={[styles.card, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
          <CardHead label={t('hifz.progress', 'Progress')} />
          <Text style={[styles.note, { color: palette.muted }]}>
            {t('hifz.progressLine', {
              defaultValue: '{{ayahs}} of {{total}} ayahs · {{percent}}% of the Qur’an · {{juz}} of 30 juz’ complete',
              ayahs: stock.ayahs,
              total: TOTAL_AYAHS,
              percent: Math.floor((stock.ayahs / TOTAL_AYAHS) * 1000) / 10,
              juz: coverage.filter(c => c.memorised === c.total).length,
            })}
          </Text>
          <View style={styles.juzGrid} accessibilityLabel={t('hifz.progress', 'Progress')}>
            {[0, 10, 20].map(row => (
              <View key={row} style={styles.juzRow}>
            {coverage.slice(row, row + 10).map(c => {
              const share = c.total > 0 ? c.memorised / c.total : 0;
              return (
                <View
                  key={c.juz}
                  accessibilityLabel={t('hifz.juzCoverage', {
                    defaultValue: "Juz' {{number}}: {{memorised}} of {{total}} ayahs",
                    number: c.juz,
                    memorised: c.memorised,
                    total: c.total,
                  })}
                  style={[styles.juzCell, { borderColor: palette.border }]}>
                  <View style={[styles.juzFill, { backgroundColor: HIFZ_COLOR, height: `${Math.round(share * 100)}%` }]} />
                  <Text style={[styles.juzNumber, share >= 0.5 ? styles.onCell : { color: palette.muted }]}>{c.juz}</Text>
                </View>
              );
            })}
              </View>
            ))}
          </View>
        </View>
      ) : null}
      </View>

      <View style={[styles.card, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
        <CardHead
          label={hifz.portions.length === 0 ? t('hifz.whichSurahs', 'Which surahs do you know by heart?') : t('hifz.add', 'Add what you know')} />
        <Text style={[styles.note, { color: palette.muted }]}>
          {t(
            'hifz.addHint',
            'Tap the surahs you know by heart. Hold one to mark part of it — or, in the reader, any ayah has "Memorised up to here".',
          )}
        </Text>
        <SectionHead label={t('hifz.byJuz', "By juz'")} tight />
        <View style={styles.chips}>
          {JUZ_CHIPS.map(juz => {
            const c = coverage.find(x => x.juz === juz);
            const on = c != null && c.memorised === c.total;
            return (
              <Pressable
                key={juz}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t('hifz.juz', { defaultValue: "Juz' {{number}}", number: juz })}
                onPress={() => toggleJuz(juz)}
                style={({ pressed }) => [...chip(on), styles.juzChip, pressed && styles.pressed]}>
                <Text style={chipText(on)}>{juz}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.grid}>
          {rowsOfSurahs.map(row => (
            <View key={row[0]?.number} style={styles.gridRow}>
          {row.map(s => {
            const on = known.has(s.number);
            const partly = !on && partlyKnown.has(s.number);
            return (
              <Pressable
                key={s.number}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${s.number} ${hifzSurahName(s.number, i18n.language)}`}
                accessibilityHint={t('hifz.partHint', 'Hold to mark part of it')}
                onPress={() => toggleSurah(s.number)}
                onLongPress={() => setPart({ surah: s.number })}
                style={({ pressed }) => [
                  styles.cell,
                  on
                    ? { backgroundColor: HIFZ_COLOR, borderColor: HIFZ_COLOR }
                    : partly
                      ? { borderColor: ink }
                      : { borderColor: palette.border },
                  pressed && styles.pressed,
                ]}>
                {/* Part of it held: the surah as a line along the foot of the
                    cell, each range where it lies (HifzRangeStrip). It was a
                    fill by the share held, which hid where. */}
                {partly ? (
                  <View style={styles.cellStrip}>
                    <HifzRangeStrip
                      testID={`hifz-cell-strip-${s.number}`}
                      ranges={surahRanges(hifz, s.number)}
                      total={s.ayahCount}
                      color={HIFZ_COLOR}
                      track={palette.border}
                      height={4}
                    />
                  </View>
                ) : null}
                <Text style={[styles.cellNumber, on ? styles.onCell : { color: palette.muted }]}>{s.number}</Text>
                <Text style={[styles.cellName, on ? styles.onCell : { color: palette.text }]} numberOfLines={2}>
                  {hifzSurahName(s.number, i18n.language)}
                </Text>
              </Pressable>
            );
          })}
              {/* The last row can be short: spacers keep its cells the width of the rest. */}
              {Array.from({ length: across - row.length }, (_, k) => (
                <View key={`gap${k}`} style={styles.cellGap} />
              ))}
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
        <CardHead label={t('hifz.capTitle', 'Recite everything at least every')} />
        <View style={styles.chips}>
          {HIFZ_CAPS.map(c => (
            <Pressable
              key={c}
              accessibilityRole="button"
              accessibilityState={{ selected: c === cap }}
              onPress={() => {
                const now = Date.now();
                updateHifz(prev => setCap(prev, c, dayOf(now), now));
              }}
              style={({ pressed }) => [...chip(c === cap), pressed && styles.pressed]}>
              <Text style={chipText(c === cap)}>{t('hifz.capDays', { defaultValue: '{{count}} days', count: c })}</Text>
            </Pressable>
          ))}
        </View>
        <SectionHead label={t('hifz.budgetTitle', "A day's revision")} tight />
        <View style={styles.chips}>
          <Pressable
            testID="hifz-budget-auto"
            accessibilityRole="button"
            accessibilityState={{ selected: hifz.budget == null }}
            onPress={() => updateHifz(prev => setBudget(prev, null, Date.now()))}
            style={({ pressed }) => [...chip(hifz.budget == null), pressed && styles.pressed]}>
            <Text style={chipText(hifz.budget == null)}>
              {hifz.budget == null && hifz.portions.length > 0
                ? `${t('hifz.budgetAuto', 'Automatic')} · ${pagesText(autoBudget(hifz))}`
                : t('hifz.budgetAuto', 'Automatic')}
            </Text>
          </Pressable>
          {BUDGETS.map(b => (
            <Pressable
              key={b}
              accessibilityRole="button"
              accessibilityState={{ selected: b === hifz.budget }}
              onPress={() => updateHifz(prev => setBudget(prev, b, Date.now()))}
              style={({ pressed }) => [...chip(b === hifz.budget), pressed && styles.pressed]}>
              <Text style={chipText(b === hifz.budget)}>
                {t('hifz.budgetPages', { defaultValue: '{{count}} pages', count: b })}
              </Text>
            </Pressable>
          ))}
        </View>
        {hifz.portions.length > 0 ? (
          <Text testID="hifz-pace" style={[styles.note, { color: palette.muted }]}>
            {t('hifz.paceLine', {
              defaultValue: 'Your revision needs about {{pages}} pages a day as it stands; everything comes round at least every {{days}} days.',
              pages: onePlace((pace * 7) / days.length),
              days: cap,
            })}
          </Text>
        ) : null}
        {/* Too little for the stock: said now, not after the backlog exists. */}
        {hifz.budget != null && hifz.budget + 1e-6 < (pace * 7) / days.length ? (
          <Text testID="hifz-pace-low" style={[styles.note, { color: palette.danger }]}>
            {t('hifz.paceLow', {
              defaultValue: 'At {{amount}} a day it will fall behind. Choose more, a longer cycle, or Automatic.',
              amount: pagesText(hifz.budget),
            })}
          </Text>
        ) : null}
        <SectionHead label={t('hifz.daysTitle', 'Days you recite')} tight />
        <View style={styles.chips}>
          {[1, 2, 3, 4, 5, 6, 0].map(d => {
            const on = days.includes(d);
            const name = weekdayNames(i18n.language, 'short')[d];
            return (
              <Pressable
                key={d}
                testID={`hifz-day-${d}`}
                accessibilityRole="button"
                accessibilityLabel={weekdayNames(i18n.language, 'long')[d]}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  const next = on ? days.filter(x => x !== d) : [...days, d];
                  // At least one day: a week with none is not a schedule.
                  if (next.length === 0) return;
                  const now = Date.now();
                  updateHifz(prev => setDays(prev, next, dayOf(now), now));
                }}
                style={({ pressed }) => [...chip(on), pressed && styles.pressed]}>
                <Text style={chipText(on)}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
        {/* Far behind: not a wall to climb. One tap lays the cycle out again. */}
        {behind > Math.max(2, budget * 2) ? (
          <View style={styles.behind}>
            <Text testID="hifz-behind" style={[styles.note, { color: palette.text }]}>
              {t('hifz.behind', { defaultValue: 'You are {{pages}} pages behind.', pages: onePlace(behind) })}{' '}
              {t(
                'hifz.restartHelp',
                'Starting the cycle again lays everything out in order from tomorrow. Nothing is marked as recited.',
              )}
            </Text>
            <Pressable
              testID="hifz-restart"
              accessibilityRole="button"
              onPress={() => {
                const now = Date.now();
                updateHifz(prev => restartCycle(prev, dayOf(now), now));
              }}
              style={({ pressed }) => [styles.showAll, pressed && styles.pressed]}>
              <Text style={[styles.showAllText, { color: ink }]}>{t('hifz.restart', 'Start the cycle again')}</Text>
            </Pressable>
          </View>
        ) : null}
        {hifz.portions.length > 0 && !hifz.pausedAt ? (
          <Pressable
            testID="hifz-pause"
            accessibilityRole="button"
            accessibilityHint={t('hifz.pauseHelp', 'For travel or illness: nothing is asked for and nothing falls behind until you resume.')}
            onPress={() => {
              const now = Date.now();
              updateHifz(prev => pauseHifz(prev, dayOf(now), now));
            }}
            style={({ pressed }) => [styles.showAll, pressed && styles.pressed]}>
            <Text style={[styles.showAllText, { color: ink }]}>{t('hifz.pause', 'Pause revision')}</Text>
          </Pressable>
        ) : null}
        {/* What a checked ayah shows while revising: the translation and
            tafsir under it are a prompt the reader may not want (#138). */}
        <SettingsToggleRow
          testID="hifz-hide-companion"
          title={t('hifz.hideCompanion', 'Arabic only while revising')}
          help={t(
            'hifz.hideCompanionHelp',
            'A portion being revised shows no translation or tafsir under its ayahs, before or after they are checked, so the revision stays with the recitation.',
          )}
          value={quranPrefs.hifzReviewHideCompanion !== false}
          onValueChange={next => setQuranPrefs({ hifzReviewHideCompanion: next })}
        />
        {/* What is held, seen where it is read: the gaps in a surah learned
            in pieces show on the page itself (#157; ayahMarks.ts). */}
        <SettingsToggleRow
          testID="hifz-tint"
          title={t('hifz.tint', 'Show what is by heart on the muṣḥaf')}
          help={t('hifz.tintHelp', 'A faint green under the ayahs you hold, so the gaps show.')}
          value={quranPrefs.hifzTint === true}
          onValueChange={next => setQuranPrefs({ hifzTint: next })}
        />
      </View>

      <ChoiceSheet
        visible={juzAsked !== null}
        onClose={() => setJuzAsked(null)}
        title={t('hifz.juzPartTitle', { defaultValue: "Juz' {{number}} is partly by heart", number: juzAsked ?? '' })}
        subject={
          juzAskedCover
            ? t('hifz.surahHeld', { defaultValue: '{{held}} of {{total}} ayahs', held: juzAskedCover.memorised, total: juzAskedCover.total })
            : undefined
        }
        choices={[
          {
            id: 'fill',
            title: t('hifz.juzFill', 'Mark all of it'),
            subtitle: t('hifz.juzFillHelp', 'The rest is added as long known; what is marked keeps its revision.'),
            onPress: () => {
              if (juzAsked != null) setJuz(juzAsked, true);
              setJuzAsked(null);
            },
          },
          {
            id: 'clear',
            title: t('hifz.juzClear', 'Take all of it out'),
            subtitle: t('hifz.juzClearHelp', "Everything marked in this juz' is removed."),
            onPress: () => {
              if (juzAsked != null) setJuz(juzAsked, false);
              setJuzAsked(null);
            },
          },
        ]}
      />
      <ChoiceSheet
        visible={confirming}
        onClose={() => setConfirming(false)}
        title={t('recite.confirmTitle', 'How did it go?')}
        note={t('recite.confirmNote', 'Mihrab heard it, and you left before saying how it went.')}
        choices={confirmChoices}
      />
      <ChoiceSheet
        visible={acting !== null}
        onClose={() => setActing(null)}
        title={acting ? hifzRunName(acting, t, i18n.language) : ''}
        choices={[
          {
            id: 'weak',
            title: t('hifz.actWeak', 'It has weakened'),
            subtitle: t('hifz.actWeakSub', 'Recite it tomorrow, and often until it holds again'),
            onPress: () => {
              const run = acting;
              const now = Date.now();
              if (run) updateHifz(prev => demotePortions(prev, run.portions.map(p => p.id), 'recent', dayOf(now), now));
              setActing(null);
            },
          },
          {
            id: 'forgot',
            title: t('hifz.actForgot', 'I have forgotten it'),
            subtitle: t('hifz.actForgotSub', 'Learn it again: daily from tomorrow'),
            onPress: () => {
              const run = acting;
              const now = Date.now();
              if (run) updateHifz(prev => demotePortions(prev, run.portions.map(p => p.id), 'new', dayOf(now), now));
              setActing(null);
            },
          },
        ]}
      />
      <ChoiceSheet
        visible={resuming}
        onClose={() => setResuming(false)}
        title={t('hifz.resumeTitle', 'After the time away')}
        choices={[
          {
            id: 'hold',
            title: t('hifz.resumeHold', 'I still hold it'),
            subtitle: t('hifz.resumeHoldSub', 'Carry on where the cycle stopped'),
            onPress: () => {
              const now = Date.now();
              updateHifz(prev => resumeHifz(prev, dayOf(now), now));
              setResuming(false);
            },
          },
          {
            id: 'rebuild',
            title: t('hifz.resumeRebuild', 'I need to rebuild it'),
            subtitle: t('hifz.resumeRebuildSub', 'In order from tomorrow, a share a day; what goes well returns to the long cycle'),
            onPress: () => {
              const now = Date.now();
              updateHifz(prev => rebuildStock(resumeHifz(prev, dayOf(now), now), dayOf(now), now));
              setResuming(false);
            },
          },
        ]}
      />
      <ChoiceSheet
        visible={grading !== null}
        onClose={() => setGrading(null)}
        title={t('hifz.gradeTitle', { defaultValue: 'How did {{name}} go?', name: grading ? hifzRunName(grading, t, i18n.language) : '' })}
        choices={gradeChoices}
      />
    </ScrollView>
      {/* OUTSIDE the scroll view. Inside it, the page's ScrollView is the
          sheet's ancestor for touches, and with the keyboard up it takes a
          tap anywhere but a field to close the keyboard: on the emulator a
          tap on "Add" closed the keyboard and added nothing. The dialog
          this replaces was inside it. */}
      <HifzRangesSheet request={part} onClose={() => setPart(null)} />
    {undo ? (
      <View
        style={[
          styles.undoBar,
          { backgroundColor: palette.card, bottom: tabBarInset + SPACING.md, ...cardEdgeStyle(palette) },
        ]}>
        <Text style={[styles.undoText, { color: palette.text }]} numberOfLines={1}>
          {t('hifz.removed', { defaultValue: 'Removed {{name}}', name: hifzRunName(undo, t, i18n.language) })}
        </Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => {
            const now = Date.now();
            const p = undo;
            updateHifz(prev => p.portions.reduce((st, q) => restorePortion(st, q, dayOf(now), now), prev));
            setUndo(null);
          }}
          style={({ pressed }) => [styles.undoButton, pressed && styles.pressed]}>
          <Text style={[styles.undoAction, { color: ink }]}>{t('hifz.undo', 'Undo')}</Text>
        </Pressable>
      </View>
    ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  undoBar: {
    position: 'absolute',
    start: SPACING.lg,
    end: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    borderRadius: RADIUS.md,
    paddingStart: SPACING.lg,
    paddingEnd: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
  undoText: { flex: 1, minWidth: 0, fontSize: TYPE.callout.fontSize },
  undoButton: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
  undoAction: { fontSize: TYPE.callout.fontSize, fontWeight: '600' },
  content: { padding: SPACING.lg, gap: SPACING.md },
  contentWide: { maxWidth: 640, alignSelf: 'center', width: '100%' },
  above: { gap: SPACING.md },
  behind: { gap: SPACING.xs },
  juzChip: { minWidth: 44, alignItems: 'center', paddingHorizontal: SPACING.sm },
  laidNote: { borderStartWidth: 2, paddingStart: SPACING.sm, paddingVertical: SPACING.xs },
  week: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.xs },
  weekDay: { flex: 1, alignItems: 'center', gap: 2 },
  weekTrack: { width: '100%', height: 28, borderBottomWidth: 1, justifyContent: 'flex-end' },
  weekFill: { width: '100%', borderTopStartRadius: 2, borderTopEndRadius: 2 },
  weekName: { fontSize: TYPE.caption.fontSize },
  intro: { fontSize: TYPE.body.fontSize, lineHeight: 22 },
  card: { padding: SPACING.lg, borderRadius: RADIUS.md, gap: SPACING.sm },
  note: { fontSize: TYPE.footnote.fontSize, lineHeight: 18 },
  portion: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md, paddingVertical: SPACING.xs },
  portionBody: { flex: 1, minWidth: 0 },
  portionName: { fontSize: TYPE.callout.fontSize },
  tick: { width: 36, height: 36, borderRadius: RADIUS.full, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  remove: { paddingVertical: SPACING.xs, paddingHorizontal: SPACING.sm },
  removeText: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  chip: { paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderRadius: RADIUS.lg, borderWidth: 1 },
  chipText: { fontSize: TYPE.footnote.fontSize, fontWeight: '500' },
  grid: { gap: SPACING.xs },
  gridRow: { flexDirection: 'row', gap: SPACING.xs },
  cellGap: { flex: 1 },
  cell: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: RADIUS.sm, paddingVertical: SPACING.xs, paddingHorizontal: SPACING.xs, overflow: 'hidden' },
  cellNumber: { fontSize: TYPE.caption.fontSize, fontVariant: ['tabular-nums'] },
  cellName: { fontSize: TYPE.caption.fontSize, fontWeight: '500' },
  onCell: { color: '#fff' },
  cardHead: { fontSize: TYPE.label.fontSize, fontWeight: '400' },
  showAll: { paddingVertical: SPACING.sm, alignItems: 'center' },
  showAllText: { fontSize: TYPE.footnote.fontSize, fontWeight: '600' },
  cellStrip: { position: 'absolute', left: 3, right: 3, bottom: 3 }, // rtl-safe: both edges, symmetric
  surahRow: { gap: SPACING.xs, paddingVertical: SPACING.sm },
  surahHead: { flexDirection: 'row', alignItems: 'baseline', gap: SPACING.md },
  surahName: { flex: 1 },
  juzGrid: { gap: SPACING.xs },
  juzRow: { flexDirection: 'row', gap: SPACING.xs },
  juzCell: {
    flex: 1,
    aspectRatio: 1,
    borderWidth: 1,
    borderRadius: RADIUS.xs,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  juzFill: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  juzNumber: { fontSize: TYPE.caption.fontSize, fontVariant: ['tabular-nums'], paddingBottom: 2 },
  pressed: { opacity: 0.6 },
  listenRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md },
});

/** Inside `ArabicUiScope`: Arabic and mirrored when Settings › Appearance asks for the Qur'an pages in Arabic. */
export const HifzScreen = withArabicUi(HifzScreenPage, 'HifzScreen', 'quran');
