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
import { TABULAR_MAX_FONT_SCALE } from '../../theme/textScale';
import { RADIUS, SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import { Burst } from '../../moments/Burst';

function FastCheckImpl({
  state,
  ready,
  palette,
  onPress,
  tight = false,
  logKey,
}: {
  state: FastState;
  /** The fasting record has been read; until then the pill takes no press. */
  ready: boolean;
  palette: AppPalette;
  onPress: () => void;
  /**
   * On a line of smaller type — the Minimal sheet's names: a shorter line
   * of its own, centred on the name's, so the pill stays inside that line
   * at every text size. At 1.3× it stood a point past it, and the days
   * that carried it (today and those behind, in Ramadan) were that much
   * taller than the days ahead.
   */
  tight?: boolean;
  /** `date|fast`, so that it answers its own tap. */
  logKey?: string;
}) {
  const { t } = useTranslation();
  const label =
    state === 'fasted'
      ? t('ramadan.fastCheckFasted', 'Fasted')
      : state === 'not-fasted'
        ? t('ramadan.fastCheckNot', 'Not fasting')
        : t('ramadan.fastCheck', 'Fast');
  return (
    <Burst plain size={0} color={palette.accentSolid} on={logKey}>
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: state === 'fasted', disabled: !ready }}
      accessibilityLabel={`${t('ramadan.fastCheck', 'Fast')}: ${label}`}
      disabled={!ready}
      onPress={onPress}
      hitSlop={{ top: 12, bottom: 12, left: 6, right: 6 }} // rtl-safe: the same on both sides
      style={({ pressed }) => [
        styles.pill,
        tight && styles.tight,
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
          tight && styles.tightText,
          { color: state === 'fasted' ? palette.accent : palette.muted },
        ]}
        maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}
        numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
    </Burst>
  );
}

export const FastCheck = memo(FastCheckImpl);

const styles = StyleSheet.create({
  pill: {
    marginStart: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    // No padding above and below: the text's own line (18) and the border
    // make it 20, under the 21.1 of a prayer's name, and both grow with the
    // text size by the same cap. A pill taller than the name made Maghrib's
    // row taller on the days that had one (PrayerRow).
    paddingVertical: 0,
    // …and its measure is drawn in a little further still. Under the line's
    // height on paper, it still moved the line by a pixel at some text sizes
    // (the Minimal sheet at 1.3×: 331.43 against 331.05 for a day without
    // it). The pill is drawn whole; the layout counts it 4 dp shorter.
    marginVertical: -2,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  tight: { alignSelf: 'center' },
  tightText: { lineHeight: 16 },
  dim: { opacity: 0.6 },
});
