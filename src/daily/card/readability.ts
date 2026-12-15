/**
 * Readability on a card (docs/daily-cards-plan.md §5): the arithmetic only.
 *
 * The sliders stay free; what moves is the TEXT TONE, so that what is
 * written on a card can always be read. Everything here runs on numbers the
 * build measured (`lum`, `busy`: 8×8 grids per crop; `scrim`: the dim's
 * hue), so sliding costs a lookup and some arithmetic and the phone never
 * analyses an image.
 *
 * ── WHAT "READABLE" MEANS ─────────────────────────────────────────────
 *
 * The WCAG contrast ratio between the text and what is behind it: ≥ 4.5 : 1
 * for translation, tafsir and credits, ≥ 3 : 1 for the Arabic (large text).
 * "Behind it" is every grid cell the text block covers, after the dim, and
 * the WORST of them, never the average: a line over one bright cloud is
 * unreadable however dark the rest of the sky is.
 *
 * ── BLENDING ──────────────────────────────────────────────────────────
 *
 * The platforms composite a translucent layer (the dim, a text's ink below
 * 1) on gamma-encoded values, so that is where the blend is done here: each
 * luminance is taken to its sRGB grey, mixed, and brought back. Mixing the
 * luminances themselves would call a 50 % veil darker than it looks.
 *
 * ── BLUR ──────────────────────────────────────────────────────────────
 *
 * Blur only averages: it can raise a dark cell or lower a bright one, never
 * push either past the extremes it mixes. What it can do is carry a bright
 * cell from just outside the text box into it, so with blur on, the cells
 * within the blur's reach of the box count as behind it too.
 *
 * ── THE DIM ───────────────────────────────────────────────────────────
 *
 * A veil of the picture's own dark hue, at the slider's strength behind the
 * text block, easing to SCRIM_EDGE of that at the card's farthest edge
 * (§4.6). Its strength under each cell is what is measured.
 *
 * ── THE TONE ──────────────────────────────────────────────────────────
 *
 * 0 is black, 1 is white, every grey between. 'auto' follows the
 * background: white where white reads, otherwise the readable tone nearest
 * black. A tone the reader chose is kept while it reads and moved to the
 * nearest one that does when a later change breaks it. A layer whose
 * reduced ink (the translation's 0.88) reads at no tone is raised to full
 * ink first. Where no tone reads at all, the better end is used and the
 * card draws a soft shadow: nothing is ever blocked.
 */
import { CONTRAST, DIM_MAX, SCRIM_EDGE } from '../constants';

export type Grid = readonly (readonly number[])[];

/** A rectangle on the card, as fractions of its width and height. */
export type Box = { x: number; y: number; w: number; h: number };

export type Background = {
  /** WCAG relative luminance per cell, 8×8, row-major from the top. */
  lum: Grid;
  /** Local detail per cell, 0–1. */
  busy: Grid;
  /** `#rrggbb`: the dim's hue. */
  scrim: string;
};

/** One piece of text on the card: where it is, its ink, and what it must reach. */
export type Layer = { box: Box; ink: number; min: number };

/** `busy` above this, under text that reads at no tone, calls for the stronger shadow. */
export const BUSY_SHADOW = 0.08;
const STEPS = 50;

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (L: number) => (L <= 0.0031308 ? L * 12.92 : 1.055 * L ** (1 / 2.4) - 0.055);
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** WCAG relative luminance of `#rrggbb`. */
export function luminanceOf(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  const c = (v: number) => toLinear(v / 255);
  return 0.2126 * c((n >> 16) & 255) + 0.7152 * c((n >> 8) & 255) + 0.0722 * c(n & 255);
}

/** The luminance of a tone: 0 black, 1 white, the grey #vvvvvv between. */
export function toneLuminance(tone: number): number {
  return toLinear(Math.round(clamp01(tone) * 255) / 255);
}

/** A layer of luminance `top` at opacity `alpha` over `under`, blended as the platforms do. */
export function over(top: number, alpha: number, under: number): number {
  return toLinear(toGamma(top) * alpha + toGamma(under) * (1 - alpha));
}

export function contrast(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** The 8×8 cells a box covers, as [row, col]. */
export function cellsUnder(box: Box): [number, number][] {
  const out: [number, number][] = [];
  const c0 = Math.max(0, Math.floor(box.x * 8));
  const c1 = Math.min(7, Math.ceil((box.x + box.w) * 8) - 1);
  const r0 = Math.max(0, Math.floor(box.y * 8));
  const r1 = Math.min(7, Math.ceil((box.y + box.h) * 8) - 1);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) out.push([r, c]);
  return out;
}

/** A box grown on every side by the blur's reach, as fractions of the card. */
export function withBlur(box: Box, blurPx: number, cardW: number, cardH: number): Box {
  if (blurPx <= 0) return box;
  const dx = blurPx / cardW;
  const dy = blurPx / cardH;
  return { x: box.x - dx, y: box.y - dy, w: box.w + 2 * dx, h: box.h + 2 * dy };
}

/**
 * The shaped scrim's strength at a cell's centre: `dim` inside the text
 * block, easing linearly to `dim × SCRIM_EDGE` at the card's farthest edge
 * from the block.
 */
