/**
 * The excused control in a prayer's header, beside the sunnah and the note
 * (docs/ramadan-excused-plan.md §4.6). The second way into a period; the
 * first is the Log's ⋯ options.
 *
 * ONE WORD, TWO STATES. Outlined, with a "+", it starts a period at this
 * prayer: the picker opens on it, so the setup begins where the person
 * already is. The "+" is what keeps five outlined "Excused" from reading as
 * five excused prayers.
 * Filled, the prayer is excused, and it opens the period it falls in — it
 * replaces the plain "Excused" beside the time, so the row says it once.
 * The word is the graph legend's ("Excused"), which agrees with the prayer
 * in the languages that inflect it, never with a person.
 *
 * Quiet on purpose: the muted ink, not the sunnah's gold. It is shown only
 * while the feature is on, and never names a reason.
 */
import { memo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { AppPalette } from '../../theme/appPalette';
import type { JournalPrayer } from '../../journal/journal';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';

type Props = {
  prayer: JournalPrayer;
  /** The prayer is excused (in a period, not logged): filled. */
  excused: boolean;
  /** It falls in a live period: the tap opens that period. */
  inPeriod: boolean;
  palette: AppPalette;
  onPress: () => void;
};

function ExcusedChipImpl({ prayer, excused, inPeriod, palette, onPress }: Props) {
  const { t } = useTranslation();
  const name = t(`prayer.${prayer}`);
  return (
    <Pressable
      testID={`excused-chip-${prayer}`}
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={8}
      accessibilityLabel={
        inPeriod
          ? t('excused.rowOpen', { prayer: name, defaultValue: '{{prayer}} is in an excused period. Open it' })
          : t('excused.rowStart', { prayer: name, defaultValue: 'Start an excused period at {{prayer}}' })
      }
      accessibilityState={{ selected: excused }}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: palette.border ?? palette.muted },
        excused && { backgroundColor: palette.accentBg, borderColor: palette.accentBg },
        pressed && styles.pressed,
      ]}
    >
      <Text
        style={[styles.label, { color: excused ? palette.text : palette.muted }]}
        numberOfLines={1}
        allowFontScaling={false}
      >
        {excused ? '' : '+ '}
        {t('log.excusedLegend', 'Excused')}
      </Text>
    </Pressable>
  );
}

export const ExcusedChip = memo(ExcusedChipImpl);

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  pressed: { opacity: 0.6 },
  label: { fontSize: TYPE.caption.fontSize, fontWeight: '500', letterSpacing: 0.3 },
});
