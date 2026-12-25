package com.prayer_times.alerts

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.content.Context
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.util.Log
import androidx.core.app.AlarmManagerCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.text.HtmlCompat
import app.notifee.core.OwnEngine
import java.io.File

/**
 * MIHRAB'S OWN CODE FOR THE ALERTS: those that are waiting, the alarms they
 * wait on, and their showing, in place of the library's (a database, a job
 * queue and Google's futures, about 9,000 lines for what is done here).
 *
 * SWITCHED OFF. `turn(on)` moves every waiting alert from the one to the
 * other; only one of the two holds any. It goes on by itself nowhere: a debug
 * build turns it on with
 *
 *     adb shell am broadcast -a com.prayer_times.OWN_ALERTS --ez on true -p com.prayer_times.debug
 *
 * What it answers is what the app asks (`__tests__/alertsCallsUsed.test.ts`):
 * one-time alerts at a moment, and the fields the app gives a notification. A
 * field it does not know is said in the log and in `unknown`, which the tests
 * hold empty for every alert the app makes.
 *
 * Still the library's: the channels, the taps on their way back to
 * JavaScript, the service a download runs in, the permission pages.
 */
class OwnAlerts(private val context: Context, file: File = File(context.noBackupFilesDir, "alerts-waiting.jsonl")) : OwnEngine.Engine {
  private val store = WaitingAlerts(file)
  private val alarms = context.getSystemService(AlarmManager::class.java)

  // ── Waiting ────────────────────────────────────────────────────────────

  override fun schedule(notification: Bundle, trigger: Bundle) {
    val id = requireNotNull(notification.getString("id"))
    require((trigger.get("type") as? Number)?.toInt() == 0 && (trigger.get("repeatFrequency") as? Number)?.toInt() ?: -1 == -1) {
      "only an alert at one moment: $id"
    }
    val alert = WaitingAlerts.Alert(notification, trigger)
    // Written down before the alarm is set: an alarm with nothing behind it shows nothing.
    store.put(id, alert)
    setAlarm(id, alert)
  }

  @SuppressLint("MissingPermission")
  private fun setAlarm(id: String, alert: WaitingAlerts.Alert) {
    val door = OwnEngine.alarm(id) ?: return
    @Suppress("DEPRECATION") val kind = (alert.trigger.getBundle("alarmManager")?.get("type") as? Number)?.toInt() ?: EXACT_WHILE_IDLE
    // To the minute only where the reader allows it. The library set no alarm
    // at all then; an alert some minutes late is better than none.
    val exact = kind >= EXACT && (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms())
    if (exact) AlarmManagerCompat.setExactAndAllowWhileIdle(alarms, AlarmManager.RTC_WAKEUP, alert.at, door)
    else AlarmManagerCompat.setAndAllowWhileIdle(alarms, AlarmManager.RTC_WAKEUP, alert.at, door)
  }

  override fun ring(id: String) {
    val alert = store[id] ?: return Unit.also { Log.w(TAG, "an alarm with nothing behind it: $id") }
    try {
      show(alert.notification, alert.trigger)
    } catch (t: Throwable) {
      Log.e(TAG, "not shown: $id", t)
    }
    store.remove(listOf(id))
  }

  override fun setAgain() {
    val now = System.currentTimeMillis()
    for ((id, alert) in store.all()) {
      // Its time came while the phone was off: dropped, and not rung as it comes back on (#151).
      if (alert.at < now) store.remove(listOf(id)) else setAlarm(id, alert)
    }
  }

  override fun cancelWaiting(ids: List<String>?) {
    val gone = ids ?: store.all().keys.toList()
    gone.forEach { id -> OwnEngine.alarm(id)?.let(alarms::cancel) }
    store.remove(gone)
  }

  override fun waitingIds(): List<String> = store.all().keys.toList()

  override fun waiting(): List<Bundle> = store.all().values.map {
    Bundle().apply {
      putBundle("notification", it.notification)
      putBundle("trigger", it.trigger)
    }
  }

  // ── Showing ────────────────────────────────────────────────────────────

  @SuppressLint("MissingPermission")
  override fun show(notification: Bundle, trigger: Bundle?) {
    val a = requireNotNull(notification.getBundle("android"))
    val built = build(notification, trigger)
    val id = requireNotNull(notification.getString("id")).hashCode()
    if (a.getBoolean("asForegroundService")) {
      OwnEngine.asService(id, built, notification)
    } else {
      NotificationManagerCompat.from(context).notify(a.getString("tag"), id, built)
      if (joinsGroup(a)) OwnEngine.summarise(context, built)
    }
    OwnEngine.say(DELIVERED, notification)
  }

  private fun joinsGroup(a: Bundle) = !a.getBoolean("ongoing") && !a.getBoolean("asForegroundService")

