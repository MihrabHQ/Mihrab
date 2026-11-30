/**
 * The day's fast, on Maghrib's line in Ramadan (`ramadan/fastCheck.ts`).
 *
 * A labelled pill and not a second ring: the row already has the prayer's
 * own check at its start, and two identical rings on one line could not be
 * told apart. It sits on the name's line like the Mālikī tag, so the row
 * grows no taller. Blank, it is a quiet outline; fasted, the accent's
 * tint; not fasting, a muted fill.
 */
import { memo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { FastState } from '../../fasting/fasting';
import type { AppPalette } from '../../theme/appPalette';
import { RADIUS, SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';

function FastCheckImpl({
  state,
  ready,
  palette,
  onPress,
}: {
  state: FastState;
  /** The fasting record has been read; until then the pill takes no press. */
  ready: boolean;
  palette: AppPalette;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const label =
    state === 'fasted'
      ? t('ramadan.fastCheckFasted', 'Fasted')
      : state === 'not-fasted'
        ? t('ramadan.fastCheckNot', 'Not fasting')
        : t('ramadan.fastCheck', 'Fast');
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: state === 'fasted', disabled: !ready }}
      accessibilityLabel={`${t('ramadan.fastCheck', 'Fast')}: ${label}`}
      disabled={!ready}
      onPress={onPress}
      hitSlop={{ top: 12, bottom: 12, left: 6, right: 6 }} // rtl-safe: the same on both sides
      style={({ pressed }) => [
        styles.pill,
        state === 'fasted'
          ? { backgroundColor: palette.accentBg, borderColor: palette.accentBg }
          : state === 'not-fasted'
            ? { backgroundColor: palette.controlBg, borderColor: palette.controlBg }
            : { borderColor: palette.border },
        (pressed || !ready) && styles.dim,
      ]}>
      <Text
        style={[
          typeStyle('footnote'),
          { color: state === 'fasted' ? palette.accent : palette.muted },
        ]}
        numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export const FastCheck = memo(FastCheckImpl);

const styles = StyleSheet.create({
  pill: {
    marginStart: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  dim: { opacity: 0.6 },
});
