package com.prayer_times.alerts

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log

/** Turns our own code for the alerts on and off, in a debug build only (OwnAlerts.kt says how). */
class OwnAlertsSwitch : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val done = goAsync()
    Thread {
      val on = intent.getBooleanExtra("on", false)
      val own = OwnAlerts(context.applicationContext)
      runCatching { own.turn(on) }
        .onSuccess { Log.i("MihrabAlerts", if (on) "ours: ${own.waitingIds().size} waiting" else "the library's") }
        .onFailure { Log.e("MihrabAlerts", "not switched", it) }
      done.finish()
    }.start()
  }
}
