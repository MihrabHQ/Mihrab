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
import { withDownloadDeadline } from '../quran/contentNetwork';
import { quiet } from '../utils/quiet';
import { createBackgroundStore } from './backgroundStore';

export const BACKGROUNDS_TAG = 'data-backgrounds-v1';
const ROOT = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/backgrounds`;
/** One crop is a few hundred kilobytes. */
const FILE_DEADLINE = 60_000;

const fs = ReactNativeBlobUtil.fs;

export const backgroundStore = createBackgroundStore({
  root: ROOT,
  exists: p => fs.exists(p),
  size: async p => Number((await fs.stat(p)).size),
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
    const res = await withDownloadDeadline(
      ReactNativeBlobUtil.config({ path: p, overwrite: true }).fetch('GET', url),
      FILE_DEADLINE,
      'background fetch',
    );
    return res.info().status;
  },
  mv: (a, b) => fs.mv(a, b).then(() => undefined),
  unlink: p => fs.unlink(p),
  url: file => mirrorUrl(BACKGROUNDS_TAG, file),
});
