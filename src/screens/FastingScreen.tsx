import { Toggle } from '../components/ui/Toggle';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { usePrayerSettings } from '../context/PrayerSettingsContext';
import { rescheduleFastingReminders } from '../notifications/fastingReminders';
import { useAppPalette } from '../hooks/useAppPalette';
import { useRenderClock } from '../hooks/useRenderClock';
import { useBreakpoint } from '../responsive/breakpoints';
import { CenteredColumn } from '../responsive/CenteredColumn';
import { cardEdgeStyle } from '../theme/chrome';
import { Group, Row, Tile } from '../components/ui';
import { gregorianToHijri } from '../hijri/convert';
import { getNextRamadanStart, getUpcomingFastingEvents } from '../hijri/upcomingEvents';
import { dayKey as civilDayKey, usePracticeHistory } from '../practice/practiceStore';
import {
  computeFastStats,
  fastStateOf,
  findFastEntry,
  isRecommendedVoluntaryFastDay,
  liveFasts,
  type FastState,
  markFasted,
} from '../fasting/fasting';
import { fastBalance } from '../fasting/balance';
import { useAnnounce } from '../moments/announce';
import { writeFastCleared, writeFasted, writeNotFasted } from '../fasting/fastWrites';
import {
  addDaysKey,
  civilFirstDayOf,
  daysBetween,
  ramadanYearFor,
} from '../ramadan/ramadanYear';
import { formatCivilDay } from '../ramadan/formatDay';
import { RamadanChoiceSheet } from './ramadan/RamadanChoiceSheet';
import { RADIUS, SPACING } from '../theme/tokens';
import { TYPE, typeStyle } from '../theme/typography';
import { TABULAR_MAX_FONT_SCALE, tabularNumeralStyle } from '../theme/textScale';
import { useScrollBottomInset } from '../navigation/pageBottom';
import { useHijriCalendarVersion } from '../hijri/useHijriCalendarVersion';
import { ramadanRows } from '../ramadan/ramadanSettings';
import { sure } from '../utils/sure';
import { ChevronIcon } from '../theme/icons';

/** How many Ramadans back the grid steps (docs/ramadan-excused-plan.md D12). */
const YEARS_BACK = 5;

type CellAnswer = 'fasted' | 'not-fasted' | 'clear';

/**
 * The fasting page — a VIEW of the one fasting record
 * (docs/ramadan-excused-plan.md T7).
 *
 * It used to keep its own copy of the storage key, read it on its own and
 * write it on its own, beside the Log doing the same: two writers, each
 * with its own idea of what the store held. Now it reads what every
 * surface reads (`practiceStore`) and writes through the one writer
 * (`fasting/fastWrites`).
 *
 * What it shows:
 *   • the days to Ramadan, under 90 days out;
 *   • the Ramadan fasts still to make up, per year (`fasting/balance.ts`);
 *   • a Ramadan as a grid of its own days — 29 or 30, by the month the
 *     user confirmed — for this year and the five before, each day
 *     tappable. (The grid it replaces looked days up under keys no fast
 *     was ever stored by, and so never showed one.);
 *   • the totals, the day-before reminder, the recommended fasts coming
 *     up, and every fast recorded.
 */
/**
 * The hadith behind the Monday/Thursday line, in the app's own library:
 * Jāmiʿ at-Tirmidhī 747 as it is usually cited (sunnah.com, Darussalam),
 * which the library's edition (Open-Hadith-Data) numbers 678. Its id is
 * the row's place in that file, 677 — checked against the pack build
 * (`scripts/hadith/book-grades.ts` keeps it: Shakir Sahih, al-Albani Sahih,
 * Bashar ʿAwwad Hasan, Zubair ʿAli Zai Isnaad Hasan).
 */
const TIRMIDHI_747 = 'b:tirmidhi:677';

