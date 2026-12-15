/**
 * §5 of docs/daily-cards-plan.md: the readability arithmetic.
 *
 * The matrix runs over SYNTHETIC backgrounds (flat, split, graded, noisy;
 * four scrim hues) until the reviewed manifest is committed; Phase B adds
 * every manifest image × crop to the same matrix (`MANIFEST` below).
 */
import { CARD_FORMATS, CONTRAST, DIM_MAX, INK, SCRIM_EDGE } from '../src/daily/constants';
import {
  behind,
  cellsUnder,
  chooseTone,
  textBlock,
  contrast,
  luminanceOf,
  over,
  readableTones,
  scrimAt,
  toneLuminance,
  worstContrast,
  type Background,
  type Box,
  type Layer,
  type Scene,
} from '../src/daily/card/readability';

const flat = (L: number, busy = 0): Background => ({
  lum: Array.from({ length: 8 }, () => Array(8).fill(L)),
  busy: Array.from({ length: 8 }, () => Array(8).fill(busy)),
  scrim: '#000000',
});

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const grid = (f: (r: number, c: number) => number) => Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => f(r, c)));

const BACKGROUNDS: [string, Background][] = [];
for (const L of [0, 0.02, 0.06, 0.12, 0.18, 0.25, 0.4, 0.6, 0.8, 1]) BACKGROUNDS.push([`flat ${L}`, flat(L)]);
const rand = seeded(7);
for (const scrim of ['#000000', '#141b2e', '#2b1d12', '#0f2116']) {
  BACKGROUNDS.push([`sky over dark land ${scrim}`, { lum: grid(r => (r < 4 ? 0.7 : 0.03)), busy: grid(r => (r < 4 ? 0.02 : 0.1)), scrim }]);
  BACKGROUNDS.push([`graded ${scrim}`, { lum: grid(r => r / 7), busy: grid(() => 0.03), scrim }]);
  BACKGROUNDS.push([`noisy ${scrim}`, { lum: grid(() => rand()), busy: grid(() => 0.05 + rand() * 0.2), scrim }]);
  BACKGROUNDS.push([`one bright cloud ${scrim}`, { lum: grid((r, c) => (r === 3 && c === 4 ? 0.95 : 0.05)), busy: grid(() => 0.04), scrim }]);
}

/** A card's text as CardView will place it: the Arabic, the translation, the credits. */
function layersFor(fmt: keyof typeof CARD_FORMATS) {
  const tall = CARD_FORMATS[fmt].h > CARD_FORMATS[fmt].w;
  const block: Box = tall ? { x: 0.1, y: 0.25, w: 0.8, h: 0.5 } : { x: 0.15, y: 0.18, w: 0.7, h: 0.6 };
  const layers: Layer[] = [
    { box: { ...block, h: block.h * 0.55 }, ink: INK.arabic, min: CONTRAST.arabic },
    { box: { ...block, y: block.y + block.h * 0.6, h: block.h * 0.3 }, ink: INK.translation, min: CONTRAST.body },
    { box: { x: block.x, y: 0.9, w: block.w, h: 0.05 }, ink: INK.credits, min: CONTRAST.body },
  ];
  // The scrim is shaped around EVERY text on the card, the credits too
  // (textBlock): shaped around the main text alone, the credits at the
  // foot sat under a weaker veil, and at the strongest dim a bright or
  // graded picture still left them unreadable at every tone.
  return { block: textBlock(layers.map(l => l.box)), layers };
}

/** An independent check: does this tone, at these inks, read everywhere? */
function readsEverywhere(scene: Scene, layers: Layer[], tone: number, inks: number[]) {
  return layers.every((l, i) => worstContrast(tone, inks[i], behind(scene, l.box)) >= l.min - 1e-9);
}

describe('the arithmetic', () => {
  it('measures luminance and contrast as WCAG does', () => {
    expect(luminanceOf('#ffffff')).toBeCloseTo(1, 6);
    expect(luminanceOf('#000000')).toBe(0);
    expect(contrast(1, 0)).toBeCloseTo(21, 6);
    expect(toneLuminance(0.5)).toBeCloseTo(luminanceOf('#808080'), 6);
  });

  it('blends on gamma-encoded values, as the platforms composite', () => {
    // 50 % black over white is #808080 on screen, not a luminance of 0.5.
    expect(over(0, 0.5, 1)).toBeCloseTo(luminanceOf('#7f7f7f'), 2);
  });

  it('shapes the scrim: full behind the text, SCRIM_EDGE of it at the farthest edge', () => {
    const block = { x: 0.25, y: 0.25, w: 0.5, h: 0.5 };
    expect(scrimAt(0.6, 3, 3, block)).toBeCloseTo(0.6, 6);
    const corner = scrimAt(0.6, 0, 0, block);
    expect(corner).toBeLessThan(0.6);
    expect(corner).toBeGreaterThanOrEqual(0.6 * SCRIM_EDGE - 1e-9);
  });

  it('counts the cells a box covers, and within the blur’s reach of it', () => {
    expect(cellsUnder({ x: 0, y: 0, w: 1, h: 1 })).toHaveLength(64);
    expect(cellsUnder({ x: 0.25, y: 0.25, w: 0.25, h: 0.125 })).toHaveLength(2);
    // One bright cell just right of the box: no blur, unseen; with blur, behind the text.
    const bg: Background = { lum: grid((r, c) => (r === 2 && c === 4 ? 1 : 0.02)), busy: grid(() => 0), scrim: '#000000' };
    const box = { x: 0.25, y: 0.25, w: 0.25, h: 0.125 };
    const scene = (blurPx: number): Scene => ({ bg, dim: 0, block: box, blurPx, card: { w: 1080, h: 1920 } });
    expect(behind(scene(0), box).brightest).toBeCloseTo(0.02, 6);
    expect(behind(scene(24), box).brightest).toBeCloseTo(1, 6);
  });

  it('takes the worst cell, never the average', () => {
    const bg: Background = { lum: grid((r, c) => (r === 3 && c === 4 ? 0.95 : 0.02)), busy: grid(() => 0), scrim: '#000000' };
    const box = { x: 0.1, y: 0.3, w: 0.8, h: 0.2 };
    const scene: Scene = { bg, dim: 0, block: box, blurPx: 0, card: { w: 1080, h: 1920 } };
    // White would read over the average; over the cloud it does not.
    expect(worstContrast(1, 1, behind(scene, box))).toBeLessThan(CONTRAST.body);
  });
});

