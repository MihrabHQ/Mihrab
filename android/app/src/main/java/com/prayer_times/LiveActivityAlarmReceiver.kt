package com.prayer_times

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.PowerManager
import android.util.Log

/** The Live Activity's own alarms, asleep or not: `MihrabLiveActivityService.alarm` says why they come here. */
class LiveActivityAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    // The alarm's own lock goes with this call, and a service it starts runs just after it.
    runCatching {
      context.getSystemService(PowerManager::class.java)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mihrab:live-activity-alarm")
        .acquire(HOLD_MS)
    }
    try {
      MihrabLiveActivityService.alarm(context)
    } catch (t: Throwable) {
      Log.w("LiveActivityAlarm", "the card could not be drawn", t)
    }
  }

  private companion object {
    const val HOLD_MS = 5_000L
  }
}
