/**
 * Word study on the device (docs/quran-word-study-plan.md §3.3, §4): the
 * four files fetched mirror first and accepted only as pinned, a stopped
 * run resumed without fetching again, the index built and read, rebuilt
 * after a version change without a download, and deleted.
 *
 * The data is real: the corpus's lines for Al-Fātiḥah and 2:1–5 (the
 * first 65 words, from __tests__/fixtures/wordStudy) and the treebank
 * graphs of those āyahs. The pins are made for those excerpts, and the
 * builder is told to expect 65 words instead of 77,429 — the one change
 * from the app. The filesystem is the in-memory one from jest.setup.js.
 */
jest.mock('react-native-mmkv', () => require('../jest/noFastStore'));
import * as BlobUtil from 'react-native-blob-util';
import { createHash } from 'crypto';

jest.mock('../src/quran/wordStudy/wordStudySource', () => {
  const bodies: Record<string, string> = require('./fixtures/wordStudyExcerpt').wordStudyExcerpt();
  const sha = (s: string) => require('crypto').createHash('sha256').update(s, 'utf8').digest('hex');
  const names = ['word-by-word.txt', 'morphology.txt', 'lemmas.txt', 'syntax.txt'];
  const files = names.map(name => ({
    name,
    repoPath: name,
    bytes: bodies[name].length,
    sha256: sha(bodies[name]),
  }));
  return {
    __bodies: bodies,
    WORD_STUDY_COMMIT: 'c0ffee'.padEnd(40, '0'),
    WORD_STUDY_FILES: files,
    WORD_STUDY_DOWNLOAD_BYTES: files.reduce((n: number, f: { bytes: number }) => n + f.bytes, 0),
    wordStudyMirrorUrl: (f: { name: string }) => `https://mirror.example/data-qac-v1/${f.name}`,
    wordStudyOriginalUrl: (f: { name: string }) => `https://original.example/${f.name}`,
  };
});
jest.mock('../src/quran/wordStudy/wordCounts', () => ({
  ...jest.requireActual('../src/quran/wordStudy/wordCounts'),
  ayahWordCounts: () => require('./fixtures/wordStudyExcerpt').EXCERPT_COUNTS,
}));
jest.mock('../src/quran/wordStudy/indexBuild', () => {
  const real = jest.requireActual('../src/quran/wordStudy/indexBuild');
  return {
    ...real,
    buildWordStudyIndex: (t: unknown, c: unknown, on: unknown, o: object = {}) =>
      real.buildWordStudyIndex(t, c, on, { ...o, expectWords: require('./fixtures/wordStudyExcerpt').EXCERPT_WORDS }),
  };
});
jest.mock('../src/quran/downloadNotification', () => ({
  clearDownloadProblemNotification: jest.fn(),
  publishDownloadProgress: jest.fn(),
  finishDownloadNotification: jest.fn(),
}));
jest.mock('../src/quran/downloadSpace', () => ({
  spaceShortfall: async () => 0,
  sizeLabel: () => '1 MB',
}));

import {
  deleteWordStudy,
  downloadWordStudy,
  hasWordStudy,
  hasWordStudyFiles,
  INDEX_VERSION,
  resetWordStudyMemory,
  subscribeWordStudy,
  wordStudyAyah,
  wordStudyDir,
  wordStudyRoots,
  wordStudyStats,
} from '../src/quran/wordStudy/wordStudyStore';
import { _resetWordStudyRebuild, rebuildWordStudyIfNeeded } from '../src/quran/wordStudy/useWordStudy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  hydrateResumableJob,
  quranDownloadState,
  resetQuranDownloadState,
  startQuranDownload,
} from '../src/quran/quranDownloadManager';
import { toArabic } from '../src/quran/wordStudy/buckwalter';

const files = (BlobUtil as unknown as { __files: Map<string, string> }).__files;
/** The excerpt's four files, as the source mock pinned them. */
const mockBodies = (
  jest.requireMock('../src/quran/wordStudy/wordStudySource') as { __bodies: Record<string, string> }
).__bodies;
const config = (BlobUtil as unknown as { default: { config: jest.Mock } }).default.config;

/** What each URL answers: a body, a status, or 'throw' for no answer at all. */
let served: Record<string, string | number> = {};
const asked: string[] = [];
const MIRROR = (n: string) => `https://mirror.example/data-qac-v1/${n}`;
const ORIGINAL = (n: string) => `https://original.example/${n}`;
const NAMES = ['word-by-word.txt', 'morphology.txt', 'lemmas.txt', 'syntax.txt'];
const src = (n: string) => `${wordStudyDir()}/src/${n}`;
const meta = () => `${wordStudyDir()}/idx/v${INDEX_VERSION}/meta.json`;

function serveMirror() {
  for (const n of NAMES) served[MIRROR(n)] = mockBodies[n];
}

