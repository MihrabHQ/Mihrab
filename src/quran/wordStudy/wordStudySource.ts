/**
 * Where the word-study data comes from, pinned
 * (docs/quran-word-study-plan.md §2.1, §3).
 *
 * ── ONE COMMIT, FOUR FILES ─────────────────────────────────────────────
 *
 * The Quranic Arabic Corpus (Kais Dukes, GNU GPL) publishes its data in
 * `kaisdukes/quranic-corpus-api`. The app does not follow that repository's
 * branch: it names a commit, and every byte that arrives is checked against
 * the size and SHA-256 recorded here before it is kept. The app never
 * trusts a downloaded manifest for these. Changing the data means changing
 * this file, rebuilding the mirror from it (`scripts/mirror/build-mirror.js`
 * and `scripts/word-study/make-fixtures.js` read these pins from here, so
 * they cannot disagree) and publishing a NEW mirror tag.
 *
 * ── MIRROR FIRST ──────────────────────────────────────────────────────
 *
 * The files are fetched from this repository's own release
 * (`config/mirrors.ts`, tag `data-qac-v1`), and from the corpus's
 * repository at the pinned commit only when the mirror cannot answer. The
 * mirror holds the same bytes, so the same pins check both.
 */
import { mirrorUrl, MIRROR_TAGS } from '../../config/mirrors';

export const WORD_STUDY_REPO = 'kaisdukes/quranic-corpus-api';
export const WORD_STUDY_COMMIT = '17a9062416eccc332111ef3e84f74072d709e187';
export const WORD_STUDY_DIR = 'src/main/resources/data';

export type WordStudyFile = {
  /** The file's name in the mirror release and on the device. */
  name: string;
  /** Its path under `WORD_STUDY_DIR` at `WORD_STUDY_COMMIT`. */
  repoPath: string;
  bytes: number;
  sha256: string;
};

export const WORD_STUDY_FILES: readonly WordStudyFile[] = [
  {
    name: 'word-by-word.txt',
    repoPath: 'translation/word-by-word.txt',
    bytes: 858475,
    sha256: 'f732efe12ed56c36c2f94525ed28f4b4e9a4290bdf31a2640bc210d6a9e015d5',
  },
  {
    name: 'morphology.txt',
    repoPath: 'morphology.txt',
    bytes: 2617763,
    sha256: 'f1d3417be9aac22d54fff9ddc34db0818d7f490d836471a0d9163b3a2c11c065',
  },
  {
    name: 'lemmas.txt',
    repoPath: 'lemmas.txt',
    bytes: 38598,
    sha256: '631fd141d1a0d7b771b638bf8a30a73c97391e5086af98978b9260062cf1ee04',
  },
  {
    name: 'syntax.txt',
    repoPath: 'syntax.txt',
    bytes: 1925133,
    sha256: '9a9037b23c2d8309838171af1b1d4d99528a4f07f8298e97a9d7fa04ce952491',
  },
];

/** The original host, at the pinned commit: it can never answer with other bytes. */
export function wordStudyOriginalUrl(f: WordStudyFile): string {
  return `https://raw.githubusercontent.com/${WORD_STUDY_REPO}/${WORD_STUDY_COMMIT}/${WORD_STUDY_DIR}/${f.repoPath}`;
}

/** This repository's copy, asked first. */
export function wordStudyMirrorUrl(f: WordStudyFile): string {
  return mirrorUrl(MIRROR_TAGS.qac, f.name);
}

/** What the reader is told the download weighs. */
export const WORD_STUDY_DOWNLOAD_BYTES = WORD_STUDY_FILES.reduce((n, f) => n + f.bytes, 0);
