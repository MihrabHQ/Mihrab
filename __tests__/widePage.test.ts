/**
 * Today's wide page: a desktop window at every size, and a tablet on its
 * side (`src/screens/home/widePage.ts`).
 */
import { WIDE_HERO_MAX, WIDE_HERO_MIN, WIDE_MAX_WIDTH, dealCards, wideHeroHeight, widePage } from '../src/screens/home/widePage';

const TABLE = 308;

describe('the wide page', () => {
  it.each([
    // window, page height, columns beside, columns below, sky beside
    [390, 690, 0, 1, false],
    [600, 700, 0, 2, false],
    [900, 700, 1, 2, false],
    [1280, 690, 2, 3, false],
    [760, 500, 0, 2, true],
    [600, 500, 0, 2, false],
    [1000, 380, 0, 2, true],
    [1400, 380, 0, 3, true],
  ])('at %d by %d', (w, h, sides, below, beside) => {
    expect(widePage(w, h)).toMatchObject({ sides, below, beside });
  });

  it('is never wider than the window, zoomed or not, at any size', () => {
    for (let w = 320; w <= 4000; w += 20) {
      for (const h of [300, 560, 700, 900, 1400, 2000]) {
        const p = widePage(w, h);
        expect(p.width).toBeLessThanOrEqual(WIDE_MAX_WIDTH);
        expect(p.width * p.scale + p.gutter * 2).toBeLessThanOrEqual(w + 0.5);
        expect(p.scale).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('keeps the times in the window from 560 points of height up', () => {
    for (let w = 320; w <= 3000; w += 40) {
      for (let h = 560; h <= 1600; h += 20) {
        const p = widePage(w, h);
        expect(wideHeroHeight(p, TABLE, 700) + p.gap + TABLE).toBeLessThanOrEqual(p.room);
      }
    }
  });

  it('gives the sky what is left, and takes some back for taller cards', () => {
    const page = { room: 660, gap: 16 };
    expect(wideHeroHeight(page, TABLE)).toBe(336);
    expect(wideHeroHeight(page, TABLE, 340)).toBe(304);
    expect(wideHeroHeight(page, TABLE, 900)).toBe(250);
    expect(wideHeroHeight({ room: 2000, gap: 16 }, TABLE)).toBe(WIDE_HERO_MAX);
    expect(wideHeroHeight({ room: 400, gap: 16 }, TABLE)).toBe(WIDE_HERO_MIN);
  });
});

describe('the cards', () => {
  const c = (card: string, weight: number) => ({ card, weight });
  const cards = [c('quran', 70), c('ayah', 240), c('hadith', 130), c('log', 60)];

  it('go to the shortest column, in order, every one of them once', () => {
    expect(dealCards(cards, 2)).toEqual([['quran', 'hadith', 'log'], ['ayah']]);
    expect(dealCards(cards, 1)).toEqual([['quran', 'ayah', 'hadith', 'log']]);
    expect(dealCards([null, ...cards], 3).flat().sort()).toEqual(['ayah', 'hadith', 'log', 'quran']);
  });

  it('follow the times in their own column when the others are longer', () => {
    const log = c('log', 180);
    const all = [...cards.slice(0, 3), log];
    expect(dealCards(all, 2, 320)).toEqual([['log'], ['quran', 'ayah', 'hadith']]);
    expect(dealCards(all, 3, 320)).toEqual([[], ['quran', 'hadith', 'log'], ['ayah']]);
  });

  it('make no empty column', () => {
    expect(dealCards([c('quran', 70), null], 3)).toEqual([['quran']]);
  });
});
