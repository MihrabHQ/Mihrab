/**
 * A group of duas as its titles, to be put in the reader's own order: each
 * goes to the top, up one or down one. Buttons and no dragging: the same on a
 * phone, with a mouse and with a screen reader. A long group keeps its parts,
 * and a dua is moved within its own.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAppPalette } from '../hooks/useAppPalette';
import { cardEdgeStyle } from '../theme/chrome';
import { ChevronIcon, ToTopIcon } from '../theme/icons';
import { tabularNumeralStyle, TITLE_BAND_MAX_FONT_SCALE } from '../theme/textScale';
import { RADIUS, SPACING } from '../theme/tokens';
import { TYPE } from '../theme/typography';
import type { DuaMove } from './duaOrder';

type Item = { id: string; title: string };

export function DuaOrderList({ heading, items, onMove }: { heading?: string; items: readonly Item[]; onMove: (id: string, to: DuaMove) => void }) {
  const { t } = useTranslation();
  const { palette } = useAppPalette();
  const button = (item: Item, to: DuaMove, off: boolean) => {
    const color = off ? palette.muted : palette.accentSolid;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(`duas.move.${to}`, { title: item.title })}
        accessibilityState={{ disabled: off }}
        disabled={off}
        hitSlop={2}
        onPress={() => onMove(item.id, to)}
        style={({ pressed }) => [styles.button, pressed && { backgroundColor: palette.controlBg }, off && styles.off]}
        testID={`dua-${to}-${item.id}`}
      >
        {to === 'top' ? <ToTopIcon size={20} color={color} /> : <ChevronIcon to={to} size={18} color={color} />}
      </Pressable>
    );
  };
  return (
    <View style={styles.group}>
      {heading ? (
        <Text accessibilityRole="header" style={[styles.heading, { color: palette.text }]} maxFontSizeMultiplier={TITLE_BAND_MAX_FONT_SCALE}>
          {heading}
        </Text>
      ) : null}
      <View style={[styles.card, cardEdgeStyle(palette), { backgroundColor: palette.card }]}>
        {items.map((item, i) => (
          <View key={item.id} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border }]}>
            <Text style={[styles.number, tabularNumeralStyle, { color: palette.muted }]} maxFontSizeMultiplier={TITLE_BAND_MAX_FONT_SCALE}>
              {i + 1}
            </Text>
            <Text style={[styles.title, { color: palette.text }]} maxFontSizeMultiplier={TITLE_BAND_MAX_FONT_SCALE}>
              {item.title}
            </Text>
            {button(item, 'top', i === 0)}
            {button(item, 'up', i === 0)}
            {button(item, 'down', i === items.length - 1)}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: SPACING.sm },
  heading: { fontSize: TYPE.title3.fontSize, fontWeight: '500', paddingTop: SPACING.md, paddingHorizontal: SPACING.xs },
  card: { borderRadius: RADIUS.lg, paddingStart: SPACING.md, paddingEnd: SPACING.xs },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingVertical: SPACING.xs },
  number: { fontSize: TYPE.label.fontSize, minWidth: 22 },
  // A long word is broken before it pushes the buttons off the row.
  title: { flex: 1, minWidth: 0, fontSize: TYPE.callout.fontSize, paddingEnd: SPACING.sm },
  // With its slop, 44.
  button: { width: 40, height: 44, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.3 },
});
