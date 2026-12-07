/**
 * What the follower heard, as words drawn and āyahs marked
 * (docs/quran-recite-build.md §3.4; rule E1 of the uses-plan §4.12).
 *
 * One unheard word between heard ones is the model missing a word the reciter
 * said, far more often than a reciter dropping one word: it is drawn fainter
 * ("taken") and counts nowhere. Two or more unheard in a row, or an unheard
 * run at the very start or end of what was recited, are "muted": a gap. An
 * āyah is missed if it holds a muted word, or the reciter peeked, asked for a
 * hint or was stuck in it; it is knew when every word of it was heard or
 * taken; otherwise (not reached) unchecked.
 *
 * Measured (tools/recite-t0/marks_gate.py, 2026-12-07): 0 of 130 clean āyahs
 * marked missed; the four āyahs skipped on purpose all marked.
 */
import type { ExpectedWord } from './expected';

export type AyahMark = 'knew' | 'missed' | 'unchecked';
export type WordState = 'heard' | 'taken' | 'muted' | 'hidden' | 'peeked';

export type MarkExtras = {
  /** Words revealed by holding (peeking) before they were said. */
  peeked?: ReadonlySet<number>;
  /** Words shown as a hint. */
  hinted?: ReadonlySet<number>;
  /** Words the reciter was stuck before. */
  stuckIn?: ReadonlySet<number>;
  /** Words passed while the reciter was silent: a jump over a gap, never "taken". */
  silentPassed?: ReadonlySet<number>;
  /**
   * Words the hand stepped over (a tap on a later āyah: "I am here"). They
   * were not attempted, so they are neither faint nor a miss.
   */
  skipped?: ReadonlySet<number>;
  /** Start anywhere: words before the first heard one were not begun. */
  startAnywhere?: boolean;
  /** Everything was recited (the span's end was reached or the reciter stopped there). */
  finished?: boolean;
};

export const ayahKey = (w: { surah: number; ayah: number }) => `${w.surah}:${w.ayah}`;

export function marksOf(
  words: readonly ExpectedWord[],
  heardAt: readonly (number | null)[],
  cursor: number,
  extra: MarkExtras = {},
): { words: WordState[]; ayahs: Map<string, AyahMark> } {
  const n = words.length;
  const heard = (k: number) => heardAt[k] !== null && heardAt[k] !== undefined;
  // Reached: from the first word (or the first heard on a start-anywhere page)
  // to the cursor, or to the end once finished.
  let from = 0;
  if (extra.startAnywhere) {
    from = heardAt.findIndex((h, k) => k < n && h !== null && h !== undefined);
    if (from < 0) from = n;
  }
  const to = extra.finished ? n : Math.min(n, Math.max(cursor, from));
  const state: WordState[] = words.map(() => 'hidden');
  let k = from;
  while (k < to) {
    if (heard(k)) {
      state[k] = 'heard';
      k += 1;
      continue;
    }
    let j = k;
    while (j < to && !heard(j)) j += 1;
    const run = j - k;
    const before = k === from || heard(k - 1);
    const after = j === to ? extra.finished === true || j < n && heard(j) : heard(j);
    const lone = run === 1 && before && after && !(extra.silentPassed?.has(k) ?? false);
    for (let i = k; i < j; i++) state[i] = lone ? 'taken' : 'muted';
    k = j;
  }
  extra.skipped?.forEach(i => {
    if (i >= 0 && i < n && (state[i] === 'muted' || state[i] === 'taken')) state[i] = 'hidden';
  });
  extra.peeked?.forEach(i => {
    if (i >= 0 && i < n && state[i] !== 'heard') state[i] = 'peeked';
  });

  const ayahs = new Map<string, AyahMark>();
  const missed = new Set<string>();
  const complete = new Map<string, boolean>();
  words.forEach((w, i) => {
    const key = ayahKey(w);
    const st = state[i];
    if (st === 'muted' || st === 'peeked' || extra.peeked?.has(i) || extra.hinted?.has(i) || extra.stuckIn?.has(i)) missed.add(key);
    complete.set(key, (complete.get(key) ?? true) && (st === 'heard' || st === 'taken'));
  });
  for (const [key, all] of complete) ayahs.set(key, missed.has(key) ? 'missed' : all ? 'knew' : 'unchecked');
  return { words: state, ayahs };
}
