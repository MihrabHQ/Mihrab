import { solidColor, type AppPalette } from '../../theme/appPalette';
import { hexToOklch, oklchToHex } from '../../theme/oklch';
import type { SkyFrame, SkyInkColors } from './skyModel';
import { withAlpha } from './skyPaint';

/**
 * THE HERO WITHOUT A SKY: Light, Dark, System and the colour themes.
 *
 * The sky belongs to the Sky theme, whose page wears the same hour. Over
 * any other page it was a second picture with colours of its own: a navy
 * night on the Light theme's paper. There the countdown stands on one
 * block of the theme's own colour, with round corners and a quiet
 * geometric pattern over the words (HeroPlain.tsx).
 *
 * The page's sizes are the sky hero's, to the point: the block takes the
 * room the sky had under the top row, and what is on it stands where it
 * stood (homeBudget.ts knows nothing of it).
 */
type HeroPalette = Pick<AppPalette, 'isDark' | 'bg' | 'accentSolid'>;

/** How light and how strong the block may be: white words read on it at AA in every accent. */
const LIGHT_L_MAX = 0.47;
const LIGHT_C_MAX = 0.13;
const DARK_L = 0.37;
const DARK_C = 0.62;
const DARK_C_MAX = 0.085;
/** The chips on it: a step under the block. */
const CHIP_L = 0.8;

export type PlainHero = {
  /** The block's colour. */
  color: string;
  /** Under the Qibla and the headphones, which stand on the block. */
  chip: string;
  /** The pattern's lines. */
  pattern: string;
  /**
   * On a black page the block is black, and the time, the rail and the chips
   * take the theme's colour. Never the countdown: it is white or black in
   * every theme.
   */
  accent: string | null;
  /** The block's edge on a black page, which is the block's own colour: without a line the pattern ended in the air. */
  edge: string | null;
};

export function plainHero(palette: HeroPalette): PlainHero {
  const accent = palette.accentSolid;
  const { L, C, h } = hexToOklch(accent);
  if (palette.isDark && solidColor(palette, 'bg').toLowerCase() === '#000000') {
    return { color: '#000000', chip: oklchToHex({ L: 0.24, C: Math.min(C, 0.05), h }), pattern: withAlpha(accent, 0.8), accent, edge: withAlpha(accent, 0.4) };
  }
  const own = palette.isDark
    ? { L: DARK_L, C: Math.min(C * DARK_C, DARK_C_MAX), h }
    : { L: Math.min(L, LIGHT_L_MAX), C: Math.min(C, LIGHT_C_MAX), h };
  return {
    color: oklchToHex(own),
    chip: oklchToHex({ ...own, L: own.L * CHIP_L }),
    pattern: palette.isDark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.3)',
    accent: null,
    edge: null,
  };
}

/** The moment's frame with its sky taken out: one colour, for the inks that are read from it. */
export function plainFrame(frame: SkyFrame, color: string): SkyFrame {
  return {
    ...frame,
    top: color,
    bottom: color,
    mid: undefined,
    midAt: undefined,
    low: undefined,
    lowAt: undefined,
    turnAt: undefined,
    page: undefined,
    stars: 0,
    body: { kind: 'none' },
  };
}

/** The top row's ink where it stands on the page, over the block: the page's own, its glyphs in the accent. */
export function pageInk(palette: Pick<AppPalette, 'textSolid' | 'mutedSolid' | 'accentSolid'>): SkyInkColors {
  return {
    text: palette.textSolid,
    muted: palette.mutedSolid,
    glyph: palette.accentSolid,
    track: withAlpha(palette.textSolid, 0.2),
    fill: palette.textSolid,
    ring: withAlpha(palette.textSolid, 0.2),
  };
}

/** The block's side, dp from the page's edge, and how far in from it the words are. */
export const PLAIN_SIDE = 12;
export const PLAIN_PAD = 6;
/** From the block's edge to the chips in its corner. */
export const PLAIN_CHIP_INSET = 8;
/** How far over the band the block begins, under the top row. */
const PLAIN_RISE = 4;

/**
 * Where the block's top is, dp from the top of the hero's box with its
 * bleed: in the air under the top row, so the row stands on the page and
 * the band is the block's own. No row (the iPhone Duo keeps it in the
 * bar's column): the same air over the band.
 */
export function plainTop(bleedTop: number, row: number): number {
  return Math.max(0, bleedTop + row - PLAIN_RISE);
}
