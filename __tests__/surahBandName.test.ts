/**
 * How a surah opens: the band, the name in it, and the basmalah under it.
 *
 * - The name and the basmalah are centred by their INK, not the font's metric
 *   box (whose middle is 0.59 em above the baseline in Amiri Quran, far above
 *   where the letters sit), and stand on a line taller than that box: Android
 *   clips a text to a line height shorter than its font. The basmalah lost
 *   the kasra that ends ٱلرَّحِيمِ on every ordinary page that way.
 * - The band's ornament is never cut: every medallion is whole, clear of the
 *   cartouche's point and of the frame, at every shape a band takes.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import TestRenderer, { act } from 'react-test-renderer';
import {
  BAND_INK,
  BasmalahRow,
  SurahBandRow,
  surahBandGeometry,
  surahNameLift,
} from '../src/quran/mushafOrnaments';

const { names, basmalah } = require('../src/quran/data/surahNameInk.json') as {
  names: Array<[number, number, number]>;
  basmalah: [number, number];
};

const ASCENT_EM = 1.815;
const DESCENT_EM = 0.634;
const BOX_EM = ASCENT_EM + DESCENT_EM;
const boxMiddle = (1.815 - 0.634) / 2;
const colors = { accent: '#9AAFD3', heading: '#F2EFE6', text: '#E8E4DA' };

/** Bands as they are met: [width, height] in dp. */
const BANDS: Array<[string, number, number]> = [
  ['phone, ordinary page', 357, 41],
  ['phone, pages 1 and 2', 352, 78],
  ['phone on its side', 586, 63],
  ['narrow phone', 300, 36],
  ['iPad spread', 420, 48],
  ['iPad upright', 780, 88],
  ['iPad, pages 1 and 2', 640, 140],
  ['computer', 500, 56],
  ['flowing page, large text', 340, 78],
];

/** The text drawn by a row, and its style. */
function phrase(element: React.ReactElement) {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(element);
  });
  const text = tree.root.findAll(n => (n.type as unknown) === 'Text')[0];
  const style = StyleSheet.flatten(text.props.style) as {
    fontSize: number;
    lineHeight: number;
    height: number;
    flexShrink: number;
    transform: Array<{ translateY: number }>;
  };
  return { text: text.props.children as string, style };
}

describe('the name', () => {
  it('has a measurement for every surah', () => {
    expect(names).toHaveLength(114);
    for (const [bottom, top, width] of names) {
      expect(bottom).toBeLessThan(0);
      expect(top).toBeGreaterThan(0);
      expect(width).toBeGreaterThan(1);
    }
  });

  it('puts the ink’s middle where the metric box’s was', () => {
    for (let s = 1; s <= 114; s++) {
      const [bottom, top] = names[s - 1];
      expect((bottom + top) / 2 + surahNameLift(s)).toBeCloseTo(boxMiddle, 6);
    }
    expect(surahNameLift(0)).toBe(0);
    expect(surahNameLift(115)).toBe(0);
  });

  it.each(BANDS)('%s: every name is one size, with air above and below', (_what, w, h) => {
    const size = surahBandGeometry(w, h).nameSize;
    names.forEach(([bottom, top, width], i) => {
      const g = surahBandGeometry(w, h, i + 1);
      expect(g.nameSize).toBe(size);
      // clear of the cartouche's own hairline, marks and tails included
      expect((top - bottom) * size).toBeLessThanOrEqual((g.half - g.keyline) * 2 * 0.881);
      expect(width * size).toBeLessThanOrEqual(g.flat * 2 + 0.01);
    });
  });

  it.each(BANDS)('%s: the cartouche is made to the name, down to a minimum', (_what, w, h) => {
    const run = (s: number) => surahBandGeometry(w, h, s).flat;
    expect(run(50)).toBeLessThan(run(2)); // Qāf, al-Baqarah
    expect(run(2)).toBeLessThanOrEqual(run(77)); // al-Mursalāt, the widest
    // the same air beside a short name as beside a long one, or the minimum
    const least = Math.min(...names.map((_, i) => run(i + 1)));
    expect(least).toBeGreaterThan(h * 0.5);
  });

  it.each(BANDS)('%s: raised for the eye, its top marks still clear', (_what, w, h) => {
    names.forEach(([bottom, top], i) => {
      const g = surahBandGeometry(w, h, i + 1);
      const above = g.half - g.keyline - ((top - bottom) * g.nameSize) / 2 - g.nameRise;
      expect(g.nameRise).toBeGreaterThan(h * 0.01);
      expect(g.nameRise).toBeLessThanOrEqual(h * 0.022 + 1e-9);
      expect(above).toBeGreaterThan(h * 0.025);
    });
  });

  it('is the vocalised name, with the word sūrah', () => {
    const { text } = phrase(
      React.createElement(SurahBandRow, { surah: 112, width: 357, rowHeight: 44, colors }),
    );
    expect(text).toMatch(/^سُورَةُ /);
  });
});

