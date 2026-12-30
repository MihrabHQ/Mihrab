/**
 * One card of the Qur'an tab's shelf (`QuranShelf`): all of one height, a
 * small line saying what it is, then the thing itself, one tap from open.
 */
// hover-ok: a card's own pressable, as the cards it sits among.
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppPalette } from '../../hooks/useAppPalette';
import { cardEdgeStyle } from '../../theme/chrome';
import { RADIUS, SPACING } from '../../theme/tokens';
import { TYPE } from '../../theme/typography';

export function ShelfTile({
  icon,
  kicker,
  title,
  text,
  textLines = 4,
  width,
  grow = false,
  label,
  onPress,
  testID,
}: {
  icon?: ReactNode;
  /** What kind of thing this is. */
  kicker?: string;
  title?: string;
  text?: string;
  textLines?: number;
  width: number;
  grow?: boolean;
  label: string;
  onPress: () => void;
  testID?: string;
}) {
  const { palette } = useAppPalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.tile,
        // In lines the cards share out what is left of theirs.
        grow ? { flexGrow: 1, flexBasis: width } : { width },
        { backgroundColor: palette.card, ...cardEdgeStyle(palette) },
        pressed && styles.pressed,
      ]}>
      {kicker ? (
        <View style={styles.head}>
          {icon}
          <Text style={[styles.kicker, { color: palette.muted }]} numberOfLines={2}>
            {kicker}
          </Text>
        </View>
      ) : null}
      {title ? (
        <View style={styles.head}>
          {kicker ? null : icon}
          {/* Three: the three last surahs named together, at twice the text size. */}
          <Text style={[styles.title, { color: palette.text }]} numberOfLines={3}>
            {title}
          </Text>
        </View>
      ) : null}
      {text ? (
        <Text
          style={[styles.text, { color: title ? palette.muted : palette.text }]}
          numberOfLines={textLines}>
          {text}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.md,
    gap: 2,
    justifyContent: 'center',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kicker: { flexShrink: 1, flexGrow: 1, minWidth: 0, fontSize: TYPE.caption.fontSize },
  title: { flex: 1, minWidth: 0, fontSize: TYPE.callout.fontSize, fontWeight: '500' },
  text: { fontSize: TYPE.footnote.fontSize, lineHeight: 19 },
  pressed: { opacity: 0.6 },
});
