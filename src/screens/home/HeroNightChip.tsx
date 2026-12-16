/**
 * An odd night of the last ten, on the hero: a star, the night's name and
 * the way to its Dua — "★ Night 21 of Ramadan · Dua →".
 *
 * It was a row of the page under the times, the last of Ramadan's rows
 * there, and the page was a row longer on the nights it most wants to be
 * calm. It stands at the end of the eyebrow's line, where the Help Mihrab
 * heart is on other nights (the heart moves up a line for it), and it is
 * always whole: no opening, no closing — the night lasts until Fajr, and
 * so does this.
 *
 * A hairline pill in the sky's own ink, so it reads on every sky. The
 * night's name gives way first when the line is short; "Dua →" never does.
 */
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { isRtlLanguage } from '../../i18n/layoutDirection';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { EightPointStarIcon } from '../../theme/icons';
import { TABULAR_MAX_FONT_SCALE, tabularNumeralStyle } from '../../theme/textScale';
import { RADIUS, SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';
import type { SkyInkColors } from './skyModel';

export type HeroNight = {
  /** "Night 21 of Ramadan". */
  label: string;
  /** "Dua". */
  action: string;
  /** Read aloud: the night, why it matters, and what the tap opens. */
  a11y: string;
  onPress: () => void;
};

function HeroNightChipImpl({ night, ink }: { night: HeroNight; ink: SkyInkColors }) {
  const { i18n } = useTranslation();
  // The arrow points the way the line reads.
  const arrow = isRtlLanguage(i18n.language) ? '←' : '→';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={night.a11y}
      onPress={night.onPress}
      hitSlop={10}
      style={({ pressed }) => [styles.chip, { borderColor: ink.muted }, pressed && styles.pressed]}
      testID="hero-night-chip">
      <EightPointStarIcon color={ink.text} size={12} />
      <Text
        style={[typeStyle('caption'), styles.label, tabularNumeralStyle, { color: ink.text }]}
        numberOfLines={1}
        maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
        {night.label}
      </Text>
      <View style={[styles.rule, { backgroundColor: ink.muted }]} />
      <Text
        style={[typeStyle('caption'), styles.action, { color: ink.text }]}
        numberOfLines={1}
        maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
        {`${night.action} ${arrow}`}
      </Text>
    </Pressable>
  );
}

export const HeroNightChip = memo(HeroNightChipImpl);

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
    flexShrink: 1,
    minWidth: 0,
    height: 26,
    paddingHorizontal: SPACING.sm + 2,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
    // Out of the line's measure, as the heart is: the eyebrow's line stays
    // the height of its words on a night with the chip and one without.
    marginVertical: -6,
  },
  label: { flexShrink: 1, minWidth: 0, letterSpacing: 0.2 },
  rule: { width: StyleSheet.hairlineWidth, height: 12, opacity: 0.7 },
  action: { flexShrink: 0, fontWeight: '500', letterSpacing: 0.2 },
  pressed: { opacity: 0.6 },
});
