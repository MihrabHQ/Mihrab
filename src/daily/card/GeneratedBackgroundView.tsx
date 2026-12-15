/**
 * Draws a generated background (`src/daily/generated.ts`) at any size: a
 * vertical gradient, and for a pattern a quiet eight-fold lattice over it.
 * Everything is a fraction of the width, so the preview and the export are
 * the same picture at two sizes.
 */
import React from 'react';
import Svg, { Defs, G, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';

import type { GeneratedBackground } from '../generated';

/** One tile of the lattice: an eight-pointed star of two squares, and the lines joining tiles. */
function latticePath(c: number): string {
  const h = c / 2;
  const r = c * 0.3;
  const sq = (rot: number) => {
    const pts = [0, 1, 2, 3].map(k => {
      const a = rot + (k * Math.PI) / 2;
      return `${(h + r * Math.cos(a)).toFixed(2)},${(h + r * Math.sin(a)).toFixed(2)}`;
    });
    return `M${pts.join('L')}Z`;
  };
  return `${sq(Math.PI / 4)}${sq(0)}M0,${h}L${h - r},${h}M${h + r},${h}L${c},${h}M${h},0L${h},${h - r}M${h},${h + r}L${h},${c}`;
}

export function GeneratedBackgroundView({ bg, width, height }: { bg: GeneratedBackground; width: number; height: number }) {
  const gid = `gb-${bg.id}`;
  // The tile is a fraction of the width, so the lattice scales with the card.
  const cell = bg.pattern ? (bg.pattern.cell / 1080) * width : 0;
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          {bg.stops.map(s => (
            <Stop key={s.offset} offset={s.offset} stopColor={s.color} stopOpacity={1} />
          ))}
        </LinearGradient>
        {bg.pattern ? (
          <Pattern id={`${gid}-p`} patternUnits="userSpaceOnUse" width={cell} height={cell}>
            <G opacity={bg.pattern.opacity}>
              <Path d={latticePath(cell)} stroke={bg.pattern.color} strokeWidth={Math.max(1, cell / 96)} fill="none" />
            </G>
          </Pattern>
        ) : null}
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${gid})`} />
      {bg.pattern ? <Rect x={0} y={0} width={width} height={height} fill={`url(#${gid}-p)`} /> : null}
    </Svg>
  );
}
