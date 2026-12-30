/**
 * Secure storage abstraction — task #16.
 *
 * Wraps the app's own secure store (src/native/SecureStore.ts), which uses
 * platform-native APIs:
 *   • iOS: Keychain Services (kSecClassGenericPassword), encrypted at rest
 *     with a per-app key tied to the user's passcode/biometrics.
 *   • Android: EncryptedSharedPreferences from androidx.security.crypto, with
 *     keys backed by the Android Keystore.
 *
 * What goes in here, and why:
 *   Coordinates (lat/lng) are PII. They reveal home, work, mosque, and
 *   travel patterns. AsyncStorage is plaintext on disk — on a rooted/
 *   jailbroken device, anyone with file access can read it. We move ALL
 *   coordinate-bearing fields into this encrypted store, and explicitly
 *   strip them from the AsyncStorage blob.
 *
 * What does NOT go in here:
 *   Theme, language, sound choice, widget color — these aren't sensitive
 *   and going through Keychain on every settings-screen render would add
 *   ~10 ms per read on Android. AsyncStorage stays the home for those.
 *
 * F-Droid compatibility:
 *   The store is the app's own code over androidx.security.crypto
 *   (Apache-2.0): no Google Play Services, no proprietary code.
 */

import { launchRead, launchWrite } from '../boot/launchReads';
import EncryptedStorage from '../native/SecureStore';
import { markEncryptedStoreDegraded } from '../storage/durableWrite';
import {
  unprotectedGet,
  unprotectedRemove,
  unprotectedSet,
} from '../storage/unprotectedStore';
import { coerceLocationPresets } from './locationPresets';
import { coerceOwnTimetables, type OwnTimetable } from './ownTimetable';
import type { LocationPreset } from './types';

/** Single key under which we store the JSON-encoded sensitive settings blob. */
const SECURE_KEY = 'prayerapp.location.v1';

/**
 * Fallback key — task #141.
 *
 * If the platform Keychain rejects writes (errSecMissingEntitlement -34018,
 * locked secure enclave, etc.) we MUST NOT lose the user's coordinates and
 * saved presets. Memory: "user data must never go missing." The fallback is
 * a plaintext file kept out of every backup (`unprotectedStore.ts`) — it
 * used to be AsyncStorage, which Android's cloud backup carries, and is
 * moved out of there when found. That is unfortunately PII at rest, but the
 * alternative is silently dropping the user's home/work coordinates on every
 * settings save — which is worse and breaks every prayer-time fetch. While
 * it is in use, the store reports itself degraded and Settings says so.
 *
 * On every successful encrypted save we drain the fallback (delete the
 * AsyncStorage entry) so PII doesn't linger in plaintext once the keychain
 * is healthy again.
 */
const SECURE_FALLBACK_KEY = 'prayerapp.location.fallback.v1';

export type SecureSettings = {
  /** Manual coordinates entered by the user. */
  manualLatitude?: number;
  manualLongitude?: number;
  /** Place-name label for the manual coordinate (city, country). */
  manualLocationLabel?: string;
  /** Last GPS-resolved coordinates (used for offline + month view). */
  lastFetchedLatitude?: number;
  lastFetchedLongitude?: number;
  /** Reverse-geocoded city name for the current automatic location. */
  autoLocationLabel?: string;
  /** User-saved location presets — task #18. PII (coordinates), encrypted at rest. */
  locationPresets?: LocationPreset[];
  /** Mosques' own timetables: their places, and times that give a place away. */
  ownTimetables?: OwnTimetable[];
};

/** The set of fields that this module owns. Used by the migration to know
 *  what to strip from the plaintext store. Exported so storage.ts and the
 *  regression tests share one source of truth. */
export const SECURE_FIELD_NAMES: ReadonlyArray<keyof SecureSettings> = [
  'manualLatitude',
  'manualLongitude',
  'manualLocationLabel',
  'lastFetchedLatitude',
  'lastFetchedLongitude',
  'autoLocationLabel',
  'locationPresets',
  'ownTimetables',
];

async function readFallback(): Promise<SecureSettings | null> {
  try {
    let raw = await unprotectedGet(SECURE_FALLBACK_KEY);
    if (!raw) {
      // Where older builds kept it: moved out, since that store is backed up.
      raw = await launchRead(SECURE_FALLBACK_KEY);
      if (!raw) return null;
      try {
        await unprotectedSet(SECURE_FALLBACK_KEY, raw);
        await launchWrite(SECURE_FALLBACK_KEY, null);
      } catch {
        /* left where it was: better backed up than gone */
      }
    }
    markEncryptedStoreDegraded();
    return sanitize(JSON.parse(raw) as Partial<SecureSettings>);
  } catch {
    return null;
  }
}

async function writeFallback(s: SecureSettings): Promise<void> {
  try {
    await unprotectedSet(SECURE_FALLBACK_KEY, JSON.stringify(sanitize(s)));
    markEncryptedStoreDegraded();
  } catch (e) {
    // Even the file is failing. Last-resort log; nothing else we can do.
    console.warn('secureStorage.writeFallback failed:', e);
  }
}

