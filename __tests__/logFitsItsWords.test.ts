/**
 * The Log in thirteen languages and at a large text size — what the
 * screenshots of 2026-12-02 showed cut or overlapping.
 */
import fs from 'fs';
import path from 'path';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf-8');

describe("the Log's status chips", () => {
  it('share the row by their words and wrap before they cut', () => {
    const chip = read('src/components/ui/Chip.tsx');
    expect(chip).toMatch(/fit: \{ flexGrow: 1, flexShrink: 1, flexBasis: 'auto'/);
    // `flex: 1` and the fit style are never applied together.
    expect(chip).toContain('grow && !fit && styles.grow');
    expect(chip).toContain("numberOfLines={fit && label.trim().includes(' ') ? 2 : 1}");
    expect(chip).toContain('adjustsFontSizeToFit={fit}');
    const log = read('src/screens/LogScreen.tsx');
    expect(log).toMatch(/grow\s+fit\s+compact\s+label=\{t\(`journal\.statusShort\./);
  });
});

describe('the practice grid at a large text size', () => {
  it('caps its row labels at the height of a row', () => {
    const strip = read('src/practice/PracticeStrip.tsx');
    expect(strip).toContain('export const ROW_LABEL_MAX_FONT_SCALE = 1;');
    expect(strip).toContain('maxFontSizeMultiplier={ROW_LABEL_MAX_FONT_SCALE}');
  });
});

describe('a stat tile without a caption', () => {
  it('gives its label the third line the others spend on theirs', () => {
    expect(read('src/components/ui/Tile.tsx')).toContain('numberOfLines={caption ? 2 : 3}');
  });
});
