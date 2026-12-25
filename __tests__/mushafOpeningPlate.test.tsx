/**
 * The opening plate (pages 1 and 2): where it stands, what is in it, and that
 * the page under it is still the page — a tap, a held word and every other
 * riwayah answer as they do without it.
 */
import { readFileSync } from 'node:fs';
import React from 'react';
import { StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from '../jest/tree';
import {
  archPoints,
  insideArch,
  OpeningPlate,
  openingPlateGeometry,
  PLATE_ROWS,
  PLATE_TEXT_SHARE,
} from '../src/quran/mushafOpeningPlate';
import { getPageLayout, type MushafWord } from '../src/quran/mushafLayout';
import { pageFontSize, portraitPageScrolls } from '../src/quran/MushafTextPageSurface';
import { RIWAYAT } from '../src/quran/riwayat';
import MushafTextPage, { MUSHAF_LINE_HEIGHT_EM } from '../src/quran/MushafTextPage';
import { wordAtPoint } from '../src/quran/mushafHitTest';
import {
  FULLSCREEN_FOOTER_GAP,
  FULLSCREEN_HEADER,
  phonePageGeometry,
} from '../src/quran/phonePageGeometry';

/** Page boxes as the readers hand them over, dp. */
const BOXES: Array<[string, number, number]> = [
  ['phone', 403, 725],
  ['phone, the player open', 403, 655],
  ['phone, fullscreen', 403, 815],
  ['small phone', 352, 520],
  ['narrow phone', 312, 470],
  ['iPad upright', 566, 916],
  ['iPad spread', 497, 804],
  ['computer', 408, 660],
  ['laptop spread', 321, 520],
  ['a very wide window', 494, 800],
];

const colors = { accent: '#9AAFD3', heading: '#F2EFE6' };

describe('the plate stands where a whole page does', () => {
  it.each(BOXES)('%s', (_what, w, h) => {
    const g = openingPlateGeometry(w, h)!;
    expect(g).not.toBeNull();
    // Head, seven rows and foot are the box, and nothing over.
    expect(g.bodyTop + g.bodyHeight).toBeLessThan(g.footStar[1] - g.footStar[2]);
    expect(g.pitch * PLATE_ROWS).toBeCloseTo(g.bodyHeight, 6);
    expect(g.footStar[1] + g.footStar[2]).toBeLessThan(h);
    // The rows are never closer than the page font's own.
    for (const page of [1, 2]) {
      const size = pageFontSize(page, w, getPageLayout(page)!) * PLATE_TEXT_SHARE;
      expect(g.pitch).toBeGreaterThan(size * MUSHAF_LINE_HEIGHT_EM);
    }
  });

  it('and nowhere else: a wide box, a low one, or none', () => {
    expect(openingPlateGeometry(586, 330)).toBeNull();
    expect(openingPlateGeometry(400, 400)).toBeNull();
    expect(openingPlateGeometry(101, 164)).toBeNull();
    expect(openingPlateGeometry(0, 700)).toBeNull();
  });

  it.each(BOXES)('%s: in every riwayah, so opening the player does not take it away', (_what, w, h) => {
    for (const { id } of RIWAYAT) {
      for (const page of [1, 2]) {
        const at = { page, riwayah: id, textWidth: w };
        expect([id, page, portraitPageScrolls({ ...at, viewportHeight: h })]).toEqual([id, page, false]);
        // A split screen too low for a frame: the page scrolls, with its band.
        expect(portraitPageScrolls({ ...at, viewportHeight: 200 })).toBe(true);
      }
    }
    // The ordinary pages keep the rule they had.
    expect(portraitPageScrolls({ page: 3, textWidth: 352, viewportHeight: 520 })).toBe(true);
  });

  it('asked for by the readers only where nothing scrolls', () => {
    const phone = [readFileSync('src/quran/MushafPhoneReader.tsx', 'utf-8'), readFileSync('src/quran/PhonePageItem.tsx', 'utf-8')].join('\n');
    const spread = readFileSync('src/quran/MushafSpreadReader.tsx', 'utf-8');
    const tilawah = [readFileSync('src/screens/quran/TilawahScreen.tsx', 'utf-8'), readFileSync('src/screens/quran/tilawahParts.tsx', 'utf-8')].join('\n');
    expect(phone).toContain('openingPlate={!scrolls}');
    expect(spread).toMatch(/\n\s+openingPlate\n/);
    expect(tilawah).not.toContain('openingPlate');
  });
});

describe('the drawing', () => {
  it.each(BOXES)('%s: nothing touches the arch', (_what, w, h) => {
    const g = openingPlateGeometry(w, h)!;
    const arch = archPoints(g, 1);
    // The arch climbs from the wall to its point without turning back.
    for (let i = 1; i < arch.length; i++) {
      expect(arch[i][0]).toBeGreaterThanOrEqual(arch[i - 1][0]);
      expect(arch[i][1]).toBeLessThanOrEqual(arch[i - 1][1]);
    }
    expect(arch[arch.length - 1]).toEqual([w / 2, g.apex]);
    // The corner's khatim and its diamond, clear of it.
    const [sx, sy, r] = g.headStar;
    const clear = (x: number, y: number) =>
      Math.min(...arch.map(([ax, ay]) => Math.hypot(ax - x, ay - y)));
    expect(clear(sx, sy)).toBeGreaterThan(r * 1.5);
    expect(clear(sx + r + 22 * g.unit, 23 * g.unit)).toBeGreaterThan(8 * g.unit);
    // Room for the finial between its point and the frame.
    expect(g.apex).toBeGreaterThan(9 * g.unit);
    // The name's ink under the point, the text's first row under the name.
    expect(g.nameMiddle - g.nameSize * 0.93).toBeGreaterThan(g.apex);
    expect(g.nameMiddle + g.nameSize * 0.93).toBeLessThan(g.bodyTop);
  });

  it('has its hairline the same distance inside all the way, and joined', () => {
    const g = openingPlateGeometry(403, 725)!;
    const arch = archPoints(g, 1);
    const inner = insideArch(arch, 3.6, 403 / 2);
    expect(inner[inner.length - 1][0]).toBe(403 / 2);
    for (const [x, y] of inner.slice(2, -4)) {
      const d = Math.min(...arch.map(([ax, ay]) => Math.hypot(ax - x, ay - y)));
      expect(d).toBeGreaterThan(3.2);
      expect(d).toBeLessThan(4.4);
    }
  });

  it('names the surah, vocalised, and holds the page', () => {
    let tree!: ReactTestRenderer;
    const geometry = openingPlateGeometry(403, 725)!;
    act(() => {
      tree = create(
        <OpeningPlate geometry={geometry} surah={2} colors={colors} night>
          {null}
        </OpeningPlate>,
      );
    });
    const json = JSON.stringify(tree.toJSON());
    expect(json).toContain('سُورَةُ البَقَرَةِ');
    const outer = tree.root.findAll(n => n.props.testID === 'opening-plate')[0];
    expect(StyleSheet.flatten(outer.props.style)).toMatchObject({ width: 403, height: 725 });
  });
});

describe('the page under it', () => {
  const layout = getPageLayout(1)!;
  const geometry = { width: 340, fontSize: 24, lineHeight: 77, measureEm: 13.3, framed: true };

  it('leaves its own surah header out, and nothing else', () => {
    const lines = (headless: boolean) => {
      let tree!: ReactTestRenderer;
      act(() => {
        tree = create(
          <MushafTextPage
            page={1}
            width={340}
            lineHeight={77}
            fontFamily="QCF2001"
            headless={headless}
            colors={{ text: '#111', accent: '#00f', heading: '#00f', selection: '#ccc', muted: '#777', word: '#bbb' }}
          />,
        );
      });
      const json = JSON.stringify(tree.toJSON());
      return { band: json.includes('سُورَةُ'), last: json.includes('\ufc62'), first: json.includes('\ufc41') };
    };
    expect(lines(false)).toEqual({ band: true, last: true, first: true });
    expect(lines(true)).toEqual({ band: false, last: true, first: true });
  });

  it('finds the word under a held finger a row up, where it is drawn', () => {
    for (let line = 1; line < layout.lines.length; line++) {
      for (const x of [60, 170, 280]) {
        const withBand = wordAtPoint(layout, x, line * 77 + 40, geometry);
        const onPlate = wordAtPoint(layout, x, (line - 1) * 77 + 40, { ...geometry, headless: true });
        expect(onPlate).toEqual(withBand);
        expect((onPlate as MushafWord).isEnd).toBe(false);
      }
    }
    const headless = { ...geometry, headless: true };
    expect(wordAtPoint(layout, 170, -5, headless)).toBeNull();
    expect(wordAtPoint(layout, 170, PLATE_ROWS * 77 + 5, headless)).toBeNull();
  });
});

it('fullscreen leaves the page all the room it is drawn in', () => {
  // The strip as drawn: a 30dp button between the row's paddings, 12 and 8.
  // The page used to be 2dp taller than what was left, and lost its bottom rule.
  expect(FULLSCREEN_HEADER).toBeGreaterThanOrEqual(30 + 12 + 8);
  const g = phonePageGeometry({
    width: 411,
    height: 914,
    sideInset: 0,
    navPad: 0,
    listH: 880,
    headerReserve: FULLSCREEN_HEADER,
    footerGap: FULLSCREEN_FOOTER_GAP,
  })!;
  expect(g.viewportH).toBeLessThanOrEqual(880 - 50);
});
