package com.prayer_times.alerts

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.graphics.Color
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Bundle
import android.util.Log
import androidx.annotation.RequiresApi
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/**
 * The notification channels, made as the library makes them: the same ids and
 * the same settings, so what the reader chose for one in Android's settings
 * stands whoever made it. Android 8 and later; there are none before.
 */
@RequiresApi(26)
class AlertChannels(private val context: Context) {
  private val all = NotificationManagerCompat.from(context)

  /** A channel that is there keeps the reader's choices: Android takes only its name and description anew. */
  fun create(c: Bundle) {
    val channel = NotificationChannel(requireNotNull(c.getString("id")), requireNotNull(c.getString("name")), c.int("importance") ?: NotificationManager.IMPORTANCE_DEFAULT)
    channel.setShowBadge(c.getBoolean("badge", true))
    channel.setBypassDnd(c.getBoolean("bypassDnd", false))
    channel.description = c.getString("description")
    channel.enableLights(c.getBoolean("lights", true))
    c.getString("lightColor")?.let { channel.lightColor = Color.parseColor(it) }
    channel.lockscreenVisibility = c.int("visibility") ?: NotificationCompat.VISIBILITY_PRIVATE
    channel.enableVibration(c.getBoolean("vibration", true))
    @Suppress("DEPRECATION")
    (c.get("vibrationPattern") as? Iterable<*>)?.map { (it as Number).toLong() }?.takeIf { it.isNotEmpty() }?.let { channel.vibrationPattern = it.toLongArray() }
    val name = c.getString("sound")
    if (name == null) {
      channel.setSound(null, null)
    } else {
      val sound = soundOf(name)
      // Not known: the channel keeps the phone's own tone, which is heard.
      if (sound == null) Log.w(TAG, "no sound of this name: $name")
      else channel.setSound(sound, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
    }
    all.createNotificationChannel(channel)
  }

  fun delete(id: String) = all.deleteNotificationChannel(id)

  /** The channel as it is now, the reader's changes in it, or null. */
  fun get(id: String): Bundle? {
    val c = all.getNotificationChannel(id) ?: return null
    return Bundle().apply {
      putString("id", c.id)
      putString("name", c.name.toString())
      c.description?.let { putString("description", it) }
      putInt("importance", c.importance)
      putBoolean("blocked", c.importance == NotificationManager.IMPORTANCE_NONE)
      putBoolean("badge", c.canShowBadge())
      putBoolean("bypassDnd", c.canBypassDnd())
      putBoolean("lights", c.shouldShowLights())
      putBoolean("vibration", c.shouldVibrate())
      c.sound?.let { putString("soundURI", it.toString()) }
    }
  }

  /** A file under res/raw by its name — in the address too, since a number there changes with each build —, or the phone's own tone. */
  private fun soundOf(name: String): Uri? = when {
    "://" in name -> Uri.parse(name)
    name.equals("default", ignoreCase = true) -> RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
    raw(name) || raw(name.substringBeforeLast('.')) -> Uri.parse("android.resource://${context.packageName}/raw/$name")
    else -> null
  }

  @Suppress("DiscouragedApi")
  private fun raw(name: String) = context.resources.getIdentifier(name.lowercase().replace('-', '_'), "raw", context.packageName) != 0

  @Suppress("DEPRECATION") private fun Bundle.int(k: String): Int? = (get(k) as? Number)?.toInt()

  private companion object {
    const val TAG = "MihrabAlerts"
  }
}