export function FastingScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const bottom = useScrollBottomInset();
  useBreakpoint();
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { palette } = useAppPalette();
  const { settings, updateSettings } = usePrayerSettings('ramadanConfirmEdges', 'hijriUserMonthStarts', 'fastingRemindersEnabled', 'fastingReminderHour', 'fastMakeUpReminder');
  const store = usePracticeHistory();
  const hijriVersion = useHijriCalendarVersion();
  const renderClock = useRenderClock();

  const now = useMemo(() => new Date(renderClock), [renderClock]);
  const today = civilDayKey(now);
  const opts = useMemo(
    () => ({ confirmEdges: settings.ramadanConfirmEdges, rows: ramadanRows(settings.hijriUserMonthStarts) }),
    // hijriVersion: an announcement that arrives moves the rows in force.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.ramadanConfirmEdges, settings.hijriUserMonthStarts, hijriVersion],
  );
  const fasts = store.fasts;
  const live = useMemo(() => liveFasts(fasts), [fasts]);
  const stats = useMemo(() => computeFastStats(fasts, now), [fasts, now]);
  const balance = useMemo(() => fastBalance(fasts, opts, today), [fasts, opts, today]);

  // The Monday/Thursday notice carries the count owed, so a change to it
  // rewrites them.
  useEffect(() => {
    void rescheduleFastingReminders({
      enabled: settings.fastingRemindersEnabled,
      hour: settings.fastingReminderHour,
      makeUp: settings.fastMakeUpReminder,
    });
  }, [settings.fastingRemindersEnabled, settings.fastingReminderHour, settings.fastMakeUpReminder, balance.remaining]);

  // The latest Ramadan that has begun: this Hijri year's, or last year's
  // before this year's has come.
  const latestYear = useMemo(() => {
    const y = gregorianToHijri(now).year;
    const R = civilFirstDayOf(y, 9);
    return R && today >= R ? y : y - 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, today, hijriVersion]);
  const [shownYear, setShownYear] = useState<number | null>(null);
  const year = shownYear ?? latestYear;
  const ramadan = useMemo(
    () => ramadanYearFor(year, today, opts),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [year, today, opts, hijriVersion],
  );
  const cells = useMemo(() => {
    if (!ramadan) return [];
    const length = ramadan.end ? daysBetween(ramadan.start, ramadan.end) : 30;
    return Array.from({ length }, (_, i) => {
      const date = addDaysKey(ramadan.start, i);
      return { day: i + 1, date, state: fastStateOf(findFastEntry(fasts, date)) };
    });
  }, [ramadan, fasts]);

  const nextRamadan = useMemo(() => getNextRamadanStart(now), [now]);
  const daysToRamadan = nextRamadan
    ? Math.max(0, daysBetween(today, civilDayKey(nextRamadan)))
    : null;
  const inRamadan = ramadan != null && ramadan.start <= today && cells.length > 0 &&
    today <= sure(cells[cells.length - 1], 'a day of Ramadan').date;
  const showRamadanCountdown = !inRamadan && daysToRamadan != null && daysToRamadan <= 90;
  const upcomingEvents = useMemo(() => getUpcomingFastingEvents(now), [now]);
  const allLoggedDates = useMemo(
    () => Array.from(new Set(live.map(e => e.date))).sort().reverse(),
    [live],
  );

  // A grid day tapped: fasted, not fasted, or cleared.
  const [asking, setAsking] = useState<{ date: string; state: FastState } | null>(null);
  const announce = useAnnounce();
  const answerCell = useCallback(
    (id: CellAnswer) => {
      if (!asking || !store.hydrated) return;
      if (id === 'fasted') {
        const before = { journal: store.journal, sunnah: store.sunnah, fasts: store.fasts };
        announce(before, { ...before, fasts: markFasted(store.fasts, asking.date, 'ramadan') }, asking.date, null);
        void writeFasted(asking.date, 'ramadan');
      }
      else if (id === 'not-fasted') void writeNotFasted(asking.date);
      else void writeFastCleared(asking.date);
      setAsking(null);
    },
    [asking, announce, store.hydrated, store.journal, store.sunnah, store.fasts],
  );

  const stateWord = (state: FastState) =>
    state === 'fasted'
      ? t('ramadan.fastCheckFasted', 'Fasted')
      : state === 'not-fasted'
        ? t('ramadan.fastNotFasted', 'Not fasted')
        : '–';

  return (
    <ScrollView
      style={[styles.scroll, { backgroundColor: palette.bg }]}
      contentContainerStyle={[styles.content, { paddingBottom: SPACING.lg + bottom }]}
      contentInsetAdjustmentBehavior="automatic">
      {/* The gap belongs to the stack (see duaCardSpacing). */}
      <CenteredColumn innerStyle={styles.stack} style={styles.stack}>
        {showRamadanCountdown ? (
          <View
            style={[
              styles.ramadanCountdown,
              { backgroundColor: palette.accentBg, borderRadius: RADIUS.md, ...cardEdgeStyle(palette) },
            ]}>
            <Text style={[typeStyle('label'), { color: palette.muted }]}>
              {t('fasting.ramadanCountdownLabel', 'Ramadan begins in')}
            </Text>
            <Text
              style={[typeStyle('title1'), tabularNumeralStyle, { color: palette.accent }]}
              maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
              {t('fasting.daysCount', { count: daysToRamadan ?? 0, defaultValue: '{{count}} days' })}
            </Text>
          </View>
        ) : null}

        {/* What is owed, per year — counted, never ruled on. */}
        {balance.years.length > 0 ? (
          <>
            <Text style={[typeStyle('label'), styles.sectionTitle, { color: palette.muted }]}>
              {t('fasting.balanceTitle', 'Fasts to make up')}
            </Text>
            <Group>
              {balance.years.map(y => (
                <Row
                  key={y.hijriYear}
                  title={t('fasting.ramadanYear', { year: y.hijriYear })}
                  subtitle={t('fasting.balanceLine', { remaining: y.remaining, madeUp: y.madeUp })}
                />
              ))}
            </Group>
          </>
        ) : null}

        {/* A Ramadan, day by day. */}
        <View
          style={[
            styles.gridCard,
            { backgroundColor: palette.card, borderRadius: RADIUS.md, ...cardEdgeStyle(palette) },
          ]}>
          <View style={styles.yearRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('fasting.earlierYear', 'Earlier year')}
              accessibilityState={{ disabled: year <= latestYear - YEARS_BACK }}
              disabled={year <= latestYear - YEARS_BACK}
              onPress={() => setShownYear(year - 1)}
              hitSlop={12}
              style={[styles.yearStep, year <= latestYear - YEARS_BACK && styles.dim]}>
              <ChevronIcon to="back" size={13} color={palette.accent} />
            </Pressable>
            <Text style={[typeStyle('label'), styles.yearLabel, { color: palette.muted }]}>
              {/* In Shawwal and after, the newest Ramadan is the one that was. */}
              {t(year === latestYear && !inRamadan ? 'fasting.lastRamadan' : 'fasting.ramadanYear', { year })}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('fasting.laterYear', 'Later year')}
              accessibilityState={{ disabled: year >= latestYear }}
              disabled={year >= latestYear}
              onPress={() => setShownYear(year + 1)}
              hitSlop={12}
              style={[styles.yearStep, year >= latestYear && styles.dim]}>
              <ChevronIcon size={13} color={palette.accent} />
            </Pressable>
          </View>
          <View style={styles.grid}>
            {cells.map(cell => {
              const future = cell.date > today;
              const isToday = cell.date === today;
              return (
                <Pressable
                  key={cell.date}
                  accessibilityRole="button"
                  accessibilityLabel={t('fasting.cellA11y', {
                    date: formatCivilDay(cell.date, lang),
                    state: future ? '' : stateWord(cell.state),
                  })}
                  accessibilityState={{ disabled: future || !store.hydrated }}
                  disabled={future || !store.hydrated}
                  onPress={() => setAsking({ date: cell.date, state: cell.state })}
                  style={[
                    styles.gridCell,
                    {
                      backgroundColor: cell.state === 'fasted' ? palette.accent : palette.bg,
                      borderColor: isToday ? palette.accent : palette.border,
                      borderRadius: RADIUS.xs,
                    },
                    future && styles.dim,
                  ]}>
                  <Text
                    style={[
                      typeStyle('footnote'),
                      tabularNumeralStyle,
                      {
                        color: cell.state === 'fasted' ? palette.bg : palette.text,
                        fontWeight: isToday ? '500' : '400',
                      },
                    ]}
                    maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
                    {cell.day}
                  </Text>
                  {/* Not fasted: a dot under the number. A line through it
                      vanished into round digits (6, 8, 9). */}
                  {cell.state === 'not-fasted' ? (
                    <View style={[styles.missedDot, { backgroundColor: palette.muted }]} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.statsRow}>
          <Tile label={t('fasting.statRamadan')} value={String(stats.ramadanDaysKept)} />
          <Tile label={t('fasting.statVoluntary')} value={String(stats.voluntaryDaysKept)} />
          <Tile label={t('fasting.statStreak')} value={String(stats.currentStreak)} />
        </View>

        {/* Reminder toggle (#98) — the evening before each Mon/Thu and special fasting day. */}
        <View style={[styles.reminderCard, { backgroundColor: palette.card, ...cardEdgeStyle(palette) }]}>
          <View style={styles.reminderTextCol}>
            <Text style={[styles.reminderTitle, { color: palette.text }]}>
              {t('fasting.reminderToggleTitle', 'Day-before reminder')}
            </Text>
            <Text style={[styles.reminderBody, { color: palette.muted }]}>
              {settings.fastingRemindersEnabled
                ? t('fasting.reminderToggleOn', { hour: settings.fastingReminderHour })
                : t('fasting.reminderToggleOff')}
            </Text>
          </View>
          <Toggle
            accessibilityLabel={t('fasting.reminderToggleA11y', 'Enable day-before fasting reminders')}
            value={settings.fastingRemindersEnabled}
            onValueChange={next => updateSettings({ fastingRemindersEnabled: next })}
          />
        </View>

        {/* Monday and Thursday, outside Ramadan: why these two days, with
            its source one tap away (Jāmiʿ at-Tirmidhī 747; the presentation
            of deeds on these days is also in Ṣaḥīḥ Muslim 2565). */}
        {/* …and not when that weekday is an Eid or a day of Tashriq
            (`isNoFastDay`, which the recommendation asks first). */}
        {!inRamadan && (now.getDay() === 1 || now.getDay() === 4) && isRecommendedVoluntaryFastDay(now) ? (
          <View style={styles.sunnahNote}>
            <Text style={[typeStyle('footnote'), { color: palette.text }]}>
              {now.getDay() === 1
                ? t('fasting.mondayEncouragement')
                : t('fasting.thursdayEncouragement')}
            </Text>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${t('hadith.book.tirmidhi', "Jami' at-Tirmidhi")} 747`}
              hitSlop={8}
              onPress={() => navigation.navigate('HadithReader', { id: TIRMIDHI_747 })}>
              <Text style={[typeStyle('footnote'), { color: palette.accent }]}>
                {`${t('hadith.book.tirmidhi', "Jami' at-Tirmidhi")} 747 ›`}
              </Text>
            </Pressable>
          </View>
        ) : null}

        <Text style={[typeStyle('label'), styles.sectionTitle, { color: palette.muted }]}>
          {t('fasting.upcomingLabel', 'Upcoming fasting Sunnahs')}
        </Text>
        <Group>
          {upcomingEvents.slice(0, 6).map(({ event, daysAway, gregorianDate }, i) => (
            <Row
              key={`${event.id}-${civilDayKey(gregorianDate)}`}
              title={t(`events.${event.id}`, event.englishLabel)}
              subtitle={
                formatCivilDay(civilDayKey(gregorianDate), lang) +
                (event.spanDays && event.spanDays > 1
                  ? ` · ${t('fasting.daysSpan', { count: event.spanDays, defaultValue: '{{count}} days' })}`
                  : '')
              }
              trailing={
                <Text
                  style={[styles.upcomingDays, tabularNumeralStyle, { color: i === 0 ? palette.accent : palette.muted }]}
                  maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
                  {daysAway === 0
                    ? t('common.today', 'Today')
                    : t('fasting.daysAway', { count: daysAway, defaultValue: 'in {{count}}d' })}
                </Text>
              }
            />
          ))}
        </Group>

        <Text style={[typeStyle('label'), styles.sectionTitle, { color: palette.muted }]}>
          {t('fasting.monthViewLabel', 'All logged fasts')}
        </Text>
        {allLoggedDates.length === 0 ? (
          <Text style={[styles.emptyHint, { color: palette.muted }]}>
            {t('fasting.noLogsYet', 'Days you keep will appear here.')}
          </Text>
        ) : (
          <Group>
            {allLoggedDates.map(date => {
              const entry = findFastEntry(fasts, date);
              if (!entry) return null;
              const state = fastStateOf(entry);
              return (
                <Row
                  key={date}
                  title={formatCivilDay(date, lang)}
                  subtitle={
                    entry.type === 'ramadan'
                      ? t('fasting.typeRamadan', 'Ramadan')
                      : entry.type === 'qadha'
                        ? t('fasting.typeQadha', 'Make-up')
                        : t('fasting.typeVoluntary', 'Voluntary / Sunnah')
                  }
                  trailing={
                    <Text
                      style={[styles.upcomingDays, { color: state === 'fasted' ? palette.accent : palette.muted }]}>
                      {state === 'fasted' ? '✓' : state === 'not-fasted' ? stateWord(state) : '–'}
                    </Text>
                  }
                />
              );
            })}
          </Group>
        )}

        <Text style={[typeStyle('footnote'), { color: palette.muted, textAlign: 'center' }]}>
          {t('fasting.privacyNote')}
        </Text>
      </CenteredColumn>
      <RamadanChoiceSheet
        question={
          asking
            ? {
                title: t('ramadan.fastAskDayTitle', { date: formatCivilDay(asking.date, lang) }),
                body: t('ramadan.fastAskDayBody'),
                answers: [
                  { id: 'fasted' as CellAnswer, label: t('ramadan.fastCheckFasted', 'Fasted') },
                  { id: 'not-fasted' as CellAnswer, label: t('ramadan.fastNotFasted', 'Not fasted') },
                  ...(asking.state !== 'blank'
                    ? [{ id: 'clear' as CellAnswer, label: t('log.unmarkFasted') }]
                    : []),
                ],
              }
            : null
        }
        onAnswer={answerCell}
        onCancel={() => setAsking(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { padding: SPACING.lg },
  stack: { gap: SPACING.md },
  sunnahNote: { gap: SPACING.xs, paddingHorizontal: SPACING.xs },
  statsRow: { flexDirection: 'row', gap: SPACING.md, paddingHorizontal: SPACING.xs },
  gridCard: { padding: SPACING.md, gap: SPACING.sm },
  yearRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  yearStep: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  yearLabel: { flex: 1, textAlign: 'center' },
  dim: { opacity: 0.35 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm },
  gridCell: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  missedDot: { position: 'absolute', bottom: 4, width: 4, height: 4, borderRadius: 2, alignSelf: 'center' },
  reminderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  reminderTextCol: { flex: 1, gap: SPACING.xs },
  reminderTitle: { fontSize: TYPE.callout.fontSize, fontWeight: '400' },
  reminderBody: { fontSize: TYPE.label.fontSize, lineHeight: 18 },
  ramadanCountdown: {
    alignItems: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    gap: SPACING.xs,
  },
  sectionTitle: { marginTop: SPACING.sm },
  upcomingDays: { fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  emptyHint: {
    fontSize: TYPE.footnote.fontSize,
    textAlign: 'center',
    marginTop: SPACING.xs,
    marginBottom: SPACING.sm,
  },
});
