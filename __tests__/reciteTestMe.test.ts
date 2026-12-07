/** "Test me" (recite/testMe.ts): where the teacher reads from. */
import { ayahAtIndex, ayahIndexOf } from '../src/quran/ayahIndex';
import type { HifzPortion } from '../src/quran/hifz';
import { pickPlaces, placesIn } from '../src/quran/recite/testMe';

const portion = (id: string, s: number, a0: number, a1: number, extra: Partial<HifzPortion> = {}): HifzPortion => ({
  id, start: ayahIndexOf(s, a0), end: ayahIndexOf(s, a1), memorisedAt: 0, updatedAt: 0, interval: 7, due: '2026-12-07', reviews: [], ...extra,
});
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };

test("never a surah's first āyah, and always three held āyahs in the same surah after the prompt", () => {
  const p = portion('mulk', 67, 1, 30);
  const held = (i: number) => i >= p.start && i <= p.end;
  const places = placesIn(p, held);
  expect(places.map(i => ayahAtIndex(i).ayah)).toEqual(Array.from({ length: 27 }, (_, k) => k + 2));
});

test('a portion too short to carry on in offers nothing', () => {
  const p = portion('short', 112, 1, 3);
  expect(placesIn(p, i => i >= p.start && i <= p.end)).toEqual([]);
});

test('weak pages first, then the soonest due, five places', () => {
  const a = portion('a', 67, 1, 30, { due: '2026-12-01' });
  const b = portion('b', 36, 1, 83, { due: '2026-12-09', missed: [ayahIndexOf(36, 5)] });
  const c = portion('c', 55, 1, 78, { due: '2026-12-03' });
  const places = pickPlaces([a, b, c], seq(0.1, 0.5, 0.9));
  expect(places).toHaveLength(5);
  expect(places.map(x => x.portionId).slice(0, 3)).toEqual(['b', 'a', 'c']);
  for (const x of places) {
    expect(x.from).toBe(x.prompt + 1);
    expect(x.to).toBe(x.from + 2);
    expect(ayahAtIndex(x.prompt).surah).toBe(ayahAtIndex(x.to).surah);
  }
});

test('places never overlap', () => {
  const a = portion('a', 67, 1, 30);
  const places = pickPlaces([a], seq(0.3, 0.31, 0.32, 0.33, 0.34));
  const starts = places.map(x => x.from).sort((x, y) => x - y);
  for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThan(1);
});
