/**
 * The Qur'an as the recitation model spells it must be exactly what the
 * Python reference spells (tools/recite-t0/eval_tiny.py): the follower was
 * measured on those words, and its fixtures are built on them.
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { expectedWordsOfAyah } from '../src/quran/recite/expected';
import { LETTERS, TOKENS, modelLetters, tokenOf } from '../src/quran/recite/letters';

const fixture = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'fixtures/recite/letters.json'), 'utf8'),
) as { surahs: Record<string, string>; samples: Record<string, string[]> };

function surahText(s: number): string[] {
  const file = path.join(__dirname, '..', 'assets/quran/surahs', `${String(s).padStart(3, '0')}.json`);
  return (JSON.parse(fs.readFileSync(file, 'utf8')) as { arabic: string[] }).arabic;
}

describe('the model letters', () => {
  test('tokens are the model tokens.txt', () => {
    // The model's own tokens.txt (release-maps/recite-v1, pinned in recite-model.json).
    const file = fs.readFileSync(path.join(__dirname, 'fixtures/recite/tokens.txt'), 'utf8');
    const fromFile = file.trim().split('\n').map(l => l.split(' ')[0]);
    expect(fromFile).toEqual([...TOKENS]);
  });

  test('every letter has its token', () => {
    for (const c of LETTERS) expect(TOKENS[tokenOf(c)]).toBe(c);
    expect(tokenOf('َ')).toBe(-1);
  });

  test('marks, folds and signs', () => {
    expect(modelLetters('ٱلْحَمْدُ')).toBe('الحمد');
    expect(modelLetters('مُؤْمِنَةٌ')).toBe('مومنه');
    expect(modelLetters('ۖ')).toBe('');
    expect(modelLetters('إِلَىٰ')).toBe('الي');
  });

  test.each(Object.entries(fixture.samples))('%s word by word', (key, words) => {
    const [s, a] = key.split(':').map(Number);
    const got = expectedWordsOfAyah(s, a, surahText(s)[a - 1]);
    expect(got.map(w => w.letters)).toEqual(words);
  });

  test('every surah, as the Python spells it', () => {
    const wrong: number[] = [];
    for (let s = 1; s <= 114; s++) {
      const lines = surahText(s).map((text, i) =>
        expectedWordsOfAyah(s, i + 1, text).map(w => w.letters).join(' '),
      );
      const hash = createHash('sha256').update(lines.join('\n'), 'utf8').digest('hex');
      if (hash !== fixture.surahs[String(s)]) wrong.push(s);
    }
    expect(wrong).toEqual([]);
  });
});

describe('positions', () => {
  test('each expected word sits on a counted word, in order', () => {
    for (const s of [1, 2, 36, 37, 112]) {
      surahText(s).forEach((text, i) => {
        const words = expectedWordsOfAyah(s, i + 1, text);
        let prev = 0;
        for (const w of words) {
          expect(w.position).toBeGreaterThanOrEqual(1);
          expect(w.position).toBeGreaterThanOrEqual(prev);
          prev = w.position;
        }
      });
    }
  });

  test("37:130's two-token word is one counted word", () => {
    const words = expectedWordsOfAyah(37, 130, surahText(37)[129]);
    expect(words.map(w => w.position)).toEqual([1, 2, 3, 3]);
  });

  test("a first āyah starts at its first word, not the basmalah's", () => {
    const words = expectedWordsOfAyah(112, 1, surahText(112)[0]);
    expect(words[0].position).toBe(1);
    expect(words[0].letters).toBe('قل');
  });

  test('al-Fātiḥah 1 is the basmalah itself', () => {
    const words = expectedWordsOfAyah(1, 1, surahText(1)[0]);
    expect(words.map(w => w.position)).toEqual([1, 2, 3, 4]);
  });
});
