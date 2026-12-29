import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppPalette } from '../../hooks/useAppPalette';
import { RADIUS, SPACING } from '../../theme/tokens';
import { typeStyle } from '../../theme/typography';

/**
 * Chip — one of several options, where the chosen one is the loud one
 * (docs/design/redesign-plan.md §2.7).
 *
 * Unselected: text in `muted`, no fill, no border. Selected: the accent
 * fill. Every chip row in the app used to draw all of its options at equal
 * weight — seven filled day chips with one selected, twenty status pills
 * on the Log — so the row shouted and the choice whispered. Now the row is
 * quiet and the choice is the only thing with ink.
 *
 * `suggested` is the in-between: the answer the app expects but the person
 * has not given yet, in a light accent tint. Not in the Log: there it read as
 * a prayer already marked "On time".
 */
type Props = {
  label: string;
  selected?: boolean;
  suggested?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Two-line chip: a small line above the label (the day strip's weekday). */
  above?: string;
  children?: ReactNode;
  testID?: string;
  /** Fills the row with its siblings. */
  grow?: boolean;
  /** A shorter chip, for a row of them under a line that must fit a page. */
  compact?: boolean;
  /**
   * With `grow`: shares the row by what each word needs rather than in
   * equal parts, and takes a second line before it cuts a word. Four equal
   * quarters gave "Tarde" room it had no use for and cut "Recupera…",
   * "Nachgeh…", "Tepat wa…" and three of the four in Russian.
   */
  fit?: boolean;
  /** With `grow`: two to a row, where large text leaves four of them no room. */
  half?: boolean;
};

function ChipImpl({
  label,
  selected,
  suggested,
  onPress,
  disabled,
  accessibilityLabel,
  above,
  children,
  testID,
  grow,
  compact,
  fit,
  half,
}: Props) {
  const { palette } = useAppPalette();
  const bg = selected
    ? palette.accentSolid
    : suggested
    ? palette.accentBg
    : 'transparent';
  const fg = selected
    ? palette.onAccent
    : suggested
    ? palette.accentSolid
    : palette.muted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      disabled={disabled || !onPress}
      hitSlop={4}
      testID={testID}
      style={({ pressed }) => [
        styles.chip,
        // Not both: `flex: 1` is a basis of zero, and Yoga keeps it over a
        // later `flexBasis: 'auto'` — the chips stayed equal quarters.
        grow && !fit && styles.grow,
        grow && fit && styles.fit,
        half && styles.half,
        compact && styles.compact,
        { backgroundColor: bg },
        pressed && !selected && { backgroundColor: palette.controlBg },
        disabled && styles.disabled,
      ]}>
      <View style={styles.inner}>
        {above ? (
          <Text style={[typeStyle('caption'), styles.above, { color: fg }]} numberOfLines={1}>
            {above}
          </Text>
        ) : null}
        <Text
          style={[
            // Compact chips sit under a line of callout text (the Log's
            // prayer rows) and take the smaller type to match it; the
            // full chip keeps the headline it always had.
            typeStyle(compact ? 'footnote' : 'headline'),
            compact && styles.labelCompact,
            styles.label,
            { color: fg },
          ]}
          // Two words take two lines; one word that is still too wide is
          // drawn a little smaller rather than broken ("Recuperad / a").
          numberOfLines={fit && label.trim().includes(' ') ? 2 : 1}
          adjustsFontSizeToFit={fit}
          minimumFontScale={fit ? 0.8 : undefined}>
          {label}
        </Text>
        {children}
      </View>
    </Pressable>
  );
}

export const Chip = memo(ChipImpl);

const styles = StyleSheet.create({
  chip: {
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1 },
  half: { flexGrow: 1, flexShrink: 1, flexBasis: '45%' },
  fit: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', paddingHorizontal: SPACING.xs + 2 },
  compact: { minHeight: 28, paddingVertical: SPACING.xs, paddingHorizontal: SPACING.sm },
  labelCompact: { fontWeight: '400' },
  inner: { alignItems: 'center' },
  above: { fontWeight: '400', marginBottom: 1 },
  label: { textAlign: 'center' },
  disabled: { opacity: 0.4 },
});
