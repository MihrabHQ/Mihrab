// hover-ok: a glyph on the hero's sky; the pressed opacity is the right
// affordance here, as on the other home chips.
/**
 * The way to Today's Tilawah side, and back: headphones between the cog
 * and the heart, at the end of the hero. The heart's kind of thing (a glyph in the sky's ink with
 * nothing round it), larger and in the full ink: the heart is an aside, and
 * this is a door.
 */
import { memo, useRef } from 'react';
import { Pressable, StyleSheet, View, type HostInstance } from 'react-native';
import { useTranslation } from 'react-i18next';
import { TilawahIcon } from '../../../quran/audio/PlaybackIcons';
import { RADIUS } from '../../../theme/tokens';

/** The button's side, dp, and its glyph's. */
export const TILAWAH_TOGGLE = 36;
const GLYPH = 23;

/** Where the button stands in the window, for the other side to put its own in the same place. */
export type ToggleSpot = { x: number; y: number };

export const TilawahToggle = memo(function TilawahToggle({
  color,
  on = false,
  ground,
  onPress,
}: {
  color: string;
  /** Drawn on the Tilawah side: the way back. */
  on?: boolean;
  /** A ground under the glyph, there. */
  ground?: string;
  onPress: (spot: ToggleSpot | null) => void;
}) {
  const { t } = useTranslation();
  const ref = useRef<HostInstance>(null);
  const press = () => {
    if (on || !ref.current?.measureInWindow) return onPress(null);
    ref.current.measureInWindow((x: number, y: number) =>
      onPress(Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null),
    );
  };
  return (
    <View ref={ref} collapsable={false} style={styles.box}>
      <Pressable
        testID={on ? 'today-tilawah-back' : 'today-tilawah'}
        accessibilityRole="button"
        accessibilityLabel={
          on ? t('home.tilawahBack', 'Back to the prayer times') : t('home.tilawahOpen', 'Tilawah on this page')
        }
        onPress={press}
        hitSlop={6}
        style={({ pressed }) => [styles.button, ground ? { backgroundColor: ground } : null, pressed && styles.pressed]}>
        <TilawahIcon color={color} size={GLYPH} />
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  box: { width: TILAWAH_TOGGLE, height: TILAWAH_TOGGLE },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.full,
  },
  pressed: { opacity: 0.6 },
});
