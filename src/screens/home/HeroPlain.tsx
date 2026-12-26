import { memo, useCallback, useMemo, useState } from 'react';
import { Animated, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { PlainHero } from './plainHero';
import { linearDown, withAlpha } from './skyPaint';
import { HOME_TABLE_RADIUS } from './tokens';

/** One star and its links, dp, before it is fitted to the room; and the least it is drawn at. */
const TILE = 56;
const TILE_MIN = 40;
/** Half the side of the star's two squares, in the tile's own size. */
const HALF_OF_TILE = 12 / 56;
/** From the first words' top to the middle of their line, dp: between two rows of stars, so that no line runs through the words. */
const WORDS_MIDDLE = 10;
/** From the first words ("Fajr in") down, the pattern fades: gone this far under their top, dp, behind the countdown's upper half. */
const PATTERN_FADE = 56;

/** The tile at which whole rows of stars fill the room over the words. */
export function patternTile(room: number): number {
  return Math.max(TILE_MIN, room / Math.max(1, Math.round(room / TILE)));
}

/** Eight-point stars, linked: a star on the middle of the width, so the two sides match. */
export function patternPath(width: number, height: number, tile = TILE): string {
  const n = (v: number) => Number(v.toFixed(1));
  const HALF = tile * HALF_OF_TILE;
  const REACH = HALF * Math.SQRT2;
  const side = Math.ceil((width / 2 + tile / 2) / tile);
  const rows = Math.ceil(height / tile);
  const parts: string[] = [];
  for (let r = 0; r < rows; r++) {
    const y = r * tile + tile / 2;
    for (let c = -side; c <= side; c++) {
      const x = width / 2 + c * tile;
      if (x + tile / 2 < 0 || x - tile / 2 > width) continue;
      parts.push(
        `M${n(x - HALF)} ${n(y - HALF)}h${HALF * 2}v${HALF * 2}h${-HALF * 2}z`,
        `M${n(x)} ${n(y - REACH)}L${n(x + REACH)} ${n(y)}L${n(x)} ${n(y + REACH)}L${n(x - REACH)} ${n(y)}z`,
        `M${n(x + REACH)} ${n(y)}H${n(x + tile - REACH)}M${n(x)} ${n(y - tile / 2)}V${n(y - REACH)}M${n(x)} ${n(y + REACH)}V${n(y + tile / 2)}`,
      );
    }
  }
  return parts.join('');
}

/**
 * The hero's block without a sky (plainHero.ts), under everything on it.
 * Where the hero is the page's (a phone) it is a panel drawn here, under
 * the top row and in from the edges; where the hero is a card already it
 * fills the card, which has the edge. The pattern fills the room over the
 * words, whatever the screen's height. One bitmap at the most (the
 * pattern's), and nothing that moves.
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
  /** The first words, dp from the box's top: the pattern is whole down to them and fades from there. 0 before they are laid out. */
  wordsAt: number;
  /** The page behind it, where the drawing is kept as a picture (the posed twin). */
  page?: string;
  /** A launch run's progress. Nothing here moves with it, but the run begins once native has its value (launchWarp.ts). */
  progress?: Animated.Value;
}) {
  const [width, setWidth] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => setWidth(Math.ceil(e.nativeEvent.layout.width)), []);
  const whole = Math.max(0, Math.round(wordsAt - (top ?? 0)));
  const h = whole > 0 ? whole + PATTERN_FADE : 0;
  const d = useMemo(() => (width > 0 && h > 0 ? patternPath(width, h, patternTile(whole + WORDS_MIDDLE)) : ''), [width, h, whole]);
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
              style={{ position: 'absolute', left: 0, top: whole, width, height: PATTERN_FADE, backgroundImage: linearDown([[withAlpha(plain.color, 0), 0], [withAlpha(plain.color, 0.7), 0.45], [plain.color, 1]]) }}
            />
          </>
        ) : null}
        {progress ? <Animated.View style={{ width: 1, height: 1, opacity: progress }} /> : null}
      </View>
    </View>
  );
}

export const HeroPlain = memo(HeroPlainImpl);
