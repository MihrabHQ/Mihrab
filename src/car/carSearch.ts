/**
 * WHAT THE DRIVER SAID — a spoken or typed request, turned into a media id.
 *
 * "Play Surah Yasin", "play juz 30", "surah 36", "يس": the car hands the
 * words over as they were heard, sometimes with what it took to be a title.
 * This finds the surah or juz meant, or nothing — and nothing is an answer
 * the caller acts on (carry on with the listen), never a guess.
 *
 * Folded the way the reciter search folds (`foldForSearch`): case, accents,
 * hyphens, the leading article and the Arabic harakat all drop out, so
 * "Al-Kahf", "alkahf", "kahf" and "الكهف" are one string. A few spellings
 * people say that the romanized names do not contain are listed by hand.
 */
import { SURAHS } from '../quran/quran';
import { foldForSearch, playableReciters } from '../quran/audio/reciters';
import { carJuzId, carPassageId, carReciterId, carSurahId } from './carIds';

/** Spellings heard for a surah that folding its names does not reach. */
const ALSO: Readonly<Record<number, readonly string[]>> = {
  1: ['fatiha', 'fateha', 'opening'],
  2: ['bakara', 'baqara'],
  18: ['kahf', 'kehf', 'cave'],
  36: ['yasin', 'yaseen', 'yasseen', 'ya sin', 'ya seen'],
  55: ['rahman', 'rehman'],
  56: ['waqia', 'waqiah', 'waqiya'],
  67: ['mulk', 'tabarak'],
  78: ['naba', 'amma'],
  112: ['ikhlas', 'ikhlaas', 'qul huwa allahu ahad'],
  113: ['falaq'],
  114: ['nas', 'naas'],
};

/** Words that say what kind of thing is meant, not which one. */
const NOISE = /\b(play|the|holy|quran|qur'?an|koran|surah|sura|surat|sorah|chapter|recitation|of|from|please)\b/gi;
const NOISE_AR = /(سورة|سوره|القرآن|القران|الكريم|شغل|تشغيل)/g;

/** Passages asked for by a name of their own. */
const PASSAGES: ReadonlyArray<{ id: string; names: readonly string[] }> = [
  {
    id: carPassageId({ surah: 2, ayah: 255 }, { surah: 2, ayah: 255 }),
    names: ['ayat al kursi', 'ayatul kursi', 'ayat ul kursi', 'ayatul kursiy', 'ayat kursi', 'kursi', 'throne verse', 'آية الكرسي', 'الكرسي'],
  },
  {
    id: carPassageId({ surah: 112, ayah: 1 }, { surah: 114, ayah: 6 }),
    names: ['three quls', '3 quls', 'the quls', 'muawwidhat', 'muawwidhatayn', 'المعوذات'],
  },
];

type Entry = { key: string; surah: number };

let index: Entry[] | null = null;

function entries(): Entry[] {
  if (index) return index;
  const out: Entry[] = [];
  for (const s of SURAHS) {
    for (const name of [s.romanized, s.arabic, s.english, ...(ALSO[s.number] ?? [])]) {
      const key = foldForSearch(name);
      if (key) out.push({ key, surah: s.number });
    }
  }
  index = out;
  return out;
}

const ARABIC_DIGITS = /[٠-٩]/g;
const latinDigits = (s: string) =>
  s.replace(ARABIC_DIGITS, d => String(d.charCodeAt(0) - 0x0660));

/**
 * Every name a row can be found by, folded, with the row's id: what the
 * car's own search box is answered from with no JavaScript running
 * (`CarCatalogue.kt` folds the typed words the same way and compares).
 */
export function carSearchIndex(): [string, string][] {
  const out: [string, string][] = [];
  for (const p of PASSAGES) for (const n of p.names) out.push([foldForSearch(n), p.id]);
  for (const e of entries()) out.push([e.key, carSurahId(e.surah)]);
  for (const r of playableReciters()) {
    for (const n of [r.name, r.arabicName, ...(r.aliases ?? [])]) {
      const key = foldForSearch(n ?? '');
      if (key) out.push([key, carReciterId(r.id)]);
    }
  }
  return out;
}

/** The reciter a name means, or null: the whole name, or any one word of it of four letters or more. */
export function carReciterForQuery(artist: string | null | undefined): string | null {
  const q = foldForSearch(String(artist ?? ''));
  if (q.length < 3) return null;
  const all = playableReciters();
  const names = (r: (typeof all)[number]) =>
    [r.name, r.arabicName, ...(r.aliases ?? [])].map(n => foldForSearch(n ?? '')).filter(Boolean);
  const exact = all.find(r => names(r).includes(q));
  if (exact) return exact.id;
  if (q.length < 4) return null;
  const part = all.find(r => names(r).some(n => n.includes(q)));
  return part ? part.id : null;
}

/**
 * The media id a request means, or null. `title` is what the car took for
 * the title, when it sorted the words; it is tried before the whole query.
 */
export function carIdForQuery(query: string | null | undefined, title?: string | null): string | null {
  for (const raw of [title, query]) {
    if (!raw) continue;
    const text = latinDigits(String(raw)).trim();
    if (!text) continue;

    // "juz 30", "juz' 30", "para 30", "الجزء 30"; and Juz ʿAmma by its name.
    const juz = /(?:juz['’ʼ]?|juzz|para|جزء|الجزء)\s*(\d{1,2})\b/i.exec(text);
    if (juz) {
      const n = Number(juz[1]);
      if (n >= 1 && n <= 30) return carJuzId(n);
    }
    if (/juz['’ʼ]?\s*amm?a\b/i.test(text) || /جزء\s*عم/.test(text)) return carJuzId(30);

    const stripped = text.replace(NOISE, ' ').replace(NOISE_AR, ' ').trim();

    // A passage with a name of its own, before the surah it sits in.
    const folded = foldForSearch(stripped);
    const passage = PASSAGES.find(p => p.names.some(n => foldForSearch(n) === folded));
    if (passage) return passage.id;

    // "surah 36", or a bare number once the noise is gone.
    const number = /^(\d{1,3})$/.exec(stripped);
    if (number) {
      const n = Number(number[1]);
      if (n >= 1 && n <= 114) return carSurahId(n);
    }

    const q = foldForSearch(stripped);
    if (q.length < 2) continue;
    const all = entries();
    // The whole name first; then a name that begins with what was said (a
    // word cut short), the shortest such, so "nas" is An-Nās and not
    // An-Nasr. Never a name merely containing it: three letters are in
    // half the surahs.
    const exact = all.find(e => e.key === q);
    if (exact) return carSurahId(exact.surah);
    if (q.length >= 4) {
      const begins = all.filter(e => e.key.startsWith(q)).sort((a, b) => a.key.length - b.key.length)[0];
      if (begins) return carSurahId(begins.surah);
    }
  }
  return null;
}
