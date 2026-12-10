/**
 * THE CAR'S MEDIA IDS — what a row in Android Auto is called.
 *
 * The car hands a row's id back when the driver taps it, and the app has to
 * know what to play from the id alone: the service that listed the row may
 * be gone, and the JavaScript that plays it may be starting cold. So an id
 * says everything, in a form both sides read (`CarCatalogue.kt` lists them,
 * `carPlaybackTask.ts` plays them):
 *
 *   resume      carry on with the listen
 *   s:18        surah 18, from its beginning
 *   s:18:10     surah 18, from ayah 10
 *   j:30        juz 30, from its first ayah
 *
 * Add forms; never change what one means. A car can hold an id for as long
 * as it likes (its "recently played" does).
 */
export type CarMediaId =
  | { kind: 'resume' }
  | { kind: 'surah'; surah: number; ayah: number }
  | { kind: 'juz'; juz: number };

export const CAR_ID_RESUME = 'resume';

export function carSurahId(surah: number, ayah: number = 1): string {
  return ayah > 1 ? `s:${surah}:${ayah}` : `s:${surah}`;
}

export function carJuzId(juz: number): string {
  return `j:${juz}`;
}

const SURAH = /^s:(\d{1,3})(?::(\d{1,3}))?$/;
const JUZ = /^j:(\d{1,2})$/;

/** What an id asks for, or null for one this build does not know. */
export function parseCarMediaId(id: unknown): CarMediaId | null {
  if (typeof id !== 'string') return null;
  if (id === CAR_ID_RESUME) return { kind: 'resume' };
  const s = SURAH.exec(id);
  if (s) {
    const surah = Number(s[1]);
    const ayah = s[2] ? Number(s[2]) : 1;
    return surah >= 1 && surah <= 114 && ayah >= 1 ? { kind: 'surah', surah, ayah } : null;
  }
  const j = JUZ.exec(id);
  if (j) {
    const juz = Number(j[1]);
    return juz >= 1 && juz <= 30 ? { kind: 'juz', juz } : null;
  }
  return null;
}
