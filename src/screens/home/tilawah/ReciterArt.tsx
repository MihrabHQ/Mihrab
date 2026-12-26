/**
 * A reciter's artwork: a rosette of his own. No name on it: the player says
 * whose voice it is, in its own line.
 *
 * Drawn, and not a photograph: there is no free picture of every reciter here,
 * a photograph would be another host to ask, and a portrait behind the Qur'an
 * is not to every reader's liking. The ground, the number of the star's points
 * and its weave come from the reciter's id, so each has one that is his and
 * keeps it, offline, on every device.
 */
import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import type { Reciter } from '../../../quran/audio/reciters';
import { RECITER_ART } from '../../../theme/tokens';

const POINTS = [8, 10, 12, 16] as const;
const INNER = [175, 205, 235] as const;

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
  const ground = RECITER_ART[seed % RECITER_ART.length] ?? RECITER_ART[0];
  const points = POINTS[Math.floor(seed / 16) % POINTS.length] ?? 8;
  const half = points / 2;
  // Two weaves of the same star, one looser than the other.
  const tight = half - 1 - (Math.floor(seed / 256) % 2);
  // How wide the inner star is, of three.
  const inner = INNER[Math.floor(seed / 4096) % INNER.length] ?? 205;
  return { ground, points, tight: Math.max(2, tight), loose: Math.max(2, tight - 1), inner };
}

export const ReciterArt = memo(function ReciterArt({
  reciter,
  /** Where the rosette's middle stands, from the top. */
  at,
}: {
  reciter: Pick<Reciter, 'id'>;
  at: number;
}) {
  const { ground, points, tight, loose, inner } = useMemo(() => artOf(reciter.id), [reciter.id]);
  const shade = `reciter-ground-${reciter.id.replace(/[^\w-]/g, '')}`;
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.clip, { backgroundColor: ground.to }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={shade} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={ground.from} />
            <Stop offset="1" stopColor={ground.to} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${shade})`} />
      </Svg>
      <View style={[styles.rosette, { top: at - ROSETTE / 2 }]}>
        <Svg width={ROSETTE} height={ROSETTE} viewBox="-300 -300 600 600">
          <G stroke={ground.line} fill="none">
            <Path d={star(290, points, tight, 0)} strokeWidth={1.1} opacity={0.2} />
            <Path d={star(inner, points, loose, 0.5)} strokeWidth={1.1} opacity={0.26} />
            <Path d={star(290, points * 2, 3, 0.5)} strokeWidth={0.8} opacity={0.12} />
            <Circle r={290} strokeWidth={0.8} opacity={0.22} />
            <Circle r={inner} strokeWidth={0.8} opacity={0.2} />
          </G>
        </Svg>
      </View>
      {/* The lines give way to the player's controls. */}
      <Svg width="100%" height={FADE} style={[styles.fade, { top: at + 34 }]}>
        <Defs>
          <LinearGradient id={`${shade}-foot`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={ground.to} stopOpacity={0} />
            <Stop offset="1" stopColor={ground.to} stopOpacity={0.88} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${shade}-foot)`} />
      </Svg>
      <View style={[styles.under, { top: at + 34 + FADE, backgroundColor: ground.to }]} />
    </View>
  );
});

/** The rosette's side, dp: wider than a phone, so it runs off both its edges. */
const ROSETTE = 520;
/** Over how far the lines fade, dp. */
const FADE = 130;

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  rosette: { position: 'absolute', left: 0, right: 0, height: ROSETTE, alignItems: 'center' },
  fade: { position: 'absolute', left: 0, right: 0 },
  under: { position: 'absolute', left: 0, right: 0, bottom: 0, opacity: 0.88 },
});