beforeEach(() => {
  files.clear();
  asked.length = 0;
  served = {};
  resetWordStudyMemory();
  resetQuranDownloadState();
  _resetWordStudyRebuild();
  config.mockImplementation(({ path: to }: { path: string }) => ({
    fetch: jest.fn(async (_m: string, url: string) => {
      asked.push(url);
      const answer = served[url] ?? 404;
      if (answer === 'throw') throw new Error('socket closed');
      if (typeof answer === 'number') return { info: () => ({ status: answer }) };
      files.set(to, answer);
      return { info: () => ({ status: 200 }) };
    }),
  }));
  // The plain-fetch fallback of `downloadTo`: answers like the streaming one.
  (global as { fetch?: unknown }).fetch = jest.fn(async (url: string) => {
    const answer = served[url] ?? 404;
    if (answer === 'throw') throw new Error('socket closed');
    return typeof answer === 'number'
      ? { ok: false, status: answer }
      : { ok: true, status: 200, blob: async () => new Blob([answer]) };
  });
});

async function run() {
  const progress: number[] = [];
  const outcome = await downloadWordStudy({ onProgress: p => progress.push(p.done) }).promise;
  return { outcome, progress };
}

describe('the download', () => {
  it('fetches the four files from the mirror, builds the index and reads it', async () => {
    serveMirror();
    let told = 0;
    const stop = subscribeWordStudy(() => told++);
    const { outcome, progress } = await run();
    stop();

    expect(outcome).toEqual({ complete: true, interrupted: false });
    expect(asked).toEqual(NAMES.map(MIRROR));
    for (const n of NAMES) expect(files.get(src(n))).toBe(mockBodies[n]);
    expect([...files.keys()].some(k => k.endsWith('.part'))).toBe(false);
    expect(progress[progress.length - 1]).toBe(100);
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
    expect(told).toBe(1);

    expect(await hasWordStudy()).toBe(true);
    expect(JSON.parse(files.get(meta()) as string)).toMatchObject({ v: INDEX_VERSION, sourceCommit: 'c0ffee'.padEnd(40, '0') });

    const bism = await wordStudyAyah(1, 1);
    expect(bism?.words.map(w => w.m)).toEqual(['In (the) name', '(of) Allah,', 'the Most Gracious,', 'the Most Merciful.']);
    expect(bism?.words[0].s[1]).toMatchObject({ k: 'stem', pos: 'N', root: 'سمو' });
    expect(bism?.words[0].n).toBe(2); // bi + ism: two treebank nodes
    expect(bism?.graphs).toHaveLength(1);
    const twoFive = await wordStudyAyah(2, 5);
    expect(twoFive?.words).toHaveLength(8);
    expect(await wordStudyAyah(2, 6)).toBeNull();

    const roots = await wordStudyRoots();
    expect(roots?.['رحم']).toEqual({
      n: 4,
      surahs: 1,
      lemmas: [toArabic('r~aHoma`n'), toArabic('r~aHiym')],
      at: [[1, 1, 3, 0], [1, 1, 4, 1], [1, 3, 1, 0], [1, 3, 2, 1]],
    });
    expect((await wordStudyStats()).indexed).toBe(true);
  });

  it('takes the original when the mirror has the wrong bytes', async () => {
    serveMirror();
    served[MIRROR('lemmas.txt')] = 'not the corpus';
    served[ORIGINAL('lemmas.txt')] = mockBodies['lemmas.txt'];
    const { outcome } = await run();
    expect(outcome.complete).toBe(true);
    expect(asked.filter(u => u.endsWith('lemmas.txt'))).toEqual([MIRROR('lemmas.txt'), ORIGINAL('lemmas.txt')]);
  });

  it('keeps nothing when no host has the pinned file, and says so', async () => {
    serveMirror();
    served[MIRROR('syntax.txt')] = 'wrong';
    served[ORIGINAL('syntax.txt')] = 'also wrong';
    const { outcome } = await run();
    expect(outcome).toMatchObject({ complete: false, interrupted: false, error: { key: 'quran.riwayahWrongFile' } });
    expect(files.has(src('syntax.txt'))).toBe(false);
    expect([...files.keys()].some(k => k.endsWith('.part'))).toBe(false);
    expect(await hasWordStudy()).toBe(false);
  });

  it('calls a network that does not answer an interruption, to be offered again', async () => {
    for (const n of NAMES) {
      served[MIRROR(n)] = 'throw';
      served[ORIGINAL(n)] = 'throw';
    }
    const { outcome } = await run();
    expect(outcome).toMatchObject({ complete: false, interrupted: true, error: { key: 'quran.riwayahUnreachable' } });
  });

  it('resumes with only the files the device lacks, and refetches one that is wrong', async () => {
    files.set(src('word-by-word.txt'), mockBodies['word-by-word.txt']);
    files.set(src('morphology.txt'), mockBodies['morphology.txt']);
    files.set(src('lemmas.txt'), 'truncated');
    serveMirror();
    const { outcome } = await run();
    expect(outcome.complete).toBe(true);
    expect(asked).toEqual([MIRROR('lemmas.txt'), MIRROR('syntax.txt')]);
    expect(files.get(src('lemmas.txt'))).toBe(mockBodies['lemmas.txt']);
  });

  it('stops when cancelled and leaves no index', async () => {
    serveMirror();
    const handle = downloadWordStudy({});
    handle.cancel();
    const outcome = await handle.promise;
    expect(outcome.complete).toBe(false);
    expect(files.has(meta())).toBe(false);
  });

  it('writes no index when the files do not line up with the muṣḥaf', async () => {
    // A pinned file that is one word short: the build must stop.
    const short = mockBodies['word-by-word.txt'].split('\n').slice(1).join('\n');
    files.set(src('word-by-word.txt'), short);
    const realSource = jest.requireMock('../src/quran/wordStudy/wordStudySource') as {
      WORD_STUDY_FILES: Array<{ name: string; bytes: number; sha256: string }>;
    };
    const f = realSource.WORD_STUDY_FILES[0];
    const saved = { bytes: f.bytes, sha256: f.sha256 };
    f.bytes = short.length;
    f.sha256 = createHash('sha256').update(short, 'utf8').digest('hex');
    try {
      serveMirror();
      const { outcome } = await run();
      expect(outcome).toMatchObject({ complete: false, error: { key: 'quran.riwayahWrongFile' } });
      expect(outcome.error?.detail).toMatch(/word-by-word.txt has 64 lines, expected 65/);
      expect(files.has(meta())).toBe(false);
      expect(await hasWordStudy()).toBe(false);
    } finally {
      Object.assign(f, saved);
    }
  });
});

