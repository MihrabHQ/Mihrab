// hover-ok: a glyph on the hero's sky; the pressed opacity is the right
// affordance here, as on the other home chips.
/**
 * The way to Today's Tilawah side, and back: headphones under the cog,
 * after the Qibla, in the hero's top corner. The heart's kind of thing (a glyph in the sky's ink with
 * nothing round it), larger and in the full ink: the heart is an aside, and
 * this is a door.
 */
import { memo, useRef } from 'react';
import { Pressable, StyleSheet, View, type HostInstance } from 'react-native';
import { useTranslation } from 'react-i18next';
import { TilawahIcon } from '../../../quran/audio/PlaybackIcons';
import { ON_ART, RADIUS } from '../../../theme/tokens';
import { luminance } from '../skyModel';
import { linearDown, withAlpha } from '../skyPaint';

/** The button's side, dp, and its glyph's. */
export const TILAWAH_TOGGLE = 36;
const GLYPH = 23;

/** Its light is white whatever the ink; more of it on a light sky, whose ink is dark. */
export function glassOf(sky: string, ink: string) {
  const day = luminance(ink) < 0.5;
  const light = (alpha: number) => withAlpha(ON_ART.text, alpha);
  return {
    backgroundColor: withAlpha(sky, 0.7),
    backgroundImage: linearDown([[light(day ? 0.3 : 0.16), 0], [light(0), 0.7]]),
    borderWidth: 0.75,
    borderColor: light(day ? 0.5 : 0.28),
  };
}

/** Where the button stands in the window, for the other side to put its own in the same place. */
export type ToggleSpot = { x: number; y: number };

export const TilawahToggle = memo(function TilawahToggle({
  color,
  on = false,
  ground,
  sky,
  onPress,
}: {
  color: string;
  /** Drawn on the Tilawah side: the way back. */
  on?: boolean;
  /** A ground under the glyph, there. */
  ground?: string;
  /**
   * The sky's colour where it stands, on the hero: the sun and the moon pass
   * behind it there, so it is a small glass in that colour, partly
   * transparent, with a hairline rim and a little light from above.
   */
  sky?: string;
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
        style={({ pressed }) => [styles.button, ground ? { backgroundColor: ground } : null, sky ? glassOf(sky, color) : null, pressed && styles.pressed]}>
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
