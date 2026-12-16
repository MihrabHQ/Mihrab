/**
 * Maghrib's row is the same height with the fast's pill as without it.
 *
 * In Ramadan the pill is on today's row and the days before, and not on
 * the days to come. It is taller than the row's line of text, so those
 * days' tables stood 3 dp taller (256.76 against 253.71 on the emulator,
 * 2026-12-16): the day pager is held to the height of the day on show, the
 * hero fills what it leaves, and paging from today to tomorrow moved every
 * row. The pill sits in the line's own box, as the check and the bell do.
 */
import fs from 'fs';
import path from 'path';

const row = fs.readFileSync(path.join(__dirname, '../src/screens/home/PrayerRow.tsx'), 'utf8');

describe('the fast pill on Maghrib', () => {
  it('sits in a box the height of the line', () => {
    expect(row).toMatch(/<View style=\{styles\.lineBox\}>\s*<FastCheck /);
    // …and nowhere outside one.
    expect(row.match(/<FastCheck /g)).toHaveLength(1);
  });

  it('that box is the line\'s height, centred, whatever is in it', () => {
    expect(row).toMatch(/lineBox: \{\s*height: labelLineHeight\(TYPE\.title3\.fontSize\),\s*justifyContent: 'center',\s*\}/);
  });
});
