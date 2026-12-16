/**
 * How a card's Arabic is set (Dec 2026): pause marks drawn, a short text
 * given larger type, and a few short ayat one to a line.
 */
import fs from 'fs';
import path from 'path';

jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Defs: 'Defs', Polygon: 'Polygon', RadialGradient: 'RadialGradient', Rect: 'Rect', Stop: 'Stop' }));

import { cardWords } from '../src/daily/card/CardView';
import { decide, GROW, GROW_FILL, growSteps, START_TYPE, typeSteps } from '../src/daily/card/fit';

const src = fs.readFileSync(path.join(__dirname, '..', 'src/daily/card/CardView.tsx'), 'utf8');

describe('a pause mark', () => {
  it('rides with the word it follows, which keeps its own place among the tokens', () => {
    // 29:69 — the mark after سُبُلَنَا is a token of its own in the text.
    const text = 'وَٱلَّذِينَ جَٰهَدُوا۟ فِينَا لَنَهْدِيَنَّهُمْ سُبُلَنَا ۚ وَإِنَّ ٱللَّهَ لَمَعَ ٱلْمُحْسِنِينَ';
    const words = cardWords(text);
    expect(words.map(w => w.w)).toContain('سُبُلَنَا ۚ');
    expect(words.some(w => /^[ۖ-ۭ]+$/.test(w.w))).toBe(false);
    // The video's timings count whitespace tokens: the word after the mark is token 6, not 5.
    expect(words.map(w => w.token)).toEqual([0, 1, 2, 3, 4, 6, 7, 8, 9]);
    // Nothing of the text is lost.
    expect(words.map(w => w.w).join(' ')).toBe(text);
  });

  it('with no word before it stands as it was, and plain text is untouched', () => {
    expect(cardWords('ۚ قُلْ')).toEqual([{ w: 'ۚ', token: 0 }, { w: 'قُلْ', token: 1 }]);
    expect(cardWords('  one  two ')).toEqual([{ w: 'one', token: 0 }, { w: 'two', token: 1 }]);
  });
});

describe('larger type for a short text', () => {
  const grown = growSteps();
  const steps = [...grown, ...typeSteps()];
  const fill = (v: number | undefined) => steps.map(() => v);

  it('is tried largest first, grows the Arabic most, and leaves the tafsir and credits alone', () => {
    expect(grown.map(t => t.arabic)).toEqual(GROW.map(f => Math.round(START_TYPE.arabic * f)));
    for (const t of grown) {
      expect(t.arabic / START_TYPE.arabic).toBeGreaterThan(t.translation / START_TYPE.translation);
      expect(t.translation).toBeGreaterThan(START_TYPE.translation);
      expect([t.tafsir, t.credits]).toEqual([START_TYPE.tafsir, START_TYPE.credits]);
    }
  });

  it('is taken only where the card is then no fuller than GROW_FILL of its room', () => {
    const room = 1000;
    expect(decide({ steps, room, whole: fill(room * GROW_FILL), main: [], hasTafsir: false, grown: grown.length })).toEqual({ kind: 'one', type: grown[0] });
    // Fits the room but would crowd it: the start sizes, as before.
    expect(decide({ steps, room, whole: fill(room * GROW_FILL + 1), main: [], hasTafsir: false, grown: grown.length })).toEqual({ kind: 'one', type: START_TYPE });
  });

  it('is never taken for a word wider than its row, which is measured as not fitting', () => {
    const whole = steps.map((_, i) => (i < 2 ? Infinity : 300));
    expect(decide({ steps, room: 1000, whole, main: [], hasTafsir: false, grown: grown.length })).toEqual({ kind: 'one', type: grown[2] });
    expect(src).toContain('used: tooWide ? Infinity : inner.h');
  });

  it('pages a tafsir from the start sizes, never from a grown one', () => {
    const whole = fill(5000);
    const main = steps.map(() => 500);
    expect(decide({ steps, room: 1000, whole, main, hasTafsir: true, grown: grown.length, paged: () => [[0, 5]] })).toEqual({ kind: 'pages', type: START_TYPE, tafsir: [[0, 5]] });
  });
});

describe('a few short ayat', () => {
  it('are set one to a line, and a long passage is not', () => {
    expect(src).toContain('content.arabic.length >= 2 && content.arabic.length <= AYAH_LINES_MAX && allWords.length <= AYAH_LINES_WORDS');
    expect(src).toContain("{ayahLines && x.mark && !last ? <View style={{ width: '100%', height: 0 }} /> : null}");
  });
});
