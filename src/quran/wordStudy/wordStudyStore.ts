/**
 * Word study on the device: the corpus's four files, verbatim, and the
 * index built from them (docs/quran-word-study-plan.md §3.3, §4).
 *
 * Layout, under <Documents>/quran/wordstudy/:
 *
 *   src/<name>                the four files, each checked against its pin
 *   idx/v<INDEX_VERSION>/
 *     s/<surah>.json          `SurahIndex`
 *     roots.json              `RootsIndex`
 *     meta.json               { v, builtAt, sourceCommit } — written LAST
 *
 * ── ONE JOB ───────────────────────────────────────────────────────────
 *
 * The Quran download manager runs it (`kind: 'wordStudy'`): each file the
 * device lacks is fetched to `<name>.part`, from this repository's mirror
 * once and then the corpus at the pinned commit, accepted only at the
 * pinned size and SHA-256 (`fetchPinned`), and moved into place. A file
 * already there that passes the pin is not fetched again, so a run that
 * stops resumes where it was. Then the index is built, a surah at a time
 * with a pause for the UI between surahs; the job is done when
 * `meta.json` is written. An index from an older `INDEX_VERSION` — or
 * from another commit — is not read, and the same job rebuilds it from the
 * stored files without a download.
 *
 * Not in the browser (`IS_WEB_APP`): there is no file storage there.
 */
import ReactNativeBlobUtil from 'react-native-blob-util';
import { IS_WEB_APP } from '../../config/webApp';
import type { DownloadError, DownloadOutcome } from '../contentNetwork';
import type { MushafDownloadHandle, MushafDownloadProgress } from '../mushafDownload';
import { mkdirDeep } from '../mushafDownload';
import { fetchPinned, pinMismatch } from '../pinnedDownload';
import { quiet } from '../../utils/quiet';
import { buildWordStudyIndex, type RootsIndex, type SurahIndex } from './indexBuild';
import type { Graph } from './parse';
import { ayahWordCounts } from './wordCounts';
import {
  WORD_STUDY_COMMIT,
  WORD_STUDY_DOWNLOAD_BYTES,
  WORD_STUDY_FILES,
  wordStudyMirrorUrl,
  wordStudyOriginalUrl,
  type WordStudyFile,
} from './wordStudySource';

/**
 * The version of the index the builder writes. Bump it with any change to
 * what `buildWordStudyIndex` produces: an index of another version is
 * treated as absent and rebuilt from the stored files.
 *
 *   1  first build
 */
export const INDEX_VERSION = 1;

/**
 * Files plus index, for the space check: 5.4 MB of files and a 13.9 MB
 * index (measured by `wordStudyIndexFull.test.ts`), with room.
 */
export const WORD_STUDY_SPACE_BYTES = 25 * 1024 * 1024;

/** Progress is counted in hundredths: the files to 60, the index to 100. */
export const WORD_STUDY_PROGRESS_TOTAL = 100;
const FILES_SHARE = 60;

export function wordStudyDir(): string {
  return `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/quran/wordstudy`;
}
const srcDir = () => `${wordStudyDir()}/src`;
const idxRoot = () => `${wordStudyDir()}/idx`;
const idxDir = () => `${idxRoot()}/v${INDEX_VERSION}`;
const srcPath = (f: WordStudyFile) => `${srcDir()}/${f.name}`;
const surahPath = (surah: number) => `${idxDir()}/s/${surah}.json`;
const rootsPath = () => `${idxDir()}/roots.json`;
const metaPath = () => `${idxDir()}/meta.json`;

type Meta = { v: number; builtAt: string; sourceCommit: string };

// ── reading ─────────────────────────────────────────────────────────────

/** The index is current; null until first asked. */
let ready: boolean | null = null;
/** Surah files read, most recent last. Al-Baqarah's is about a megabyte, so only a few are kept. */
const surahs = new Map<number, SurahIndex>();
const SURAHS_KEPT = 6;
let roots: RootsIndex | null = null;

/** Drop everything read — after a build or a delete, and for tests. */
export function resetWordStudyMemory(): void {
  ready = null;
  surahs.clear();
  roots = null;
}

/**
 * Told when the set on the device changes — an index was built, or the set
 * was deleted — so every surface reading it reads again (`useWordStudy`).
 */
const changeListeners = new Set<() => void>();

