/**
 * The excused row on the Log (docs/ramadan-excused-plan.md §4.6, T13).
 * Only while the feature is on, and only on today's page.
 *
 *   off:  "Excused from now"            · "Started earlier…"
 *   on:   "Excused since Tuesday, Asr"  · "End" · "Ended earlier…"
 *
 * It names the days, not the person, and never a reason (§4.9). Calm: one
 * line of muted text and accent words, no card of its own (principles 1, 4).
 * Presentational — the Log owns the store and the picker.
 */
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../../hooks/useAppPalette';
import { SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import type { Slot } from '../../excused/excused';
import { formatCivilDay } from '../../ramadan/formatDay';

/** "Tuesday, 3 November, Asr" — a slot in words, with the language's own comma. */
export function slotLabel(
  slot: Slot,
  t: (k: string, d?: string | Record<string, unknown>) => string,
  language: string,
): string {
  return t('excused.slot', {
    day: formatCivilDay(slot.date, language),
    prayer: t(`prayer.${slot.prayer}`, slot.prayer),
    defaultValue: '{{day}}, {{prayer}}',
  });
}

function ExcusedRowImpl({
  since,
  onStartNow,
  onStartEarlier,
  onEndNow,
  onEndEarlier,
}: {
  /** The start of the period that is on, or null when none is. */
  since: Slot | null;
  onStartNow: () => void;
  onStartEarlier: () => void;
  onEndNow: () => void;
  onEndEarlier: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { palette } = useAppPalette();
  const link = (label: string, onPress: () => void, testID: string) => (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={styles.link}>
      <Text style={[typeStyle('callout'), { color: palette.accent }]}>{label}</Text>
    </Pressable>
  );

  if (!since) {
    return (
      <View style={styles.row} testID="excused-off">
        {link(t('excused.fromNow', 'Excused from now'), onStartNow, 'excused-start-now')}
        <View style={styles.spacer} />
        {link(t('excused.startedEarlier', 'Started earlier…'), onStartEarlier, 'excused-start-earlier')}
      </View>
    );
  }
  return (
    <View style={styles.row} testID="excused-on">
      <Text style={[typeStyle('callout'), styles.since, { color: palette.muted }]} numberOfLines={2}>
        {t('excused.since', {
          when: slotLabel(since, t as never, i18n.language),
          defaultValue: 'Excused since {{when}}',
        })}
      </Text>
      {link(t('excused.end', 'End'), onEndNow, 'excused-end-now')}
      {link(t('excused.endedEarlier', 'Ended earlier…'), onEndEarlier, 'excused-end-earlier')}
    </View>
  );
}

export const ExcusedRow = memo(ExcusedRowImpl);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  since: { flexShrink: 1, flexGrow: 1 },
  spacer: { flex: 1 },
  link: { minHeight: 32, justifyContent: 'center' },
});
