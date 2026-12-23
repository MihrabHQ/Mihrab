import type { CardSubject } from './types';

/** Al-Baqarah's ayat in the Ḥafṣ count, which no riwāyah passes. */
const LONGEST_SURAH = 286;

/**
 * A card's subject as it is written in a link: `2-255`, `2-255-257`, or the
 * hadith's id. Left to the navigator, an object is written there as
 * "[object Object]". The day's area is not written; it only suggests a
 * picture.
 */
export function cardSubjectToPath(subject: CardSubject): string {
  if (subject.kind === 'hadith') return subject.id;
  const { surah, from, to } = subject;
  return to === from ? `${surah}-${from}` : `${surah}-${from}-${to}`;
}

/** The subject an address names. One that names none opens the first ayah of the Qur'an. */
export function cardSubjectFromPath(path: string): CardSubject {
  if (/^h:\d{1,9}$/.test(path)) return { kind: 'hadith', id: path };
  const m = /^(\d{1,3})-(\d{1,3})(?:-(\d{1,3}))?$/.exec(path);
  const [surah, from] = m ? [Number(m[1]), Number(m[2])] : [0, 0];
  const to = m?.[3] ? Number(m[3]) : from;
  const real = surah >= 1 && surah <= 114 && from >= 1 && to >= from && to <= LONGEST_SURAH;
  return real ? { kind: 'ayah', surah, from, to } : { kind: 'ayah', surah: 1, from: 1, to: 1 };
}
