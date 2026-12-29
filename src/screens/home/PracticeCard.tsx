/**
 * The practice graph, on Home, behind a switch — the Log's own: a row a
 * prayer, a column a day (PracticeStrip). It was the grid of one square a
 * day until that graph went from the Log; one record, drawn one way.
 *
 * Home answers "when do I pray next"; the graph answers "how have I been
 * doing", and those are different questions on different clocks — which is
 * why this is off by default and why the toggle sits next to the graph on
 * the Log tab as well as in Settings. For the people who do want it, seeing
 * the squares on the screen they open twenty times a day is the entire
 * point of keeping the record at all.
 *
 * The squares themselves are not controls — no day selection, no legend, no
 * caption; a legend repeated on two screens is furniture, and per-square
 * selection here would mean two graphs behaving differently. But the card
 * opens the Log, because a picture of your record that does nothing when you
 * press it reads as broken: people press it precisely because they want the
 * thing it is a picture OF.
 *
 * That press lives on a ROW at the foot of the card, not on the card itself.
 * Wrapping the whole card in a Pressable put a press target around a
 * horizontally scrolling grid, and the two fought for every gesture: the
 * graph would not scroll here at all, which is a strange thing for the same
 * component to do on one screen and not the other. The row is also the
 * app's own idiom for this — "All upcoming →" on the Log does the same job.
 */
import { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import { useAppPalette } from '../../hooks/useAppPalette';
import { cardEdgeStyle } from '../../theme/chrome';
import { usePracticeHistory } from '../../practice/practiceStore';
import { weeksToCover } from '../../practice/historyWeeks';
import { buildStrip } from '../../practice/stripRecord';
import { PracticeStrip } from '../../practice/PracticeStrip';
import { HOME_TABLE_RADIUS } from './tokens';
import { SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';
import { ArrowIcon } from '../../theme/icons';

/** The graph itself, without a card: the Log's card on a wide page has one of its own (LogCard). */
export function PracticeGraph() {
  const { journal, fasts, sunnah } = usePracticeHistory();

  const earliest = useMemo(() => {
    let first: string | null = null;
    for (const e of journal)
      if (first === null || e.date < first) first = e.date;
    for (const f of fasts) {
      if (f.cleared === true) continue;
      if (first === null || f.date < first) first = f.date;
    }
    return first;
  }, [journal, fasts]);

  /**
   * Where the unaccounted marks start: the first PRAYER logged, not the
   * first anything. See the same note in LogScreen — a fast logged during a
   * Ramadan two years ago must not turn the two years since into a wall of
   * marks.
   */
  const firstPrayerLogged = useMemo(() => {
    let first: string | null = null;
    for (const e of journal)
      if (first === null || e.date < first) first = e.date;
    return first;
  }, [journal]);

  /**
   * The same reach-back the Log has.
   *
   * Without it this graph drew exactly the weeks it had data for — thirteen
   * on a young journal — which fits the card, which means the ScrollView
   * has nothing to scroll and the grid simply does not move. That is
   * indistinguishable from a bug, and it made the same component behave
   * differently on two screens. Dragging to the oldest column now loads
   * another half-year here too.
   */
  const [extraWeeks, setExtraWeeks] = useState(0);
  const showMore = useCallback(() => setExtraWeeks(w => w + 26), []);

  const days = useMemo(
    () =>
      buildStrip(
        journal,
        // Cleared rows are deletions on their way to the other devices.
        new Set(fasts.filter(f => f.completed && f.cleared !== true).map(f => f.date)),
        new Date(),
        weeksToCover(earliest) + extraWeeks,
        sunnah,
        firstPrayerLogged,
      ),
    [journal, fasts, sunnah, earliest, extraWeeks, firstPrayerLogged],
  );
  return <PracticeStrip days={days} onReachOldest={showMore} />;
}

function PracticeCardImpl() {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const navigation = useNavigation();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.card,
          borderRadius: HOME_TABLE_RADIUS,
          ...cardEdgeStyle(palette),
        },
      ]}
    >
      <Text style={[styles.title, { color: palette.muted }]}>
        {t('log.practiceTitle')}
      </Text>
      <PracticeGraph />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('log.openLogFromHome', 'Open the Log')}
        onPress={() => navigation.navigate('LogTab' as never)}
        style={({ pressed }) => [
          styles.openRow,
          { borderTopColor: palette.border ?? palette.muted },
          pressed && { opacity: 0.6 },
        ]}
      >
        <Text style={[styles.openLabel, { color: palette.accent }]}>
          {t('log.openLogFromHome', 'Open the Log')}
        </Text>
        <ArrowIcon size={15} color={palette.accent} />
      </Pressable>
    </View>
  );
}

export const PracticeCard = memo(PracticeCardImpl);

const styles = StyleSheet.create({
  card: { padding: SPACING.lg, overflow: 'hidden' },
  openRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.md,
    marginTop: SPACING.md,
  },
  openLabel: { fontSize: TYPE.footnote.fontSize, fontWeight: '400' },
  title: {
    fontSize: TYPE.label.fontSize,
    fontWeight: '400',
    marginBottom: SPACING.md,
  },
});
