/**
 * Where a dua's source is in the app, for its card to open: the ayah in
 * the muṣḥaf, or the hadith in the app's books.
 *
 * The number on a card is the one hadith are cited by, and the app's books
 * count their rows otherwise ("al-Bukhari 744" is the 702nd here), so a
 * hadith is never looked up by its number. `duaHadith.json` names the very
 * row, by the id the reader takes (`b:<book>:<place>`), and
 * `scripts/hadith/check-duas.ts` holds each to its text. A dua whose hadith
 * the library does not serve (docs/hadith-policy.md, §5) is not in it, and
 * its source is plain text.
 */
import type { Dua } from './duas';
import DUA_HADITH from './duaHadith.json';

export type DuaVerse = { surah: number; from: number; to: number };
export type DuaSourceLink = { kind: 'ayah'; verse: DuaVerse } | { kind: 'hadith'; id: string; cited: string };

/** The ayahs a source opens with: "Quran 3:191–194". */
export function verseOf(source: string): DuaVerse | null {
  const m = /^Quran (\d+):(\d+)(?:[–-](\d+))?/.exec(source);
  return m ? { surah: Number(m[1]), from: Number(m[2]), to: Number(m[3] ?? m[2]) } : null;
}

/** What a source calls the hadith of one book: "Jami at-Tirmidhi 3426". */
const CITED: Readonly<Record<string, RegExp>> = {
  bukhari: /Sahih al-Bukhari \d+/,
  muslim: /Sahih Muslim \d+/,
  abudawud: /Sunan Abi Dawud \d+/,
  tirmidhi: /Jami at-Tirmidhi \d+/,
  nasai: /Sunan an-Nasai \d+/,
  ibnmajah: /Sunan Ibn Majah \d+/,
  malik: /Muwatta Malik \d+/,
};

/** A hadith of the app's books, with what the card that opens it calls it. */
export function hadithLink(id: string, source: string): DuaSourceLink {
  return { kind: 'hadith', id, cited: CITED[id.split(':')[1] ?? '']?.exec(source)?.[0] ?? '' };
}

export function duaSourceLink(dua: Pick<Dua, 'id' | 'source'>): DuaSourceLink | null {
  const verse = verseOf(dua.source);
  if (verse) return { kind: 'ayah', verse };
  const id = (DUA_HADITH as Record<string, string>)[dua.id];
  if (!id) return null;
  return hadithLink(id, dua.source);
}
