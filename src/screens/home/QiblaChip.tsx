// hover-ok: compact chip inside the hero; the pressed opacity is the
// right affordance here, as on the other home chips.
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { CompassIcon } from '../../components/HeaderToolbarIcons';
import { useAppPalette } from '../../hooks/useAppPalette';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TABULAR_MAX_FONT_SCALE } from '../../theme/textScale';
import { typeStyle } from '../../theme/typography';
import { glassOf } from './tilawah/TilawahToggle';

/**
 * The Qibla, in the corner of the hero.
 *
 * The compass screen has existed and worked this whole time — route
 * registered, deep link `qibla`, dial, announcer, the lot. What it lost
 * was its way in: the tile that opened it was removed with the quick
 * actions grid and nothing replaced it, so a working screen became
 * reachable only by typing a URL.
 *
 * A chip rather than another row: the bearing is a single number that
 * does not change unless the user moves, so it wants the smallest piece
 * of furniture that can carry a number and a tap target. Showing the
 * degrees on the chip itself is most of the feature — someone who
 * already knows which way is north never has to open anything.
 *
 * ── WHY `onPress` IS OPTIONAL ─────────────────────────────────────────
 *
 * On a Mac there is no magnetometer, so there is no compass screen to
 * open — but the BEARING is not a device measurement, it is spherical
 * trigonometry on two coordinates, and it is just as true on a desktop
 * as on a phone. So the chip stays there and stops being a button: a
 * readout rather than a door to a room that does not exist.
 *
 * The degrees are TRUE north, the same frame `qiblaBearingFrom` computes
 * in and the same one both compass modules report headings in.
 */
export type QiblaChipProps = {
  /** Degrees clockwise from true north, or null when there is no fix yet. */
  bearing: number | null;
  /** Omitted where there is no compass screen to open — see above. */
  onPress?: () => void;
  /** iPhone Duo: the compass over the degrees, in the vertical bar's column. */
  column?: boolean;
  /**
   * Colours for when the chip sits on the hero's SKY rather than on the
   * theme's surface: the sky's own ink (skyModel.ts), the same prop and
   * the same reason as `LocationChip`, which shares the top row with it.
   *
   * Without this the chip painted itself from the palette while its
   * neighbour took the sky's ink, so on a night sky in a light app the
   * location read as sky and the Qibla read as a small bright card
   * dropped on top of it. Given the ink it loses its container too, the
   * way the location chip has none: two labels on the sky, not one label
   * and one card.
   */
  ink?: { text: string; muted: string };
  /**
   * With `ink`: a pill under it, beside the headphones in the hero's corner
   * and drawn as they are — of `pill`'s colour on the hero without a sky
   * (plainHero.ts), of glass in `sky`'s where the sun may pass behind it.
   */
  pill?: string;
  sky?: string;
};

function QiblaChipImpl({ bearing, onPress, ink, pill, sky, column = false }: QiblaChipProps) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();

  // No coordinates, no bearing. A chip reading "0°" would be a wrong
  // answer rather than a missing one.
  if (bearing == null) return null;

  const degrees = Math.round(bearing) % 360;
  const label = t('home.qiblaChipA11y', { degrees });

  const face = column ? (
    <>
      <CompassIcon color={ink ? ink.text : palette.accentSolid} size={20} />
      <Text
        style={[typeStyle('caption'), styles.degrees, { color: ink ? ink.muted : palette.accent }]}
        numberOfLines={1}
        maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}
        accessibilityLanguage="en-US">
        {`${degrees}°`}
      </Text>
    </>
  ) : (
    <>
      <CompassIcon color={ink ? ink.text : palette.accentSolid} size={14} />
      {/* THE WORD, then the number.

          A compass rose and "116°" is a puzzle: the icon is small, the
          number could be a temperature, and nothing on the chip says what
          it is a bearing TO. Screen readers were told — `qiblaChipA11y`
          has always read "Qibla 116 degrees" — and everyone looking at it
          had to already know.

          `nav.compass` rather than a new string: it is already "Qibla" in
          all thirteen languages, which makes it the word this app has
          settled on for the thing this chip opens. */}
      <Text
        style={[
          typeStyle('caption'),
          styles.label,
          // The word in Arabic letters stands higher in its line than Latin ones beside the same
          // bearing (a taller script in a line set for Latin): brought down to the number's middle.
          /[\u0600-\u06FF]/.test(t('nav.compass', 'Qibla')) && styles.labelArabic,
          { color: ink ? ink.text : palette.accent },
        ]}
        numberOfLines={1}
        maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}>
        {t('nav.compass', 'Qibla')}
      </Text>
      <Text
        style={[
          typeStyle('caption'),
          styles.degrees,
          { color: ink ? ink.muted : palette.accent },
        ]}
        numberOfLines={1}
        maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}
        // A degree run is Latin left-to-right whatever the app language;
        // without this it collapses in Arabic, the same way the countdown
        // does.
        accessibilityLanguage="en-US">
        {`${degrees}°`}
      </Text>
    </>
  );

  // On the sky the chip is its content and nothing else; on a surface it
  // needs the card and the hairline to separate it from what is behind.
  // In a vertical bar's column it is a chip again: a glyph alone there
  // read as a stray mark rather than a button.
  const skin = pill
    ? { backgroundColor: pill, borderColor: 'transparent' }
    : ink && sky
    ? glassOf(sky, ink.text)
    : ink && !column
      ? { backgroundColor: 'transparent', borderColor: 'transparent' }
      : { backgroundColor: palette.card, borderColor: palette.border };

  if (!onPress) {
    return (
      <View
        accessible
        accessibilityRole="text"
        accessibilityLabel={label}
        // Nothing to press (a computer has no compass): no button's ground under it.
        style={[styles.chip, column ? skin : styles.plain, column && styles.chipColumn]}>
        {face}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t('home.qiblaChipHint')}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        styles.chip,
        skin,
        pill || (ink && sky) ? styles.pill : null,
        column && styles.chipColumn,
        pressed && styles.pressed,
      ]}>
      {face}
    </Pressable>
  );
}

export const QiblaChip = memo(QiblaChipImpl);

/** The width of a chip in a vertical bar's column — the location chip's too. */
export const COLUMN_CHIP_W = 44;

const styles = StyleSheet.create({
  chipColumn: {
    flexDirection: 'column',
    gap: 2,
    width: COLUMN_CHIP_W,
    paddingHorizontal: 0,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.full,
  },
  plain: { borderColor: 'transparent' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  /** As tall as the headphones beside it (TILAWAH_TOGGLE). */
  pill: { height: 36, paddingHorizontal: SPACING.md },
  pressed: { opacity: 0.75 },
  label: {
    fontWeight: '500',
    letterSpacing: 0.2,
  },
  labelArabic: { includeFontPadding: false, lineHeight: 18, letterSpacing: 0, transform: [{ translateY: 1 }] },
  /** The bearing, a shade lighter than the word so the word leads. */
  degrees: {
    fontWeight: '400',
    letterSpacing: 0.2,
    opacity: 0.85,
  },
});
