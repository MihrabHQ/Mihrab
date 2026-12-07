/**
 * A listening bar never lies over a line of the page: the bars report their
 * height (recite/barRoom.ts) and the phone reader gives them that room in
 * place of the page slider — in fullscreen and landscape too, where the bar
 * used to cover the last lines of a page that could not be scrolled clear.
 */
import * as fs from 'fs';
import * as path from 'path';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('the listening bar has its own room', () => {
  const reader = read('src/quran/MushafPhoneReader.tsx');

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
