/**
 * The tapped word, from the muṣḥaf page to the āyah sheet
 * (docs/quran-word-study-plan.md §5.2, as the maintainer chose it on
 * 2026-12-03): a tap on a word still opens its āyah, for everyone. The
 * word travels with it, and the sheet opens on that word — its card
 * showing — only when the reader keeps the Words tab open; only on the
 * āyah it belongs to; and only with the set on the device.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { tappedWordPosition } from '../src/quran/MushafTextPageSurface';
import type { MushafWord } from '../src/quran/mushafLayout';

const read = (f: string) => readFileSync(path.join(__dirname, '..', 'src', 'quran', f), 'utf8');
const word = (position: number, isEnd = false) =>
  ({ surah: 1, ayah: 5, position, isEnd, text: '', advance: 1 }) as unknown as MushafWord;

describe('the page', () => {
  it('passes the tapped word’s position, and none for the medallion', () => {
    expect(tappedWordPosition(word(2))).toBe(2);
    expect(tappedWordPosition(word(5, true))).toBeUndefined();
    expect(tappedWordPosition(undefined)).toBeUndefined();
  });

  it('passes it on a tap and on a long press alike', () => {
    const surface = read('MushafTextPageSurface.tsx');
    expect(surface).toContain('word == null ? onWordPress?.(ref, page) : onWordPress?.(ref, page, word)');
    expect(surface).toContain('word == null ? onWordLongPress?.(ref, page) : onWordLongPress?.(ref, page, word)');
    expect(surface.match(/const word = tappedWordPosition\(w\);/g)).toHaveLength(2);
  });
});

describe('the readers', () => {
  it('keep the word with the selection', () => {
    const core = read('mushafReaderCore.tsx');
    expect(core).toContain('export type AyahSelection = AyahRef & { page: number; word?: number; wordAsked?: boolean };');
    expect(core).toMatch(/openSelection = useCallback\(\(ref: AyahRef, page: number, word\?: number, wordAsked\?: boolean\)/);
  });

  it.each(['MushafPhoneReader.tsx', 'MushafSpreadReader.tsx'])('%s hands it to the sheet', file => {
    expect(read(file)).toContain('word={core.sheetSelected.word}');
    expect(read(file)).toContain('wordAsked={core.sheetSelected.wordAsked}');
  });
});

describe('the sheet', () => {
  const sheet = read('mushaf/AyahActionSheet.tsx');

  it('opens on the word only with the Words tab open, the set here, on its own āyah', () => {
    expect(sheet).toContain(
      "if (!visible || openedWord == null || !(panel === 'words' || openedWordAsked) || !studyReady) return;",
    );
    expect(sheet).toContain('if (surah !== openedSurah || ayah !== openedAyah) return;');
    expect(sheet).toContain('setStudyWord(openedWord);');
  });

  it('after the reset that clears a word on each āyah and each opening', () => {
    // Effects run in the order written: the other way round, the reset would
    // undo the word on a sheet reopened on the same āyah.
    expect(sheet.indexOf('setStudyWord(openedWord);')).toBeGreaterThan(sheet.indexOf('setStudyWord(null);'));
  });
});
