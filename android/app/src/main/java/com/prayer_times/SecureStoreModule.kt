package com.prayer_times

import android.content.Context
import android.content.SharedPreferences
import android.util.Log
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.prayer_times.specs.NativeMihrabSecureStoreSpec

/**
 * The encrypted store behind src/native/SecureStore.ts: the saved place,
 * the prayer journal, the fasting log and this device's sync identity.
 *
 * The app's own, in place of react-native-encrypted-storage, which is no
 * longer maintained. IT OPENS THE SAME FILE WITH THE SAME KEYS: the
 * preferences file [FILE], a master key of the same scheme (AES-256-GCM in
 * the Android Keystore, under androidx's default alias), keys encrypted
 * with AES-256-SIV and values with AES-256-GCM — so everything a copy of
 * the app wrote through the library is read here as it was, with nothing
 * to move. Change none of the four without a migration: a different file
 * or scheme is an empty journal.
 *
 * ── WHEN THE ENCRYPTED FILE CANNOT BE OPENED ──────────────────────────
 *
 * The library fell back to a plain preferences file of the same name, and
 * for a while so did this, for every key. Two things were wrong with that
 * (security review, December 2026):
 *
 *  - It answered a write with success. The app's rule for this device's
 *    sync identity and its lists of trusted and removed devices is that
 *    they are stored encrypted or NOT AT ALL (`durableWrite.ts`,
 *    `sensitive`), and a plain file that says "saved" defeats it.
 *  - It is not rare. The file was in the app's backup, the Keystore's key
 *    is not: on a phone restored from a backup or set up from another
 *    phone the file arrives and can never be opened, on every start.
 *
 * So now ([open]):
 *
 *  1. The file opens: as before.
 *  2. It does not, but the Keystore works: a second encrypted file,
 *     [FILE_2], takes its place. What an older build wrote to the plain
 *     file is read through and moved into it key by key — except the
 *     sensitive keys, which are deleted there and never read.
 *  3. The Keystore itself is failing: the plain file, as before, for
 *     ordinary records; the sensitive keys are refused in both directions
 *     and any plain copy of them deleted.
 *
 * Neither file is in the backup any more (res/xml/backup_rules.xml).
 */
class SecureStoreModule(context: ReactApplicationContext) : NativeMihrabSecureStoreSpec(context) {
  override fun getName() = NAME

  // The process's one store, opened once: by `warm` on a start that shows a
  // window, or by the first call here.
  private val opened: Opened? get() = store(reactApplicationContext).value

  override fun setItem(key: String, value: String, promise: Promise) {
    val store = opened ?: return promise.reject(E_STORE, "The secure store could not be opened")
    if (!store.encrypted && key in SENSITIVE_KEYS) {
      return promise.reject(E_STORE, "No encrypted store: $key is not stored unencrypted")
    }
    if (!store.prefs.edit().putString(key, value).commit()) {
      return promise.reject(E_STORE, "Could not save $key")
    }
    // The encrypted file has it: an older plain copy is not left behind.
    store.plain?.let { if (it.contains(key)) it.edit().remove(key).commit() }
    promise.resolve(null)
  }

  override fun getItem(key: String, promise: Promise) {
    val store = opened ?: return promise.reject(E_STORE, "The secure store could not be opened")
    if (!store.encrypted && key in SENSITIVE_KEYS) {
      return promise.reject(E_STORE, "No encrypted store: $key is not read unencrypted")
    }
    try {
      val value = store.prefs.getString(key, null)
      if (value != null || store.plain == null || key in SENSITIVE_KEYS) return promise.resolve(value)
      // An ordinary record from when this device had only the plain file:
      // moved into the encrypted one, and gone from the plain one once it
      // is safely there.
      val old = try { store.plain.getString(key, null) } catch (e: ClassCastException) { null }
      if (old != null && store.prefs.edit().putString(key, old).commit()) {
        store.plain.edit().remove(key).commit()
      }
      promise.resolve(old)
    } catch (e: Exception) {
      // A value that cannot be decrypted is an error to the caller, never
      // "nothing stored": durableWrite tells the two apart before it writes.
      promise.reject(E_STORE, "Could not read $key", e)
    }
  }

