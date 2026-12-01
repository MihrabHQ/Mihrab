/**
 * "+ Jamʿ" — log ʿAṣr with Ẓuhr, or ʿIshāʾ with Maghrib, in the first's
 * time (`journal/jam.ts`). Shown for ten seconds after the first is
 * logged, beside the second's time on the Log and beside its name on
 * Today. Greyed — the muted ink and a hairline — so it reads as an offer
 * the moment made, not as a status the prayer has; it is gone by itself.
 * The word is the madhhab books' own (جمع), in each language's usual form.
 */
import { memo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { AppPalette } from '../../theme/appPalette';
import type { JournalPrayer } from '../../journal/journal';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';

function JamButtonImpl({
  prayer,
  withPrayer,
  palette,
  onPress,
}: {
  /** The prayer it logs (ʿAṣr or ʿIshāʾ). */
  prayer: JournalPrayer;
  /** The one it is joined with (Ẓuhr or Maghrib). */
  withPrayer: JournalPrayer;
  palette: AppPalette;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      testID={`jam-${prayer}`}
      accessibilityRole="button"
      accessibilityLabel={t('journal.jamA11y', {
        prayer: t(`prayer.${prayer}`),
        with: t(`prayer.${withPrayer}`),
        defaultValue: 'Combine {{prayer}} with {{with}} (jamʿ): log {{prayer}} as prayed on time',
      })}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.chip, { borderColor: palette.border ?? palette.muted }, pressed && styles.pressed]}>
      <Text style={[styles.label, { color: palette.muted }]} numberOfLines={1} allowFontScaling={false}>
        {'+ '}
        {t('journal.jam', 'Jamʿ')}
        {/* A hair space: Android measures "Jamʿ" without the ʿ's overhang and clipped it. */}
        {'\u200A'}
      </Text>
    </Pressable>
  );
}

export const JamButton = memo(JamButtonImpl);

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