describe('after the download', () => {
  it('treats an index of another version as absent and rebuilds it without a download', async () => {
    serveMirror();
    await run();
    files.set(meta(), JSON.stringify({ v: INDEX_VERSION - 1, builtAt: 'then', sourceCommit: 'c0ffee'.padEnd(40, '0') }));
    resetWordStudyMemory();
    expect(await hasWordStudy()).toBe(false);
    expect(await wordStudyAyah(1, 1)).toBeNull();
    expect(await hasWordStudyFiles()).toBe(true);

    asked.length = 0;
    served = {}; // nothing answers: the rebuild must not need the network
    expect(await rebuildWordStudyIfNeeded()).toBe(true);
    expect(quranDownloadState().running).toEqual({ kind: 'wordStudy' });
    for (let i = 0; i < 50 && quranDownloadState().running; i++) await new Promise(r => setTimeout(r, 0));
    expect(quranDownloadState().last).toMatchObject({ complete: true });
    expect(asked).toEqual([]);
    expect(await hasWordStudy()).toBe(true);
    expect((await wordStudyAyah(1, 7))?.words).toHaveLength(9);
    // Once per launch.
    expect(await rebuildWordStudyIfNeeded()).toBe(false);
  });

  it('treats an index built from another commit as absent', async () => {
    serveMirror();
    await run();
    files.set(meta(), JSON.stringify({ v: INDEX_VERSION, builtAt: 'then', sourceCommit: 'f'.repeat(40) }));
    resetWordStudyMemory();
    expect(await hasWordStudy()).toBe(false);
  });

  it('does not rebuild without all four files', async () => {
    files.set(src('morphology.txt'), mockBodies['morphology.txt']);
    expect(await rebuildWordStudyIfNeeded()).toBe(false);
    expect(quranDownloadState().running).toBeNull();
  });

  it('runs through the download manager', async () => {
    serveMirror();
    expect(startQuranDownload({ kind: 'wordStudy' })).toBe(true);
    expect(quranDownloadState().progress.total).toBe(100);
    for (let i = 0; i < 50 && quranDownloadState().running; i++) await new Promise(r => setTimeout(r, 0));
    expect(quranDownloadState().last).toMatchObject({ complete: true, done: 100, total: 100 });
  });

  it('offers a stopped run again after a restart, and not once the set is whole', async () => {
    const PENDING_KEY = 'mihrab.quran.download.pending';
    await AsyncStorage.setItem(PENDING_KEY, JSON.stringify({ kind: 'wordStudy' }));
    expect(await hydrateResumableJob()).toEqual({ kind: 'wordStudy' });

    serveMirror();
    await run();
    resetQuranDownloadState();
    await AsyncStorage.setItem(PENDING_KEY, JSON.stringify({ kind: 'wordStudy' }));
    expect(await hydrateResumableJob()).toBeNull();
    expect(await AsyncStorage.getItem(PENDING_KEY)).toBeNull();
  });

  it('deletes everything and says so', async () => {
    serveMirror();
    await run();
    expect((await wordStudyStats()).bytes).toBeGreaterThan(0);
    let told = 0;
    const stop = subscribeWordStudy(() => told++);
    await deleteWordStudy();
    stop();
    expect(told).toBe(1);
    expect([...files.keys()].some(k => k.startsWith(wordStudyDir()))).toBe(false);
    expect(await hasWordStudy()).toBe(false);
    expect(await wordStudyAyah(1, 1)).toBeNull();
    expect(await wordStudyStats()).toEqual({ bytes: 0, files: 0, indexed: false });
  });
});