  override fun removeItem(key: String, promise: Promise) {
    val store = opened ?: return promise.reject(E_STORE, "The secure store could not be opened")
    val gone = store.prefs.edit().remove(key).commit()
    store.plain?.let { if (it.contains(key)) it.edit().remove(key).commit() }
    if (gone) promise.resolve(null) else promise.reject(E_STORE, "Could not remove $key")
  }

  /**
   * The store as it was opened: where values go, whether that place is
   * encrypted, and — beside an encrypted [FILE_2] — the plain file an
   * older build may have left ordinary records in.
   */
  class Opened(val prefs: SharedPreferences, val encrypted: Boolean, val plain: SharedPreferences? = null)

  companion object {
    const val NAME = "MihrabSecureStore"
    /** react-native-encrypted-storage's file. See the note on the class. */
    const val FILE = "RN_ENCRYPTED_STORAGE_SHARED_PREF"
    /** The encrypted file used when [FILE] cannot be opened on this device. */
    const val FILE_2 = "MIHRAB_SECURE_STORE_2"
    private const val E_STORE = "E_SECURE_STORE"

    /**
     * Stored encrypted or not at all: this device's sync identity and who
     * it trusts. The same three as src/storage/sensitiveKeys.ts (a test
     * holds the two lists together).
     */
    val SENSITIVE_KEYS = setOf(
      "prayerapp.sync.secret.v1",
      "prayerapp.sync.peers.v1",
      "prayerapp.sync.removed.v1",
    )

    @Volatile private var shared: Lazy<Opened?>? = null

    private fun store(context: Context): Lazy<Opened?> =
      shared ?: synchronized(this) {
        shared ?: lazy { open(context.applicationContext) }.also { shared = it }
      }

    /**
     * OPENED WHILE THE JAVASCRIPT STARTS, NOT WHEN IT FIRST ASKS.
     *
     * Opening the store builds the master key in the Android Keystore and
     * the two ciphers: some fifty milliseconds. The library this replaced
     * did it when its module was made — at start-up, like every module then,
     * beside the JavaScript loading. Made when first needed, as modules are
     * now, it is opened by the first read: the settings', with the first
     * screen waiting on it. Measured, 2.39.0 against main (Nov 2026): the
     * settings were ready 58 ms later after the JavaScript started, on a
     * Pixel 2 and a Pixel 10 Pro alike.
     *
     * So a start that will show a window opens it on a thread of its own
     * from the process's first moment (`MainApplication`). A read that
     * arrives first waits for that same opening, not a second one.
     */
    fun warm(context: Context) {
      val opening = store(context)
      Thread({ opening.value }, "MihrabSecureStoreWarm").start()
    }

    private fun encrypted(context: Context, key: MasterKey, file: String): SharedPreferences =
      EncryptedSharedPreferences.create(
        context,
        file,
        key,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
      )

    /**
     * The plain file of the library's name, with no sensitive key in it:
     * one an older build wrote there has been readable by anything the
     * backup reached, and is deleted, not used.
     */
    private fun plain(context: Context): SharedPreferences? =
      try {
        context.getSharedPreferences(FILE, Context.MODE_PRIVATE).also { prefs ->
          if (SENSITIVE_KEYS.any { prefs.contains(it) }) {
            val edit = prefs.edit()
            SENSITIVE_KEYS.forEach { edit.remove(it) }
            edit.commit()
          }
        }
      } catch (e: Exception) {
        null
      }

    /** See the note on the class: the three cases, in order. */
    private fun open(context: Context): Opened? {
      val key = try {
        MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
      } catch (e: Exception) {
        Log.e(NAME, "The Keystore gave no master key; ordinary records go to the plain file, sync secrets are refused", e)
        return plain(context)?.let { Opened(it, encrypted = false) }
      }
      try {
        return Opened(encrypted(context, key, FILE), encrypted = true)
      } catch (e: Exception) {
        Log.e(NAME, "The encrypted preferences could not be opened; opening the second file", e)
      }
      return try {
        Opened(encrypted(context, key, FILE_2), encrypted = true, plain = plain(context))
      } catch (e: Exception) {
        Log.e(NAME, "No encrypted file could be opened; ordinary records go to the plain file, sync secrets are refused", e)
        plain(context)?.let { Opened(it, encrypted = false) }
      }
    }
  }
}
