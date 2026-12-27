/**
 * The illuminated furniture of a mushaf page — the surah band and the
 * basmalah that open every surah.
 *
 * In the Madinah print a surah does not begin with a line of text; it begins
 * with a **band**: a ruled rectangle across the measure, a cartouche in the
 * middle of it holding the surah's name, and worked ornament either side. The
 * basmalah follows it, unframed, in the same hand as the page.
 *
 * We are not reproducing the illumination — the print's is polychrome gold and
 * lapis, and imitating it badly is worse than not imitating it. What is drawn
 * here is its *structure*, in one colour, at the app's own weight: the rule,
 * the cartouche with its ogee points, and one row of eight-point medallions.
 *
 * TWO RULES THE FIELD KEEPS (both broken by the first drawings of it):
 *   - nothing is ever cut. A medallion is drawn whole or not at all, and the
 *     row ends a clear gutter short of the cartouche's point and of the frame;
 *     a lattice run under the cartouche sliced its stars in half.
 *   - the field is quieter than the frame. At a phone's forty points a busy
 *     field at the frame's own strength shimmers beside the basmalah's marks;
 *     the name is what is read, so the ornament sits well under the rules.
 *
 * Everything is expressed as a fraction of the band's height, so it holds
 * together from a phone in portrait to an iPad spread without a second set of
 * numbers.
 */
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { FONTS } from '../theme/typography';
import { MUSHAF_SURAHS } from './pages';
import { sure } from '../utils/sure';

/**
 * Eight-point star as a single closed path. `notch` is how deep it is cut:
 * 0.42 is the solid seal, 0.765 the khatim — two squares, one turned.
 */
export function starPath(cx: number, cy: number, r: number, notch = 0.42): string {
  const points: string[] = [];
  for (let i = 0; i < 16; i++) {
    // Alternating radii turn the 16 vertices into eight points and eight
    // notches — the standard khatim/seal star of Islamic ornament.
    const radius = i % 2 === 0 ? r : r * notch;
    const angle = (Math.PI / 8) * i - Math.PI / 2;
    points.push(
      `${(cx + radius * Math.cos(angle)).toFixed(2)},${(
        cy +
        radius * Math.sin(angle)
      ).toFixed(2)}`,
    );
  }
  return `M${points.join('L')}Z`;
}

/** A diamond (square on its point) — what stands between two medallions. */
export function diamondPath(cx: number, cy: number, r: number): string {
  return `M${cx.toFixed(2)},${(cy - r).toFixed(2)}L${(cx + r).toFixed(2)},${cy.toFixed(
    2,
  )}L${cx.toFixed(2)},${(cy + r).toFixed(2)}L${(cx - r).toFixed(2)},${cy.toFixed(2)}Z`;
}

/** The two squares of a khatim, by `starPath`'s notch. */
export const KHATIM = 0.765;

/**
 * The cartouche: straight above and below, closing at each end in an ogee.
 * `flat` is the half-width of the straight run, `tip` of the whole, `half`
 * half its height.
 */
function cartouchePath(cx: number, cy: number, flat: number, tip: number, half: number): string {
  const e = tip - flat;
  // One end's curve as offsets from the centre, from its shoulder to its point.
  const curve: Array<[number, number]> = [
    [flat, half],
    [flat + e * 0.34, half],
    [flat + e * 0.3, half * 0.62],
    [flat + e * 0.52, half * 0.44],
    [flat + e * 0.72, half * 0.28],
    [flat + e * 0.8, half * 0.1],
    [tip, 0],
  ];
  const at = (sx: number, sy: number, [dx, dy]: [number, number]) =>
    `${(cx + sx * dx).toFixed(2)},${(cy + sy * dy).toFixed(2)}`;
  const run = (sx: number, sy: number, points: Array<[number, number]>) =>
    `C${points.slice(1, 4).map(p => at(sx, sy, p)).join(' ')}C${points
      .slice(4, 7)
      .map(p => at(sx, sy, p))
      .join(' ')}`;
  const back = [...curve].reverse();
  const start = sure(curve[0], 'where the band’s end begins');
  return (
    `M${at(-1, -1, start)}L${at(1, -1, start)}` +
    run(1, -1, curve) +
    run(1, 1, back) +
    `L${at(-1, 1, start)}` +
    run(-1, 1, curve) +
    run(-1, -1, back) +
    'Z'
  );
}

