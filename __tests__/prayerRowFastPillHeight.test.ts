/**
 * Maghrib's row is the same height with the fast's pill as without it.
 *
 * In Ramadan the pill is on today's row and the days before, and not on
 * the days to come. It was taller than the row's line of text, so those
 * days' tables stood 3 dp taller (256.76 against 253.71 on the emulator,
 * 2026-12-16): the day pager is held to the height of the day on show, the
 * hero fills what it leaves, and paging from today to tomorrow moved every
 * row.
 *
 * It was then put in a box the height of the line — a height that does not
 * grow with the text size, so at a large one the box cut the pill's lower
 * edge off. The pill is now simply shorter than the line, at every size.
 */
import fs from 'fs';
import path from 'path';
import { TYPE, labelLineHeight } from '../src/theme/typography';

const read = (f: string) => fs.readFileSync(path.join(__dirname, '../src/screens/home', f), 'utf8');
const row = read('PrayerRow.tsx');
const pill = read('FastCheck.tsx');

describe('the fast pill on Maghrib', () => {
  it('is shorter than the name\'s line: its text line and its border, no padding', () => {
    expect(pill).toMatch(/paddingVertical: 0,/);
    expect(pill).toMatch(/borderWidth: 1,/);
    expect(pill).toContain("typeStyle('footnote')");
    const pillHeight = TYPE.footnote.lineHeight + 2;
    expect(pillHeight).toBeLessThan(labelLineHeight(TYPE.title3.fontSize));
  });

  it('grows with the text size by the same cap as the name', () => {
    expect(pill).toContain('maxFontSizeMultiplier={TABULAR_MAX_FONT_SCALE}');
    expect(row).toMatch(/styles\.name,[\s\S]{0,400}maxFontSizeMultiplier=\{TABULAR_MAX_FONT_SCALE\}/);
  });

  it('is on the name\'s line once, and not in a box of fixed height', () => {
    expect(row.match(/<FastCheck /g)).toHaveLength(1);
    expect(row).not.toMatch(/<View style=\{styles\.lineBox\}>\s*<FastCheck /);
  });
});
