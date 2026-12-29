/**
 * The Log in thirteen languages and at a large text size — what the
 * screenshots of 2026-12-02 showed cut or overlapping.
 */
import fs from 'fs';
import path from 'path';
import { sourceOf } from '../jest/sourceOf';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf-8');

describe("the Log's status chips", () => {
  it('share the row by their words and wrap before they cut', () => {
    const chip = read('src/components/ui/Chip.tsx');
    expect(chip).toMatch(/fit: \{ flexGrow: 1, flexShrink: 1, flexBasis: 'auto'/);
    // `flex: 1` and the fit style are never applied together.
    expect(chip).toContain('grow && !fit && styles.grow');
    expect(chip).toContain("numberOfLines={fit && label.trim().includes(' ') ? 2 : 1}");
    expect(chip).toContain('adjustsFontSizeToFit={fit}');
    const log = sourceOf('src/screens/LogScreen.tsx');
    expect(log).toMatch(/grow\s+half=\{wrapChips\}\s+fit\s+compact\s+label=\{t\(keyUnder\('journal\.statusShort'/);
  });
});

describe('the practice grid at a large text size', () => {
  const { stripRowHeight, ROW_LABEL_MAX_FONT_SCALE, CELL } = require('../src/practice/PracticeStrip');
  const { TYPE } = require('../src/theme/typography');

  it('keeps its rows as they were at the default size', () => {
    expect(stripRowHeight(1)).toBe(CELL + 3);
    expect(stripRowHeight(0.85)).toBe(CELL + 3);
    expect(stripRowHeight(NaN)).toBe(CELL + 3);
  });

  it('grows the rows with the labels, so the labels still grow and never overlap', () => {
    expect(ROW_LABEL_MAX_FONT_SCALE).toBeGreaterThan(1);
    for (const scale of [1.15, 1.3, 2]) {
      const label = TYPE.caption.fontSize * Math.min(scale, ROW_LABEL_MAX_FONT_SCALE);
      expect(stripRowHeight(scale)).toBeGreaterThanOrEqual(Math.ceil(label * 1.17));
    }
    expect(stripRowHeight(2)).toBe(stripRowHeight(ROW_LABEL_MAX_FONT_SCALE));
  });

  it('draws the labels and the cells on that one height', () => {
    const strip = read('src/practice/PracticeStrip.tsx');
    expect(strip).toContain('maxFontSizeMultiplier={ROW_LABEL_MAX_FONT_SCALE}');
    expect(strip).toContain('styles.labelCell, { height: row }');
    expect(strip.match(/styles\.cell,\s+sized\.cell,\s+cellGap,/g)).toHaveLength(4);
  });
});

describe('a stat tile without a caption', () => {
  it('gives its label the third line the others spend on theirs', () => {
    expect(read('src/components/ui/Tile.tsx')).toContain('numberOfLines={caption ? 2 : 3}');
  });
});
