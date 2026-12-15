/**
 * The generated backgrounds (docs/daily-cards-plan.md §2.4, §5 rule 6):
 * measured as photos are, and held to the same readability rules.
 */
import { CARD_FORMATS, CONTRAST, DIM_MAX, INK } from '../src/daily/constants';
import { chooseTone, luminanceOf, textBlock, type Layer, type Scene } from '../src/daily/card/readability';
import { colorAt, GENERATED_BACKGROUNDS } from '../src/daily/generated';
import { BACKGROUND_CATEGORIES } from '../src/daily/pairing';

describe('the generated backgrounds', () => {
  it('are the six skies, four grounds and two patterns, with unique ids', () => {
    const kinds = GENERATED_BACKGROUNDS.map(b => b.kind);
    expect(kinds.filter(k => k === 'sky')).toHaveLength(6);
    expect(kinds.filter(k => k === 'gradient')).toHaveLength(4);
    expect(kinds.filter(k => k === 'pattern')).toHaveLength(2);
    expect(new Set(GENERATED_BACKGROUNDS.map(b => b.id)).size).toBe(GENERATED_BACKGROUNDS.length);
    for (const b of GENERATED_BACKGROUNDS) expect(BACKGROUND_CATEGORIES).toContain(b.category);
  });

  it('carry 8×8 measurements in range, and a scrim darker than anything in them', () => {
    for (const b of GENERATED_BACKGROUNDS) {
      expect(b.lum).toHaveLength(8);
      for (const row of [...b.lum, ...b.busy]) {
        expect(row).toHaveLength(8);
        for (const v of row) expect(v >= 0 && v <= 1).toBe(true);
      }
      const darkest = Math.min(...b.lum.flat());
      expect({ id: b.id, ok: luminanceOf(b.scrim) <= darkest + 1e-9 }).toEqual({ id: b.id, ok: true });
    }
  });

  it('measure a gradient as the renderer draws it: the top row near the top stop, the foot near the last', () => {
    const b = GENERATED_BACKGROUNDS.find(x => x.id === 'g-sand')!;
    expect(colorAt(b.stops, 0)).toBe('#e9dcc3');
    expect(colorAt(b.stops, 1)).toBe('#c9a77c');
    expect(b.lum[0][0]).toBeGreaterThan(b.lum[7][0]);
  });

  it('are readable at the strongest dim, and the §5 rule holds over them at every dim', () => {
    for (const fmt of Object.keys(CARD_FORMATS) as (keyof typeof CARD_FORMATS)[]) {
      const tall = CARD_FORMATS[fmt].h > CARD_FORMATS[fmt].w;
      const main = tall ? { x: 0.1, y: 0.25, w: 0.8, h: 0.5 } : { x: 0.15, y: 0.18, w: 0.7, h: 0.6 };
      const layers: Layer[] = [
        { box: { ...main, h: main.h * 0.55 }, ink: INK.arabic, min: CONTRAST.arabic },
        { box: { ...main, y: main.y + main.h * 0.6, h: main.h * 0.3 }, ink: INK.translation, min: CONTRAST.body },
        { box: { x: main.x, y: 0.9, w: main.w, h: 0.05 }, ink: INK.credits, min: CONTRAST.body },
      ];
      const block = textBlock(layers.map(l => l.box));
      for (const bg of GENERATED_BACKGROUNDS) {
        for (let dim = 0; dim <= DIM_MAX + 1e-9; dim += 0.05) {
          const scene: Scene = { bg, dim, block, blurPx: 0, card: CARD_FORMATS[fmt] };
          const c = chooseTone('auto', scene, layers);
          if (dim >= DIM_MAX - 1e-9) expect({ id: bg.id, fmt, shadow: c.shadow }).toEqual({ id: bg.id, fmt, shadow: false });
        }
        // Undimmed, every generated background is designed to read without the shadow.
        const plain = chooseTone('auto', { bg, dim: 0, block, blurPx: 0, card: CARD_FORMATS[fmt] }, layers);
        expect({ id: bg.id, fmt, shadow: plain.shadow }).toEqual({ id: bg.id, fmt, shadow: false });
      }
    }
  });
});
