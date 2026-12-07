/**
 * The muṣḥaf from memory blanks words in their places with BLANK_INK. The
 * tajweed font's colour layers ignore the text colour, so ink alone left the
 * coloured letters of hidden words on the page: both native line views must
 * leave such a word undrawn (its advance kept, so nothing moves).
 */
import { readFileSync } from 'fs';
import path from 'path';
import { BLANK_INK } from '../src/quran/recite/blankInk';

const read = (p: string) => readFileSync(path.join(__dirname, '..', p), 'utf8');

test('BLANK_INK is the alpha-1 ink the native views look for', () => {
  expect(BLANK_INK).toMatch(/^#[0-9a-f]{6}01$/i);
});

test('Android skips drawing a word whose ink is blank', () => {
  const kt = read('android/app/src/main/java/com/prayer_times/MushafLineView.kt');
  expect(kt).toMatch(/if \(line\.hasInk\[i\] && \(line\.inks\[i\] ushr 24\) <= 1\) continue/);
});

test('iOS measures a blank word but does not draw it', () => {
  const swift = read('ios/PrayerApp/MushafLine.swift');
  expect(swift).toContain('blank[i] = c.cgColor.alpha <= 1.5 / 255');
  expect(swift).toContain('guard let line = lines[i], !blank[i] else { continue }');
});
