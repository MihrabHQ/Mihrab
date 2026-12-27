/**
 * The ‹ › in the margins of a phone on its side (landscapeTurnButtons.ts).
 * The muṣḥaf turns right to left: the left button is the next page.
 */
import { Pressable, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { RailPlaces, TurnButtonPlacement } from './landscapeTurnButtons';
import { styles } from './PhonePageItem';
import { useUpright } from './recite/pageBar';

export function PageTurnButtons({
  at,
  top,
  lowered,
  next,
  previous,
  turnPage,
  ground,
  ink,
}: {
  at: TurnButtonPlacement;
  /** On a side camera's line; null: the pager's middle. */
  top: { top: number; marginTop: number } | null;
  /** Under the upright bar, while one stands in the margin; null where none can. */
  lowered: RailPlaces | null;
  next: boolean;
  previous: boolean;
  turnPage: (by: 1 | -1) => void;
  ground: string;
  ink: string;
}) {
  const { t } = useTranslation();
  const up = useUpright();
  const line = up && lowered ? { top: lowered[up.tall ? 'tall' : 'four'].button, marginTop: 0 } : top;
  const button = (side: 'left' | 'right', offset: number, label: string, glyph: string, by: 1 | -1) => (
    <Pressable
      testID={`turn-${side}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={() => turnPage(by)}
      style={({ pressed }) => [
        styles.turnButton,
        line,
        side === 'left' ? { left: offset } : { right: offset }, // rtl-safe: the mushaf's page order is physical
        { backgroundColor: ground, opacity: pressed ? 0.95 : 0.5 },
      ]}>
      <Text style={[styles.turnGlyph, { color: ink }]}>{glyph}</Text>
    </Pressable>
  );
  return (
    <>
      {at.left != null && next ? button('left', at.left, t('quran.nextPage', 'Next page'), '‹', 1) : null}
      {at.right != null && previous ? button('right', at.right, t('quran.prevPage', 'Previous page'), '›', -1) : null}
    </>
  );
}
