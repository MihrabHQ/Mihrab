/**
 * A reciter's artwork: a rosette of his own. No name on it: the player says
 * whose voice it is, in its own line.
 *
 * Drawn, and not a photograph: there is no free picture of every reciter here,
 * a photograph would be another host to ask, and a portrait behind the Qur'an
 * is not to every reader's liking. The number of the star's points and its
 * weave come from the reciter's id, so each has one that is his and keeps it,
 * offline, on every device. The ground it is on is the theme's (artGround.ts).
 */
import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import type { Reciter } from '../../../quran/audio/reciters';
import { linearDown, withAlpha } from '../skyPaint';
import type { ArtGround } from './artGround';

const POINTS = [8, 10, 12, 16] as const;
const INNER = [160, 180, 200, 220, 240] as const;
const FINE = [3, 5] as const;

/** The same number for the same id, always. */
export function artSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  // The last letters of two ids are often all that differs: stir them in.
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}

/** The star {points/step} on a circle: every point joined to the one `step` further. */
function star(r: number, points: number, step: number, turn: number): string {
  const at = (i: number) => {
    const a = ((i + turn) / points) * Math.PI * 2 - Math.PI / 2;
    return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  };
  let d = '';
  for (let i = 0; i < points; i++) d += `M${at(i)}L${at(i + step)}`;
  return d;
}

export function artOf(id: string) {
  const seed = artSeed(id);
  const points = POINTS[Math.floor(seed / 16) % POINTS.length] ?? 8;
  const half = points / 2;
  // Two weaves of the same star, one looser than the other.
  const tight = half - 1 - (Math.floor(seed / 256) % 2);
  // How wide the inner star is, of five; and the fine star's step, of two.
  const inner = INNER[Math.floor(seed / 4096) % INNER.length] ?? 200;
  const fine = FINE[seed % FINE.length] ?? 3;
  return { points, tight: Math.max(2, tight), loose: Math.max(2, tight - 1), inner, fine };
}

export const ReciterArt = memo(function ReciterArt({
  reciter,
  ground,
  /** Where the rosette's middle stands, from the top. */
  at,
}: {
  reciter: Pick<Reciter, 'id'>;
  ground: ArtGround;
  at: number;
}) {
  const { points, tight, loose, inner, fine } = useMemo(() => artOf(reciter.id), [reciter.id]);
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.clip,
        { backgroundColor: ground.foot, backgroundImage: linearDown([[ground.top, 0], [ground.mid, 0.55], [ground.foot, 1]]) },
      ]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={[styles.rosette, { top: at - ROSETTE / 2 }]}>
        <Svg width={ROSETTE} height={ROSETTE} viewBox="-300 -300 600 600">
          <G stroke={ground.line} fill="none">
            <Path d={star(290, points, tight, 0)} strokeWidth={1.1} opacity={0.2} />
            <Path d={star(inner, points, loose, 0.5)} strokeWidth={1.1} opacity={0.26} />
            <Path d={star(290, points * 2, fine, 0.5)} strokeWidth={0.8} opacity={0.12} />
            <Circle r={290} strokeWidth={0.8} opacity={0.22} />
            <Circle r={inner} strokeWidth={0.8} opacity={0.2} />
          </G>
        </Svg>
      </View>
      {/* The lines give way to the player's controls. The ground there is
          its lower half's, so the fade is in that. */}
      <View
        style={[
          styles.fade,
          { top: at + 34, height: FADE, backgroundImage: linearDown([[withAlpha(ground.foot, 0), 0], [withAlpha(ground.foot, UNDER), 1]]) },
        ]}
      />
      <View style={[styles.under, { top: at + 34 + FADE, backgroundColor: withAlpha(ground.foot, UNDER) }]} />
    </View>
  );
});

/** The rosette's side, dp: wider than a phone, so it runs off both its edges. */
const ROSETTE = 520;
/** Over how far the lines fade, dp. */
const FADE = 130;
/** How much of the lines is gone under them. */
const UNDER = 0.88;

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  rosette: { position: 'absolute', left: 0, right: 0, height: ROSETTE, alignItems: 'center' },
  fade: { position: 'absolute', left: 0, right: 0 },
  under: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
