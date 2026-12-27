/**
 * The opening plate — al-lawḥatān, the two pages a muṣḥaf opens with.
 *
 * Al-Fātiḥah and the first of al-Baqarah are eight short lines each, set on
 * plates of their own in every print. Here each stands in a niche: one frame
 * whose head is an arch, with the surah's name under it, and a quiet row at
 * the foot. It is drawn in the hand of the surah band (`mushafOrnaments`) —
 * the same rule with a hairline inside it, the same khatim, the same diamond,
 * one colour — so the first two pages and the 602 after them are one book.
 *
 * WHERE IT IS DRAWN. Only where the whole page stands in its box: a page
 * upright on its own, or a page of a spread. Never in a column that scrolls —
 * a page on its side, a screen too short for it — where a frame would be cut
 * by the window and its head and foot never seen together. There the pages
 * open with the ordinary band. The readers say which it is (`openingPlate`),
 * and `openingPlateGeometry` answers null for a box too short to hold one.
 *
 * WHAT IT MUST NOT DO (each was drawn once, and taken out):
 *   - box a box: one frame, and the name stands in the arch, not in a band
 *     inside a frame;
 *   - cut or crowd an ornament: one khatim to a corner, clear of the curve;
 *   - run a line into nothing: the hairline inside the arch goes on down the
 *     walls and along the foot, and closes.
 */
import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import {
  BAND_INK,
  diamondPath,
  KHATIM,
  phraseStyle,
  starPath,
  surahNameLift,
  type OrnamentColors,
} from './mushafOrnaments';
import { MUSHAF_SURAHS } from './pages';

/** Rows of text under the arch: seven on both pages, the basmalah among them. */
export const PLATE_ROWS = 7;

/** The arch's head and the row at the foot, in rows of text. */
const HEAD_ROWS = 1.8;
const FOOT_ROWS = 0.58;

/**
 * The text's width on a plate, of what the page gives it without one: room
 * between the widest line's ends — a medallion, on both pages — and the walls.
 */
export const PLATE_TEXT_SHARE = 0.91;

/** Shorter than this for its width, a page has no room for a head and a foot. */
const MIN_ASPECT = 1.1;

/**
 * And under this, dp, a page is a thumbnail: a spread in a window as low as a
 * phone on its side, where another riwayah's text is already at the smallest
 * size it is set in and would run on through the foot.
 */
const MIN_HEIGHT = 300;

/** The row the drawing was made at, dp: every ornament is a share of a row. */
const DRAWN_ROW = 78;

/** How strongly the frame is drawn at night, where a hair less looks grey. */
const NIGHT_FRAME = 1;

/** The wash between the arch and the frame: the arch is seen by it. */
const SPANDREL_WASH = 0.055;

type Point = readonly [number, number];

export type OpeningPlateGeometry = {
  width: number;
  height: number;
  /** One row of text. */
  pitch: number;
  /** Where the first row starts, and what the seven of them take. */
  bodyTop: number;
  bodyHeight: number;
  /** One dp of the drawing, here. */
  unit: number;
  /** The arch: where it leaves the walls, and its point. */
  spring: number;
  apex: number;
  /** The surah's name: its size, and the middle of its ink. */
  nameSize: number;
  nameMiddle: number;
  /** The khatims in the corners: [x, y, radius], the left side's. */
  headStar: readonly [number, number, number];
  footStar: readonly [number, number, number];
};

export function openingPlateGeometry(
  width: number,
  height: number,
): OpeningPlateGeometry | null {
  if (!(width > 0) || !(height >= Math.max(MIN_HEIGHT, width * MIN_ASPECT))) return null;
  const pitch = height / (PLATE_ROWS + HEAD_ROWS + FOOT_ROWS);
  // Of the row, and of the width where that is the shorter: on a tall narrow
  // page the rows open and the page does not.
  const unit = Math.min(pitch / DRAWN_ROW, width / 340);
  const spring = pitch * HEAD_ROWS;
  const apex = 17 * unit;
  return {
    width,
    height,
    pitch,
    bodyTop: spring + pitch * 0.02,
    bodyHeight: pitch * PLATE_ROWS,
    unit,
    spring,
    apex,
    nameSize: 34.3 * unit,
    nameMiddle: apex + (spring - apex) * 0.6,
    headStar: [32 * unit, 30 * unit, 14.5 * unit],
    footStar: [32 * unit, height - 27 * unit, 12 * unit],
  };
}