describe('the ornament', () => {
  /** Every medallion whole: clear of the frame, of the point, of its diamonds. */
  const whole = (w: number, h: number, surah: number) => {
    const g = surahBandGeometry(w, h, surah);
    for (const x of g.medallions) {
      const inFromEdge = Math.min(x, w - x);
      if (inFromEdge - g.medallion <= g.field) return false;
      if (inFromEdge + g.medallion >= w / 2 - g.tip) return false;
      if (g.diamonds.some(d => Math.abs(d - x) <= g.medallion + g.diamond)) return false;
    }
    const middle = g.medallions.reduce((a, b) => a + b, 0) / g.medallions.length;
    return g.medallion < g.half && Math.abs(middle - w / 2) < 1e-6;
  };

  it.each(BANDS)('%s: whole medallions, for every surah', (_what, w, h) => {
    for (let s = 1; s <= 114; s++) {
      expect(surahBandGeometry(w, h, s).medallions.length).toBeGreaterThanOrEqual(2);
      expect([s, whole(w, h, s)]).toEqual([s, true]);
    }
  });

  it('is never cut at any width between a plate and a wide line', () => {
    for (let ratio = 4; ratio <= 14; ratio += 0.05) {
      for (const s of [2, 50, 77]) expect([ratio, s, whole(ratio * 50, 50, s)]).toEqual([ratio, s, true]);
    }
  });

  it('stays well under the frame, so the name is what is read', () => {
    expect(BAND_INK.field).toBeLessThanOrEqual(BAND_INK.frame * 0.65);
  });
});

it('leaves the basmalah bare: no rule, no star beside it', () => {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(
      React.createElement(BasmalahRow, { width: 357, rowHeight: 44, fontSize: 22, colors }),
    );
  });
  const drawn = JSON.stringify(tree.toJSON());
  expect(drawn).toContain('بِسْمِ ٱللَّهِ');
  expect(drawn).not.toMatch(/Svg|Path/);
});

it('leaves the band’s spare height mostly under it, over the basmalah’s marks', () => {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(
      React.createElement(SurahBandRow, { surah: 112, width: 357, rowHeight: 44, colors }),
    );
  });
  const views = tree.root.findAll(n => (n.type as unknown) === 'View');
  const row = StyleSheet.flatten(views[0].props.style);
  const band = StyleSheet.flatten(views[1].props.style);
  expect(row.height).toBe(44); // the page's own row: no line of a page moves
  const under = 44 - row.paddingTop - band.height;
  expect(row.paddingTop).toBeGreaterThan(0.5);
  expect(under).toBeGreaterThan(row.paddingTop * 2.5);
});

describe('no phrase is clipped', () => {
  type Row = [string, React.ReactElement, readonly number[], number];
  const rise = (surah: number) => {
    const g = surahBandGeometry(357, 44 * 0.9, surah);
    return g.nameRise / g.nameSize;
  };
  const rows: Row[] = [
    ...BANDS.map(([what, w, h]): Row => [
      `the basmalah, ${what}`,
      React.createElement(BasmalahRow, { width: w, rowHeight: h / 0.94, fontSize: h * 0.52, colors }),
      basmalah,
      0,
    ]),
    ...names.map((ink, i): Row => [
      `the name of surah ${i + 1}`,
      React.createElement(SurahBandRow, { surah: i + 1, width: 357, rowHeight: 44, colors }),
      ink,
      rise(i + 1),
    ]),
  ];
  it.each(rows)('%s: the line is taller than the font’s box, the ink centred', (_what, el, ink, raised) => {
    const { style } = phrase(el);
    expect(style.lineHeight).toBeGreaterThan(style.fontSize * BOX_EM);
    // and holds the marks themselves, which reach past the font's own box:
    // half of what the line adds goes above it, half below
    const spare = (style.lineHeight / style.fontSize - BOX_EM) / 2;
    expect(DESCENT_EM + spare).toBeGreaterThan(-ink[0] + 0.05);
    expect(ASCENT_EM + spare).toBeGreaterThan(ink[1] + 0.05);
    expect(style.height).toBe(style.lineHeight);
    expect(style.flexShrink).toBe(0);
    const lift = -style.transform[0].translateY / style.fontSize;
    expect((ink[0] + ink[1]) / 2 + lift - raised).toBeCloseTo(boxMiddle, 6);
  });
});
