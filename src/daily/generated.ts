/**
 * The backgrounds drawn in code (docs/daily-cards-plan.md §2.4, §12.5
 * step 7): no bytes, in every tier, on every platform, and measured here
 * the way the build measures a photo (`lum`, `busy`, `scrim`), so §5 holds
 * them to the same rules.
 *
 *   six skies   the Sky theme's own moods (realistic track), top to foot
 *   four grounds plain vertical gradients, one per kind of scene
 *   two patterns a quiet eight-fold lattice, faint, over a dark and a light
 *               ground: geometry as an accent (principle 2), never wallpaper
 *
 * A vertical gradient is drawn by react-native-svg, which interpolates the
 * stops in sRGB; the measured row is the colour at that row's centre, mixed
 * the same way. A pattern's cells alternate between its ground and its
 * line, so every text meets the extremes it is drawn over.
 */
import type { Background, Grid } from './card/readability';
import { luminanceOf } from './card/readability';
import type { BackgroundCategory } from './pairing';
import { mixHexOklab, skyMoodsOf, type SkyMoodName } from '../theme/skyMoods';
import { sure } from '../utils/sure';

export type GeneratedBackground = Background & {
  id: string;
  kind: 'sky' | 'gradient' | 'pattern';
  category: BackgroundCategory;
  /** Vertical stops, top to foot, each at an offset 0–1. */
  stops: readonly { offset: number; color: string }[];
  /** The lattice, for `kind: 'pattern'`. */
  pattern?: { color: string; opacity: number; cell: number };
};

const hexToRgb = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mixRgb = (a: number[], b: number[], u: number) => rgbToHex(a.map((v, k) => v + ((b[k] ?? v) - v) * u));
const rgbToHex = (c: number[]) => `#${c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;

/** The colour an SVG linear gradient draws at `t` (sRGB interpolation, as the renderers do). */
export function colorAt(stops: GeneratedBackground['stops'], t: number): string {
  const first = sure(stops[0], 'a gradient’s first colour');
  if (t <= first.offset) return first.color;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1];
    const b = stops[i];
    if (a === undefined || b === undefined) continue;
    if (t <= b.offset) {
      const u = (t - a.offset) / Math.max(1e-6, b.offset - a.offset);
      return mixRgb(hexToRgb(a.color), hexToRgb(b.color), u);
    }
  }
  return sure(stops[stops.length - 1], 'a gradient’s last colour').color;
}

/** `top` at opacity `alpha` over `under`, in sRGB, as composited. */
function overHex(top: string, alpha: number, under: string): string {
  return rgbToHex(hexToRgb(under).map((v, k) => v * (1 - alpha) + (hexToRgb(top)[k] ?? 0) * alpha));
}

function measure(stops: GeneratedBackground['stops'], pattern?: GeneratedBackground['pattern']): { lum: Grid; busy: Grid } {
  const lum: number[][] = [];
  const busy: number[][] = [];
  for (let r = 0; r < 8; r++) {
    const ground = colorAt(stops, (r + 0.5) / 8);
    // A pattern's cell holds both the ground and the line. The rules take
    // the darkest and the brightest cell under a text, so the cells
    // alternate between the two: any text over two cells meets both.
    const line = pattern ? overHex(pattern.color, pattern.opacity, ground) : ground;
    lum.push(Array.from({ length: 8 }, (_, c) => luminanceOf((r + c) % 2 ? line : ground)));
    busy.push(Array(8).fill(pattern ? 0.04 : 0));
  }
  return { lum, busy };
}

/** The dim's hue: the darkest stop, taken most of the way toward black in OKLab, so it keeps its hue. */
function scrimOf(stops: GeneratedBackground['stops']): string {
  const darkest = sure([...stops].sort((a, b) => luminanceOf(a.color) - luminanceOf(b.color))[0], 'a gradient’s darkest colour').color;
  return mixHexOklab(darkest, '#000000', 0.65);
}

function make(
  id: string,
  kind: GeneratedBackground['kind'],
  category: BackgroundCategory,
  stops: GeneratedBackground['stops'],
  pattern?: GeneratedBackground['pattern'],
): GeneratedBackground {
  return { id, kind, category, stops, pattern, scrim: scrimOf(stops), ...measure(stops, pattern) };
}

const SKY_CATEGORY: Record<SkyMoodName, BackgroundCategory> = {
  night: 'night',
  dawn: 'dawn',
  morning: 'fields',
  midday: 'sea',
  golden: 'mountains',
  sunset: 'dawn',
};

function skies(): GeneratedBackground[] {
  const moods = skyMoodsOf('realistic');
  return (Object.keys(SKY_CATEGORY) as SkyMoodName[]).map(name => {
    const m = moods[name];
    return make(`g-sky-${name}`, 'sky', SKY_CATEGORY[name], [
      { offset: 0, color: m.heroTop },
      { offset: 0.55, color: m.heroMid },
      { offset: 1, color: m.heroFoot },
    ]);
  });
}

/** The first of them, for a card with none chosen. */
export const firstBackground = (): GeneratedBackground => sure(GENERATED_BACKGROUNDS[0], 'a generated background');

/** Every generated background, in the order the picker shows them. */
export const GENERATED_BACKGROUNDS: readonly GeneratedBackground[] = [
  ...skies(),
  make('g-indigo', 'gradient', 'night', [
    { offset: 0, color: '#0b1026' },
    { offset: 1, color: '#2a2350' },
  ]),
  make('g-sea', 'gradient', 'sea', [
    { offset: 0, color: '#0f2d3d' },
    { offset: 1, color: '#1f5566' },
  ]),
  make('g-green', 'gradient', 'green', [
    { offset: 0, color: '#12261c' },
    { offset: 1, color: '#2f4a33' },
  ]),
  make('g-sand', 'gradient', 'mountains', [
    { offset: 0, color: '#e9dcc3' },
    { offset: 1, color: '#c9a77c' },
  ]),
  make(
    'g-lattice-ink',
    'pattern',
    'textures',
    [
      { offset: 0, color: '#14161c' },
      { offset: 1, color: '#1c1f27' },
    ],
    { color: '#c9b78a', opacity: 0.16, cell: 96 },
  ),
  make(
    'g-lattice-paper',
    'pattern',
    'textures',
    [
      { offset: 0, color: '#f3ecdd' },
      { offset: 1, color: '#e8dcc4' },
    ],
    { color: '#7a6a4a', opacity: 0.14, cell: 96 },
  ),
];
