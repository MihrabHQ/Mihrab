package com.prayer_times.alerts

import android.app.ForegroundServiceStartNotAllowedException
import android.app.Notification
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat

/**
 * The service a Quran download runs under, so that Android lets the app work
 * on with its screen off: the notification with the progress in it, and the
 * task in JavaScript that holds the download (registerForegroundService).
 *
 * TWO ENDINGS ARE ANDROID'S. Since Android 15 such a service has six hours in
 * a day with the app closed; at the end of them it is told ([onTimeout]) and
 * has seconds to stop before the app is ended (Play, 2.37.0). With the hours
 * spent it may not begin at all until the app is opened. Both times the
 * download goes on while the app lives, without the bar.
 */
class AlertService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  private var lastStart = 0

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    lastStart = startId
    val shown = intent?.let { IntentCompat.getParcelableExtra(it, SHOWN, Notification::class.java) }
    val notification = intent?.getBundleExtra(BUNDLE)
    if (shown == null || notification == null) {
      end()
      return START_NOT_STICKY
    }
    val id = requireNotNull(notification.getString("id"))
    when (current) {
      null -> if (toFront(id, shown, notification)) {
        current = id
        val end = synchronized(startLock) {
          askedAt = 0L
          endOnceUp
        }
        if (end) end() else AlertEvents.serviceStarted(this, notification)
      }
      // The same one with its progress further on.
      id -> @Suppress("MissingPermission") NotificationManagerCompat.from(this).notify(id.hashCode(), shown)
      // One at a time. Android wants every start answered with a notification: the one that is up.
      else -> Log.w(TAG, "a second download service was asked for: $id")
    }
    return START_NOT_STICKY
  }

  private fun toFront(id: String, shown: Notification, notification: Bundle): Boolean = try {
    ServiceCompat.startForeground(this, id.hashCode(), shown, typeOf(notification))
    true
  } catch (e: RuntimeException) {
    if (Build.VERSION.SDK_INT < 31 || e !is ForegroundServiceStartNotAllowedException) throw e
    Log.w(TAG, "not allowed now: the download goes on without its service", e)
    end()
    false
  }

  @Suppress("DEPRECATION")
  private fun typeOf(notification: Bundle): Int {
    val types = notification.getBundle("android")?.get("foregroundServiceTypes") as? Iterable<*>
    val type = types?.fold(0) { all, one -> all or (one as Number).toInt() } ?: 0
    return if (type != 0 || Build.VERSION.SDK_INT < 29) type else ServiceInfo.FOREGROUND_SERVICE_TYPE_MANIFEST
  }

  override fun onTimeout(startId: Int, fgsType: Int) {
    Log.w(TAG, "the day's hours are spent; stopping")
    end()
  }

  override fun onDestroy() {
    current = null
    super.onDestroy()
  }

  private fun end() {
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    current = null
    endOnceUp = false
    // By the newest start: with another on its way the service stays to answer that one.
    stopSelf(lastStart)
  }

  companion object {
    private const val TAG = "MihrabAlerts"
    private const val SHOWN = "mihrab.shown"
    private const val BUNDLE = "mihrab.notification"

    /** The id of the notification it is up with, or null. */
    @Volatile private var current: String? = null

    private val startLock = Any()
    /** When a start was asked for that is not up yet; 0: none. */
    @Volatile private var askedAt = 0L
    @Volatile private var endOnceUp = false

    fun start(context: Context, shown: Notification, notification: Bundle) {
      synchronized(startLock) {
        endOnceUp = false
        if (current == null) askedAt = SystemClock.elapsedRealtime()
      }
      ContextCompat.startForegroundService(context, Intent(context, AlertService::class.java).putExtra(SHOWN, shown).putExtra(BUNDLE, notification))
    }

    /** Told as a start is, so that it comes after one still on its way: a service stopped before it has shown itself ends the app. */
    fun stop(context: Context) {
      val intent = Intent(context, AlertService::class.java)
      try {
        context.startService(intent)
      } catch (_: IllegalStateException) {
        // Refused in the background. One that has not shown itself yet is told to end when it has.
        synchronized(startLock) {
          val asked = askedAt
          if (asked != 0L && SystemClock.elapsedRealtime() - asked < 30_000L) endOnceUp = true
          else context.stopService(intent)
        }
      }
    }
  }
}
