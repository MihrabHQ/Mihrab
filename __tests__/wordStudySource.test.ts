/**
 * The word-study pins (src/quran/wordStudy/wordStudySource.ts) are the one
 * place the corpus's commit, sizes and hashes live. The mirror build and
 * the fixture script read them through scripts/word-study/source.js; this
 * checks that reading gives exactly what the app checks downloads against,
 * and that both hosts are pinned (docs/quran-word-study-plan.md §3).
 */
import {
  WORD_STUDY_COMMIT,
  WORD_STUDY_DOWNLOAD_BYTES,
  WORD_STUDY_FILES,
  wordStudyMirrorUrl,
  wordStudyOriginalUrl,
} from '../src/quran/wordStudy/wordStudySource';
import { MIRROR_TAGS } from '../src/config/mirrors';

const { readWordStudySource } = require('../scripts/word-study/source');

describe('word-study source', () => {
  it('pins the four files of the corpus at one commit', () => {
    expect(WORD_STUDY_FILES.map(f => f.name)).toEqual(['word-by-word.txt', 'morphology.txt', 'lemmas.txt', 'syntax.txt']);
    expect(WORD_STUDY_COMMIT).toMatch(/^[0-9a-f]{40}$/);
    for (const f of WORD_STUDY_FILES) expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(WORD_STUDY_DOWNLOAD_BYTES).toBe(858475 + 2617763 + 38598 + 1925133);
  });

  it('the scripts read the same pins the app checks against', () => {
    const s = readWordStudySource();
    expect(s.commit).toBe(WORD_STUDY_COMMIT);
    expect(s.files).toEqual(WORD_STUDY_FILES.map(f => ({ ...f })));
    for (const f of WORD_STUDY_FILES) expect(s.original(f)).toBe(wordStudyOriginalUrl(f));
  });

  it('asks this repository’s release first and the corpus at the pinned commit second', () => {
    expect(MIRROR_TAGS.qac).toBe('data-qac-v1');
    expect(wordStudyMirrorUrl(WORD_STUDY_FILES[1])).toBe(
      'https://github.com/MihrabHQ/Mihrab/releases/download/data-qac-v1/morphology.txt',
    );
    expect(wordStudyOriginalUrl(WORD_STUDY_FILES[0])).toBe(
      `https://raw.githubusercontent.com/kaisdukes/quranic-corpus-api/${WORD_STUDY_COMMIT}/src/main/resources/data/translation/word-by-word.txt`,
    );
    // the commit, never a branch, right after the repository
    for (const f of WORD_STUDY_FILES) expect(wordStudyOriginalUrl(f)).toContain(`/quranic-corpus-api/${WORD_STUDY_COMMIT}/`);
  });
});