async function clearFallback(): Promise<void> {
  await unprotectedRemove(SECURE_FALLBACK_KEY);
  try {
    await launchWrite(SECURE_FALLBACK_KEY, null);
  } catch {
    // ignore
  }
}

/**
 * What a read of the secure store found, and whether it COULD read it.
 *
 * `failed` is true only when the encrypted store threw (locked Keychain,
 * corrupt entry) and there was no fallback to stand in for it — when the
 * empty result is "unknown", not "nothing saved". A caller that is going
 * to write the result back needs the difference: writing an unknown as an
 * empty one is how a locked Keychain at launch erased somebody's saved
 * locations on the next unrelated settings change.
 */
export type SecureRead = { settings: SecureSettings; failed: boolean };

export async function readSecureSettings(): Promise<SecureRead> {
  // Try the encrypted store first. If that returns nothing OR throws, fall
  // back to the plaintext AsyncStorage entry written when a previous save
  // failed — task #141. Without this fallback, a transient Keychain error
  // would erase the user's saved coordinates / presets on the next session.
  let failed = false;
  try {
    const raw = await EncryptedStorage.getItem(SECURE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SecureSettings>;
      return { settings: sanitize(parsed), failed: false };
    }
  } catch (e) {
    console.warn('secureStorage.loadSecureSettings (encrypted) failed:', e);
    failed = true;
  }

  // The fallback is written only by a save the encrypted store refused and
  // drained by the next one it accepted, so when it exists it is the newest.
  const fallback = await readFallback();
  if (fallback) return { settings: fallback, failed: false };
  return { settings: {}, failed };
}

export async function loadSecureSettings(): Promise<SecureSettings> {
  return (await readSecureSettings()).settings;
}

/**
 * Write to the plaintext fallback only, leaving the encrypted entry as it
 * is. For a location the user set while the encrypted store could not be
 * read: it must survive a relaunch, and it must not be written over an
 * entry nobody could see.
 */
export async function saveSecureFallback(s: SecureSettings): Promise<void> {
  await writeFallback(sanitize(s));
}

export async function saveSecureSettings(s: SecureSettings): Promise<void> {
  const sanitized = sanitize(s);
  try {
    await EncryptedStorage.setItem(SECURE_KEY, JSON.stringify(sanitized));
    // Encrypted save succeeded — drain the plaintext fallback so PII doesn't
    // linger on disk once the keychain is healthy.
    await clearFallback();
  } catch (e) {
    // Memory: user data must never go missing. The encrypted store rejected
    // the write (e.g., errSecMissingEntitlement -34018 on misconfigured iOS
    // builds, secure enclave locked, etc.). Persist to plaintext AsyncStorage
    // so the next session still has the user's coords + presets, and re-throw
    // so the caller can surface a recoverable warning if it wants to.
    console.error(
      'secureStorage.saveSecureSettings failed (using fallback):',
      e,
    );
    await writeFallback(sanitized);
    throw e;
  }
}

export async function clearSecureSettings(): Promise<void> {
  try {
    await EncryptedStorage.removeItem(SECURE_KEY);
  } catch (e) {
    console.warn('secureStorage.clearSecureSettings failed:', e);
  }
  // Also drop the plaintext fallback (task #141) — `clear` should leave no
  // trace of secure data in either store.
  await clearFallback();
}

/** Drop unrecognised keys and coerce types. */
function sanitize(input: Partial<SecureSettings>): SecureSettings {
  const out: SecureSettings = {};
  if (typeof input.manualLatitude === 'number')
    out.manualLatitude = input.manualLatitude;
  if (typeof input.manualLongitude === 'number')
    out.manualLongitude = input.manualLongitude;
  if (typeof input.manualLocationLabel === 'string')
    out.manualLocationLabel = input.manualLocationLabel;
  if (typeof input.lastFetchedLatitude === 'number')
    out.lastFetchedLatitude = input.lastFetchedLatitude;
  if (typeof input.lastFetchedLongitude === 'number')
    out.lastFetchedLongitude = input.lastFetchedLongitude;
  if (typeof input.autoLocationLabel === 'string')
    out.autoLocationLabel = input.autoLocationLabel;
  if (input.locationPresets !== undefined) {
    out.locationPresets = coerceLocationPresets(input.locationPresets);
  }
  const own = coerceOwnTimetables(input.ownTimetables);
  if (own) out.ownTimetables = own;
  return out;
}

/** Extract just the sensitive fields from a full settings blob. */
export function extractSecureFields(
  settings: Record<string, unknown>,
): SecureSettings {
  return sanitize(settings as Partial<SecureSettings>);
}

/** Return a copy of settings with all sensitive fields removed. The caller
 *  passes this stripped blob to AsyncStorage. */
export function stripSecureFields<T extends Record<string, unknown>>(
  settings: T,
): T {
  const out = { ...settings };
  for (const k of SECURE_FIELD_NAMES) {
    delete out[k];
  }
  return out;
}

/** True if the input contains any of the sensitive fields — used by the
 *  migration to detect a pre-task-#16 plaintext blob. */
export function hasSecureFields(input: Record<string, unknown>): boolean {
  for (const k of SECURE_FIELD_NAMES) {
    if (input[k] !== undefined) return true;
  }
  return false;
}
