/**
 * A run of Ḥafṣ āyahs of a translation or a tafsir, as one passage: what
 * the ayah sheet shows under an āyah, and what a daily card prints under
 * its unit (docs/daily-cards-plan.md §1.7, §3). One place, so the sheet and
 * the card cannot read the same āyahs differently.
 */
import { loadTafsir } from './tafsir';
import { getAyahTranslation } from './translations';

/** Ḥafṣ āyahs `from`–`to` of a translation, as one passage. */
export async function hafsTranslation(edition: string, surah: number, from: number, to: number): Promise<string> {
  return (await hafsTranslationParts(edition, surah, from, to)).filter(Boolean).join(' ');
}

/**
 * Each Ḥafṣ āyah's translation, in order, '' where the edition has none on
 * the device. A card checks that every āyah has one before it prints any:
 * joined, a missing āyah simply vanished, and three āyahs read as if two
 * were the whole of them.
 */
export async function hafsTranslationParts(edition: string, surah: number, from: number, to: number): Promise<string[]> {
  const parts: string[] = [];
  for (let a = from; a <= to; a++) parts.push((await getAyahTranslation(edition, surah, a)).trim());
  return parts;
}

/**
 * Ḥafṣ āyahs `from`–`to` of a tafsir, as one passage. A commentary that
 * covers both (#162) is given once, not twice.
 */
export async function hafsTafsir(edition: string, surah: number, from: number, to: number): Promise<string | null> {
  const parts: string[] = [];
  for (let a = from; a <= to; a++) {
    const text = await loadTafsir(edition, surah, a);
    if (text && !parts.includes(text)) parts.push(text);
  }
  return parts.length ? parts.join('\n\n') : null;
}