/**
 * What is actually inked, in ems of Amiri Quran, measured by
 * `scripts/mushaf/measure_surah_name_ink.py`: each surah's name as
 * [bottom, top, width] from the baseline, and the basmalah's [bottom, top].
 */
const INK = require('./data/surahNameInk.json') as {
  names: Array<[number, number, number]>;
  basmalah: [number, number];
};

/** The tallest and the widest of the 114 names, ems. */
const TALLEST_NAME_EM = Math.max(...INK.names.map(([bottom, top]) => top - bottom));
const WIDEST_NAME_EM = Math.max(...INK.names.map(([, , width]) => width));

/**
 * Where everything in a band goes, from its box and the name it holds.
 *
 * The box runs from nine times as wide as it is tall (a line of an ordinary
 * page, on a phone or an iPad, upright or on its side) down to four (the
 * framed plates, pages 1 and 2, whose lines are taller). Everything keeps its
 * proportions to the band's HEIGHT until the width runs short, and then gives
 * way to it, so both ends of the range keep room for a medallion.
 *
 * THE NAME IS ONE SIZE, from the tallest and the widest of the 114, so the
 * lettering does not change from surah to surah on a page that opens three.
 * THE CARTOUCHE IS MADE TO THE NAME: its straight run is the name and a
 * margin, not the longest name's, which left سُورَةُ ق adrift in it — and
 * never under a minimum, below which it stops looking like a cartouche.
 */
export type SurahBandGeometry = {
  /** The inner rule's inset: the field is what is inside it. */
  field: number;
  /** The size the name is set at. */
  nameSize: number;
  /** How far the name is set above the middle, for the eye — see below. */
  nameRise: number;
  /** The cartouche's own hairline, this far inside it. */
  keyline: number;
  /** The cartouche: half its straight run, half its whole width, half its height. */
  flat: number;
  tip: number;
  half: number;
  /** The medallions' radius, and their centres — the left side's, and mirrored. */
  medallion: number;
  medallions: number[];
  /** The diamonds between them, both sides. */
  diamond: number;
  diamonds: number[];
};

