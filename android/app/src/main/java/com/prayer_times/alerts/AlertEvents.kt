package com.prayer_times.alerts

import android.content.Context
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.WritableMap
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.prayer_times.AlertEventGate

/**
 * What happened to an alert, on its way to JavaScript: to the app in front,
 * or as a task of its own with the app closed, which starts it. The events
 * have the library's names and shape, so that JavaScript has one door for
 * both (src/native/notifee/NotifeeApiModule.ts).
 */
object AlertEvents {
  private const val EVENT = "app.notifee.notification-event"
  private const val SERVICE = "app.notifee.foreground-service-headless-task"
  private const val TASK_MS = 60_000L
  /** After React Native has started, for the app's code to have said what answers a task. */
  private const val SETTLE_MS = 500L

  // EventType in src/native/notifee.
  const val DISMISSED = 0
  const val PRESS = 1
  const val ACTION_PRESS = 2
  const val DELIVERED = 3

  private val main = Handler(Looper.getMainLooper())

  /** `more`: the button pressed (`pressAction`) and what was chosen in it (`input`). */
  fun say(context: Context, type: Int, notification: Bundle, more: Bundle? = null) = onMain(context) { host ->
    val front = ProcessLifecycleOwner.get().lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)
    if (!front && !AlertEventGate.wantsJavaScript(type, notification)) return@onMain
    val event = Arguments.createMap().apply {
      putInt("type", type)
      putBoolean("headless", !front)
      putMap("detail", Arguments.createMap().apply {
        putMap("notification", Arguments.fromBundle(notification))
        more?.getBundle("pressAction")?.let { putMap("pressAction", Arguments.fromBundle(it)) }
        more?.getString("input")?.let { putString("input", it) }
      })
    }
    if (front) host.currentReactContext?.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)?.emit(EVENT, event)
    else task(host, EVENT, event, TASK_MS)
  }

  /** The download's own task: it lasts until the app stops the service. */
  fun serviceStarted(context: Context, notification: Bundle) = onMain(context) { host ->
    task(host, SERVICE, Arguments.createMap().apply { putMap("notification", Arguments.fromBundle(notification)) }, 0)
  }

  /** An event that cannot be told is lost, and says so in the log; the alert it is about is up all the same. */
  private fun onMain(context: Context, what: (ReactHost) -> Unit) {
    val host = (context.applicationContext as? ReactApplication)?.reactHost ?: return
    main.post {
      try {
        what(host)
      } catch (e: RuntimeException) {
        Log.e("MihrabAlerts", "an event was not told", e)
      }
    }
  }

  private fun task(host: ReactHost, name: String, data: WritableMap, ms: Long) {
    val now = host.currentReactContext
    if (now != null) return start(now, name, data, ms)
    host.addReactInstanceEventListener(object : ReactInstanceEventListener {
      override fun onReactContextInitialized(context: ReactContext) {
        host.removeReactInstanceEventListener(this)
        main.postDelayed({ start(context, name, data, ms) }, SETTLE_MS)
      }
    })
    host.start()
  }

  private fun start(context: ReactContext, name: String, data: WritableMap, ms: Long) {
    try {
      HeadlessJsTaskContext.getInstance(context).startTask(HeadlessJsTaskConfig(name, data, ms, true))
    } catch (e: IllegalStateException) {
      Log.e("MihrabAlerts", "the task was not started: $name", e)
    }
  }
}
