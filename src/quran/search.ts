/**
 * Quran search — QR-22 (docs/quran-reader-plan.md).
 *
 * Diacritic-insensitive Arabic search + translation search over the
 * bundled corpus. No persisted index: a normalized in-memory cache is
 * built lazily (one pass over the 114 surah JSONs, ~6 MB of text) and
 * a linear scan answers queries in a few ms on-device. The cache
 * builds chunked so the UI thread never blocks for long.
 */
import { toOrdinarySpelling } from './ordinarySpelling';
import { loadSurah, SURAHS } from './quran';
import { getSurahTranslation, type QuranTranslationId } from './translations';

export type QuranSearchResult = {
  surah: number;
  ayah: number;
  /** Original Arabic ayah text. */
  arabic: string;
  /** Translation snippet in the active edition ('' for Arabic-only hits). */
  translation: string;
  /** Which field matched. */
  matched: 'arabic' | 'translation';
};

/**
 * Fold Arabic text for matching: mushaf spelling to ordinary spelling
 * (العلمين → العالمين, الصلوة → الصلاة), strip tashkeel + Quranic
 * annotation marks, tatweel; normalize alef/hamza forms, alef maqsura,
 * ta marbuta; one space between words, so a pause mark stripped from
 * between two words does not leave a double space a query cannot match.
 * Exported for tests.
 */
export function normalizeArabic(text: string): string {
  return (
    toOrdinarySpelling(text)
      // Tashkeel + Quranic annotation ranges.
      .replace(/[ً-ٰٟۖ-ۭؐ-ؚ]/g, '')
      // Tatweel.
      .replace(/ـ/g, '')
      // Alef variants (incl. wasla) → bare alef.
      .replace(/[آأإٱ]/g, 'ا')
      // Alef maqsura → ya.
      .replace(/ى/g, 'ي')
      // Ta marbuta → ha.
      .replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase()
  );
}

type CorpusEntry = {
  surah: number;
  ayah: number;
  arabic: string;
  normalized: string;
};

let corpus: CorpusEntry[] | null = null;
let building: Promise<CorpusEntry[]> | null = null;

async function buildCorpus(): Promise<CorpusEntry[]> {
  const entries: CorpusEntry[] = [];
  for (const s of SURAHS) {
    const loaded = await loadSurah(s.number);
    if (!loaded) continue;
    loaded.arabic.forEach((text, i) => {
      entries.push({
        surah: s.number,
        ayah: i + 1,
        arabic: text,
        normalized: normalizeArabic(text),
      });
    });
    // Yield between surahs so a foreground animation never stutters.
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  }
  return entries;
}

export function ensureSearchCorpus(): Promise<CorpusEntry[]> {
  if (corpus) return Promise.resolve(corpus);
  if (building) return building;
  building = buildCorpus().then(c => {
    corpus = c;
    return c;
  });
  return building;
}

/** As many as a search answers with: a word that is in more is said to be. */
export const SEARCH_LIMIT = 50;

/**
 * Search Arabic (normalized) and the active translation edition.
 * Returns up to `limit` results, Arabic matches first in mushaf order.
 */
export async function searchQuran(
  query: string,
  edition: QuranTranslationId,
  limit = SEARCH_LIMIT,
): Promise<QuranSearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const results: QuranSearchResult[] = [];

  const hasArabic = /[؀-ۿ]/.test(q);
  if (hasArabic) {
    const entries = await ensureSearchCorpus();
    const nq = normalizeArabic(q);
    for (const e of entries) {
      if (e.normalized.includes(nq)) {
        results.push({
          surah: e.surah,
          ayah: e.ayah,
          arabic: e.arabic,
          translation: '',
          matched: 'arabic',
        });
        if (results.length >= limit) return results;
      }
    }
    if (results.length) return results;
    // Nothing in the Quran's own words. An Urdu reader's words are in the
    // same letters, and may be the translation's.
  }

  // The translation, surah by surah. The Arabic index is not built for it —
  // six megabytes read and folded before the first answer to a word it
  // cannot hold; the Arabic shown beside a hit is its own surah's.
  const lq = q.toLowerCase();
  for (const s of SURAHS) {
    const texts = await getSurahTranslation(edition, s.number);
    let arabic: readonly string[] | undefined;
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i];
      if (text?.toLowerCase().includes(lq)) {
        const verses = (arabic ??= (await loadSurah(s.number))?.arabic ?? []);
        results.push({
          surah: s.number,
          ayah: i + 1,
          arabic: verses[i] ?? '',
          translation: text,
          matched: 'translation',
        });
        if (results.length >= limit) return results;
      }
    }
  }
  return results;
}

/**
 * Verse of the day: now the hand-picked list's (`dailyAyah.ts`), with the
 * old pick over the whole Quran while that list is empty. Re-exported here
 * so its callers did not move.
 */
export { verseOfTheDayRef } from './dailyAyah';
