/**
 * Rule E1 (docs/quran-recite-build.md §3.4): what the follower heard, as
 * words drawn and āyahs marked.
 */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import type { ExpectedWord } from '../src/quran/recite/expected';
import { marksOf } from '../src/quran/recite/marks';

/** Three āyahs of four words each. */
const W: ExpectedWord[] = [1, 2, 3].flatMap(ayah =>
  [1, 2, 3, 4].map(position => ({ surah: 112, ayah, position, letters: 'قلهو' })),
);
const H = (pattern: string) => [...pattern].map(c => (c === 'x' ? 1 : null));

describe('marksOf', () => {
  test('all heard: every āyah knew', () => {
    const m = marksOf(W, H('xxxxxxxxxxxx'), 12, { finished: true });
    expect([...m.ayahs.values()]).toEqual(['knew', 'knew', 'knew']);
  });

  test('one unheard word between heard ones is taken, not missed', () => {
    const m = marksOf(W, H('xxxxx.xxxxxx'), 12, { finished: true });
    expect(m.words[5]).toBe('taken');
    expect(m.ayahs.get('112:2')).toBe('knew');
  });

  test('two unheard in a row are muted and the āyah missed', () => {
    const m = marksOf(W, H('xxxxx..xxxxx'), 12, { finished: true });
    expect(m.words.slice(5, 7)).toEqual(['muted', 'muted']);
    expect(m.ayahs.get('112:2')).toBe('missed');
    expect(m.ayahs.get('112:1')).toBe('knew');
  });

  test('a whole āyah skipped is missed', () => {
    const m = marksOf(W, H('xxxx....xxxx'), 12, { finished: true });
    expect(m.ayahs.get('112:2')).toBe('missed');
  });

  test('a jump over silence is never taken', () => {
    const m = marksOf(W, H('xxxxx.xxxxxx'), 12, { finished: true, silentPassed: new Set([5]) });
    expect(m.words[5]).toBe('muted');
    expect(m.ayahs.get('112:2')).toBe('missed');
  });

  test('a peek, a hint or a stuck misses the āyah', () => {
    expect(marksOf(W, H('xxxxxxxxxxxx'), 12, { finished: true, peeked: new Set([9]) }).ayahs.get('112:3')).toBe('missed');
    expect(marksOf(W, H('xxxxxxxxxxxx'), 12, { finished: true, hinted: new Set([1]) }).ayahs.get('112:1')).toBe('missed');
    expect(marksOf(W, H('xxxxxxxxxxxx'), 12, { finished: true, stuckIn: new Set([4]) }).ayahs.get('112:2')).toBe('missed');
  });

  test('not reached is unchecked, drawn hidden', () => {
    const m = marksOf(W, H('xxxxxx......'), 6);
    expect(m.ayahs.get('112:1')).toBe('knew');
    expect(m.ayahs.get('112:2')).toBe('unchecked');
    expect(m.ayahs.get('112:3')).toBe('unchecked');
    expect(m.words.slice(6)).toEqual(Array(6).fill('hidden'));
  });

  test('start anywhere: words before the first heard are not begun', () => {
    const m = marksOf(W, H('....xxxxxxxx'), 12, { finished: true, startAnywhere: true });
    expect(m.words.slice(0, 4)).toEqual(Array(4).fill('hidden'));
    expect(m.ayahs.get('112:1')).toBe('unchecked');
    expect(m.ayahs.get('112:2')).toBe('knew');
  });

  test('without start anywhere, the same gap at the start is missed', () => {
    const m = marksOf(W, H('....xxxxxxxx'), 12, { finished: true });
    expect(m.ayahs.get('112:1')).toBe('missed');
  });

  test('a lone last word after a heard one, at the end, is taken', () => {
    const m = marksOf(W, H('xxxxxxxxxxx.'), 12, { finished: true });
    expect(m.words[11]).toBe('taken');
    expect(m.ayahs.get('112:3')).toBe('knew');
  });
});

describe('on the follower fixtures', () => {
  const load = (f: string) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'fixtures/recite/hops', f))).toString('utf8'));
  const asWords = (letters: string[], ayahOf: (k: number) => number): ExpectedWord[] =>
    letters.map((l, k) => ({ surah: 0, ayah: ayahOf(k), position: k + 1, letters: l }));

  test('clean al-Fātiḥah: nothing missed', () => {
    const fx = load('fatihah.json.gz');
    const m = marksOf(asWords(fx.words, () => 1), fx.heardAt, fx.words.length, { finished: true });
    expect(m.words.filter(s => s === 'muted')).toEqual([]);
  });

  test('67:3 left out: its words muted, nothing else', () => {
    const fx = load('mulk-skip.json.gz');
    const m = marksOf(asWords(fx.words, () => 1), fx.heardAt, fx.words.length, { finished: true });
    const muted = m.words.map((s, k) => (s === 'muted' ? k : -1)).filter(k => k >= 0);
    expect(muted).toEqual(fx.skipped);
  });
});
