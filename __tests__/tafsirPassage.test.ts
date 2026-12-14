/**
 * Issue #162: Ibn Kathīr comments on al-Jinn 25–28 as one passage, and the
 * source repeats that block under each of the four ayahs. Shown as it came,
 * the commentary under ayah 28 opened with ayah 25's words and read as a
 * translation out of step. The passage is found, and said once.
 */
import { tafsirPassage } from '../src/quran/tafsir';

const passage = 'Say: "I know not whether… (25) …(26) …(27) …(28) and the commentary.';
const jinn: Record<string, string> = {
  '23': 'Commentary on 23 and 24.',
  '24': 'Commentary on 23 and 24.',
  '25': passage,
  '26': passage,
  '27': passage,
  '28': passage,
};

describe('tafsirPassage', () => {
  it('is the run of neighbouring ayahs that share one commentary', () => {
    for (const a of [25, 26, 27, 28]) expect(tafsirPassage(jinn, a)).toEqual({ from: 25, to: 28 });
    expect(tafsirPassage(jinn, 24)).toEqual({ from: 23, to: 24 });
  });

  it('is the ayah alone where its commentary is its own', () => {
    expect(tafsirPassage({ '1': 'a', '2': 'b', '3': 'c' }, 2)).toEqual({ from: 2, to: 2 });
  });

  it('never joins ayahs that have nothing', () => {
    expect(tafsirPassage({ '1': '', '2': '', '3': '' }, 2)).toEqual({ from: 2, to: 2 });
    expect(tafsirPassage({}, 5)).toEqual({ from: 5, to: 5 });
  });

  it('the reader says it once: under the first ayah, headed with the range', () => {
    const src = require('fs').readFileSync(
      require('path').join(__dirname, '..', 'src', 'screens', 'quran', 'TranslationSurahScreen.tsx'),
      'utf8',
    );
    const row = src.slice(src.indexOf('function TafsirRowText('));
    expect(row).toContain('loadTafsirPassage(');
    expect(row).toMatch(/shared && ayah > passage\.from[\s\S]{0,400}quran\.tafsirPassageAbove/);
    expect(row).toContain("t('quran.tafsirPassage'");
  });
});
