package com.prayer_times

import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Intent
import android.media.AudioAttributes
import android.media.MediaMetadataRetriever
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.provider.OpenableColumns
import android.provider.Settings
import androidx.core.content.FileProvider
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.prayer_times.specs.NativeCustomAdhanSpec
import com.facebook.react.bridge.WritableMap
import java.io.File
import java.security.MessageDigest

/**
 * The user's own adhan recording — picking it, keeping it, and giving the
 * system a channel that will actually play it.
 *
 * WHY THIS IS NATIVE AT ALL. Notifee owns every other notification channel in
 * this app, but its channel `sound` field cannot express a user's file. Its
 * resolver was decompiled rather than guessed: `"default"` maps to
 * `RingtoneManager.getDefaultUri`, anything else is looked up as a `res/raw`
 * resource — with an extension stripped if present — and if that lookup misses
 * it returns null and the channel is left silent. There is no branch that
 * parses a URI. A file the user chose at runtime cannot be a `res/raw`
 * resource, so the channel has to be built here.
 *
 * Notifee is still what POSTS the notification; a channel belongs to the app,
 * not to the library that created it, so it is happy to publish into this one.
 */
class CustomAdhanModule(private val reactContext: ReactApplicationContext) :
    NativeCustomAdhanSpec(reactContext) {

  override fun getName(): String = NAME

  private var pendingPick: Promise? = null

  /** Whose sound the open picker is choosing (`Slot`). */
  private var pendingSlot: Slot = Slot.ADHAN

  private val activityListener: ActivityEventListener =
      object : BaseActivityEventListener() {
        override fun onActivityResult(
            activity: Activity,
            requestCode: Int,
            resultCode: Int,
            data: Intent?,
        ) {
          if (requestCode != PICK_REQUEST && requestCode != SYSTEM_PICK_REQUEST) return
          val promise = pendingPick ?: return
          pendingPick = null
          val slot = pendingSlot
          val uri =
              if (requestCode == SYSTEM_PICK_REQUEST) {
                @Suppress("DEPRECATION")
                data?.getParcelableExtra<Uri>(RingtoneManager.EXTRA_RINGTONE_PICKED_URI)
              } else {
                data?.data
              }
          if (resultCode != Activity.RESULT_OK || uri == null) {
            // A cancelled picker is not an error — it is the user changing
            // their mind, and the caller renders nothing.
            promise.resolve(null)
            return
          }
          try {
            promise.resolve(
                if (requestCode == SYSTEM_PICK_REQUEST) importFrom(slot, uri, systemSoundName(uri))
                else importFrom(slot, uri),
            )
          } catch (e: Exception) {
            promise.reject("custom_adhan_import_failed", e.message, e)
          }
        }
      }

  init {
    reactContext.addActivityEventListener(activityListener)
  }

  override fun invalidate() {
    reactContext.removeActivityEventListener(activityListener)
    super.invalidate()
  }

  /**
   * Open the system document picker and import whatever comes back.
   *
   * Resolves null when the user cancels, otherwise a descriptor of the
   * imported file. Doing the copy here rather than handing a URI back to JS
   * keeps the window where the grant is alive as short as possible: the URI
   * from `ACTION_OPEN_DOCUMENT` is only readable by this process, and only
   * until it is revoked.
   */
  override fun pick(promise: Promise) = pickInto(Slot.ADHAN, promise)

  /** The same, for one of the two sounds: `"adhan"` or `"reminder"` (`Slot`). */
  override fun pickFor(slot: String, promise: Promise) = pickInto(Slot.of(slot), promise)

  private fun pickInto(slot: Slot, promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject("custom_adhan_no_activity", "No foreground activity")
      return
    }
    pendingPick?.resolve(null)
    pendingPick = promise
    pendingSlot = slot
    val intent =
        Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
          addCategory(Intent.CATEGORY_OPENABLE)
          type = "audio/*"
          putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("audio/*", "application/ogg"))
        }
    try {
      activity.startActivityForResult(intent, PICK_REQUEST)
    } catch (e: Exception) {
      pendingPick = null
      promise.reject("custom_adhan_no_picker", e.message, e)
    }
  }

  /**
   * One of the phone's own alarm sounds instead of an adhan (#135: "in some
   * places we might like to use an alarm instead of Adhan").
   *
   * The system's own sound picker, and what it returns is imported exactly
   * like a file the reader chose: copied into the app's storage and played
   * through the same channels, the alarm stream and the full-screen alarm
   * included. Copied rather than pointed at, because a channel's sound is
   * fixed once made and the system's sound can go away under it (a ROM
   * update renames them) — a copy cannot. The phone's alarm sounds are
   * readable by every app, so no permission is asked for.
   *
   * Android only: iOS gives an app no way to choose or play the phone's
   * own sounds.
   */
  override fun pickSystemSound(title: String?, promise: Promise) =
      pickSystemSoundInto(Slot.ADHAN, title, promise)

  /**
   * The same for the reminder before a prayer, which is offered the phone's
   * notification sounds: a reminder is a short tone, not an alarm.
   */
  override fun pickSystemSoundFor(slot: String, title: String?, promise: Promise) =
      pickSystemSoundInto(Slot.of(slot), title, promise)

  private fun pickSystemSoundInto(slot: Slot, title: String?, promise: Promise) {
    val activity = reactContext.currentActivity
    if (activity == null) {
      promise.reject("custom_adhan_no_activity", "No foreground activity")
      return
    }
    pendingPick?.resolve(null)
    pendingPick = promise
    pendingSlot = slot
    val intent =
        Intent(RingtoneManager.ACTION_RINGTONE_PICKER).apply {
          putExtra(RingtoneManager.EXTRA_RINGTONE_TYPE, slot.ringtoneType)
          // A sound, not "the phone's default" (a setting that changes
          // under the copy) and not silence (that is the Silent alert).
          putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_DEFAULT, false)
          putExtra(RingtoneManager.EXTRA_RINGTONE_SHOW_SILENT, false)
          if (!title.isNullOrBlank()) putExtra(RingtoneManager.EXTRA_RINGTONE_TITLE, title)
        }
    try {
      activity.startActivityForResult(intent, SYSTEM_PICK_REQUEST)
    } catch (e: Exception) {
      pendingPick = null
      promise.reject("custom_adhan_no_picker", e.message, e)
    }
  }

  /** What the phone calls a sound of its own ("Argon"), with the file's extension. */
  private fun systemSoundName(uri: Uri): String {
    val title =
        try {
          RingtoneManager.getRingtone(reactContext, uri)?.getTitle(reactContext)
        } catch (_: Exception) {
          null
        }
    val file = queryDisplayName(uri)
    val extension =
        file?.substringAfterLast('.', "")?.takeIf { it.isNotBlank() }
            ?: when (reactContext.contentResolver.getType(uri)) {
              "audio/mpeg" -> "mp3"
              "audio/x-wav", "audio/wav" -> "wav"
              else -> "ogg"
            }
    val base = title?.takeIf { it.isNotBlank() } ?: file?.substringBeforeLast('.') ?: "alarm"
    return "$base.$extension"
  }

  /** The imported adhan, or null when the user has never picked one. */
  override fun current(promise: Promise) = currentOf(Slot.ADHAN, promise)

  override fun currentFor(slot: String, promise: Promise) = currentOf(Slot.of(slot), promise)

  private fun currentOf(slot: Slot, promise: Promise) {
    val file = storedFile(slot)
    if (file == null) {
      promise.resolve(null)
      return
    }
    promise.resolve(describe(slot, file, displayName(slot, file)))
  }

  /** Forget the imported adhan and drop its channel. */
  override fun remove(promise: Promise) = removeOf(Slot.ADHAN, promise)

  override fun removeFor(slot: String, promise: Promise) = removeOf(Slot.of(slot), promise)

  private fun removeOf(slot: Slot, promise: Promise) {
    storedFile(slot)?.let { file ->
      deleteChannelFor(slot, tokenOf(file))
      file.delete()
    }
    nameFile(slot).delete()
    promise.resolve(true)
  }

  /**
   * Create the notification channel that plays the imported file, and delete
   * any channel left over from a previous one.
   *
   * A channel's sound is IMMUTABLE once created — re-creating it with the same
   * id and a different sound silently keeps the old sound, which is exactly the
   * bug where a user imports a new adhan and keeps hearing the previous one. So
   * the id carries a token derived from the file's own bytes: a different file
   * is a different channel, and the same file re-picked reuses the one already
   * there instead of piling up entries in Android's notification settings.
   */
  override fun ensureChannel(channelName: String, promise: Promise) =
      ensureChannelOf(Slot.ADHAN, channelName, promise)

  /**
   * The reminder's sound gets a channel of its own, under its own prefix, so
   * neither import ever deletes the other's channel.
   */
  override fun ensureChannelFor(slot: String, channelName: String, promise: Promise) =
      ensureChannelOf(Slot.of(slot), channelName, promise)

  private fun ensureChannelOf(slot: Slot, channelName: String, promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      // No notification channels before Oreo, and the per-notification sound
      // that replaces them cannot be expressed through Notifee either. The
      // caller falls back to a bundled adhan rather than going silent.
      promise.reject(
          "custom_adhan_unsupported",
          "Custom notification sounds need Android 8 or newer",
      )
      return
    }
    val file = storedFile(slot)
    if (file == null) {
      promise.reject("custom_adhan_missing", "No custom sound has been imported")
      return
    }
    val manager =
        reactContext.getSystemService(NotificationManager::class.java)
    if (manager == null) {
      promise.reject("custom_adhan_no_manager", "No NotificationManager")
      return
    }
    val token = tokenOf(file)
    val id = slot.channelPrefix + token

    // Anything of ours that is not the current token is a previous import.
    for (channel in manager.notificationChannels) {
      if (channel.id.startsWith(slot.channelPrefix) && channel.id != id) {
        manager.deleteNotificationChannel(channel.id)
      }
    }

    val uri = contentUriFor(file)
    grantReadToSystem(uri)
    val channel =
        NotificationChannel(id, channelName, NotificationManager.IMPORTANCE_HIGH).apply {
          enableVibration(true)
          setSound(
              uri,
              AudioAttributes.Builder()
                  .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                  .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                  .build(),
          )
        }
    manager.createNotificationChannel(channel)
    promise.resolve(id)
  }

  /**
   * A channel whose sound plays through the ALARM stream.
   *
   * ── WHY THIS IS NATIVE, AND WHY IT IS A SECOND CHANNEL ───────────────
   *
   * Reported as "notification sound not working on silent/vibrate" (#9).
   * It is not a bug: a notification channel's audio carries
   * `USAGE_NOTIFICATION`, which Android routes to the notification stream,
   * and the ringer switch silences that stream. Working as designed, and
   * useless to someone who silences their phone and still wants to be
   * called to prayer.
   *
   * `USAGE_ALARM` routes to the alarm stream instead, which the ringer does
   * NOT silence — the same reason an alarm clock still goes off. Notifee's
   * `createChannel` cannot express audio attributes at all, so this has to
   * be built here, which is the same reason the imported-file channel above
   * is native.
   *
   * A SEPARATE CHANNEL, not a modified one: a channel's sound and audio
   * attributes are frozen the moment it is created, and calling
   * `createNotificationChannel` again with the same id changes nothing.
   * Toggling the setting therefore has to switch channels, not edit one —
   * the same constraint that gives every adhan its own channel already.
   *
   * DND is deliberately NOT bypassed. `setBypassDnd` needs notification
   * policy access, which is a separate permission prompt, and Do Not
   * Disturb is a stronger statement than flicking the ringer off.
   */
  override fun ensureAlarmChannel(
      channelId: String,
      channelName: String,
      soundResName: String?,
      promise: Promise,
  ) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      promise.reject(
          "alarm_channel_unsupported",
          "Alarm-stream channels need Android 8 or newer",
      )
      return
    }
    val manager = reactContext.getSystemService(NotificationManager::class.java)
    if (manager == null) {
      promise.reject("alarm_channel_no_manager", "No NotificationManager")
      return
    }
    val uri =
        if (soundResName == SYSTEM_DEFAULT_SOUND) {
          // "Default notification" as the alert sound: the phone's own
          // notification tone, on the alarm stream. It was handed over as
          // null — "the imported recording" — and with none imported no
          // channel was made, so the adhan's notification had nowhere to go
          // and Android dropped it (#129).
          RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
              ?: Settings.System.DEFAULT_NOTIFICATION_URI
        } else if (soundResName.isNullOrBlank()) {
          // The imported file, when that is what is selected. Its content
          // URI needs the same read grant the notification channel above
          // hands out, because the sound is played by the system UI process.
          val file = storedFile(Slot.ADHAN)
          if (file == null) {
            promise.reject("alarm_channel_no_sound", "No sound to attach")
            return
          }
          contentUriFor(file).also { grantReadToSystem(it) }
        } else {
          Uri.parse("android.resource://${reactContext.packageName}/raw/$soundResName")
        }
    val channel =
        NotificationChannel(channelId, channelName, NotificationManager.IMPORTANCE_HIGH).apply {
          enableVibration(true)
          setSound(
              uri,
              AudioAttributes.Builder()
                  .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                  .setUsage(AudioAttributes.USAGE_ALARM)
                  .build(),
          )
        }
    manager.createNotificationChannel(channel)
    promise.resolve(channelId)
  }

  /** Drop a channel this module made. Used when the setting goes back off,
   *  so Android's notification settings do not accumulate dead entries. */
  override fun deleteChannel(channelId: String, promise: Promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      reactContext
          .getSystemService(NotificationManager::class.java)
          ?.deleteNotificationChannel(channelId)
    }
    promise.resolve(null)
  }

  private fun deleteChannelFor(slot: Slot, token: String) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    reactContext
        .getSystemService(NotificationManager::class.java)
        ?.deleteNotificationChannel(slot.channelPrefix + token)
  }

  /**
   * Hand the system a URI it is allowed to read.
   *
   * The file lives in this app's private storage, so a `file://` URI would be
   * unreadable to whoever plays the sound. FileProvider turns it into a
   * `content://` URI, and the read grant has to be handed out explicitly —
   * the notification is rendered by the system UI process, not by ours.
   */
  private fun grantReadToSystem(uri: Uri) {
    for (target in SOUND_READERS) {
      try {
        reactContext.grantUriPermission(
            target,
            uri,
            Intent.FLAG_GRANT_READ_URI_PERMISSION,
        )
      } catch (_: Exception) {
        // A package that is not present on this build is not a failure.
      }
    }
  }

  private fun contentUriFor(file: File): Uri =
      FileProvider.getUriForFile(reactContext, "${reactContext.packageName}.adhan", file)

  private fun importFrom(slot: Slot, uri: Uri, knownName: String? = null): WritableMap {
    val resolver = reactContext.contentResolver
    val name = knownName ?: queryDisplayName(uri) ?: slot.id
    val dir = storageDir(slot)
    dir.mkdirs()

    // Copy to a scratch name first: the token is a digest of the bytes, so it
    // is not known until the copy has finished.
    val scratch = File(dir, "incoming.tmp")
    val digest = MessageDigest.getInstance("SHA-256")
    resolver.openInputStream(uri).use { input ->
      requireNotNull(input) { "Could not open the chosen file" }
      scratch.outputStream().use { output ->
        val buffer = ByteArray(BUFFER_BYTES)
        while (true) {
          val read = input.read(buffer)
          if (read <= 0) break
          digest.update(buffer, 0, read)
          output.write(buffer, 0, read)
        }
      }
    }
    val token = digest.digest().take(6).joinToString("") { "%02x".format(it) }
    val extension = name.substringAfterLast('.', "mp3").lowercase().take(5)

    // One import at a time: the previous file is only useful to a channel that
    // is about to be deleted.
    dir.listFiles()?.forEach { if (it != scratch) it.delete() }
    val target = File(dir, "$token.$extension")
    scratch.renameTo(target)
    nameFile(slot).writeText(name)
    return describe(slot, target, name)
  }

  private fun describe(slot: Slot, file: File, name: String): WritableMap =
      Arguments.createMap().apply {
        putString("name", name)
        // For the picker's preview, which plays the file itself (`AdhanPlayerModule`).
        putString("path", file.absolutePath)
        putString("token", tokenOf(file))
        putString("channelId", slot.channelPrefix + tokenOf(file))
        putDouble("bytes", file.length().toDouble())
        putDouble("durationMs", durationOf(file).toDouble())
        // Android plays whatever length the channel is given, so nothing is
        // ever trimmed here. iOS is the platform with a ceiling.
        putBoolean("trimmed", false)
      }

  private fun durationOf(file: File): Long {
    val retriever = MediaMetadataRetriever()
    return try {
      retriever.setDataSource(file.absolutePath)
      retriever
          .extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)
          ?.toLongOrNull()
          ?: 0L
    } catch (_: Exception) {
      0L
    } finally {
      try {
        retriever.release()
      } catch (_: Exception) {
        // Nothing useful to do if the retriever will not let go.
      }
    }
  }

  private fun queryDisplayName(uri: Uri): String? {
    return try {
      reactContext.contentResolver
          .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
          ?.use { cursor ->
            val column = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (column >= 0 && cursor.moveToFirst()) cursor.getString(column) else null
          }
    } catch (_: Exception) {
      null
    }
  }

  private fun storageDir(slot: Slot): File = File(reactContext.filesDir, slot.dir)

  private fun nameFile(slot: Slot): File = File(storageDir(slot), "display-name")

  private fun displayName(slot: Slot, file: File): String {
    val stored = nameFile(slot)
    return if (stored.exists()) {
      try {
        stored.readText()
      } catch (_: Exception) {
        file.name
      }
    } else {
      file.name
    }
  }

  private fun storedFile(slot: Slot): File? =
      storageDir(slot)
          .listFiles()
          ?.firstOrNull { it.isFile && it.name != "display-name" && !it.name.endsWith(".tmp") }

  private fun tokenOf(file: File): String = file.nameWithoutExtension

  /**
   * The two sounds a reader can bring: the adhan, and the tone of the
   * reminder before a prayer (issue #165). Each has its own folder and its
   * own channel prefix, so the two never replace or delete one another.
   * Both folders are listed in `res/xml/adhan_paths.xml`.
   */
  private enum class Slot(
      val id: String,
      val dir: String,
      val channelPrefix: String,
      val ringtoneType: Int,
  ) {
    ADHAN("adhan", DIR_NAME, CHANNEL_PREFIX, RingtoneManager.TYPE_ALARM),
    REMINDER(
        "reminder",
        "custom_reminder",
        REMINDER_CHANNEL_PREFIX,
        RingtoneManager.TYPE_NOTIFICATION,
    );

    companion object {
      /** Anything unknown is the adhan, which is what there was before there were two. */
      fun of(id: String?): Slot = values().firstOrNull { it.id == id } ?: ADHAN
    }
  }

  companion object {
    const val NAME = "CustomAdhan"

    /** `SYSTEM_DEFAULT_ALARM_SOUND` in notificationSounds.ts: the phone's own notification tone. */
    const val SYSTEM_DEFAULT_SOUND = "@default"

    private const val PICK_REQUEST = 0xADAA
    private const val SYSTEM_PICK_REQUEST = 0xADAB
    private const val DIR_NAME = "custom_adhan"
    private const val BUFFER_BYTES = 64 * 1024

    /**
     * Channel ids start with this, which is how a stale one is recognised
     * without having to remember what the previous token was.
     */
    const val CHANNEL_PREFIX = "prayer-times-adhan-custom-"

    /** The reminder's own; must not begin with the adhan's, which prunes by prefix. */
    const val REMINDER_CHANNEL_PREFIX = "prayer-times-reminder-custom-"

    /**
     * Who has to be able to read the sound. The system UI process renders the
     * notification and plays it; `android` covers the ranker on the builds
     * that route it differently. Granting to a package that is not installed
     * throws, and is caught.
     */
    private val SOUND_READERS = listOf("com.android.systemui", "android")
  }
}