describe('the rules', () => {
  const box = { x: 0.1, y: 0.3, w: 0.8, h: 0.3 };
  const card = { w: 1080, h: 1920 };
  const body = (ink = 1): Layer[] => [{ box, ink, min: CONTRAST.body }];

  it('1. follows the background: black on a bright picture, white once the dim allows', () => {
    const bright = flat(0.8);
    expect(chooseTone('auto', { bg: bright, dim: 0, block: box, blurPx: 0, card }, body()).tone).toBe(0);
    expect(chooseTone('auto', { bg: bright, dim: DIM_MAX, block: box, blurPx: 0, card }, body()).tone).toBe(1);
  });

  it('2. keeps the reader’s tone while it reads, and moves it to the nearest that does', () => {
    const dark: Scene = { bg: flat(0.02), dim: 0, block: box, blurPx: 0, card };
    expect(chooseTone(0.9, dark, body())).toMatchObject({ tone: 0.9, moved: false });
    const moved = chooseTone(0.2, dark, body());
    expect(moved.moved).toBe(true);
    expect(moved.tone).toBe(Math.min(...readableTones(dark, body())));
  });

  it('7. raises a reduced ink to full before giving up on a tone', () => {
    // At 0.179 both ends reach ~4.58 at full ink and neither does at 0.88.
    const mid: Scene = { bg: flat(0.179), dim: 0, block: box, blurPx: 0, card };
    expect(readableTones(mid, body(0.88))).toEqual([]);
    const c = chooseTone('auto', mid, body(0.88));
    expect(c.inks).toEqual([1]);
    expect(c.shadow).toBe(false);
  });

  it('4. where no tone reads, takes the better end, draws the shadow, and suggests dim', () => {
    const mid: Scene = { bg: flat(0.179, 0.2), dim: 0, block: box, blurPx: 0, card };
    const c = chooseTone('auto', mid, [{ box, ink: 1, min: 4.7 }]);
    expect(c.shadow).toBe(true);
    expect(c.suggestDim).toBe(true);
    expect([0, 1]).toContain(c.tone);
  });
});

describe('§5 matrix: every format × background × dim × blur × tone', () => {
  const tones: (number | 'auto')[] = ['auto', 0, 0.35, 0.65, 1];
  for (const fmt of Object.keys(CARD_FORMATS) as (keyof typeof CARD_FORMATS)[]) {
    it(`${fmt}: the chosen tone and inks read, or rule 4 applies with the shadow on`, () => {
      const { block, layers } = layersFor(fmt);
      let checked = 0;
      for (const [name, bg] of BACKGROUNDS) {
        for (let dim = 0; dim <= DIM_MAX + 1e-9; dim += 0.05) {
          for (const blurPx of [0, 24]) {
            const scene: Scene = { bg, dim, block, blurPx, card: CARD_FORMATS[fmt] };
            for (const t of tones) {
              const c = chooseTone(t, scene, layers);
              checked++;
              if (c.shadow) {
                // Truly nothing reads, even at full ink.
                const full = layers.map(l => ({ ...l, ink: 1 }));
                expect({ name, dim, blurPx, t, tones: readableTones(scene, full) }).toMatchObject({ tones: [] });
              } else {
                expect({ name, dim, blurPx, t, ok: readsEverywhere(scene, layers, c.tone, c.inks) }).toMatchObject({ ok: true });
              }
            }
          }
        }
      }
      expect(checked).toBeGreaterThan(1000);
    });
  }

  it('the strongest dim makes some tone readable on every background the matrix has', () => {
    const failing: string[] = [];
    for (const fmt of Object.keys(CARD_FORMATS) as (keyof typeof CARD_FORMATS)[]) {
      const { block, layers } = layersFor(fmt);
      for (const [name, bg] of BACKGROUNDS) {
        const scene: Scene = { bg, dim: DIM_MAX, block, blurPx: 0, card: CARD_FORMATS[fmt] };
        if (chooseTone('auto', scene, layers).shadow) failing.push(`${fmt} ${name}`);
      }
    }
    expect(failing).toEqual([]);
  });
});
