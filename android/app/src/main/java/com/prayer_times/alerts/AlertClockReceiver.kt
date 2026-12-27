package com.prayer_times.alerts

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** A restart takes every alarm away; being allowed alarms to the minute again is worth setting them anew. */
class AlertClockReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val restarted = intent.action != "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED"
    OwnAlerts.of(context).after(this) { setAgain(restarted) }
  }
}
