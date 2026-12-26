package app.notifee.core

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.prayer_times.alerts.OwnAlerts

/**
 * Every alert's alarm comes here. THE NAME MUST STAY: until 2.48 the alerts
 * were notifee's, and an app updated from there has alarms set that name this
 * class. Android keeps an alarm through an update, and one whose receiver is
 * gone rings nothing. Ours are set to the same name, so either version's alarm
 * is replaced or taken away by the other's. (The alerts on show need nothing:
 * Android clears them as an app is updated.)
 */
class NotificationAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getStringExtra(OwnAlerts.ALARM_ID) ?: return
    OwnAlerts.of(context).after(this) { ring(id) }
  }
}
