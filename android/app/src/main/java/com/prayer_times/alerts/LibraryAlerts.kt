package com.prayer_times.alerts

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.os.Bundle
import android.os.Parcel
import android.util.Log

/**
 * The alerts that were waiting when the app was updated from a version whose
 * alerts were notifee's (2.47 and before): its table, read once with Android's
 * own SQLite, and then deleted. The notification and the trigger are each a
 * Bundle as a Parcel wrote it. Whoever skips any number of versions comes
 * through here too, so it stays.
 */
internal object LibraryAlerts {
  private const val NAME = "notifee_core_database"

  fun left(context: Context): Boolean = context.getDatabasePath(NAME).exists()

  fun forget(context: Context) = context.deleteDatabase(NAME)

  /** Those that can be read. The app writes all of them again after an update in any case (AlertsResyncHeadlessService). */
  fun read(context: Context): Map<String, WaitingAlerts.Alert> {
    val out = LinkedHashMap<String, WaitingAlerts.Alert>()
    try {
      SQLiteDatabase.openDatabase(context.getDatabasePath(NAME).path, null, SQLiteDatabase.OPEN_READWRITE).use { db ->
        db.rawQuery("SELECT id, notification, trigger FROM work_data", null).use { row ->
          while (row.moveToNext()) {
            val id = row.getString(0)
            try {
              val trigger = bundle(row.getBlob(2))
              if (trigger.containsKey("timestamp")) out[id] = WaitingAlerts.Alert(bundle(row.getBlob(1)), trigger)
            } catch (e: RuntimeException) {
              // Android need not read back what an older one of itself wrote (Play, 2.39.0, Android 16).
              Log.w("MihrabAlerts", "a waiting alert that cannot be read: $id", e)
            }
          }
        }
      }
    } catch (e: RuntimeException) {
      Log.e("MihrabAlerts", "the library's alerts cannot be read", e)
    }
    return out
  }

  /** Written out and read again, so that nothing of it is left to be found unreadable later: a Bundle reads its Parcel lazily. */
  private fun bundle(bytes: ByteArray): Bundle {
    val parcel = Parcel.obtain()
    try {
      parcel.unmarshall(bytes, 0, bytes.size)
      parcel.setDataPosition(0)
      return Bundles.of(Bundles.json(requireNotNull(parcel.readBundle(javaClass.classLoader))))
    } finally {
      parcel.recycle()
    }
  }
}
