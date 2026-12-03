/**
 * The first 65 words of the corpus — Al-Fātiḥah and 2:1–5 — as the four
 * files would have them: the morphology and meaning lines verbatim from
 * fixtures/wordStudy/samples.json, the lemma excerpt, and the treebank
 * graphs whose every word lies in those āyahs. For tests that need whole
 * files rather than single lines (wordStudyStore.test.ts).
 */
import * as fs from 'fs';
import * as path from 'path';

const FIX = path.join(__dirname, 'wordStudy');

/** Per-āyah word counts of the excerpt, the shape of `ayahWordCounts`. */
export const EXCERPT_COUNTS = [
  [4, 4, 2, 3, 4, 3, 9],
  [1, 7, 8, 12, 8],
];
export const EXCERPT_WORDS = 65;

const inRange = (s: number, a: number) => s === 1 || (s === 2 && a <= 5);

export function wordStudyExcerpt(): Record<string, string> {
  const samples: { line: number; morphology: string; meaning: string }[] = JSON.parse(
    fs.readFileSync(path.join(FIX, 'samples.json'), 'utf8'),
  );
  const first = samples.filter(x => x.line <= EXCERPT_WORDS).sort((a, b) => a.line - b.line);
  if (first.length !== EXCERPT_WORDS || first.some((x, i) => x.line !== i + 1)) {
    throw new Error('the samples no longer hold lines 1–65 whole');
  }
  const graphs = fs
    .readFileSync(path.join(FIX, 'syntax.txt'), 'utf8')
    .split(/^go\n/m)
    .filter(b => b.trim() !== '')
    .filter(b =>
      [...b.matchAll(/(?:word|reference)\((\d+):(\d+):\d+\)/g)].every(m => inRange(+m[1], +m[2])),
    );
  return {
    'morphology.txt': first.map(x => x.morphology).join('\n') + '\n',
    'word-by-word.txt': first.map(x => x.meaning).join('\n') + '\n',
    'lemmas.txt': fs.readFileSync(path.join(FIX, 'lemmas.txt'), 'utf8'),
    'syntax.txt': graphs.map(b => `${b.replace(/\n*$/, '\n\n')}go\n`).join(''),
  };
}
