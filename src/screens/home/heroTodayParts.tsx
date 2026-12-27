/**
 * The two small lines over Today's countdown.
 */
import { memo, type ReactNode } from 'react';
import { Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import { TITLE_BAND_MAX_FONT_SCALE } from '../../theme/textScale';
import { type SkyInkColors } from './skyModel';
import { styles } from './todayCardStyles';
import { HeroNightChip, type HeroNight } from './HeroNightChip';

/** Half the eyebrow's line, dp: from the block's top edge to the middle of its words. */
export const EYEBROW_HALF_LINE = 9;

/**
 * The hero's top row — the location chip and the cog, built by their
 * render props — and its eyebrow with the Help Mihrab chip. Memoised on
 * the ink, which changes with the sky's steps: a launch run redraws the
 * hero every frame, and these chips cost more to rebuild than the
 * countdown they sit above.
 *
 * The place is on the left and the cog at the right-hand end; the
 * headphones stand under it, in the hero's corner (HeroToday). The Qibla is
 * with them where the hero is a block under this row, and in the row beside
 * the cog where both are one sky (a phone's, under the Sky theme).
 *
 * THE ROW HAS SIDES, NOT ENDS. The place is on the left and the
 * cog on the right in every language (`heroTopRow` is laid out left
 * to right): the corner Settings is in does not change when the language
 * does. What is INSIDE a chip still reads the language's way — each is
 * handed the app's direction back (`rtl`).
 */
export const HeroTopRow = memo(function HeroTopRow({
  topRow,
  ink,
  renderQibla,
  onLayout,
}: {
  topRow: {
    renderLocation?: (ink: SkyInkColors, column?: boolean) => ReactNode;
    renderSettings?: (ink: SkyInkColors) => ReactNode;
  };
  ink: SkyInkColors;
  /** The Qibla, where it stands in the row. */
  renderQibla?: (ink: SkyInkColors) => ReactNode;
  /** The app's direction. The row and its chips no longer turn with it; kept for the callers. */
  rtl: boolean;
  onLayout?: (e: LayoutChangeEvent) => void;
}) {
  // The chips are laid out as the row is: left to right in every language, so
  // the pin leads its words in Arabic and Urdu as it does in
  // English. The words themselves still read their own way.
  return (
    <View style={styles.heroTopRow} onLayout={onLayout}>
      <View style={styles.heroTopLeading}>
        {topRow.renderLocation?.(ink)}
      </View>
      {renderQibla?.(ink)}
      {topRow.renderSettings?.(ink)}
    </View>
  );
});

/**
 * "Fajr in" — and, when the hero has been aimed at a row by a tap, a
 * word after it saying so, and a tap on the line to hand the hero back.
 * Without the word the aimed hero looked exactly like the ordinary one,
 * and a reader who had forgotten the tap saw the app counting down to
 * the wrong prayer (2.33). The row's own marker says the same thing; the
 * eyebrow is where the eye reads what is being counted.
 */
/**
 * The hero's target when it is not a prayer: the end of Suhoor, where Imsak
 * is set before Fajr (`ramadan/minimalRamadan.ts`). Named "Imsak": the
 * word for the moment the fast begins, the end of eating.
 */
export const SUHOOR_ENDS = 'Imsak';

/** The hero's target during the wait for an iqamah; it carries its own `label` ("Dhuhr iqamah"). */
export const IQAMAH_WAIT = 'Iqamah';

/**
 * The hero's target while tonight's ʿIshāʾ is still to be prayed: the end of
 * its chosen time (`prayer/dayRollover.ts`), counted as "ʿIshāʾ ends in".
 */
export const ISHA_ENDS = 'IshaEnds';

export const HeroEyebrow = memo(function HeroEyebrow({
  label,
  chosen,
  chosenA11y,
  onClear,
  ink,
  renderHelp,
  night,
}: {
  label: string;
  /** The word after the label while the hero is aimed by a tap, else null. */
  chosen?: string | null;
  chosenA11y?: string;
  onClear?: () => void;
  ink: SkyInkColors;
  renderHelp?: (ink: SkyInkColors) => ReactNode;
  /** An odd night of the last ten: its chip takes the heart's place (HeroNightChip). */
  night?: HeroNight | null;
}) {
  const text = (
    <Text
      style={[styles.heroEyebrow, chosen ? null : styles.heroEyebrowText, { color: ink.muted }]}
      numberOfLines={1}
      maxFontSizeMultiplier={TITLE_BAND_MAX_FONT_SCALE}>
      {label}
      {chosen ? <Text style={{ color: ink.text }}>{` · ${chosen}`}</Text> : null}
    </Text>
  );
  return (
    <View style={styles.heroEyebrowRow}>
      {chosen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={chosenA11y}
          onPress={onClear}
          hitSlop={8}
          style={({ pressed }) => [styles.heroEyebrowText, pressed && styles.dayStepPressed]}>
          {text}
        </Pressable>
      ) : (
        text
      )}
      {night ? (
        <>
          <HeroNightChip night={night} ink={ink} />
          {/* The heart, a line up: over the chip's end, in the band of sky
              the hero keeps above its eyebrow; not asked for where the band is
              too low to hold it under the corner's chips (HeroToday). */}
          {renderHelp ? (
            <View style={styles.heroHeartRaised}>{renderHelp(ink)}</View>
          ) : null}
        </>
      ) : (
        renderHelp?.(ink)
      )}
    </View>
  );
});
