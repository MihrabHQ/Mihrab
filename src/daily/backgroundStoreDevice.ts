/**
 * The background store on the phone: `<Documents>/backgrounds/`, fetched
 * from the `data-backgrounds-v1` release on Mihrab's own mirror, the only
 * host (docs/daily-cards-plan.md §2.4).
 *
 * Out of backups: Android's backup rules include only the settings
 * database and preferences, so nothing under `files/` is backed up; on iOS
 * the folder is marked with `SyncFolder.excludeFromBackup`, best effort —
 * a phone that cannot mark it still has photos it can download again.
 */
import ReactNativeBlobUtil from 'react-native-blob-util';
import { Platform } from 'react-native';
import { mirrorUrl } from '../config/mirrors';
import { nativeModule } from '../native/nativeModule';
import NativeSyncFolder from '../native/specs/NativeSyncFolder';
import { fetchContentOnce, withDownloadDeadline } from '../quran/contentNetwork';
import { quiet } from '../utils/quiet';
import { createBackgroundStore } from './backgroundStore';

export const BACKGROUNDS_TAG = 'data-backgrounds-v1';
const ROOT = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/backgrounds`;
/** One crop is a few hundred kilobytes. */
const FILE_DEADLINE = 60_000;

const fs = ReactNativeBlobUtil.fs;

let streamingWorks = true;

/** The fallback transport: the whole file through fetch, written as base64. */
async function fetchViaRNFetch(url: string, dest: string): Promise<number> {
  const response = await fetchContentOnce(url, undefined, FILE_DEADLINE);
  if (!response.ok) return response.status;
  const blob = await response.blob();
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('background: read failed'));
    reader.onloadend = () => {
      const result = String(reader.result ?? '');
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.readAsDataURL(blob);
  });
  await fs.unlink(dest).catch(() => undefined);
  await fs.writeFile(dest, base64, 'base64');
  return 200;
}

export const backgroundStore = createBackgroundStore({
  root: ROOT,
  exists: p => fs.exists(p),
  size: async p => Number((await fs.stat(p)).size),
  list: async p => ((await fs.exists(p)) ? (await fs.lstat(p)).map(e => ({ name: String(e.filename), size: Number(e.size) })) : []),
  sha256: async p => String(await fs.hash(p, 'sha256')).toLowerCase(),
  mkdir: async p => {
    if (!(await fs.exists(p))) await fs.mkdir(p);
    if (Platform.OS === 'ios') {
      try {
        await nativeModule(NativeSyncFolder, 'SyncFolder')?.excludeFromBackup?.(p);
      } catch (e) {
        quiet('daily/backgroundStore', e);
      }
    }
  },
  fetchTo: async (url, p) => {
    if (streamingWorks) {
      try {
        const res = await withDownloadDeadline(
          ReactNativeBlobUtil.config({ path: p, overwrite: true }).fetch('GET', url),
          FILE_DEADLINE,
          'background fetch',
        );
        return res.info().status;
      } catch (e) {
        // As the audio store learned (audioStore `streamingAudioWorks`):
        // some networks break the streamed transport ("Download
        // interrupted.") but not a plain fetch. One failure condemns it for
        // the session, and this file is tried the other way at once.
        quiet('daily/backgroundStore', e);
        streamingWorks = false;
      }
    }
    return fetchViaRNFetch(url, p);
  },
  mv: (a, b) => fs.mv(a, b).then(() => undefined),
  unlink: p => fs.unlink(p),
  url: file => mirrorUrl(BACKGROUNDS_TAG, file),
});
