/** Memorising by ear (recite/memorise.tsx): the steps, in order. */
import { ayahIndexOf } from '../src/quran/ayahIndex';
import { JOIN_GROUP, newPlace, nextStep, stepSpan, type MemorisePlace } from '../src/quran/recite/memorise';

const walk = (m: MemorisePlace) => {
  const out: string[] = [];
  let p = m;
  for (let n = 0; n < 200 && !p.done; n++) {
    out.push(`${p.ayah}:${p.step}`);
    p = nextStep(p);
  }
  return out;
};

test('ten āyahs on, or the surah’s end', () => {
  expect(newPlace(67, 1, true)).toMatchObject({ from: 1, to: 10 });
  expect(newPlace(112, 2, true)).toMatchObject({ from: 2, to: 4 });
});

test('listen, read, from memory; from the second āyah, join', () => {
  expect(walk(newPlace(112, 1, true))).toEqual([
    '1:listen', '1:read', '1:cover',
    '2:listen', '2:read', '2:cover', '2:join',
    '3:listen', '3:read', '3:cover', '3:join',
    '4:listen', '4:read', '4:cover', '4:join',
  ]);
});

test('without listening, each āyah starts with reading it', () => {
  expect(walk(newPlace(112, 1, false)).filter(s => s.endsWith('listen'))).toEqual([]);
});

test('a group joins at most five āyahs, then a new one begins', () => {
  const steps = walk(newPlace(67, 1, false));
  expect(steps).not.toContain('6:join');
  expect(steps).toContain('7:join');
  let p = newPlace(67, 1, false);
  while (!(p.ayah === 6 && p.step === 'read')) p = nextStep(p);
  expect(p.groupStart).toBe(1 + JOIN_GROUP);
});

test('what a step listens to', () => {
  let p = newPlace(67, 1, false);
  while (!(p.ayah === 3 && p.step === 'join')) p = nextStep(p);
  expect(stepSpan(p)).toEqual({ from: ayahIndexOf(67, 1), to: ayahIndexOf(67, 3) });
  p = { ...p, step: 'cover' };
  expect(stepSpan(p)).toEqual({ from: ayahIndexOf(67, 3), to: ayahIndexOf(67, 3) });
});
