import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { useAppPalette } from '../../hooks/useAppPalette';
import { TYPE, typeStyle } from '../../theme/typography';
import { ROW_PADDING } from './Group';
import { RADIUS, SPACING } from '../../theme/tokens';
import { ArrowIcon, ChevronIcon } from '../../theme/icons';

/**
 * Row — title, optional subtitle, optional trailing, inside a Group or bare
 * on the page (docs/design/redesign-plan.md §2.5).
 *
 * The trailing slot takes whatever the caller hands it — a value, a
 * switch, a count. With an `onPress` and nothing trailing, a chevron. The
 * chevron is text so it flips with the writing direction for free.
 */
type Props = {
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  /** A word in a small outlined box under the title: what kind of thing this row is (a book's language). */
  chip?: string;
  /** A plain value on the right, muted. Convenience for the common case. */
  value?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Dims the row: a future prayer, an option not yet available. */
  quiet?: boolean;
  /** An action row: the title takes the accent, or the danger colour for
   *  the one destructive action in a group. */
  tone?: 'accent' | 'danger';
  /** The one that is open beside the list, where the list stays. */
  selected?: boolean;
  testID?: string;
  /** On the title, after its own: a title in another script sets its own side (an Arabic chapter in an English list). */
  titleStyle?: StyleProp<TextStyle>;
};

function RowImpl({
  title,
  subtitle,
  chip,
  trailing,
  value,
  onPress,
  accessibilityLabel,
  quiet,
  tone,
  selected,
  testID,
  titleStyle,
}: Props) {
  const { palette } = useAppPalette();
  const titleColor =
    tone === 'accent' ? palette.accent : tone === 'danger' ? palette.danger : palette.text;
  const body = (
    <>
      <View style={styles.text}>
        <Text
          style={[typeStyle('headline'), { color: titleColor }, titleStyle]}
          numberOfLines={2}>
          {title}
        </Text>
        {chip ? (
          <View style={[styles.chip, { borderColor: palette.border }]}>
            <Text style={[typeStyle('caption'), { color: palette.muted }]} numberOfLines={1}>
              {chip}
            </Text>
          </View>
        ) : null}
        {subtitle ? (
          <Text
            style={[typeStyle('footnote'), styles.subtitle, { color: palette.muted }]}
            numberOfLines={3}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text style={[typeStyle('body'), { color: palette.muted }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {onPress && !trailing ? (
        tone ? (
          <ArrowIcon size={18} color={titleColor} />
        ) : (
          <ChevronIcon size={16} color={palette.muted} />
        )
      ) : null}
    </>
  );
  if (!onPress) {
    return (
      <View
        style={[styles.row, quiet && styles.quiet]}
        accessibilityLabel={accessibilityLabel}
        testID={testID}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.row,
        quiet && styles.quiet,
        selected && { backgroundColor: palette.accentBg },
        pressed && { backgroundColor: palette.controlBg },
      ]}>
      {body}
    </Pressable>
  );
}

export const Row = memo(RowImpl);

const styles = StyleSheet.create({
  row: {
    ...ROW_PADDING,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  text: { flex: 1, minWidth: 0 },
  subtitle: { marginTop: 2 },
  chip: {
    alignSelf: 'flex-start',
    marginTop: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chevron: { fontSize: TYPE.title2.fontSize, lineHeight: 24, marginStart: -4 },
  quiet: { opacity: 0.55 },
});
