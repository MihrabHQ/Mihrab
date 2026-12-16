/**
 * The card's Arabic is never cut by its own word boxes (29:69, Dec 2026).
 *
 * Each word is a Text of its own (the video lights them one by one), and
 * Android clips a Text to its box. The muṣḥaf faces draw below the descent
 * they declare, so the tails of ن, ع and م and the kasras under them were
 * cut flat on every row of a saved card. Held here: each word's box has
 * room for its ink, pulled back by the same margin so the layout is what
 * it was, and the rectangle the video lights is the word's without it.
 */
import fs from 'fs';
import path from 'path';

const src = fs.readFileSync(path.join(__dirname, '..', 'src/daily/card/CardView.tsx'), 'utf8');

describe('a word on the card', () => {
  it('has room above and below for its ink, and moves nothing by it', () => {
    expect(src).toContain('const inkRoom = arabicSize * 0.5;');
    expect(src).toContain('paddingVertical: inkRoom, marginVertical: -inkRoom');
  });

  it('reports its own rectangle to the video, without that room', () => {
    expect(src).toContain('{ ...r, y: r.y + inkRoom, h: Math.max(0, r.h - 2 * inkRoom) }');
  });
});
