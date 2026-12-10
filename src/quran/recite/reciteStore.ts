/**
 * The recitation model on this device (docs/quran-recite-build.md §3.6):
 * whether it is here, the download job the Quran download manager runs
 * (`kind: 'recite'`), deleting it, and what this phone can do with it.
 *
 * "Here" is decided once per launch from a small marker written after every
 * file passed its pin, plus the model's size — hashing 19 MB on every launch
 * would cost a second for nothing; the full check runs again on download.
 */
import { useSyncExternalStore } from 'react';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { IS_WEB_APP } from '../../config/webApp';
import appStorage from '../../storage/appStorage';
import { quiet } from '../../utils/quiet';
import type { DownloadError, DownloadOutcome } from '../contentNetwork';
import type { MushafDownloadHandle, MushafDownloadProgress } from '../mushafDownload';
import { mkdirDeep } from '../mushafDownload';
import { fetchPinned, pinMismatch } from '../pinnedDownload';
import { FAST_HOP_S, FAST_MAX_S, FOLLOWER_VERSION, HOP_S, LIVE_MAX_S, PAUSE_MAX_S } from './constants';
import { TOKENS } from './letters';
import {
  RECITE_DOWNLOAD_BYTES, RECITE_FILES, RECITE_MODEL_ID, RECITE_MODEL_VERSION, reciteMirrorUrl,
} from './reciteSource';

export const RECITE_PROGRESS_TOTAL = 100;
/** Room the download needs, with the margin the manager keeps anyway. */
export const RECITE_SPACE_BYTES = 25 * 1024 * 1024;
export const RECITE_CAPABILITY_KEY = 'mihrab.recite.capability.v1';

export function reciteDir(): string {
  return `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/quran/recite/v${RECITE_MODEL_VERSION}`;
}
const markerPath = () => `${reciteDir()}/verified.json`;
const filePath = (name: string) => `${reciteDir()}/${name}`;

export type ReciteModelState = 'unknown' | 'absent' | 'ready';
let state: ReciteModelState = 'unknown';
const listeners = new Set<() => void>();
function setState(s: ReciteModelState) {
  if (s === state) return;
  state = s;
  listeners.forEach(l => l());
}

/** Is the model on this device as pinned? Cheap after the first call. */
export async function hasReciteModel(): Promise<boolean> {
  if (state !== 'unknown') return state === 'ready';
  // Mihrab Web has it preloaded beside the site, marker and all
  // (desktop/scripts/build-web.js): the same check finds it there.
  try {
    const marker = JSON.parse(String(await ReactNativeBlobUtil.fs.readFile(markerPath(), 'utf8')));
    const model = RECITE_FILES.find(f => f.name === 'model.int8.onnx')!;
    const stat = await ReactNativeBlobUtil.fs.stat(filePath(model.name));
    const ok = marker?.sha256 === model.sha256 && Number(stat?.size) === model.bytes;
    setState(ok ? 'ready' : 'absent');
    return ok;
  } catch {
    setState('absent');
    return false;
  }
}

/** The synchronous answer the session needs; 'unknown' counts as absent. */
export function reciteModelPresent(): boolean {
  return state === 'ready';
}

export function useReciteModel(): ReciteModelState {
  return useSyncExternalStore(
    l => {
      listeners.add(l);
      if (state === 'unknown') void hasReciteModel();
      return () => { listeners.delete(l); };
    },
    () => state,
    () => state,
  );
}

export async function reciteModelStats(): Promise<{ bytes: number }> {
  let bytes = 0;
  for (const f of RECITE_FILES) {
    const stat = await ReactNativeBlobUtil.fs.stat(filePath(f.name)).catch(() => null);
    bytes += Number(stat?.size) || 0;
  }
  return { bytes };
}

export async function deleteReciteModel(): Promise<void> {
  await ReactNativeBlobUtil.fs.unlink(`${ReactNativeBlobUtil.fs.dirs.DocumentDir}/quran/recite`).catch(() => undefined);
  setState('absent');
}

/**
 * The manifest that arrived must describe the follower this app runs and the
 * tokens it reads; a model for a newer follower is refused, not misread.
 */
export function manifestProblem(manifest: unknown, tokensTxt: string): string | null {
  const m = manifest as { id?: string; version?: number; follower?: { version?: number } } | null;
  if (!m || m.id !== RECITE_MODEL_ID || m.version !== RECITE_MODEL_VERSION) return 'not this model';
  if (m.follower?.version !== FOLLOWER_VERSION) return `follower ${m.follower?.version}, this app runs ${FOLLOWER_VERSION}`;
  const tokens = tokensTxt.trim().split('\n').map(l => l.split(' ')[0]);
  if (tokens.length !== TOKENS.length || tokens.some((t, i) => t !== TOKENS[i])) return 'tokens differ';
  return null;
}

/**
 * An earlier model's folder (v1 beside v2): 19 MB nothing reads any more.
 * Removed only once this version is on the device and verified, never
 * before — a failed download leaves the old files where they were.
 */
