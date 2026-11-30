/**
 * The muṣḥaf's page rail does not follow the phone's direction, or the
 * app language's.
 *
 * Reported 2026-11-30: touch one end of the rail and it goes to the other.
 * On a phone that is itself right-to-left (`I18nManager.isRTL` — the
 * system, or the app's own language in Android's settings, set to Arabic
 * or Urdu) React Native lays `left` out as `start`, from the right edge,
 * while a touch's `locationX` is still counted from the left: the rail
 * drew its knob, its juz ticks and its readout mirrored and read the
 * finger unmirrored. Seen on an emulator with the app set to Arabic: a
 * tap at the right end chose page 62 and drew the knob at the left. An
 * English phone with the app in Arabic never showed it.
 *
 * The rail is the book's: page 1 at the right end on every phone, as the
 * pager is pinned (`listLayoutLtr.test.ts`). The cure is one style on the
 * rail's outermost view, and a native layout is not something a Jest run
 * performs — so what is held here is that the style is there, and that
 * the rail is still built from the pair it reconciles.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { fractionForPage, pageForFraction } from '../src/quran/mushafRail';

const source = readFileSync(path.join(__dirname, '..', 'src', 'quran', 'MushafPageScrubber.tsx'), 'utf8');

describe('the page rail, whichever way the phone reads', () => {
  it('is pinned left-to-right at its outermost view, so everything in it shares one meaning of "left"', () => {
    expect(source).toMatch(/const styles = StyleSheet\.create\(\{\s*wrap: \{[^}]*direction: 'ltr',/);
    expect(source).toMatch(/<View style=\{styles\.wrap\}>/);
  });

  it('draws by `left` and reads the finger by `locationX` — the pair the pin keeps in step', () => {
    expect(source).toMatch(/left: Math\.max\(0, Math\.min\(width - KNOB, knobCenter - KNOB \/ 2\)\)/);
    expect(source).toMatch(/grabX: e\.nativeEvent\.locationX/);
    // Nothing in the rail is positioned by a logical edge, which WOULD follow the phone.
    expect(source).not.toMatch(/\b(start|end|right):\s*(Math|bubble|knob|width)/);
    // And it never asks which way the phone reads: it does not need to know.
    expect(source).not.toMatch(/import \{[^}]*\bI18nManager\b/);
  });

  it('runs like the book: page 1 at the right end, the last page at the left', () => {
    expect(fractionForPage(1, 604)).toBeGreaterThan(fractionForPage(604, 604));
    expect(pageForFraction(1, 604)).toBe(1);
    expect(pageForFraction(0, 604)).toBe(604);
  });
});
