/**
 * THE CAR'S MEDIA IDS — what a row in Android Auto is called.
 *
 * The car hands a row's id back when the driver taps it, and the app has to
 * know what to play from the id alone: the service that listed the row may
 * be gone, and the JavaScript that plays it may be starting cold. So an id
 * says everything, and names nothing that could have changed since it was
 * listed (a range is its ayahs, not a portion's or a suggestion's key):
 *
 *   resume              carry on with the listen
 *   shuffle             carry on, with the surahs shuffled
 *   s:18                surah 18, from its beginning, and on into the next
 *   s:18:10             the same from ayah 10
 *   j:30                juz 30, from its first ayah
 *   p:2:255-2:255       a passage: these ayahs, once
 *   h:67:1-67:15        a hifz portion: these ayahs, round and round
 *   r:husary            this reciter, for the listen as it stands
 *
 * Folders are the catalogue's own business (`tab:…`, `dir:…`) and are never
 * played. Add forms; never change what one means: a car can hold an id for
 * as long as it likes.
 */
export type AyahAt = { surah: number; ayah: number };

export type CarMediaId =
  | { kind: 'resume' }
  | { kind: 'shuffle' }
  | { kind: 'surah'; surah: number; ayah: number }
  | { kind: 'juz'; juz: number }
  | { kind: 'range'; from: AyahAt; to: AyahAt; loop: boolean }
  /** Every portion due for revision today, one after another, round and round. */
  | { kind: 'hifzToday' }
  | { kind: 'reciter'; reciterId: string };

export const CAR_ID_RESUME = 'resume';
export const CAR_ID_SHUFFLE = 'shuffle';
export const CAR_ID_HIFZ_TODAY = 'hifz-today';

export function carSurahId(surah: number, ayah: number = 1): string {
  return ayah > 1 ? `s:${surah}:${ayah}` : `s:${surah}`;
}

export function carJuzId(juz: number): string {
  return `j:${juz}`;
}

/** A passage, played once. */
export function carPassageId(from: AyahAt, to: AyahAt): string {
  return `p:${from.surah}:${from.ayah}-${to.surah}:${to.ayah}`;
}

/** A hifz portion, played round and round. */
export function carHifzId(from: AyahAt, to: AyahAt): string {
  return `h:${from.surah}:${from.ayah}-${to.surah}:${to.ayah}`;
}

export function carReciterId(reciterId: string): string {
  return `r:${reciterId}`;
}

const SURAH = /^s:(\d{1,3})(?::(\d{1,3}))?$/;
const JUZ = /^j:(\d{1,2})$/;
const RANGE = /^([ph]):(\d{1,3}):(\d{1,3})-(\d{1,3}):(\d{1,3})$/;
const RECITER = /^r:([\w.-]{1,64})$/;

const isSurah = (n: number) => n >= 1 && n <= 114;

/** What an id asks for, or null for one this build does not know. */
export function parseCarMediaId(id: unknown): CarMediaId | null {
  if (typeof id !== 'string') return null;
  if (id === CAR_ID_RESUME) return { kind: 'resume' };
  if (id === CAR_ID_SHUFFLE) return { kind: 'shuffle' };
  if (id === CAR_ID_HIFZ_TODAY) return { kind: 'hifzToday' };
  const s = SURAH.exec(id);
  if (s) {
    const surah = Number(s[1]);
    const ayah = s[2] ? Number(s[2]) : 1;
    return isSurah(surah) && ayah >= 1 ? { kind: 'surah', surah, ayah } : null;
  }
  const j = JUZ.exec(id);
  if (j) {
    const juz = Number(j[1]);
    return juz >= 1 && juz <= 30 ? { kind: 'juz', juz } : null;
  }
  const r = RANGE.exec(id);
  if (r) {
    const from = { surah: Number(r[2]), ayah: Number(r[3]) };
    const to = { surah: Number(r[4]), ayah: Number(r[5]) };
    const forward = to.surah > from.surah || (to.surah === from.surah && to.ayah >= from.ayah);
    if (!isSurah(from.surah) || !isSurah(to.surah) || from.ayah < 1 || to.ayah < 1 || !forward) return null;
    return { kind: 'range', from, to, loop: r[1] === 'h' };
  }
  const v = RECITER.exec(id);
  if (v) return { kind: 'reciter', reciterId: v[1] ?? '' };
  return null;
}