/** The left half of the arch, wall to point, as cubics from its springing. */
function archCurves(g: OpeningPlateGeometry, wall: number): Point[][] {
  const at = (u: number, v: number): Point => [
    wall + (g.width / 2 - wall) * u,
    g.apex + (g.spring - g.apex) * v,
  ];
  return [
    [at(0, 1), at(0, 0.66), at(0.1, 0.47), at(0.36, 0.335)],
    [at(0.36, 0.335), at(0.62, 0.2), at(0.86, 0.17), at(1, 0)],
  ];
}

/** Points along the arch's left half, close enough to draw as a curve. */
export function archPoints(g: OpeningPlateGeometry, wall: number, steps = 28): Point[] {
  const out: Point[] = [];
  archCurves(g, wall).forEach((c, k) => {
    for (let i = k === 0 ? 0 : 1; i <= steps; i++) {
      const t = i / steps;
      const w = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
      out.push([
        c.reduce((sum, p, n) => sum + (w[n] ?? 0) * p[0], 0),
        c.reduce((sum, p, n) => sum + (w[n] ?? 0) * p[1], 0),
      ]);
    }
  });
  return out;
}

/** The same half `by` inside it everywhere, cut where the two halves meet. */
export function insideArch(points: Point[], by: number, middle: number): Point[] {
  const out: Point[] = [];
  for (const [i, here] of points.entries()) {
    const a = points[i - 1] ?? here;
    const b = points[i + 1] ?? here;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const length = Math.hypot(dx, dy) || 1;
    const x = here[0] - (dy / length) * by;
    const y = here[1] + (dx / length) * by;
    const last = out[out.length - 1];
    if (x >= middle && last) {
      const t = (middle - last[0]) / (x - last[0]);
      out.push([middle, last[1] + t * (y - last[1])]);
      return out;
    }
    out.push([x, y]);
  }
  return out;
}

const line = (points: readonly Point[]) =>
  points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join('');

/** A half and its mirror, as one line from wall to wall. */
const whole = (half: Point[], width: number): Point[] => [
  ...half,
  ...half
    .slice(0, -1)
    .reverse()
    .map(([x, y]): Point => [width - x, y]),
];

