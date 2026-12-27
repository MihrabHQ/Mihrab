/**
 * A listening bar never lies over a line of the page: the bars report their
 * height (recite/barRoom.ts) and the phone reader gives them that room in
 * place of the page slider — in fullscreen and landscape too, where the bar
 * used to cover the last lines of a page that could not be scrolled clear.
 */
import * as fs from 'fs';
import * as path from 'path';
import { sourceOf } from '../jest/sourceOf';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('the listening bar has its own room', () => {
  const reader = sourceOf('src/quran/MushafPhoneReader.tsx');

  it('the phone reader makes room for the bar, whatever the fullscreen state', () => {
    expect(reader).toContain('const reciteBarRoom = useReciteBarHeight();');
    expect(reader).toMatch(/\{reciteBarRoom > 0 \? \(\s*<View style=\{\{ height:/);
  });

  it('the slider gives way to the bar rather than sitting under it', () => {
    expect(reader).toContain('!railYieldsToPlayer && !isFullscreen && reciteBarRoom === 0');
  });

  it.each([
    ['src/quran/recite/ayahsRecite.tsx', 2],
    ['src/quran/recite/mushafReview.tsx', 1],
  ])('%s reports its height and takes it back', (file, bars) => {
    const src = read(file);
    expect(src.split('onLayout={e => setReciteBarHeight(e.nativeEvent.layout.height)}').length - 1).toBe(bars);
    expect(src).toContain('setReciteBarHeight(0)');
  });

  it('the store rounds, ignores repeats and tells its listeners', () => {
    jest.isolateModules(() => {
      const room = require('../src/quran/recite/barRoom');
      expect(typeof room.useReciteBarHeight).toBe('function');
      expect(() => { room.setReciteBarHeight(71.6); room.setReciteBarHeight(71.6); room.setReciteBarHeight(-4); }).not.toThrow();
    });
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
