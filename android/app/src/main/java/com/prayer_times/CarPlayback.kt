package com.prayer_times

import android.content.Context
import android.os.Bundle
import android.util.Log
import com.facebook.react.ReactApplication
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext

/**
 * Hands one of the car's requests to the JavaScript "CarPlayback" task
 * (src/car/carPlaybackTask.ts).
 *
 * ── TWO WAYS IN ───────────────────────────────────────────────────────
 *
 * The widget's way first: a headless service (TilawahWidgetHeadlessService),
 * which holds a wake lock and keeps the process for as long as the task
 * runs. Android allows that when the app is in front, already playing, or —
 * the car's case for "play this" — for the seconds after a media session
 * callback.
 *
 * It refuses it otherwise, and `prepare` is otherwise: the car connecting
 * is not something the user did, so no service may be started for it. Then
 * the task is run in this process as it is, with no service around it.
 * That is enough here, and only here: the process is held by the car's
 * binding to the media browser for as long as the car is connected, which
 * is longer than any of these tasks.
 */
object CarPlayback {
  private const val TAG = "MihrabCar"
  const val TASK = "CarPlayback"
  /** As the widget's task: the start of a listen fits well inside it. */
  private const val TIMEOUT_MS = 30_000L

  fun start(
    context: Context,
    action: String,
    mediaId: String? = null,
    query: String? = null,
    title: String? = null,
    artist: String? = null,
  ) {
    val extras = Bundle().apply {
      artist?.let { putString("artist", it) }
      putString("action", action)
      mediaId?.let { putString("mediaId", it) }
      query?.let { putString("query", it) }
      title?.let { putString("title", it) }
    }
    runTask(context, TASK, extras)
  }

  /** The same two ways in for another registered task: the session's own buttons run "TilawahWidget". */
  fun runTask(context: Context, task: String, extras: Bundle) {
    try {
      TilawahWidgetHeadlessService.startTask(context, task, extras)
    } catch (refused: Throwable) {
      // ForegroundServiceStartNotAllowedException, or its older cousins.
      Log.i(TAG, "no service for $task (${refused.javaClass.simpleName}); running the task in place")
      runInPlace(context, task, extras)
    }
  }

  private fun runInPlace(context: Context, task: String, extras: Bundle) {
    val host = (context.applicationContext as? ReactApplication)?.reactHost
    if (host == null) {
      Log.w(TAG, "no React host: the request is dropped")
      return
    }
    val config = HeadlessJsTaskConfig(task, Arguments.fromBundle(extras), TIMEOUT_MS, true)
    UiThreadUtil.runOnUiThread {
      try {
        val running = host.currentReactContext
        if (running != null) {
          HeadlessJsTaskContext.getInstance(running).startTask(config)
        } else {
          // A cold process: JavaScript is started, and the task with it.
          host.addReactInstanceEventListener(object : ReactInstanceEventListener {
            override fun onReactContextInitialized(context: ReactContext) {
              host.removeReactInstanceEventListener(this)
              UiThreadUtil.runOnUiThread { HeadlessJsTaskContext.getInstance(context).startTask(config) }
            }
          })
          host.start()
        }
      } catch (t: Throwable) {
        Log.w(TAG, "the task could not be run in place", t)
      }
    }
  }
}
