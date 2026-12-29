/**
 * Where a record goes when the encrypted store will not take it, and why
 * that is no longer AsyncStorage.
 *
 * `durableWrite.ts` and `secureStorage.ts` keep a plaintext copy of a
 * record the Keychain / Keystore refused, because a prayer log that
 * silently evaporates is worse than one stored without encryption. That
 * copy used to sit in AsyncStorage — and on Android the AsyncStorage
 * database (RKStorage) is exactly what the app's backup rules hand to
 * Google's cloud backup and to device-to-device transfer, and on iOS it
 * lives under Application Support, which iCloud backs up. So a degraded
 * Keystore did not only leave a journal unencrypted on the phone; it
 * could carry it, unencrypted, into a backup. (Reported privately against
 * 91cabca0.)
 *
 * Here it is one small file per key in a folder no backup takes:
 *   • Android: the app's files directory, which backup_rules.xml and
 *     data_extraction_rules.xml do not include — only RKStorage and the
 *     shared preferences are.
 *   • iOS / Mac: Library (never the Documents folder the Files app shows),
 *     each file marked excluded from backup.
 *   • Desktop: the app's data folder.
 *
 * Still plaintext, still inside the app's own sandbox. The sync identity
 * and the paired-device list never come here at all — see `sensitive` in
 * `durableWrite.ts`.
 */
import { Platform } from 'react-native';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { nativeModule } from '../native/nativeModule';
import NativeSyncFolder from '../native/specs/NativeSyncFolder';
import { noted, quiet } from '../utils/quiet';

function folder(): string {
  const dirs = ReactNativeBlobUtil.fs.dirs as { LibraryDir?: string; DocumentDir: string };
  // Library on Apple platforms: Documents is what the Files app shows.
  const base = Platform.OS === 'ios' && dirs.LibraryDir ? dirs.LibraryDir : dirs.DocumentDir;
  return `${base}/unprotected`;
}

function pathFor(key: string): string {
  return `${folder()}/${encodeURIComponent(key)}`;
}

/** The plaintext copy of a key, or null. Never throws. */
export async function unprotectedGet(key: string): Promise<string | null> {
  try {
    const path = pathFor(key);
    if (!(await ReactNativeBlobUtil.fs.exists(path))) return null;
    return await ReactNativeBlobUtil.fs.readFile(path, 'utf8');
  } catch (quietError) {
    quiet('storage/unprotectedStore', quietError);
    return null;
  }
}

/** Keep a plaintext copy. Throws if the file cannot be written. */
export async function unprotectedSet(key: string, value: string): Promise<void> {
  const dir = folder();
  if (!(await ReactNativeBlobUtil.fs.exists(dir))) {
    await ReactNativeBlobUtil.fs.mkdir(dir);
  }
  const path = pathFor(key);
  await ReactNativeBlobUtil.fs.writeFile(path, value, 'utf8');
  if (Platform.OS === 'ios') {
    // ── OUT OF THE BACKUP, OR NOT KEPT ───────────────────────────────────
    //
    // Library is backed up to iCloud and to a computer unless a file says
    // otherwise, and this file is the one copy of a record that is not
    // encrypted. The flag used to be asked for and its failure ignored
    // ("belt and braces"), which made "excluded from backups" a hope
    // (security review, December 2026). Now a copy that cannot be kept
    // out of the backup is not kept: it is removed and the write fails,
    // and the caller reports the original error as it would have with no
    // fallback at all.
    if (!(await excludedFromBackup(path))) {
      await ReactNativeBlobUtil.fs.unlink(path).catch(noted('storage/unprotectedStore'));
      throw new Error(`The plain copy of ${key} could not be kept out of the backup`);
    }
  }
}

/**
 * Mark a file as not for backup, and know that it took. False when the
 * file does not say it is excluded afterwards, or when nothing can ask.
 *
 * The native side sets the mark and then reads it back from the file
 * (`SyncFolder.swift`, `excludeFromBackup`). Until this the answer was the
 * library call's: a call that resolved was taken as a file that was
 * excluded (security review follow-up, December 2026). A build without the
 * native method has no way to know, and is answered false: the copy is not
 * kept.
 */
async function excludedFromBackup(path: string): Promise<boolean> {
  // Through `nativeModule`, as every caller of a contract goes: a method
  // only iOS implements is not handed to Android at all.
  const check: ((p: string) => Promise<boolean>) | undefined = nativeModule(NativeSyncFolder, 'SyncFolder')?.excludeFromBackup;
  if (typeof check !== 'function') return false;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if ((await check(path)) === true) return true;
    } catch (quietError) {
      quiet('storage/unprotectedStore', quietError);
    }
  }
  return false;
}

/** Drop the plaintext copy, if there is one. Never throws. */
export async function unprotectedRemove(key: string): Promise<void> {
  try {
    const path = pathFor(key);
    if (await ReactNativeBlobUtil.fs.exists(path)) {
      await ReactNativeBlobUtil.fs.unlink(path);
    }
  } catch (quietError) {
    quiet('storage/unprotectedStore', quietError);
    /* a copy that will not go is stale, not wrong: the real store wins on read */
  }
}
