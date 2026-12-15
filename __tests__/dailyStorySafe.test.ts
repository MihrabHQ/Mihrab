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
});