export function surahBandGeometry(
  width: number,
  height: number,
  /** The surah; left out, the widest name there is. */
  surah?: number,
): SurahBandGeometry {
  const field = height * 0.085;
  const half = height / 2 - field;
  const keyline = height * 0.045;
  const widestTip = Math.min(height * 1.72, width * 0.3);
  const point = widestTip * 0.36;
  const widestFlat = widestTip - point;
  // The tallest name leaves an eighth of the keyline's height clear, half
  // above its marks and half below: closer, a kasra reads as touching it.
  const nameSize = Math.min(
    ((half - keyline) * 2 * 0.88) / TALLEST_NAME_EM,
    (widestFlat * 2) / WIDEST_NAME_EM,
  );
  const nameWidth = (INK.names[(surah ?? 0) - 1]?.[2] ?? WIDEST_NAME_EM) * nameSize;
  // Centred to the pixel a name still looks low: what reaches the top is two
  // or three small marks, and the letters' weight is all below them. So it
  // rises a little — and never by half the air its marks have, or
  // the ḍamma of the tallest names would be the thing touching a line.
  const [bottom, top] = INK.names[(surah ?? 0) - 1] ?? [0, TALLEST_NAME_EM];
  const air = half - keyline - ((top - bottom) * nameSize) / 2;
  const nameRise = Math.max(0, Math.min(height * 0.022, air * 0.4));
  const flat = Math.min(
    widestFlat,
    Math.max(widestFlat * 0.62, nameWidth / 2 + height * 0.1),
  );
  const tip = flat + point;
  // A clear gutter at both ends of the row: the frame's, and the point's.
  const gutter = height * 0.12;
  const from = field + gutter;
  const to = width / 2 - tip - gutter;
  const room = Math.max(0, to - from);
  // Smaller where a whole one would not fit, never cut and never left out.
  const medallion = Math.min(half * 0.62, room / 2);
  const diamond = half * 0.13;
  const spare = half * 0.18;
  // Whole medallions only, a diamond and its air between two; what is left
  // over is shared between the gaps, so the row always ends at its gutters.
  const pitch = 2 * (medallion + diamond + spare);
  const count = 1 + Math.floor((room - medallion * 2) / pitch + 1e-6);
  const step = count > 1 ? (room - medallion * 2) / (count - 1) : 0;
  const first = count > 1 ? from + medallion : (from + to) / 2;
  const left = Array.from({ length: count }, (_, i) => first + i * step);
  const between = left.slice(1).map(x => x - step / 2);
  const both = (xs: number[]) => [...xs, ...xs.map(x => width - x)];
  return {
    field,
    nameSize,
    nameRise,
    keyline,
    flat,
    tip,
    half,
    medallion,
    medallions: both(left),
    diamond,
    diamonds: both(between),
  };
}

/** How strongly each part is drawn, of the page's ornament colour. */
export const BAND_INK = {
  /** The outer rule and the cartouche. */
  frame: 0.9,
  /** The hairlines inside them. */
  hair: 0.45,
  /** The medallions and diamonds: under half the frame's strength. */
  field: 0.4,
  /** The ground they stand on. */
  ground: 0.07,
} as const;

export type SurahBandProps = {
  width: number;
  height: number;
  /** Whose name it holds: the cartouche is made to it. */
  surah: number;
  /** The single colour everything is drawn in — the page's ornament colour. */
  color: string;
};

/** The band itself, drawn behind the surah's name. */
export function SurahBand({ width, height, surah, color }: SurahBandProps) {
  // Of the window, not read once: it changes when a window is moved to another screen.
  const { scale } = useWindowDimensions();
  if (width <= 0 || height <= 0) return null;
  const g = surahBandGeometry(width, height, surah);
  const cx = width / 2;
  const cy = height / 2;
  if (g.half <= 0 || g.flat <= 0) return null;

  // Whole device pixels for the rules: on an ordinary computer screen a rule
  // of a pixel and a bit is smeared over two and reads as a grey one.
  const px = 1 / (scale || 1);
  const rule = Math.max(px, Math.round((height * 0.02) / px) * px);
  // A pixel in from the box: its size is seldom whole pixels, the drawing is
  // cut to the ones it covers, and a rule on the very edge came out thinner
  // on the right and at the foot than on the other two sides.
  const edge = px + rule / 2;
  const hair = Math.max(px * 0.6, height * 0.01);
  const line = Math.max(px * 0.75, height * 0.013);

  const cartouche = cartouchePath(cx, cy, g.flat, g.tip, g.half);
  const inner = width - g.field * 2;
  const tall = height - g.field * 2;
  // The medallion's inner ring only where there are pixels to keep the two
  // lines apart; closer than that they merge into one thick, muddy one.
  const ringed = g.medallion * 0.26 >= px * 4;
  const rings = g.medallions
    .map(
      x =>
        starPath(x, cy, g.medallion, KHATIM) +
        (ringed ? starPath(x, cy, g.medallion * 0.74, KHATIM) : ''),
    )
    .join('');
  const seals =
    g.medallions.map(x => starPath(x, cy, g.medallion * 0.44, 0.5)).join('') +
    g.diamonds.map(x => diamondPath(x, cy, g.diamond)).join('');

  return (
    <Svg width={width} height={height} pointerEvents="none">
      {/* The ground, with the cartouche left out of it (even-odd). */}
      <Path
        d={`M${g.field},${g.field}h${inner}v${tall}h${-inner}Z${cartouche}`}
        fill={color}
        fillRule="evenodd"
        opacity={BAND_INK.ground}
      />
      <Path d={rings} fill="none" stroke={color} strokeWidth={line} opacity={BAND_INK.field} />
      <Path d={seals} fill={color} opacity={BAND_INK.field} />
      <Rect
        x={edge}
        y={edge}
        width={width - edge * 2}
        height={height - edge * 2}
        rx={height * 0.05}
        fill="none"
        stroke={color}
        strokeWidth={rule}
        opacity={BAND_INK.frame}
      />
      <Rect
        x={g.field}
        y={g.field}
        width={inner}
        height={tall}
        rx={height * 0.02}
        fill="none"
        stroke={color}
        strokeWidth={hair}
        opacity={BAND_INK.hair}
      />
      <Path
        d={cartouche}
        fill="none"
        stroke={color}
        strokeWidth={rule}
        opacity={BAND_INK.frame}
      />
      <Path
        d={cartouchePath(cx, cy, g.flat - g.keyline * 0.3, g.tip - g.keyline * 2.2, g.half - g.keyline)}
        fill="none"
        stroke={color}
        strokeWidth={hair}
        opacity={BAND_INK.hair}
      />
    </Svg>
  );
}

