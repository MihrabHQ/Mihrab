/**
 * Story-safe bands (docs/daily-cards-plan.md §4.6, D32): 9:16 only, and the
 * same on both sides.
 */
import { CARD_FORMATS, STORY_SAFE } from '../src/daily/constants';
import { cardMargins } from '../src/daily/card/CardView';

describe('cardMargins', () => {
  it('keeps a 9:16 card clear of the story apps’ bars, on both sides', () => {
    const f = CARD_FORMATS['9:16'];
    expect(cardMargins(f.w, f.h)).toEqual({ side: STORY_SAFE.side, top: STORY_SAFE.top, foot: STORY_SAFE.bottom });
  });

  it('leaves the other formats as they were', () => {
    for (const k of ['4:5', '1:1', '16:9'] as const) {
      const f = CARD_FORMATS[k];
      expect(cardMargins(f.w, f.h)).toEqual({ side: 0.08, top: 0.08, foot: 0.04 });
    }
  });

  it('holds at any size the card is laid out at, not only the export pixels', () => {
    expect(cardMargins(1080 / 2.625, 1920 / 2.625).side).toBe(STORY_SAFE.side);
  });

  // Half the arch's width at a height, both as fractions of the picture, as
  // measured on assets/backgrounds/standard/m-niche-{p,l}.webp.
  const ARCH = {
    p: [[0.24, 0.305], [0.27, 0.332], [0.3, 0.355], [0.33, 0.369], [0.39, 0.382]],
    l: [[0.33, 0.18], [0.36, 0.189], [0.39, 0.197], [0.45, 0.209], [0.54, 0.22]],
  } as const;

  it('on the niche, the first line under the name is inside the arch, in every shape', () => {
    for (const k of ['9:16', '4:5', '1:1', '16:9'] as const) {
      const f = CARD_FORMATS[k];
      const m = cardMargins(f.w, f.h, true);
      const wide = f.w > f.h;
      const pic = wide ? { w: 1920, h: 1080 } : { w: 1080, h: 1920 };
      // The picture covers the card from its middle: the card's height is this much of it.
      const shown = (f.h / f.w) * (pic.w / pic.h);
      // The surah's name stands first, at 0.9 of the Arabic's size and 1.3 of that in height.
      const line = m.top + (72 * 1.3) / f.h;
      const at = (1 - shown) / 2 + line * shown;
      const rows = ARCH[wide ? 'l' : 'p'];
      const half = [...rows].reverse().find(([y]) => y <= at + 0.015)?.[1] ?? 0;
      expect({ k, inside: 0.5 - m.side <= half + 0.001 }).toEqual({ k, inside: true });
    }
  });
});