export function subscribeWordStudy(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

function changed(): void {
  for (const l of [...changeListeners]) {
    try {
      l();
    } catch (e) {
      quiet('quran/wordStudy/wordStudyStore', e);
    }
  }
}

async function readJson<T>(path: string): Promise<T | null> {
  try {
    if (!(await ReactNativeBlobUtil.fs.exists(path))) return null;
    return JSON.parse(String(await ReactNativeBlobUtil.fs.readFile(path, 'utf8'))) as T;
  } catch {
    return null;
  }
}

/** Is a current index on the device? The answer is kept until a build or a delete. */
export async function hasWordStudy(): Promise<boolean> {
  if (IS_WEB_APP) return false;
  if (ready !== null) return ready;
  const meta = await readJson<Meta>(metaPath());
  ready = meta?.v === INDEX_VERSION && meta.sourceCommit === WORD_STUDY_COMMIT;
  return ready;
}

/** All four files are on the device by name (not hashed: for deciding what to offer). */
export async function hasWordStudyFiles(): Promise<boolean> {
  if (IS_WEB_APP) return false;
  try {
    for (const f of WORD_STUDY_FILES) {
      const stat = await ReactNativeBlobUtil.fs.stat(srcPath(f)).catch(() => null);
      if (!stat || Number(stat.size) !== f.bytes) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** One surah's index, from memory or disk; null without a current index. */
export async function wordStudySurah(surah: number): Promise<SurahIndex | null> {
  const hit = surahs.get(surah);
  if (hit) {
    surahs.delete(surah);
    surahs.set(surah, hit);
    return hit;
  }
  if (!(await hasWordStudy())) return null;
  const file = await readJson<SurahIndex>(surahPath(surah));
  if (!file || file.v !== 1 || file.surah !== surah || !Array.isArray(file.ayahs)) return null;
  surahs.set(surah, file);
  while (surahs.size > SURAHS_KEPT) surahs.delete(surahs.keys().next().value as number);
  return file;
}

/** One āyah's words and graphs; null without a current index or for an āyah it lacks. */
export async function wordStudyAyah(
  surah: number,
  ayah: number,
): Promise<{ words: SurahIndex['ayahs'][number]['w']; graphs: Graph[] } | null> {
  const file = await wordStudySurah(surah);
  const entry = file?.ayahs[ayah - 1];
  if (!file || !entry) return null;
  return { words: entry.w, graphs: entry.g.map(i => file.graphs[i]).filter(g => g !== undefined) };
}

/**
 * One āyah's words and graphs from memory, without waiting: the entry when
 * its surah has been read, null when the set is known to be absent, and
 * undefined when only the disk can say. For a list that should draw an
 * āyah's blocks on its first frame rather than a frame after.
 */
export function wordStudyAyahCached(
  surah: number,
  ayah: number,
): { words: SurahIndex['ayahs'][number]['w']; graphs: Graph[] } | null | undefined {
  if (ready === false) return null;
  const file = surahs.get(surah);
  if (!file) return undefined;
  const entry = file.ayahs[ayah - 1];
  return entry ? { words: entry.w, graphs: entry.g.map(i => file.graphs[i]).filter(g => g !== undefined) } : null;
}

/** Every root's places — about a megabyte, read on first need and kept. */
export async function wordStudyRoots(): Promise<RootsIndex | null> {
  if (roots) return roots;
  if (!(await hasWordStudy())) return null;
  roots = await readJson<RootsIndex>(rootsPath());
  return roots;
}

/** Bytes on the device (files and index), for the Downloads screen. */
export async function wordStudyStats(): Promise<{ bytes: number; files: number; indexed: boolean }> {
  if (IS_WEB_APP) return { bytes: 0, files: 0, indexed: false };
  // A file is stat-ed; anything else that exists is listed and walked.
  // An index of an older version is counted too: it is on the device
  // until the rebuild replaces it.
  const sizeOf = async (p: string): Promise<number> => {
    try {
      const st = await ReactNativeBlobUtil.fs.stat(p).catch(() => null);
      if (st && st.type !== 'directory') return Number(st.size) || 0;
      if (!(await ReactNativeBlobUtil.fs.exists(p))) return 0;
      let sum = 0;
      for (const name of await ReactNativeBlobUtil.fs.ls(p)) sum += await sizeOf(`${p}/${name}`);
      return sum;
    } catch {
      return 0;
    }
  };
  let files = 0;
  for (const f of WORD_STUDY_FILES) {
    const stat = await ReactNativeBlobUtil.fs.stat(srcPath(f)).catch(() => null);
    if (stat && Number(stat.size) === f.bytes) files++;
  }
  return { bytes: await sizeOf(wordStudyDir()), files, indexed: await hasWordStudy() };
}

export async function deleteWordStudy(): Promise<void> {
  resetWordStudyMemory();
  await ReactNativeBlobUtil.fs.unlink(wordStudyDir()).catch(() => undefined);
  ready = false;
  changed();
}

// ── the job ─────────────────────────────────────────────────────────────

const pause = () => new Promise<void>(r => setTimeout(r, 0));

function failed(error: DownloadError, interrupted = false): DownloadOutcome {
  return { complete: false, interrupted, error };
}

/**
 * Fetch what is missing and build the index. Same contract as every
 * manager job; `progress.done` counts hundredths.
 */
export function downloadWordStudy(opts: {
  onProgress?: (p: MushafDownloadProgress) => void;
}): MushafDownloadHandle {
  const abort = new AbortController();
  const total = WORD_STUDY_PROGRESS_TOTAL;
  const report = (done: number) =>
    opts.onProgress?.({ done: Math.min(total, Math.floor(done)), total, failed: 0 });
  const cancelled = (): DownloadOutcome => ({ complete: false, interrupted: false });

  const promise = (async (): Promise<DownloadOutcome> => {
    if (IS_WEB_APP) {
      return failed({ key: 'quran.riwayahCouldNotSave', fallback: 'Could not save it to this device.' });
    }
    report(0);
    await mkdirDeep(srcDir());

    // The files: each only if the device lacks it as pinned.
    let have = 0;
    for (const f of WORD_STUDY_FILES) {
      if (abort.signal.aborted) return cancelled();
      const path = srcPath(f);
      if ((await pinMismatch(path, f)) !== null) {
        const part = `${path}.part`;
        const got = await fetchPinned(
          f,
          [
            { url: wordStudyMirrorUrl(f), tries: 1 },
            { url: wordStudyOriginalUrl(f), tries: 3 },
          ],
          part,
          abort.signal,
        );
        if ('ok' in got) {
          await ReactNativeBlobUtil.fs.unlink(part).catch(() => undefined);
          if (abort.signal.aborted || got.error.key === 'common.cancelled') return cancelled();
          // Unreachable is the network's fault: offered again, not called a failure.
          return failed(got.error, got.error.key === 'quran.riwayahUnreachable');
        }
        await ReactNativeBlobUtil.fs.unlink(path).catch(() => undefined);
        await ReactNativeBlobUtil.fs.mv(part, path);
      }
      have += f.bytes;
      report((have / WORD_STUDY_DOWNLOAD_BYTES) * FILES_SHARE);
    }

    // The index. The old one goes first: a half-built index has no meta
    // and is never read, and an index of another version is never read.
    resetWordStudyMemory();
    await ReactNativeBlobUtil.fs.unlink(idxRoot()).catch(() => undefined);
    try {
      const read = (name: string) =>
        ReactNativeBlobUtil.fs.readFile(`${srcDir()}/${name}`, 'utf8').then(String);
      const texts = {
        morphology: await read('morphology.txt'),
        meanings: await read('word-by-word.txt'),
        lemmas: await read('lemmas.txt'),
        syntax: await read('syntax.txt'),
      };
      await pause();
      const counts = ayahWordCounts('v2');
      await mkdirDeep(`${idxDir()}/s`);
      const built = await buildWordStudyIndex(
        texts,
        counts,
        async s => {
          await ReactNativeBlobUtil.fs.writeFile(surahPath(s.surah), JSON.stringify(s), 'utf8');
          report(FILES_SHARE + (s.surah / 114) * (total - FILES_SHARE - 1));
          await pause();
        },
        { shouldStop: () => abort.signal.aborted },
      );
      if (!built) {
        await ReactNativeBlobUtil.fs.unlink(idxRoot()).catch(() => undefined);
        return cancelled();
      }
      await ReactNativeBlobUtil.fs.writeFile(rootsPath(), JSON.stringify(built.roots), 'utf8');
      const meta: Meta = { v: INDEX_VERSION, builtAt: new Date().toISOString(), sourceCommit: WORD_STUDY_COMMIT };
      await ReactNativeBlobUtil.fs.writeFile(metaPath(), JSON.stringify(meta), 'utf8');
    } catch (e) {
      quiet('quran/wordStudy/wordStudyStore', e);
      await ReactNativeBlobUtil.fs.unlink(idxRoot()).catch(() => undefined);
      resetWordStudyMemory();
      return failed({
        key: 'quran.riwayahWrongFile',
        fallback: 'The file that arrived is not the one this version of Mihrab expects.',
        detail: String(e instanceof Error ? e.message : e),
      });
    }
    resetWordStudyMemory();
    report(total);
    changed();
    return { complete: true, interrupted: false };
  })();

  return { promise, cancel: () => abort.abort() };
}