// ── The rows, as a page places them ───────────────────────────────────
//
// The band and the basmalah are drawn identically by BOTH renderers — the
// glyph one that reproduces the Madinah print line for line, and the
// Unicode one a second riwayah needs (`MushafUnicodePage`). They were
// copied into the first renderer when there was only one; a second copy
// is how two muṣḥafs quietly start looking different from each other, one
// ornament at a time. So the placement lives here with the drawing, and
// the renderers pass only what genuinely differs: how tall the row is and
// how big the page's own text is set.

/** What a page's palette has to offer its furniture. */
export type OrnamentColors = {
  /** The band: its rules, its cartouche, its medallions. */
  accent: string;
  /** The surah's name inside the band. */
  heading: string;
  /** The page's own ink — the basmalah is a line of the muṣḥaf, not a caption. */
  text: string;
};

const BASMALAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

export type SurahBandRowProps = {
  surah: number;
  /** Width of the page's text block. */
  width: number;
  /** Height of the row the band sits in. */
  rowHeight: number;
  colors: OrnamentColors;
  /** Fraction of the row the band itself occupies. */
  bandScale?: number;
};

/** Amiri Quran's vertical metrics, ems: what a line centres. */
const AMIRI_ASCENT_EM = 1.815;
const AMIRI_DESCENT_EM = 0.634;

/**
 * The line box a phrase of ours is set on, in em of its size. Taller than
 * Amiri Quran's own box (2.45 em), ALWAYS, and by enough: the deepest marks
 * (the kasra that ends the basmalah, 0.75 em down) reach past the font's own
 * descent (0.63), and half of what is added goes below it. A line height shorter than the
 * font's box is taken out of the ascent and the descent on Android, which
 * then clips the text to what is left. The tails of ق and ن were cut flat in
 * the band that way until October 2026, and the basmalah — a line of the
 * Qurʾān — lost the kasra that ends ٱلرَّحِيمِ on every ordinary page until
 * December. The view is as tall as the line and does not shrink to its row;
 * what overhangs is empty, and centred on the row like anything else.
 */
const PHRASE_LINE_EM = 3;

/** From the middle of the font's box, which a line centres, to the ink's. */
function inkLift([bottom = 0, top = 0]: readonly number[]): number {
  return (AMIRI_ASCENT_EM - AMIRI_DESCENT_EM) / 2 - (bottom + top) / 2;
}

