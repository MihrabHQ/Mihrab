/**
 * What a card says (docs/daily-cards-plan.md §1.7, §3, §6).
 *
 * The Arabic is the reader's own muṣḥaf, read exactly as the ayah sheet
 * reads it: the riwāyah's text where it has one, the bundled Ḥafṣ text
 * otherwise. The translation and tafsir are read over the Ḥafṣ āyahs the
 * unit MEANS (`meaningSpan`), through the same passage loaders as the sheet
 * (`ayahPassages.ts`), so a Warsh card of al-Baqarah 284–285 carries the
 * meaning of Ḥafṣ 285–286 and nothing is shown twice.
 *
 * Two marks are taken off the Arabic:
 *  - the basmalah the bundled files set in front of every first āyah but
 *    al-Fātiḥah's and al-Tawbah's: it is not part of that āyah. Matched by
 *    its LETTERS with the vowel marks removed, never as an exact string:
 *    the files write shadda before fatha where a typed copy puts them the
 *    other way round, and an exact match failed silently (2026-12-15).
 *  - ۞ (U+06DE), the ḥizb-quarter mark: it divides the muṣḥaf and is not
 *    part of the āyah (D38). The sajdah mark ۩ stays: a reader acts on it.
 */
import { hafsTafsir, hafsTranslationParts } from '../../quran/ayahPassages';
import { loadSurah } from '../../quran/quran';
import { meaningSpan } from '../../quran/riwayahAudio';
import { riwayahAyahText } from '../../quran/riwayahData';
import type { RiwayahId } from '../../quran/riwayat';
import { hencVersion, loadItem } from '../../hadith/library';

const MARKS = /[ً-ٰٟۖ-ۭ]/g;
const BASMALAH = 'بسم الله الرحمن الرحيم';
/** Letters only: marks removed, hamzat al-waṣl's alef read as a plain one. */
const bare = (s: string) => s.replace(MARKS, '').replace(/ٱ/g, 'ا');

/** The text without the basmalah, when its first four words are the basmalah. */
export function withoutBasmalah(text: string): string {
  const words = text.trim().split(/\s+/);
  if (words.length > 4 && bare(words.slice(0, 4).join(' ')) === BASMALAH) return words.slice(4).join(' ');
  return text;
}

/** The text without the ḥizb-quarter mark (and the space it leaves). */
export function withoutHizbMark(text: string): string {
  return text.replace(/\s*۞\s*/g, ' ').trim();
}

/** One āyah as a card draws it. */
export function cardArabic(surah: number, ayah: number, text: string): string {
  const own = surah !== 1 && surah !== 9 && ayah === 1 ? withoutBasmalah(text) : text;
  return withoutHizbMark(own);
}

/** The Ḥafṣ āyahs a reader's unit means: the union of each āyah's meaning. */
export function hafsSpanOf(riwayah: RiwayahId, surah: number, from: number, to: number): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let a = from; a <= to; a++) {
    const [f, t] = meaningSpan(riwayah, surah, a);
    lo = Math.min(lo, f);
    hi = Math.max(hi, t);
  }
  return [lo, hi];
}

export type AyahCardText = {
  kind: 'ayah';
  /** In the reader's numbering, each āyah's text as the card draws it. */
  arabic: { ayah: number; text: string }[];
  /** The Ḥafṣ āyahs the translation and tafsir were read over. */
  hafs: [number, number];
  /**
   * The riwāyah's text is not on this device (its muṣḥaf was removed, or
   * not yet hydrated). The card is never drawn with an empty Arabic: the
   * editor offers to fetch the muṣḥaf, or makes the card in Ḥafṣ.
   */
  missing: boolean;
  translation: string | null;
  /**
   * Why there is no translation, when one was asked for: `none`, the
   * edition has nothing for these āyahs on the device; `partial`, it has
   * some of them, and a card never prints part of a unit's translation as
   * if it were all of it. Null when there is one, or none was asked for.
   */
  translationMissing: 'none' | 'partial' | null;
  tafsir: string | null;
};

export type HadithCardText = {
  kind: 'hadith';
  arabic: string;
  /** In `textLang`; null where the reader's language has none. */
  translation: string | null;
  textLang: string | null;
  /** HadeethEnc's explanation, which takes the tafsir's place. */
  explanation: string | null;
  attribution: string | null;
  grade: string | null;
  /** The HadeethEnc version the translation (or, with none, the Arabic) was read at. */
  version: string | null;
};

export async function loadAyahCardText(opts: {
  surah: number;
  /** The reader's own numbering. */
  from: number;
  to: number;
  riwayah: RiwayahId;
  translation: string | null;
  tafsir: string | null;
}): Promise<AyahCardText> {
  const { surah, from, to, riwayah } = opts;
  const bundled = riwayah === 'hafs' ? (await loadSurah(surah))?.arabic ?? [] : [];
  const arabic: { ayah: number; text: string }[] = [];
  let missing = false;
  for (let a = from; a <= to; a++) {
    const text = riwayahAyahText(riwayah, surah, a) ?? bundled[a - 1] ?? '';
    if (!text.trim()) missing = true;
    arabic.push({ ayah: a, text: cardArabic(surah, a, text) });
  }
  const hafs = hafsSpanOf(riwayah, surah, from, to);
  const [parts, tafsir] = await Promise.all([
    opts.translation ? hafsTranslationParts(opts.translation, surah, hafs[0], hafs[1]) : null,
    opts.tafsir ? hafsTafsir(opts.tafsir, surah, hafs[0], hafs[1]) : null,
  ]);
  const have = parts ? parts.filter(Boolean).length : 0;
  const translationMissing = !parts ? null : have === 0 ? 'none' : have < parts.length ? 'partial' : null;
  const translation = parts && !translationMissing ? parts.join(' ') : null;
  return { kind: 'ayah', arabic, hafs, translation, translationMissing, tafsir, missing };
}

export async function loadHadithCardText(id: string, appLang: string): Promise<HadithCardText | null> {
  const item = await loadItem(id, appLang);
  if (!item) return null;
  return {
    kind: 'hadith',
    arabic: item.arabic,
    translation: item.text,
    textLang: item.textLang,
    explanation: item.explanation ?? null,
    attribution: item.attribution ?? null,
    grade: item.grade ?? null,
    version: item.source === 'hadeethenc' ? await hencVersion(item.textLang ?? 'ar') : null,
  };
}

/**
 * The text a card is shared with (§3): the Arabic, the translation and the
 * tafsir if shown, and the credit lines, with no link of any kind.
 */
export function sharedText(parts: { arabic: string; translation?: string | null; tafsir?: string | null; credits: readonly string[] }): string {
  return [parts.arabic, parts.translation, parts.tafsir, parts.credits.join('\n')].filter(p => p && p.trim()).join('\n\n');
}
