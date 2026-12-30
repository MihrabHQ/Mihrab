package com.prayer_times.alerts

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import androidx.annotation.RequiresApi
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.media.AudioAttributesCompat
import androidx.media.AudioFocusRequestCompat
import androidx.media.AudioManagerCompat

/**
 * "Play adhan as an alarm": the adhan played by the app, as an alarm clock
 * plays its own.
 *
 * WHY. The adhan was the alert's own sound, on a channel with the alarm's
 * volume. The sound of a notification is Android's to stop, and it stops it
 * when the notification shade is pulled down, whatever the volume (reported by
 * email, Dec 2026). Played here it goes on to its end, or until the reader
 * stops it: by swiping the alert away, by Stop, Snooze or Log prayer on it or
 * on the alarm screen, or by opening it — each of which leaves it playing with
 * "Keep the adhan playing" on, as before (keepAdhan.ts).
 *
 * WHAT IS PLAYED IS THE CHANNEL'S. Its sound, its volume, and whether it may
 * be heard at all are read from the alarm channel, so what the reader changed
 * for it in Android's settings holds. The alert itself goes to a channel
 * beside it with no sound.
 *
 * WHERE IT CANNOT, NOTHING CHANGES. Do Not Disturb, a call, a sound that will
 * not load, a service Android does not allow just then: [begin] answers false,
 * and the alert is shown on its own channel, which sounds or does not as
 * Android decides. No adhan is missed for this.
 */
