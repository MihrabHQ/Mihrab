/**
 * A listening bar takes the page slider's strip at the strip's own height
 * (recite/pageBar.tsx), or floats where there is no strip: the page keeps its
 * box, and no line of it moves when listening begins or ends.
 */
import * as fs from 'fs';
import * as path from 'path';
import { sourceOf } from '../jest/sourceOf';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('the listening bar never resizes the page', () => {
  const readers = ['src/quran/MushafPhoneReader.tsx', 'src/quran/MushafSpreadReader.tsx'];

  it.each(readers)('%s: the strip where there is a slider, the pill where there is none', file => {
    const src = sourceOf(file);
    expect(src).toMatch(/<PageBarStrip [^>]*>\s*<MushafPageScrubber/);
    expect(src.split('<PageBarPill ').length - 1).toBe(1);
    // Nothing in a reader's layout asks whether a bar is up.
    expect(src).not.toMatch(/useReciteBarHeight|reciteBarRoom|useBar\(/);
  });

  it('the slider keeps its place, unseen, and the bar lies over it', () => {
    const src = read('src/quran/recite/pageBar.tsx');
    // Faded out under the bar (useEnterExit), and laid out all the while.
    expect(src).toContain('style={drawn ? { opacity: t.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 0, 0] }) } : null}');
    expect(src).toContain('[StyleSheet.absoluteFill, styles.row, styles.inStrip]');
    expect(src).toMatch(/pillWrap: \{ position: 'absolute'/);
  });

  it('no bar on the page reports a height for the reader to make room for', () => {
    for (const f of ['src/quran/recite/ayahsRecite.tsx', 'src/quran/recite/mushafReview.tsx', 'src/quran/recite/pageBar.tsx']) {
      expect(read(f)).not.toContain('onLayout');
    }
  });
});

/**
 * "Hide" on the muṣḥaf did nothing: the page worked out each word's ink and
 * the line then drew ink for the āyah medallions only.
 */
describe('the muṣḥaf from memory blanks words, not only medallions', () => {
  const page = read('src/quran/MushafTextPage.tsx');

  it('no line renderer keeps ink for the medallion alone', () => {
    expect(page).not.toContain('w.isEnd ? inkAt(piece.index) : null');
    expect(page.split('const medallion = inkAt(piece.index);').length - 1).toBe(2);
  });

  it('a medallion asks the word ink first, so one not reached stays blank under a reading marker', () => {
    expect(page).toContain('wordInk?.(w.surah, w.ayah, MEDALLION) ?? (endInk ? endInk(w.surah, w.ayah) : null)');
  });
});

/**
 * Hide did nothing in the āyah-by-āyah view on Android: a word given
 * `color: 'transparent'` is drawn in the ink around it, because the
 * platform's text reads colour 0 as "no colour set".
 */
describe('a blank word is blank on Android too', () => {
  it('the blank ink is a colour, not transparent', () => {
    const { BLANK_INK } = require('../src/quran/recite/blankInk');
    expect(BLANK_INK).not.toBe('transparent');
    expect(BLANK_INK).toMatch(/^#[0-9a-f]{6}01$/i);
  });

  it.each(['src/quran/recite/ayahsRecite.tsx', 'src/screens/quran/HifzTestScreen.tsx'])('%s draws hidden text in it', file => {
    const src = read(file);
    expect(src).toContain('color: BLANK_INK');
    expect(src).not.toMatch(/color: 'transparent'/);
  });
});

describe('the āyah list follows a recitation', () => {
  const screen = sourceOf('src/screens/quran/TranslationSurahScreen.tsx');

  it('a Hifz review that listens is followed as the header listening is', () => {
    expect(screen).toContain('const reciteAyah = recite.cursor?.ayah ?? listenAyah;');
    expect(screen).toMatch(/listen\.active && listen\.snap\?\.phase === 'listening' && listen\.snap\.cursor\?\.surah === surahNumber/);
  });

  it("the list's own scroll is not taken for the hand", () => {
    expect(screen).toContain('takeOver(Date.now() - followScrolledAt.current > FOLLOW_SCROLL_MS);');
    expect(screen.split('followScrolledAt.current = Date.now();').length - 1).toBe(2);
    expect(screen).toContain('onScrollBeginDrag={onDragBegin}');
    expect(screen).not.toContain('onScrollBeginDrag={takeOver}');
  });
});

/**
 * A tap on the āyah being recited from memory shows it; again hides it — on
 * the muṣḥaf, in the verse list and in a Hifz review alike.
 */
describe('the āyah being recited, tapped, in each view', () => {
  const hand = read('src/quran/recite/ayahsRecite.tsx');
  const list = sourceOf('src/screens/quran/TranslationSurahScreen.tsx');

  it('the muṣḥaf: the āyah being recited is shown or hidden; any other is the place', () => {
    expect(hand).toMatch(/if \(here && where\.hidden === true\) session\.toggleAyahShown\(surah, ayah\);\s*else session\.placeAt\(surah, ayah\);/);
  });

  it('a review on the page: its own āyah only, and never the sheet', () => {
    expect(hand).toMatch(/if \(where\.kind === 'review'\) \{[\s\S]*?if \(here\) session\.toggleAyahShown\(surah, ayah\);\s*return true;/);
  });

  it('the verse list: the same hand, in place of the sheet while it listens', () => {
    expect(hand).toMatch(/if \(here && s\.where\.hidden\) session\.toggleAyahShown\(surah, ayah\);\s*else session\.placeAt\(surah, ayah\);/);
    // The session as it is now: a card's closure can be from before listening began.
    expect(hand).toMatch(/export function tapAyahsReciteAt[\s\S]*?const s = session\?\.getSnapshot\(\);/);
    expect(list).toContain('if (reciteOn && tapAyahsReciteAt(surahNumber, ayah)) return;');
  });

  it('a Hifz review in the list: shown, and tapped again, hidden again', () => {
    expect(list).toMatch(/if \(inReview\) \{[\s\S]*?next\.delete\(head\);[\s\S]*?listen\.tapShown\(head\);\s*return;/);
  });

  it('what listening hides carries no "Tap to reveal"', () => {
    expect(list.split('maskByRecite ? null : (').length - 1).toBe(2);
  });
});
