/**
 * The ‹ › on a phone on its side, in fullscreen: centred between the
 * display's edge and the text, clear of a cutout, and not drawn at all
 * where the margin cannot hold them. See `landscapeTurnButtons`.
 */
import {
  landscapeTurnButtons,
  RAIL_H,
  RAIL_W,
  railPlaces,
  railStack,
  TALL_RAIL_H,
  TURN_BUTTON_H,
  TURN_BUTTON_W,
} from '../src/quran/landscapeTurnButtons';
import { classifySideCutout } from '../src/native/DisplayCutout';

describe('landscapeTurnButtons', () => {
  it('centres each button between the edge of the display and the text', () => {
    // No cutout: a 900-wide pager, a 600-wide column, 150 either side.
    const p = landscapeTurnButtons({ padLeft: 0, padRight: 0, pageWidth: 900, textWidth: 600 });
    expect(p.left).toBe(75 - TURN_BUTTON_W / 2);
    expect(p.right).toBe(75 - TURN_BUTTON_W / 2);
  });

  it('measures from the display edge, not the pager edge, when nothing is in the way', () => {
    // A 10dp pad is a cutout: the centre (80) is clear of it, so it stays.
    const p = landscapeTurnButtons({ padLeft: 10, padRight: 10, pageWidth: 880, textWidth: 580 });
    // Text edge at 10 + 150 = 160 from the display; centre 80; offset in
    // the pager = 80 - 20 - 10.
    expect(p.left).toBe(50);
    expect(p.right).toBe(50);
  });

  it('steps inward past a cutout rather than sit under the camera', () => {
    // An iPhone on its side: 62 of island inset, 53 of margin.
    const p = landscapeTurnButtons({ padLeft: 62, padRight: 62, pageWidth: 750, textWidth: 644 });
    const textEdge = 62 + 53;
    // The whole button is clear of the inset and of the text.
    expect(p.left).not.toBeNull();
    expect(p.left!).toBeGreaterThanOrEqual(0);
    expect(62 + p.left! + TURN_BUTTON_W).toBeLessThanOrEqual(textEdge);
  });

  it('draws no button where the margin cannot hold one', () => {
    const p = landscapeTurnButtons({ padLeft: 0, padRight: 0, pageWidth: 700, textWidth: 660 });
    expect(p).toEqual({ left: null, right: null });
  });

  it('places each side on its own when the paddings differ', () => {
    // A vertical bar on the right only.
    const p = landscapeTurnButtons({ padLeft: 0, padRight: 48, pageWidth: 852, textWidth: 600 });
    expect(p.left).toBe(126 / 2 - TURN_BUTTON_W / 2);
    expect(p.right).not.toBeNull();
    expect(48 + p.right! + TURN_BUTTON_W).toBeLessThanOrEqual(48 + 126);
  });

  it('keeps clear of a side camera that is not padded off', () => {
    // Fullscreen Android: no padding, but a 30dp hole at the left edge.
    const p = landscapeTurnButtons({
      padLeft: 0,
      padRight: 0,
      pageWidth: 900,
      textWidth: 600,
      cutoutLeft: 70,
    });
    expect(p.left!).toBeGreaterThanOrEqual(70);
    expect(p.right).toBe(75 - TURN_BUTTON_W / 2);
  });
});

describe('classifySideCutout', () => {
  it('finds a punch-hole camera at the middle of a side edge', () => {
    // A Pixel on its side: the hole from the top-middle, now on the left.
    const cut = classifySideCutout(
      { rects: [{ x: 0, y: 190, width: 36, height: 36 }] },
      915,
      412,
    );
    expect(cut).toEqual({ side: 'left', centreY: 208, depth: 36 });
  });

  it('finds it on the right edge too', () => {
    const cut = classifySideCutout(
      { rects: [{ x: 880, y: 190, width: 35, height: 36 }] },
      915,
      412,
    );
    expect(cut.side).toBe('right');
    expect(cut.depth).toBe(35);
  });

  it('ignores a camera in a corner and a phone without one', () => {
    expect(
      classifySideCutout({ rects: [{ x: 0, y: 10, width: 36, height: 36 }] }, 915, 412).side,
    ).toBe('none');
    expect(classifySideCutout({ rects: [] }, 915, 412).side).toBe('none');
    // Upright, a top-centre camera touches no side edge.
    expect(
      classifySideCutout({ rects: [{ x: 188, y: 0, width: 36, height: 36 }] }, 412, 915).side,
    ).toBe('none');
  });
});

describe("the player's bar in the right margin", () => {
  it.each([
    ['a Pixel', { padLeft: 0, padRight: 0, pageWidth: 952, textWidth: 683, cutoutRight: 48 }],
    ['an iPhone with the island', { padLeft: 62, padRight: 62, pageWidth: 750, textWidth: 643 }],
    ['an iPhone e', { padLeft: 47, padRight: 47, pageWidth: 750, textWidth: 624 }],
  ])('fits %s, clear of the text and the camera', (_, m) => {
    const { right } = landscapeTurnButtons({ ...m, buttonWidth: RAIL_W });
    expect(right).not.toBeNull();
    expect(right! + RAIL_W).toBeLessThan((m.pageWidth - m.textWidth) / 2);
    expect(m.padRight + right!).toBeGreaterThanOrEqual('cutoutRight' in m ? m.cutoutRight! : m.padRight);
  });

  it('is not put over the words of a narrow phone', () => {
    expect(landscapeTurnButtons({ padLeft: 0, padRight: 0, pageWidth: 640, textWidth: 576, buttonWidth: RAIL_W }).right).toBeNull();
  });

  it('stands under the top row, with the page button under it and inside the window', () => {
    for (const pagerH of [360, 369, 390, 402, 440]) {
      const s = railStack({ pagerH, header: 50 })!;
      expect(s.rail).toBeGreaterThanOrEqual(50);
      expect(s.button).toBeGreaterThan(s.rail + RAIL_H);
      expect(s.button + TURN_BUTTON_H).toBeLessThan(pagerH);
    }
    expect(railStack({ pagerH: 280, header: 50 })).toBeNull();
  });

  it('a review, with more buttons, has room in the same windows', () => {
    for (const pagerH of [336, 360, 390]) {
      const { tall } = railPlaces({ pagerH, header: 50 })!;
      expect(tall.rail).toBeGreaterThanOrEqual(50);
      expect(tall.button).toBeGreaterThan(tall.rail + TALL_RAIL_H);
      expect(tall.button + TURN_BUTTON_H).toBeLessThan(pagerH);
    }
  });
});