class AdhanAlarmService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  /** The newest start handed over. Stopped by it, the service stays up where the next adhan's start is already on its way. */
  @Volatile private var lastStart = 0

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    lastStart = startId
    val next = synchronized(lock) { waiting.also { waiting = null } }
    if (next == null) {
      if (synchronized(lock) { playing } == null) stopSelf(startId)
      return START_NOT_STICKY
    }
    // One adhan at a time: the one before is over, its alert stays.
    end(removeAlert = false, onlyId = null, stop = false)
    try {
      ServiceCompat.startForeground(
        this, next.id, next.shown,
        if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK else 0,
      )
      synchronized(lock) {
        playing = next
        service = this
      }
      next.player.setOnCompletionListener { finished(next) }
      next.player.setOnErrorListener { _, what, extra ->
        Log.w(TAG, "the adhan stopped: $what/$extra")
        finished(next)
        true
      }
      // Asked for here and not before: since Android 15 an app not in front has it only from such a service.
      check(AudioManagerCompat.requestAudioFocus(next.audio, next.focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) { "no audio focus" }
      next.player.start()
    } catch (e: RuntimeException) {
      Log.w(TAG, "not played here; the alert sounds by itself", e)
      synchronized(lock) { if (playing === next) playing = null }
      next.release()
      ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
      next.instead()
      stopSelf(startId)
    }
    return START_NOT_STICKY
  }

  private fun finished(of: Playing) = end(removeAlert = false, onlyId = of.id, stop = true)

  override fun onDestroy() {
    end(removeAlert = false, onlyId = null, stop = false)
    synchronized(lock) { if (service === this) service = null }
    super.onDestroy()
  }

  private class Playing(
    val id: Int, val shown: Notification, val player: MediaPlayer, val focus: AudioFocusRequestCompat,
    val audio: AudioManager, val instead: () -> Unit,
  ) {
    fun release() {
      runCatching { player.release() }
      runCatching { AudioManagerCompat.abandonAudioFocusRequest(audio, focus) }
    }
  }

  companion object {
    private const val TAG = "MihrabAdhanAlarm"
    /** In the alert's data: this one is the app's to play, and the word for stopping it (prayerNotifications.ts). */
    const val OWN = "ownAdhan"
    private val lock = Any()
    private var waiting: Playing? = null
    private var playing: Playing? = null
    private var service: AdhanAlarmService? = null

    /**
     * Play this alert's adhan here, and show the alert with it. False where
     * the alert is to be shown and sounded as any other.
     * `build`: the alert as a notification, on the channel named.
     * `instead`: shows it the ordinary way, should the service fail after all.
     */
    fun begin(context: Context, notification: Bundle, build: (channel: String) -> Notification, instead: () -> Unit): Boolean {
      if (Build.VERSION.SDK_INT < 26 || notification.getBundle("data")?.getString(OWN).isNullOrEmpty()) return false
      return try {
        start(context, notification, build, instead)
      } catch (t: Throwable) {
        Log.w(TAG, "not played here; the alert sounds by itself", t)
        synchronized(lock) { waiting.also { waiting = null } }?.release()
        false
      }
    }

    @RequiresApi(26)
    private fun start(context: Context, notification: Bundle, build: (String) -> Notification, instead: () -> Unit): Boolean {
      val all = context.getSystemService(NotificationManager::class.java)
      val channel = notification.getBundle("android")?.getString("channelId")?.let(all::getNotificationChannel) ?: return false
      val sound = channel.sound ?: return false
      val attributes = channel.audioAttributes ?: return false
      // Turned down or off by the reader, or Do Not Disturb: Android knows what may still be heard.
      if (attributes.usage != AudioAttributes.USAGE_ALARM || channel.importance < NotificationManager.IMPORTANCE_DEFAULT) return false
      if (!all.areNotificationsEnabled() || all.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL) return false
      val quiet = quietBeside(all, channel) ?: return false
      val audio = context.getSystemService(AudioManager::class.java)
      if (audio.mode != AudioManager.MODE_NORMAL) return false

      val player = MediaPlayer()
      try {
        player.setAudioAttributes(attributes)
        player.setWakeMode(context, PowerManager.PARTIAL_WAKE_LOCK)
        player.setDataSource(context, sound)
        player.prepare()
        val focus = AudioFocusRequestCompat.Builder(AudioManagerCompat.AUDIOFOCUS_GAIN_TRANSIENT)
          .setAudioAttributes(checkNotNull(AudioAttributesCompat.wrap(attributes)))
          .setOnAudioFocusChangeListener { change -> heardOthers(player, change) }
          .build()
        val id = requireNotNull(notification.getString("id")).hashCode()
        synchronized(lock) { waiting.also { waiting = Playing(id, build(quiet), player, focus, audio, instead) } }?.release()
        ContextCompat.startForegroundService(context, Intent(context, AdhanAlarmService::class.java))
        return true
      } catch (t: Throwable) {
        val mine = synchronized(lock) { waiting?.takeIf { it.player === player }?.also { waiting = null } }
        if (mine != null) mine.release() else player.release()
        throw t
      }
    }

    /** A call, or another app's sound: the adhan waits while it is short, and is over when it is not. */
    private fun heardOthers(player: MediaPlayer, change: Int) {
      val now = synchronized(lock) { playing }?.takeIf { it.player === player } ?: return
      try {
        when (change) {
          AudioManager.AUDIOFOCUS_LOSS -> end(removeAlert = false, onlyId = now.id, stop = true)
          AudioManager.AUDIOFOCUS_LOSS_TRANSIENT -> player.pause()
          AudioManager.AUDIOFOCUS_GAIN -> player.start()
        }
      } catch (e: IllegalStateException) {
        Log.w(TAG, "the player was gone", e)
      }
    }

    /** The channel the alert is shown on while the app plays: as high as the other, vibrating as it does, with no sound. */
    @RequiresApi(26)
    private fun quietBeside(all: NotificationManager, channel: NotificationChannel): String? {
      val id = if (channel.shouldVibrate()) "mihrab-adhan-played" else "mihrab-adhan-played-still"
      // Made anew each time: of one that is there Android takes the name alone, and the adhan it is named for may be another now.
      all.createNotificationChannel(
        NotificationChannel(id, "${channel.name} (alert)", NotificationManager.IMPORTANCE_HIGH).apply {
          setSound(null, null)
          enableVibration(channel.shouldVibrate())
          lockscreenVisibility = channel.lockscreenVisibility
        },
      )
      return id.takeIf { all.getNotificationChannel(it)?.importance != NotificationManager.IMPORTANCE_NONE }
    }

    /**
     * The alert with this id is answered or taken away: its adhan is over, and
     * the alert goes with it — while it plays Android does not let the alert
     * be taken down any other way. Nothing where no adhan of its plays.
     */
    fun stop(id: Int) = end(removeAlert = true, onlyId = id, stop = true)

    private fun end(removeAlert: Boolean, onlyId: Int?, stop: Boolean) {
      val (was, by) = synchronized(lock) {
        val now = playing
        if (now == null || (onlyId != null && now.id != onlyId)) return
        playing = null
        now to service
      }
      runCatching { was.player.stop() }
      was.release()
      by?.let {
        ServiceCompat.stopForeground(it, if (removeAlert) ServiceCompat.STOP_FOREGROUND_REMOVE else ServiceCompat.STOP_FOREGROUND_DETACH)
        // Not with the next adhan on its way to it: a service stopped before it has shown itself ends the app.
        if (stop && synchronized(lock) { waiting } == null) it.stopSelf(it.lastStart)
      }
    }
  }
}