/**
 * How far to lift a surah's name, in ems of its size, so that its ink —
 * not the font's metric box — sits in the middle of the band.
 *
 * A line centres the font's box, whose middle is (ascent − descent)/2 =
 * 0.59 em above the baseline: Amiri's ascent is tall, for the marks it
 * stacks. A name's ink sits far lower, so centred by its metrics every name
 * sat about half an em low, and a name with a tail under the line ran it into
 * the band's lower rule. Positive is up. Zero for a surah with no measurement.
 */
export function surahNameLift(surah: number): number {
  const ink = INK.names[surah - 1];
  return ink ? inkLift(ink) : 0;
}

/**
 * The part of a band row's spare height that goes ABOVE the band. The lesser
 * part: over it is the end of a surah, whose last line seldom reaches down,
 * and under it the basmalah, whose dagger alif stands taller than anything on
 * the page and came within a hair of the band's lower rule.
 */
const BAND_AIR_ABOVE = 0.25;

/** A phrase of Amiri Quran with its INK centred on the row, never clipped. */
export function phraseStyle(size: number, lift: number, color: string) {
  const line = Math.ceil(size * PHRASE_LINE_EM);
  return {
    fontFamily: FONTS.arabicQuran,
    fontSize: size,
    color,
    lineHeight: line,
    // As tall as its line, and not shrunk to the row: a column shrinks a
    // child to fit by default, which put the taller line's text at the top of
    // a shorter view. Not shrunk, it is centred on the row, overflow and all.
    height: line,
    flexShrink: 0,
    transform: [{ translateY: -lift * size }],
    includeFontPadding: false,
  } as const;
}

/**
 * A surah's opening: the band, across the whole measure, with the name in it —
 * "سُورَةُ …", vocalised, in the hand the basmalah under it is set in.
 */
export function SurahBandRow({
  surah,
  width,
  rowHeight,
  colors,
  bandScale = 0.9,
}: SurahBandRowProps) {
  const bandHeight = rowHeight * bandScale;
  const geometry = surahBandGeometry(width, bandHeight, surah);
  const name = MUSHAF_SURAHS[surah - 1]?.name ?? '';
  return (
    <View
      style={[
        rowStyles.bandRow,
        { height: rowHeight, paddingTop: (rowHeight - bandHeight) * BAND_AIR_ABOVE },
      ]}
    >
      <View style={{ width, height: bandHeight }}>
        <View style={StyleSheet.absoluteFill}>
          <SurahBand width={width} height={bandHeight} surah={surah} color={colors.accent} />
        </View>
        <View style={rowStyles.bandLabel}>
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={phraseStyle(
              geometry.nameSize,
              surahNameLift(surah) + geometry.nameRise / geometry.nameSize,
              colors.heading,
            )}
          >
            {name}
          </Text>
        </View>
      </View>
    </View>
  );
}

export type BasmalahRowProps = {
  width: number;
  rowHeight: number;
  fontSize: number;
  colors: OrnamentColors;
  /** The phrase's size, as a fraction of the page's text size. */
  textScale?: number;
};

/**
 * The basmalah: the phrase alone, centred.
 *
 * At the page's own size and in the page's own ink rather than small and
 * grey: in the print this is a line of the muṣḥaf, not a caption above one.
 * And bare, as the print sets it. It stood between two rules and two stars
 * while the band above it was a plain box; under a worked cartouche they were
 * a second header competing with the first.
 */
export function BasmalahRow({
  width,
  rowHeight,
  fontSize,
  colors,
  textScale = 0.84,
}: BasmalahRowProps) {
  return (
    <View style={[rowStyles.row, { width, height: rowHeight }]}>
      <Text
        allowFontScaling={false}
        style={phraseStyle(fontSize * textScale, inkLift(INK.basmalah), colors.text)}
      >
        {BASMALAH}
      </Text>
    </View>
  );
}

const rowStyles = StyleSheet.create({
  bandRow: { alignItems: 'center' },
  row: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  bandLabel: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
