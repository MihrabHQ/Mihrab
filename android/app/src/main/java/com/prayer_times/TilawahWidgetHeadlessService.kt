package com.prayer_times

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Bundle
import android.util.Log
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/**
 * Runs the JS "TilawahWidget" task for a control on the Tilawah widget:
 * the extra `action` is one of TilawahWidgetStore's ACTION_*.
 *
 * The task name MUST match AppRegistry.registerHeadlessTask('TilawahWidget')
 * in index.js.
 *
 * ── HOW A TAP GETS IN WITH THE APP IN THE BACKGROUND ──────────────────
 *
 * A plain `startService` is refused to an app in the background (Android
 * 8+: "Background start not allowed", seen on the first build of this
 * widget, API 37). It is allowed while the app has an activity in front or
 * a foreground service running — which is the case whenever a listen is
 * PLAYING, since the player is one. So `start` tries that first.
 *
 * Refused — the app closed, or paused long enough to have gone idle — the
 * tap is let in as a foreground service: a widget tap is one of the user
 * actions Android exempts from its limits on starting those, for the few
 * seconds after it. The service then has to show a notification at once;
 * it says "Tilawah", is the lowest importance there is, and goes when the
 * task does — by which time a listen that started has the player's own.
 *
 * `allowedInForeground = true`: the app is often alive behind the home
 * screen, and the tap has to reach that JavaScript — the same player the
 * page drives — not a second one.
 *
 * 30 s is the start of a listen: reading the place and the preferences,
 * building the first window of tracks and handing them to the player. The
 * listen then runs in the player's own foreground service, not in this task.
 */
class TilawahWidgetHeadlessService : HeadlessJsTaskService() {
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.getBooleanExtra(EXTRA_FOREGROUND, false) == true) promote()
    return super.onStartCommand(intent, flags, startId)
  }

  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val extras: Bundle = intent?.extras ?: Bundle()
    extras.remove(EXTRA_FOREGROUND)
    // The widget's task unless another is named: the car's requests come
    // through here too (CarPlayback, MihrabMediaBrowserService.kt), for the
    // same reason — a listen started with no activity in front.
    val task = extras.getString(EXTRA_TASK) ?: "TilawahWidget"
    extras.remove(EXTRA_TASK)
    return HeadlessJsTaskConfig(
      task,
      Arguments.fromBundle(extras),
      30_000, // timeout (ms)
      true,   // allowedInForeground
    )
  }

  private fun promote() {
    try {
      val ctx = PrayerWidgetProvider.localized(this)
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
        nm.createNotificationChannel(
          NotificationChannel(CHANNEL, ctx.getString(R.string.widget_tilawah_title), NotificationManager.IMPORTANCE_MIN).apply {
            setShowBadge(false)
          },
        )
      }
      val builder = if (Build.VERSION.SDK_INT >= 26) {
        Notification.Builder(this, CHANNEL)
      } else {
        @Suppress("DEPRECATION")
        Notification.Builder(this)
      }
      val n = builder
        .setSmallIcon(R.drawable.ic_stat_prayer)
        .setContentTitle(ctx.getString(R.string.widget_tilawah_title))
        .setOngoing(true)
        .build()
      if (Build.VERSION.SDK_INT >= 29) {
        startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
      } else {
        startForeground(NOTIF_ID, n)
      }
    } catch (t: Throwable) {
      Log.w(TAG, "could not go to the foreground", t)
    }
  }

  override fun onDestroy() {
    if (Build.VERSION.SDK_INT >= 24) stopForeground(Service.STOP_FOREGROUND_REMOVE)
    super.onDestroy()
  }

  companion object {
    private const val TAG = "MihrabTilawahWidget"
    private const val CHANNEL = "mihrab_tilawah_widget"
    private const val NOTIF_ID = 0x7117
    private const val EXTRA_FOREGROUND = "mihrab_foreground"
    private const val EXTRA_TASK = "mihrab_task"
    /** Android's allowance after a widget tap is about ten seconds; the start of a listen fits. */
    private const val BACKGROUND_SETUP_WINDOW_MS = 10_000L

    /** Hand a control to the task: as a plain service when allowed, else in the foreground. */
    fun start(context: Context, action: String) =
      startTask(context, "TilawahWidget", Bundle().apply { putString("action", action) })

    /** The same, for another registered task and whatever it is to be told. */
    fun startTask(context: Context, task: String, extras: Bundle) {
      val intent = Intent(context, TilawahWidgetHeadlessService::class.java)
        .putExtras(extras)
        .putExtra(EXTRA_TASK, task)
      // The player is set up from here when this tap is the listen's first
      // (react-native-track-player refuses that with no activity in front,
      // unless told this is a widget's tap; see the patch).
      // Never shortened: a connected car holds it open (MihrabMediaBrowserService).
      com.doublesymmetry.trackplayer.module.MusicModule.allowBackgroundSetupUntil = maxOf(
        com.doublesymmetry.trackplayer.module.MusicModule.allowBackgroundSetupUntil,
        android.os.SystemClock.elapsedRealtime() + BACKGROUND_SETUP_WINDOW_MS,
      )
      try {
        context.startService(intent)
      } catch (refused: IllegalStateException) {
        // BackgroundServiceStartNotAllowedException (API 31+) is one of these.
        Log.i(TAG, "app in the background; starting the task in the foreground")
        if (Build.VERSION.SDK_INT >= 26) {
          context.startForegroundService(intent.putExtra(EXTRA_FOREGROUND, true))
        } else {
          throw refused
        }
      }
      HeadlessJsTaskService.acquireWakeLockNow(context)
    }
  }
}