function PlateDrawing({
  geometry: g,
  color,
  night,
}: {
  geometry: OpeningPlateGeometry;
  color: string;
  night: boolean;
}) {
  const { scale } = useWindowDimensions();
  const { width, height, unit: u } = g;
  // Whole device pixels, a pixel in from the box — as the band's rules are.
  const px = 1 / (scale || 1);
  const rule = Math.max(px, Math.round((1.5 * u) / px) * px);
  const wall = px + rule / 2;
  const foot = height - wall;
  const hair = Math.max(px * 0.6, 0.8 * u);
  const thin = Math.max(px * 0.75, 0.95 * u);
  // Never so close that the two lines run together on a plain screen.
  const gap = Math.max(3.6 * u, rule / 2 + px * 2);
  const frame = night ? NIGHT_FRAME : BAND_INK.frame;
  const middle = width / 2;
  const mirrored = (x: number) => [x, width - x];

  const half = archPoints(g, wall);
  const arch = line(whole(half, width));
  const inner = insideArch(half, gap, middle);
  const keyline =
    line([...whole(inner, width), [width - wall - gap, foot - gap], [wall + gap, foot - gap]]) + 'Z';
  const round = 4 * u;
  const border =
    `M${wall + round},${wall}H${width - wall - round}` +
    `A${round},${round} 0 0 1 ${width - wall},${wall + round}V${foot - round}` +
    `A${round},${round} 0 0 1 ${width - wall - round},${foot}H${wall + round}` +
    `A${round},${round} 0 0 1 ${wall},${foot - round}V${wall + round}` +
    `A${round},${round} 0 0 1 ${wall + round},${wall}Z`;

  const stars = [g.headStar, g.footStar].flatMap(([x, y, r]) =>
    mirrored(x).map(cx => [cx, y, r] as const),
  );
  const rings = stars
    .map(([x, y, r]) => starPath(x, y, r, KHATIM) + starPath(x, y, r * 0.74, KHATIM))
    .join('');
  const seals =
    stars.map(([x, y, r]) => starPath(x, y, r * 0.44, 0.5)).join('') +
    // One diamond on from each star of the head, toward the point.
    mirrored(g.headStar[0] + g.headStar[2] + 22 * u)
      .map(x => diamondPath(x, 23 * u, 2.5 * u))
      .join('');

  // ─── ◆ ✦ ◆ ───  between the two stars of the foot.
  const [footX, footY, footR] = g.footStar;
  const heart = 7.4 * u;
  const beside = heart + 9 * u;
  const from = footX + footR + 8 * u;
  const to = middle - beside - 8 * u;
  // Under the name, as long as a name is wide.
  const under = g.spring - 5.5 * u;
  const reach = 83 * u;
  const lines: [from: number, to: number, y: number][] = [
    [from, to, footY],
    [middle - reach, middle - 9 * u, under],
  ];
  const rules = lines
    .map(([a, b, y]) => `M${a},${y}H${b}M${width - b},${y}H${width - a}`)
    .join('');
  const bright =
    starPath(middle, footY, heart * 0.5, 0.5) +
    mirrored(middle - beside).map(x => diamondPath(x, footY, 2.5 * u)).join('') +
    diamondPath(middle, under, 3.4 * u) +
    // The finial, in the room between the arch's point and the frame.
    diamondPath(middle, (g.apex + wall) / 2, 2.7 * u);

  return (
    <Svg width={width} height={height} pointerEvents="none">
      <Path
        d={`${arch}L${width - wall},${wall}H${wall}Z`}
        fill={color}
        opacity={SPANDREL_WASH}
      />
      <Path d={rings} fill="none" stroke={color} strokeWidth={thin} opacity={BAND_INK.field} />
      <Path d={seals} fill={color} opacity={BAND_INK.field + 0.05} />
      <Path d={keyline} fill="none" stroke={color} strokeWidth={hair} opacity={BAND_INK.hair} />
      {/* One path: drawn apart, the frame and the arch were a shade stronger
          where they lie on each other, and the wall changed at the springing. */}
      <Path
        d={border + arch}
        fill="none"
        stroke={color}
        strokeWidth={rule}
        strokeLinejoin="round"
        opacity={frame}
      />
      <Path d={rules} fill="none" stroke={color} strokeWidth={thin} opacity={0.5} />
      <Path
        d={starPath(middle, footY, heart, KHATIM)}
        fill="none"
        stroke={color}
        strokeWidth={thin}
        opacity={0.6}
      />
      <Path d={bright} fill={color} opacity={0.8} />
    </Svg>
  );
}

export type OpeningPlateProps = {
  geometry: OpeningPlateGeometry;
  surah: number;
  colors: Pick<OrnamentColors, 'accent' | 'heading'>;
  night: boolean;
  /** The page's seven rows, drawn by whichever renderer the riwayah has. */
  children: React.ReactNode;
};

/** The plate, with the page's text in it. */
export function OpeningPlate({ geometry, surah, colors, night, children }: OpeningPlateProps) {
  const { width, height, nameMiddle, nameSize, bodyTop } = geometry;
  const nameRow = nameSize * 2;
  return (
    <View testID="opening-plate" style={{ width, height }}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <PlateDrawing geometry={geometry} color={colors.accent} night={night} />
      </View>
      <View
        pointerEvents="none"
        style={[styles.name, { top: nameMiddle - nameRow / 2, width, height: nameRow }]}>
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          style={phraseStyle(nameSize, surahNameLift(surah), colors.heading)}>
          {MUSHAF_SURAHS[surah - 1]?.name ?? ''}
        </Text>
      </View>
      <View style={[styles.body, { paddingTop: bodyTop }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  name: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  body: { alignItems: 'center' },
});