async function removeOtherVersions(): Promise<void> {
  const root = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/quran/recite`;
  const keep = `v${RECITE_MODEL_VERSION}`;
  try {
    const names: string[] = await ReactNativeBlobUtil.fs.ls(root);
    for (const name of names) {
      if (name !== keep && /^v\d+$/.test(name)) {
        await ReactNativeBlobUtil.fs.unlink(`${root}/${name}`).catch(() => undefined);
      }
    }
  } catch (e) {
    quiet('quran/recite/reciteStore', e);
  }
}

function failed(error: DownloadError, interrupted = false): DownloadOutcome {
  return { complete: false, interrupted, error };
}

/** The manager's job: each file only if the device lacks it as pinned. */
export function downloadReciteModel(opts: {
  onProgress?: (p: MushafDownloadProgress) => void;
}): MushafDownloadHandle {
  const abort = new AbortController();
  const total = RECITE_PROGRESS_TOTAL;
  const report = (done: number) =>
    opts.onProgress?.({ done: Math.min(total, Math.floor(done)), total, failed: 0 });
  const cancelled = (): DownloadOutcome => ({ complete: false, interrupted: false });

  const promise = (async (): Promise<DownloadOutcome> => {
    if (IS_WEB_APP) {
      return failed({ key: 'quran.riwayahCouldNotSave', fallback: 'Could not save it to this device.' });
    }
    report(0);
    await mkdirDeep(reciteDir());
    await ReactNativeBlobUtil.fs.unlink(markerPath()).catch(() => undefined);
    setState('absent');
    let have = 0;
    for (const f of RECITE_FILES) {
      if (abort.signal.aborted) return cancelled();
      const path = filePath(f.name);
      if ((await pinMismatch(path, f)) !== null) {
        const part = `${path}.part`;
        const got = await fetchPinned(f, [{ url: reciteMirrorUrl(f), tries: 3 }], part, abort.signal);
        if ('ok' in got) {
          await ReactNativeBlobUtil.fs.unlink(part).catch(() => undefined);
          if (abort.signal.aborted || got.error.key === 'common.cancelled') return cancelled();
          return failed(got.error, got.error.key === 'quran.riwayahUnreachable');
        }
        await ReactNativeBlobUtil.fs.unlink(path).catch(() => undefined);
        await ReactNativeBlobUtil.fs.mv(part, path);
      }
      have += f.bytes;
      report((have / RECITE_DOWNLOAD_BYTES) * (total - 1));
    }
    try {
      const manifest = JSON.parse(String(await ReactNativeBlobUtil.fs.readFile(filePath('recite-model.json'), 'utf8')));
      const tokens = String(await ReactNativeBlobUtil.fs.readFile(filePath('tokens.txt'), 'utf8'));
      const problem = manifestProblem(manifest, tokens);
      if (problem) {
        return failed({
          key: 'recite.newerModel',
          fallback: 'This recitation model is for a newer Mihrab.',
          detail: problem,
        });
      }
      const model = RECITE_FILES.find(f => f.name === 'model.int8.onnx')!;
      await ReactNativeBlobUtil.fs.writeFile(markerPath(), JSON.stringify({ sha256: model.sha256 }), 'utf8');
      await removeOtherVersions();
    } catch (e) {
      quiet('quran/recite/reciteStore', e);
      return failed({ key: 'quran.riwayahWrongFile', fallback: 'The file that arrived is not the one this version of Mihrab expects.' });
    }
    setState('ready');
    report(total);
    return { complete: true, interrupted: false };
  })();

  return { promise, cancel: () => abort.abort() };
}

// ── what this phone can do (§3.6) ───────────────────────────────────────

export type ReciteCapability = 'unknown' | 'live' | 'per-pause' | 'no';

let measured: ReciteCapability = 'unknown';
/** The phone was measured too slow to listen: nothing offers it (until an update measures again). */
export function reciteTooSlow(): boolean {
  return measured === 'no';
}
const capabilityListeners = new Set<() => void>();
export function setMeasuredCapability(c: ReciteCapability): void {
  if (c === measured) return;
  measured = c;
  capabilityListeners.forEach(l => l());
}
/** reciteTooSlow() for a component: re-renders when a measurement lands. */
export function useReciteTooSlow(): boolean {
  return useSyncExternalStore(
    l => {
      capabilityListeners.add(l);
      return () => { capabilityListeners.delete(l); };
    },
    () => measured === 'no',
    () => measured === 'no',
  );
}

/** A benchmark (seconds for one 2 s window) as a capability. */
export function capabilityOf(seconds: number): Exclude<ReciteCapability, 'unknown'> {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'no';
  return seconds <= LIVE_MAX_S ? 'live' : seconds <= PAUSE_MAX_S ? 'per-pause' : 'no';
}

/** How often a phone with this benchmark scores the window (s). */
export function hopFor(seconds: number | null): number {
  return seconds != null && Number.isFinite(seconds) && seconds > 0 && seconds <= FAST_MAX_S ? FAST_HOP_S : HOP_S;
}

/** The stored benchmark (s per 2 s window) for this app version, or null. */
export async function storedBenchmark(appVersion: string): Promise<number | null> {
  try {
    const raw = await appStorage.getItem(RECITE_CAPABILITY_KEY);
    const v = raw ? JSON.parse(raw) : null;
    return v && v.app === appVersion && typeof v.seconds === 'number' ? v.seconds : null;
  } catch {
    return null;
  }
}

/** The stored answer for this app version, or 'unknown' (an update measures again). */
export async function storedCapability(appVersion: string): Promise<ReciteCapability> {
  try {
    const raw = await appStorage.getItem(RECITE_CAPABILITY_KEY);
    const v = raw ? JSON.parse(raw) : null;
    return v && v.app === appVersion && ['live', 'per-pause', 'no'].includes(v.result) ? v.result : 'unknown';
  } catch {
    return 'unknown';
  }
}

export async function storeCapability(appVersion: string, seconds: number): Promise<ReciteCapability> {
  const result = capabilityOf(seconds);
  await appStorage.setItem(RECITE_CAPABILITY_KEY, JSON.stringify({ app: appVersion, result, seconds }));
  return result;
}

/** For tests. */
export function _resetReciteStoreForTests(): void {
  state = 'unknown';
  listeners.clear();
  measured = 'unknown';
  capabilityListeners.clear();
}
