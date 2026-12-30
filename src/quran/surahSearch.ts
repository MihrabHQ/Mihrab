/**
 * The surahs a search means: by number, by name however it is spelt
 * ("yaseen", "Bakara", "البقره", "аль-Бакара") or misspelt, and by what the
 * name means, in any language of the app.
 */
import { buildFindSearch, searchThings, type FindSearch } from '../search/match';
import { SURAHS, type SurahIndex } from './quran';
import { allSurahMeanings, surahMeaning } from './surahName';

let search: FindSearch | null = null;

/** A surah's names, for a search over more than surahs too. */
export function surahNames(s: SurahIndex): string {
  const latin = (name: string) => name.replace(/[^A-Za-z]/g, '');
  return `surah ${s.number} ${s.romanized} ${latin(s.romanized)} ${latin(s.romanized.replace(/^A[a-z]{1,2}-/, ''))} ${s.arabic} ${s.english}`;
}

export function searchSurahs(query: string): readonly SurahIndex[] {
  const q = query.trim().toLowerCase();
  if (!q) return SURAHS;
  // The letters as typed, in the list's own order, while there are any.
  const plain = SURAHS.filter(
    s =>
      s.romanized.toLowerCase().includes(q) ||
      s.english.toLowerCase().includes(q) ||
      surahMeaning(s).toLowerCase().includes(q) ||
      s.arabic.includes(query.trim()) ||
      String(s.number) === q,
  );
  if (plain.length) return plain;
  search ??= buildFindSearch(SURAHS.map(s => [{ text: surahNames(s).replace(/^surah /, ''), weight: 1 }, ...allSurahMeanings(s.number).map(text => ({ text, weight: 0.85 }))]));
  const found = [...searchThings(search, query)].sort((a, b) => b[1] - a[1]);
  const enough = (found[0]?.[1] ?? 0) * 0.6;
  return found.filter(([, score]) => score >= enough).flatMap(([at]) => SURAHS[at] ?? []);
}
