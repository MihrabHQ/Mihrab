import { memo, useCallback, useMemo, useState } from 'react';
import { Animated, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { PlainHero } from './plainHero';
import { linearDown, withAlpha } from './skyPaint';
import { HOME_TABLE_RADIUS } from './tokens';

/** One star and its links, dp. */
const TILE = 56;
/** Half the side of the star's two squares, and half their diagonal. */
const HALF = 12;
const REACH = HALF * Math.SQRT2;
/** The pattern is along the block's top: at the most this far down it, dp. */
const PATTERN_MAX = 150;

/** Eight-point stars, linked: a star on the middle of the width, so the two sides match. */
export function patternPath(width: number, height: number): string {
  const n = (v: number) => Number(v.toFixed(1));
  const side = Math.ceil((width / 2 + TILE / 2) / TILE);
  const rows = Math.ceil(height / TILE);
  const parts: string[] = [];
  for (let r = 0; r < rows; r++) {
    const y = r * TILE + TILE / 2;
    for (let c = -side; c <= side; c++) {
      const x = width / 2 + c * TILE;
      if (x + TILE / 2 < 0 || x - TILE / 2 > width) continue;
      parts.push(
        `M${n(x - HALF)} ${n(y - HALF)}h${HALF * 2}v${HALF * 2}h${-HALF * 2}z`,
        `M${n(x)} ${n(y - REACH)}L${n(x + REACH)} ${n(y)}L${n(x)} ${n(y + REACH)}L${n(x - REACH)} ${n(y)}z`,
        `M${n(x + REACH)} ${n(y)}H${n(x + TILE - REACH)}M${n(x)} ${n(y - TILE / 2)}V${n(y - REACH)}M${n(x)} ${n(y + REACH)}V${n(y + TILE / 2)}`,
      );
    }
  }
  return parts.join('');
}

/**
 * The hero's block without a sky (plainHero.ts), under everything on it.
 * Where the hero is the page's (a phone) it is a panel drawn here, under
 * the top row and in from the edges; where the hero is a card already it
 * fills the card, which has the edge. One bitmap at the most (the
 * pattern's band), and nothing that moves.
 */
function HeroPlainImpl({
  plain,
  bleed,
  top,
  side,
  wordsAt,
  page,
  progress,
}: {
  plain: PlainHero;
  bleed: { horizontal: number; top: number; bottom: number };
  /** The block's top and sides, dp in from the box with its bleed; null: the box is the block. */
  top: number | null;
  side: number;
  /** The first words, dp from the box's top: the pattern is gone by then. 0 before they are laid out. */
  wordsAt: number;
  /** The page behind it, where the drawing is kept as a picture (the posed twin). */
  page?: string;
  /** A launch run's progress. Nothing here moves with it, but the run begins once native has its value (launchWarp.ts). */
  progress?: Animated.Value;
}) {
  const [width, setWidth] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => setWidth(Math.ceil(e.nativeEvent.layout.width)), []);
  const h = Math.min(PATTERN_MAX, Math.max(0, Math.round(wordsAt - (top ?? 0))));
  const d = useMemo(() => (width > 0 && h > 0 ? patternPath(width, h) : ''), [width, h]);
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: -bleed.top, bottom: -bleed.bottom, start: -bleed.horizontal, end: -bleed.horizontal, backgroundColor: page }}>
      <View
        onLayout={onLayout}
        style={{
          position: 'absolute',
          top: top ?? 0,
          bottom: 0,
          start: side,
          end: side,
          backgroundColor: plain.color,
          borderRadius: top != null ? HOME_TABLE_RADIUS : 0,
          overflow: 'hidden',
        }}>
        {d ? (
          <>
            <Svg width={width} height={h}>
              <Path d={d} stroke={plain.pattern} strokeWidth={1} fill="none" />
            </Svg>
            <View
              style={{ position: 'absolute', left: 0, top: 0, width, height: h, backgroundImage: linearDown([[withAlpha(plain.color, 0), 0], [plain.color, 1]]) }}
            />
          </>
        ) : null}
        {progress ? <Animated.View style={{ width: 1, height: 1, opacity: progress }} /> : null}
      </View>
    </View>
  );
}

export const HeroPlain = memo(HeroPlainImpl);
