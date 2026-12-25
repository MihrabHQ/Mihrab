package com.prayer_times.alerts

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.util.Log
import androidx.core.app.AlarmManagerCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.RemoteInput
import androidx.core.text.HtmlCompat
import app.notifee.core.MihrabGroup
import app.notifee.core.OwnEngine
import java.io.File

/**
 * MIHRAB'S OWN CODE FOR THE ALERTS: those that are waiting, the alarms they
 * wait on, and their showing, in place of the library's (a database, a job
 * queue and Google's futures, about 9,000 lines for what is done here).
 *
 * THE FIRST START WITH IT ([install]) moves every waiting alert over from the
 * library's store: only one of the two holds any. Until that is done whoever
 * asks for the alerts waits for it (OwnEngine.get), an alarm that has just
 * gone off among them. If it cannot be done the library has them still, and
 * the next start tries again. A debug build can go back and forth:
 *
 *     adb shell am broadcast -a com.prayer_times.OWN_ALERTS --ez on false -p com.prayer_times.debug
 *
 * What it answers is what the app asks (`__tests__/alertsCallsUsed.test.ts`):
 * one-time alerts at a moment, and the fields the app gives a notification. A
 * field it does not know is said in the log and in `unknown`, which the tests
 * hold empty for every alert the app makes.
 *
 * Beside this: the channels (AlertChannels), the taps and their way back to
 * JavaScript (AlertTaps, AlertEvents), the service a download runs in
 * (AlertService), and the module JavaScript asks (MihrabAlertsModule). Still
 * the library's: the names an installed app's alarms and notifications point
 * at (OwnEngine), and the group's summary (MihrabGroup, which is ours).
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

  override fun setAgain(restarted: Boolean) {
    val now = System.currentTimeMillis()
    for ((id, alert) in store.all()) {
      // Its time came while the phone was off: dropped, and not rung as it comes back on (#151).
      // Without a restart its alarm is still there, late, and will ring.
      if (alert.at >= now) setAlarm(id, alert) else if (restarted) store.remove(listOf(id))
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
      AlertService.start(context, built, notification)
    } else {
      NotificationManagerCompat.from(context).notify(a.getString("tag"), id, built)
      if (joinsGroup(a)) OwnEngine.summarise(context, built)
    }
    AlertEvents.say(context, AlertEvents.DELIVERED, notification)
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
    b.setDeleteIntent(AlertTaps.swipedAway(context, n))
    b.setContentIntent(AlertTaps.tap(context, n, a.getBundle("pressAction"), false))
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
      val input = action.getBundle("input")
      val made = NotificationCompat.Action.Builder(null, html(action.getString("title").orEmpty()), AlertTaps.tap(context, n, action.getBundle("pressAction"), true, answers = input != null))
      input?.let { made.setAllowGeneratedReplies(it.getBoolean("allowGeneratedReplies")).addRemoteInput(answerTo(it)) }
      b.addAction(made.build())
    }
    a.getBundle("fullScreenAction")?.let { AlertTaps.fullScreen(context, n, it) }?.let { b.setFullScreenIntent(it, true) }
    return b.build()
  }

  /** A button answered with one of some choices, or in a field of its own (Snooze: how long). */
  private fun answerTo(input: Bundle): RemoteInput {
    val b = RemoteInput.Builder(AlertTaps.INPUT)
    if (input.containsKey("allowFreeFormInput")) b.setAllowFreeFormInput(input.getBoolean("allowFreeFormInput"))
    input.getString("placeholder")?.let(b::setLabel)
    @Suppress("DEPRECATION") (input.get("choices") as? Iterable<*>)?.let { all -> b.setChoices(all.map { it as CharSequence }.toTypedArray()) }
    return b.build()
  }

  // ── On show ────────────────────────────────────────────────────────────

  /** Every notification of the app's that is up, with what it was made of where it was made here or by the library. */
  fun shown(): List<Bundle> = context.getSystemService(NotificationManager::class.java).activeNotifications.map { up ->
    val extras = up.notification.extras
    val made = extras.getBundle("notifee.notification") ?: Bundle().apply {
      putString("id", "${up.id}")
      for ((name, from) in listOf("title" to Notification.EXTRA_TITLE, "body" to Notification.EXTRA_TEXT, "subtitle" to Notification.EXTRA_SUB_TEXT)) {
        extras.getCharSequence(from)?.let { putString(name, it.toString()) }
      }
      putBundle("android", Bundle().apply {
        if (Build.VERSION.SDK_INT >= 26) putString("channelId", up.notification.channelId)
        putString("tag", up.tag)
        putString("group", up.notification.group)
      })
    }
    Bundle().apply {
      putString("id", made.getString("id"))
      putBundle("notification", made)
      extras.getBundle("notifee.trigger")?.let { putBundle("trigger", it) }
      putString("date", "${up.postTime}")
    }
  }

  /** Not on the main thread: it may wait for Android. */
  @Synchronized fun takeDown(ids: List<String>, tag: String?) {
    ids.forEach { id ->
      if (isHeld(tag, id.hashCode())) letGo(tag, id.hashCode()) else NotificationManagerCompat.from(context).cancel(tag, id.hashCode())
    }
    if (ids.isNotEmpty()) MihrabGroup.tidy(context, ids.mapTo(HashSet()) { "${tag.orEmpty()}:${it.hashCode()}" })
  }

  private fun up(tag: String?, id: Int): Notification? =
    context.getSystemService(NotificationManager::class.java).activeNotifications.firstOrNull { it.id == id && it.tag == tag }?.notification

  private fun isHeld(tag: String?, id: Int) = Build.VERSION.SDK_INT >= 35 && (up(tag, id)?.flags ?: 0) and HELD_BY_ITS_ANSWER != 0

  /**
   * From Android 15 an alert answered in a field or by a choice of its own
   * (Snooze: how long) is held up by the system: taking it away does nothing
   * until it has been posted once more, and that posting, silent, takes some
   * tenths of a second to count. So it is asked until it is gone, two seconds
   * at the most.
   */
  private fun letGo(tag: String?, id: Int) {
    val all = context.getSystemService(NotificationManager::class.java)
    repeat(8) {
      val alert = up(tag, id) ?: return
      if (alert.flags and HELD_BY_ITS_ANSWER != 0) all.notify(tag, id, Notification.Builder.recoverBuilder(context, alert).setOnlyAlertOnce(true).build())
      else all.cancel(tag, id)
      Thread.sleep(250)
    }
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
      setAgain(restarted = false)
    } else {
      val held = store.all().values.toList()
      use(false)
      held.forEach { OwnEngine.giveToTheLibrary(it.notification, it.trigger) }
      store.end()
    }
  }

  private fun use(on: Boolean) {
    OwnAlerts.on = if (on) this else null
    OwnEngine.use(OwnAlerts.on)
  }

  /** At the start of the process, before a receiver of it can run. */
  fun install() {
    if (store.begun()) return use(true)
    val moved = OwnEngine.moving()
    Thread({
      try {
        turn(true)
        Log.i(TAG, "${waitingIds().size} waiting alerts moved over")
      } catch (t: Throwable) {
        Log.e(TAG, "not moved over; the library has them still", t)
        // Written, but not all of them set: they are ours, and are set at the next start or by JavaScript.
        use(store.begun())
      } finally {
        moved.countDown()
      }
    }, "alerts-move").start()
  }

  companion object {
    private const val TAG = "MihrabAlerts"

    /** The one that has the alerts, or null: the library has them. */
    @Volatile var on: OwnAlerts? = null
      private set

    /** Notification.FLAG_LIFETIME_EXTENDED_BY_DIRECT_REPLY, which the SDK keeps to itself. */
    private const val HELD_BY_ITS_ANSWER = 0x00010000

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
