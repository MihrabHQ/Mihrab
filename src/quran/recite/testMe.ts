/**
 * "Test me" (docs/quran-recite-uses-plan.md §4.1.5): the teacher reads an
 * āyah from anywhere in what you hold, and you carry on.
 *
 * The places: weak pages first (the last recitation needed help, or missed
 * an āyah), then those due soonest. Never a surah's first āyah — there is
 * nothing before it to carry on from — and always three held āyahs after
 * the prompt, in the same surah, to recite. Nothing here is recorded.
 */
import { ayahAtIndex, ayahIndexOf } from '../ayahIndex';
import { neededHelpLast, type HifzPortion } from '../hifz';

export type TestPlace = {
  /** The portion the place is in (what "bring back sooner" acts on). */
  portionId: string;
  /** Absolute index of the āyah shown as the prompt. */
  prompt: number;
  /** Absolute indices of the three āyahs to carry on with. */
  from: number;
  to: number;
};

export const TEST_PLACES = 5;
export const TEST_AYAHS = 3;

const weak = (p: HifzPortion) => neededHelpLast(p) || (p.missed?.length ?? 0) > 0;

/** Where a portion can be tested from: every āyah with one before it and two after, all held, in one surah. */
export function placesIn(p: HifzPortion, held: (i: number) => boolean): number[] {
  const out: number[] = [];
  for (let i = p.start; i <= p.end; i++) {
    const here = ayahAtIndex(i);
    if (here.ayah === 1) continue;
    const prompt = i - 1;
    const last = i + TEST_AYAHS - 1;
    if (!held(prompt) || !held(last)) continue;
    if (ayahAtIndex(last).surah !== here.surah) continue;
    if (ayahIndexOf(here.surah, here.ayah) !== i) continue;
    out.push(i);
  }
  return out;
}

/** Five places, weak pages first, then those due soonest; `rand` in [0, 1). */
export function pickPlaces(portions: readonly HifzPortion[], rand: () => number = Math.random, n = TEST_PLACES): TestPlace[] {
  const held = (i: number) => portions.some(p => i >= p.start && i <= p.end);
  const order = [...portions]
    .map(p => ({ p, places: placesIn(p, held) }))
    .filter(x => x.places.length > 0)
    .sort((a, b) => Number(weak(b.p)) - Number(weak(a.p)) || a.p.due.localeCompare(b.p.due));
  const out: TestPlace[] = [];
  const used = new Set<number>();
  // Round after round over the portions, a place from each, until five.
  for (let round = 0; out.length < n && round < n; round++) {
    for (const { p, places } of order) {
      if (out.length >= n) break;
      const free = places.filter(i => !used.has(i) && !used.has(i - 1) && !used.has(i + 1));
      if (free.length === 0) continue;
      const i = free[Math.floor(rand() * free.length)];
      if (i === undefined) continue;
      used.add(i);
      out.push({ portionId: p.id, prompt: i - 1, from: i, to: i + TEST_AYAHS - 1 });
    }
  }
  return out;
}
