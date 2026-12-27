package com.prayer_times.alerts

import android.app.Activity
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.util.Log
import androidx.core.app.RemoteInput

/**
 * The taps on an alert and on its buttons, there and back.
 *
 * FROM ANDROID 12 a tap may not go through a service to open the app, so it
 * opens two pages at once: the app's, where the tap is to open it, and over it
 * [AlertTapActivity], which nobody sees, which says what was tapped and is
 * gone. Before that, [AlertTapService] hears it and opens the app. An alert
 * swiped away is the service's on every version.
 */
object AlertTaps {
  /** What a button with choices or a text field in it answers under. */
  const val INPUT = "mihrab.input"
  private const val NOTIFICATION = "notification"
  private const val ACTION = "pressAction"
  private const val KIND = "mihrab.kind"

  /** The tap that opened the app, until JavaScript has asked for it. */
  @Volatile private var opened: Bundle? = null

  /** The tap on the alert itself (`button` false) or on one of its buttons. `answers`: Android writes the answer into it. */
  fun tap(context: Context, notification: Bundle, action: Bundle?, button: Boolean, answers: Boolean = false): PendingIntent {
    val kind = if (button) AlertEvents.ACTION_PRESS else AlertEvents.PRESS
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (answers) PendingIntent.FLAG_MUTABLE else PendingIntent.FLAG_IMMUTABLE)
    if (Build.VERSION.SDK_INT < 31) return PendingIntent.getService(context, 0, said(Intent(context, AlertTapService::class.java), kind, notification, action).named(notification, kind, action), flags)
    val page = page(context, action)?.let { said(it, kind, notification, action) }
    val quiet = said(Intent(context, AlertTapActivity::class.java), kind, notification, action).named(notification, kind, action)
      .setFlags(
        if (page != null) Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        else Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_MULTIPLE_TASK or Intent.FLAG_ACTIVITY_CLEAR_WHEN_TASK_RESET,
      )
    return PendingIntent.getActivities(context, 0, listOfNotNull(page, quiet).toTypedArray(), flags)
  }

  fun swipedAway(context: Context, notification: Bundle): PendingIntent =
    PendingIntent.getService(
      context, 0,
      said(Intent(context, AlertTapService::class.java), AlertEvents.DISMISSED, notification, null).named(notification, AlertEvents.DISMISSED, null),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

  /** The page an alert opens over the lock screen, or null where there is none of that name. */
  fun fullScreen(context: Context, notification: Bundle, action: Bundle): PendingIntent? {
    val page = classOf(context, action.getString("launchActivity")) ?: return null
    val intent = Intent(context, page).putExtra(NOTIFICATION, notification).putExtra("mainComponent", action.getString("mainComponent"))
    return PendingIntent.getActivity(context, notification.getString("id").hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun said(intent: Intent, kind: Int, notification: Bundle, action: Bundle?) =
    intent.putExtra(KIND, kind).putExtra(NOTIFICATION, notification).putExtra(ACTION, action)

  /** Two taps are told apart by their address, never by a number two of them could share. */
  private fun Intent.named(notification: Bundle, kind: Int, action: Bundle?) =
    setData(Uri.Builder().scheme("mihrab-alert").appendPath(notification.getString("id")).appendPath("$kind").appendPath(action?.getString("id") ?: "").build())

  /** The app's page, where the tap is to open one. */
  private fun page(context: Context, action: Bundle?): Intent? {
    val name = action?.getString("launchActivity") ?: return null
    return classOf(context, name)?.let { Intent(context, it).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED) }
  }

  private fun classOf(context: Context, name: String?): Class<*>? = try {
    Class.forName(if (name == null || name == "default") context.packageManager.getLaunchIntentForPackage(context.packageName)!!.component!!.className else name)
  } catch (e: Exception) {
    Log.e("MihrabAlerts", "no page of this name: $name", e)
    null
  }

  /** A tap has come. */
  fun heard(context: Context, intent: Intent) {
    val notification = intent.getBundleExtra(NOTIFICATION) ?: return
    val kind = intent.getIntExtra(KIND, -1)
    val id = notification.getString("id").hashCode()
    if (kind == AlertEvents.DISMISSED) {
      AdhanAlarmService.stop(id)
      return AlertEvents.say(context, kind, notification)
    }
    val action = intent.getBundleExtra(ACTION)
    val more = Bundle().apply {
      action?.let { putBundle(ACTION, it) }
      RemoteInput.getResultsFromIntent(intent)?.getCharSequence(INPUT)?.let { putString("input", it.toString()) }
    }
    val button = kind == AlertEvents.ACTION_PRESS
    // A tap on the alert takes it away by itself; a tap on a button of it does not.
    val android = notification.getBundle("android")
    // …except one whose adhan the app plays: Android holds that one up until the adhan is over.
    if (!button && android?.getBoolean("autoCancel") == true) AdhanAlarmService.stop(id)
    if (button && android?.getBoolean("autoCancel") == true) {
      val app = context.applicationContext
      Thread { OwnAlerts.of(app).takeDown(listOf(requireNotNull(notification.getString("id"))), android.getString("tag")) }.start()
    }
    if (action?.getString("launchActivity") != null) opened = Bundle(more).apply { putBundle(NOTIFICATION, notification) }
    AlertEvents.say(context, kind, notification, more)
    if (Build.VERSION.SDK_INT < 31) {
      page(context, action)?.let { open ->
        PendingIntent.getActivity(context, notification.getString("id").hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE).send()
        @Suppress("DEPRECATION")
        if (button) context.sendBroadcast(Intent(Intent.ACTION_CLOSE_SYSTEM_DIALOGS))
      }
    }
  }

  /** The tap the app was opened by, once. */
  fun openedBy(activity: Activity?): Bundle? {
    val tap = opened ?: activity?.intent?.getBundleExtra(NOTIFICATION)?.let { Bundle().apply { putBundle(NOTIFICATION, it) } }
    opened = null
    return tap
  }
}

/** Never seen (AlertTaps). */
class AlertTapActivity : Activity() {
  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    AlertTaps.heard(this, intent)
    finish()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    AlertTaps.heard(this, intent)
    finish()
  }
}

class AlertTapService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    intent?.let { AlertTaps.heard(this, it) }
    stopSelf(startId)
    return START_NOT_STICKY
  }
}