export function scrimAt(dim: number, row: number, col: number, block: Box): number {
  const cx = (col + 0.5) / 8;
  const cy = (row + 0.5) / 8;
  const dx = Math.max(0, block.x - cx, cx - (block.x + block.w));
  const dy = Math.max(0, block.y - cy, cy - (block.y + block.h));
  const far = Math.max(block.x, 1 - (block.x + block.w), block.y, 1 - (block.y + block.h), 1e-6);
  const t = Math.min(1, Math.hypot(dx, dy) / far);
  return dim * (1 - t * (1 - SCRIM_EDGE));
}

/**
 * The box the scrim is shaped around: every text on the card, the credits
 * included. Shaped around the main text alone, the credits at the foot sat
 * under a weaker veil, and at the strongest dim a bright picture left them
 * unreadable at every tone (the §5 matrix found it).
 */
export function textBlock(boxes: readonly Box[]): Box {
  const x0 = Math.min(...boxes.map(b => b.x));
  const y0 = Math.min(...boxes.map(b => b.y));
  const x1 = Math.max(...boxes.map(b => b.x + b.w));
  const y1 = Math.max(...boxes.map(b => b.y + b.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

export type Scene = {
  bg: Background;
  dim: number;
  /** Every text on the card (`textBlock`): what the scrim is shaped around. */
  block: Box;
  blurPx: number;
  card: { w: number; h: number };
};

export type Behind = { darkest: number; brightest: number; busiest: number };

/** What is behind a box after the dim: its darkest and brightest cells, and how busy it gets. */
export function behind(scene: Scene, box: Box): Behind {
  const sl = luminanceOf(scene.bg.scrim);
  let darkest = Infinity;
  let brightest = -Infinity;
  let busiest = 0;
  for (const [r, c] of cellsUnder(withBlur(box, scene.blurPx, scene.card.w, scene.card.h))) {
    const strength = scrimAt(scene.dim, r, c, scene.block);
    const L = over(sl, strength, scene.bg.lum[r][c]);
    darkest = Math.min(darkest, L);
    brightest = Math.max(brightest, L);
    busiest = Math.max(busiest, scene.bg.busy[r][c] * (1 - strength));
  }
  return { darkest, brightest, busiest };
}

/** The worst contrast text of this tone and ink has anywhere behind it. */
export function worstContrast(tone: number, ink: number, b: Behind): number {
  const T = toneLuminance(tone);
  const at = (L: number) => contrast(over(T, ink, L), L);
  return Math.min(at(b.darkest), at(b.brightest));
}

type Measured = { ink: number; min: number; b: Behind };

const measure = (scene: Scene, layers: readonly Layer[]): Measured[] =>
  layers.map(l => ({ ink: l.ink, min: l.min, b: behind(scene, l.box) }));

const readsAt = (tone: number, ms: readonly Measured[]) => ms.every(m => worstContrast(tone, m.ink, m.b) >= m.min);

const tonesOf = (ms: readonly Measured[]) => {
  const out: number[] = [];
  for (let i = 0; i <= STEPS; i++) if (readsAt(i / STEPS, ms)) out.push(i / STEPS);
  return out;
};

/** The readable part of the tone slider, in steps of 1/50: what the track leaves unshaded. */
export function readableTones(scene: Scene, layers: readonly Layer[]): number[] {
  return tonesOf(measure(scene, layers));
}

export type ToneChoice = {
  tone: number;
  /** The reader's tone was moved to keep the text readable (the editor says so). */
  moved: boolean;
  /** No tone reads: the better end is used, with a soft shadow under the text. */
  shadow: boolean;
  /** "Add some dim" is worth suggesting. */
  suggestDim: boolean;
  /** Each layer's ink as drawn: raised to 1 where its own ink read at no tone. */
  inks: number[];
};

/** §5's rules 1–4 and 7: the tone to draw with, and the inks to draw at. */
export function chooseTone(chosen: number | 'auto', scene: Scene, layers: readonly Layer[]): ToneChoice {
  const inks = layers.map(l => l.ink);
  let ms = measure(scene, layers);
  if (!tonesOf(ms).length) {
    ms = ms.map((m, i) => {
      if (m.ink < 1 && !tonesOf([m]).length) {
        inks[i] = 1;
        return { ...m, ink: 1 };
      }
      return m;
    });
  }
  const tones = tonesOf(ms);
  if (!tones.length) {
    // Rule 4. The end whose weakest layer comes nearest its threshold. The
    // shadow goes on whenever no tone reads (§5's test holds every such
    // card to it); `busy` decides how strong the card draws it.
    const margin = (t: number) => Math.min(...ms.map(m => worstContrast(t, m.ink, m.b) / m.min));
    return {
      tone: margin(1) >= margin(0) ? 1 : 0,
      moved: chosen !== 'auto',
      shadow: true,
      suggestDim: scene.dim < DIM_MAX,
      inks,
    };
  }
  if (chosen === 'auto') {
    return { tone: tones.includes(1) ? 1 : tones[0], moved: false, shadow: false, suggestDim: false, inks };
  }
  const t = clamp01(chosen);
  if (readsAt(t, ms)) return { tone: t, moved: false, shadow: false, suggestDim: false, inks };
  const nearest = tones.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a));
  return { tone: nearest, moved: true, shadow: false, suggestDim: false, inks };
}

/** The `min` for a kind of text. */
export const minFor = (kind: 'arabic' | 'body') => (kind === 'arabic' ? CONTRAST.arabic : CONTRAST.body);