  fun build(n: Bundle, trigger: Bundle?): Notification {
    val a = requireNotNull(n.getBundle("android"))
    (a.keySet() - KNOWN).forEach { unknown += it; Log.w(TAG, "a field nothing is done with: android.$it") }
    val b = NotificationCompat.Builder(context, a.getString("channelId").orEmpty())
    b.setExtras(n.getBundle("data")?.let(::Bundle) ?: Bundle())
    // What is asked of the notifications on show, and what a tap hands back.
    b.addExtras(Bundle().apply {
      putBundle("notifee.notification", n)
      trigger?.let { putBundle("notifee.trigger", it) }
    })
    b.setDeleteIntent(OwnEngine.swipedAway(n))
    b.setContentIntent(OwnEngine.tap(n, a.getBundle("pressAction"), false))
    n.getString("title")?.let { b.setContentTitle(html(it)) }
    n.getString("subtitle")?.let { b.setSubText(html(it)) }
    n.getString("body")?.let { b.setContentText(html(it)) }
    b.setBadgeIconType(NotificationCompat.BADGE_ICON_LARGE)
    a.getString("category")?.let(b::setCategory)
    a.getString("color")?.let { b.setColor(Color.parseColor(it)) }
    b.setColorized(a.getBoolean("colorized"))
    b.setChronometerCountDown(a.getString("chronometerDirection") == "down")
    b.setUsesChronometer(a.getBoolean("showChronometer"))
    if (joinsGroup(a)) b.setGroup(OwnEngine.GROUP)
    b.setLocalOnly(a.getBoolean("localOnly"))
    // The channel has the sound; before Android 8 there is none, and it is the phone's.
    b.setDefaults(Notification.DEFAULT_ALL and Notification.DEFAULT_VIBRATE.inv())
    b.setOngoing(a.getBoolean("ongoing"))
    if (a.getBoolean("asForegroundService")) b.setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
    b.setOnlyAlertOnce(a.getBoolean("onlyAlertOnce"))
    b.setPriority(
      when (a.int("importance")) {
        4 -> NotificationCompat.PRIORITY_HIGH
        1 -> NotificationCompat.PRIORITY_LOW
        0 -> NotificationCompat.PRIORITY_MIN
        else -> NotificationCompat.PRIORITY_DEFAULT
      },
    )
    a.getBundle("progress")?.let { b.setProgress(it.int("max") ?: 0, it.int("current") ?: 0, it.getBoolean("indeterminate")) }
    b.setShowWhen(a.getBoolean("showTimestamp"))
    a.number("timestamp")?.let { b.setWhen(it.toLong()) }
    a.number("timeoutAfter")?.let { b.setTimeoutAfter(it.toLong()) }
    a.getString("smallIcon")?.let { icon(it) }?.let(b::setSmallIcon)
    b.setVisibility(a.int("visibility") ?: NotificationCompat.VISIBILITY_PRIVATE)
    b.setAutoCancel(a.getBoolean("autoCancel"))
    a.getBundle("style")?.let { style ->
      require(style.int("type") == 1) { "only the text style: ${style.int("type")}" }
      b.setStyle(NotificationCompat.BigTextStyle().bigText(html(style.getString("text").orEmpty())))
    }
    @Suppress("DEPRECATION") (a.get("actions") as? Iterable<*>)?.forEach { it ->
      val action = it as Bundle
      b.addAction(NotificationCompat.Action.Builder(null, html(action.getString("title").orEmpty()), OwnEngine.tap(n, action.getBundle("pressAction"), true)).build())
    }
    a.getBundle("fullScreenAction")?.let { OwnEngine.fullScreen(context, n, it) }?.let { b.setFullScreenIntent(it, true) }
    return b.build()
  }

  /** Fields given that nothing here knows. */
  val unknown = sortedSetOf<String>()

  private fun html(s: String): CharSequence = HtmlCompat.fromHtml(s, HtmlCompat.FROM_HTML_MODE_LEGACY)

  @SuppressLint("DiscouragedApi")
  private fun icon(name: String): Int? =
    listOf("mipmap", "drawable").firstNotNullOfOrNull { kind -> context.resources.getIdentifier(name.lowercase().replace('-', '_'), kind, context.packageName).takeIf { it != 0 } }

  @Suppress("DEPRECATION") private fun Bundle.number(k: String): Number? = get(k) as? Number
  private fun Bundle.int(k: String): Int? = number(k)?.toInt()

  // ── The switch ─────────────────────────────────────────────────────────

  /** Every waiting alert goes over; the alarms are the same ones and are set anew by whoever has them. */
  @Synchronized fun turn(on: Boolean) {
    if (on == store.begun()) return use(on)
    if (on) {
      val held = OwnEngine.heldByTheLibrary().mapNotNull { row ->
        val n = row.getBundle("notification") ?: return@mapNotNull null
        val t = row.getBundle("trigger")?.takeIf { it.containsKey("timestamp") } ?: return@mapNotNull null
        n.getString("id")?.let { it to WaitingAlerts.Alert(n, t) }
      }
      store.begin(held.toMap())
      use(true)
      OwnEngine.emptyTheLibrary(context)
      setAgain()
    } else {
      val held = store.all().values.toList()
      use(false)
      held.forEach { OwnEngine.giveToTheLibrary(it.notification, it.trigger) }
      store.end()
    }
  }

  private fun use(on: Boolean) = OwnEngine.use(if (on) this else null)

  /** At the start of the process: on if it was left on. */
  fun install() = use(store.begun())

  companion object {
    private const val TAG = "MihrabAlerts"
    private const val DELIVERED = 3 // NotificationEvent.TYPE_DELIVERED

    // AlarmType in src/native/notifee: SET, SET_AND_ALLOW_WHILE_IDLE, SET_EXACT, SET_EXACT_AND_ALLOW_WHILE_IDLE.
    private const val EXACT = 2
    private const val EXACT_WHILE_IDLE = 3

    val KNOWN = setOf(
      "channelId", "smallIcon", "color", "colorized", "showTimestamp", "timestamp", "visibility", "category", "pressAction",
      "autoCancel", "timeoutAfter", "style", "actions", "fullScreenAction", "ongoing", "onlyAlertOnce", "progress",
      "asForegroundService", "foregroundServiceTypes", "localOnly", "showChronometer", "chronometerDirection", "importance", "tag",
      // Given by the validator to every one of them, at the values used above.
      "badgeIconType", "defaults", "groupAlertBehavior", "groupSummary", "circularLargeIcon", "lightUpScreen", "loopSound",
    )
  }
}
