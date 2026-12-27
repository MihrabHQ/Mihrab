package com.prayer_times.alerts

import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.util.Log
import androidx.core.app.AlarmManagerCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.RemoteInput
import androidx.core.text.HtmlCompat
import java.io.File
import java.util.concurrent.Executors

/**
 * The alerts: those that are waiting, the alarms they wait on, and their
 * showing.
 *
 * What it answers is what the app asks (`__tests__/alertsCallsUsed.test.ts`):
 * one-time alerts at a moment, and the fields the app gives a notification. A
 * field it does not know is said in the log and in `unknown`, which the tests
 * hold empty for every alert the app makes.
 *
 * Beside this: the channels (AlertChannels), the taps and their way back to
 * JavaScript (AlertTaps, AlertEvents), the service a download runs in
 * (AlertService), the group's summary (MihrabGroup), and the module JavaScript
 * asks (MihrabAlertsModule). Until 2.48 all this was notifee's: the alerts an
 * updated app has waiting are taken over at its first start ([begin],
 * LibraryAlerts), and their alarms come here by the name they were set with
 * (app/notifee/core/NotificationAlarmReceiver.kt).
 */
class OwnAlerts(private val context: Context, file: File = File(context.noBackupFilesDir, "alerts-waiting.jsonl")) {
  private val store = WaitingAlerts(file)
  private val alarms = context.getSystemService(AlarmManager::class.java)

  // ── Waiting ────────────────────────────────────────────────────────────

  fun schedule(notification: Bundle, trigger: Bundle) {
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
    @Suppress("DEPRECATION") val kind = (alert.trigger.getBundle("alarmManager")?.get("type") as? Number)?.toInt() ?: EXACT_WHILE_IDLE
    // To the minute only where the reader allows it: an alert some minutes late is better than none.
    val exact = kind >= EXACT && (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms())
    if (exact) AlarmManagerCompat.setExactAndAllowWhileIdle(alarms, AlarmManager.RTC_WAKEUP, alert.at, alarm(id))
    else AlarmManagerCompat.setAndAllowWhileIdle(alarms, AlarmManager.RTC_WAKEUP, alert.at, alarm(id))
  }

  /** Its name and its flags are what the alarms of an updated app were set with: changed, those could not be taken away. */
  private fun alarm(id: String): PendingIntent =
    PendingIntent.getBroadcast(
      context, id.hashCode(), Intent().setClassName(context, "app.notifee.core.NotificationAlarmReceiver").putExtra(ALARM_ID, id),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE,
    )

  /** An alarm went off. */
  fun ring(id: String) {
    val alert = store[id] ?: return Unit.also { Log.w(TAG, "an alarm with nothing behind it: $id") }
    try {
      // "Play adhan as an alarm": the app plays it, where it may (AdhanAlarmService). Else the alert has its own sound.
      if (!playsItself(alert)) show(alert.notification, alert.trigger)
    } catch (t: Throwable) {
      Log.e(TAG, "not shown: $id", t)
    }
    store.remove(listOf(id))
  }

  private fun playsItself(alert: WaitingAlerts.Alert): Boolean {
    val n = alert.notification
    if (!AdhanAlarmService.begin(context, n, build = { channel -> build(n, alert.trigger, channel) }, instead = { show(n, alert.trigger) })) return false
    AlertEvents.say(context, AlertEvents.DELIVERED, n)
    return true
  }

  /** The phone was restarted; or not: alarms may be set to the minute (again). */
  fun setAgain(restarted: Boolean) {
    val now = System.currentTimeMillis()
    for ((id, alert) in store.all()) {
      // Its time came while the phone was off: dropped, and not rung as it comes back on (#151).
      // Without a restart its alarm is still there, late, and will ring.
      if (alert.at >= now) setAlarm(id, alert) else if (restarted) store.remove(listOf(id))
    }
  }

  /** Null: all of them. */
  fun cancelWaiting(ids: List<String>?) {
    val gone = ids ?: store.all().keys.toList()
    gone.forEach { alarms.cancel(alarm(it)) }
    store.remove(gone)
  }

  fun waitingIds(): List<String> = store.all().keys.toList()

  /** Each with `notification` and `trigger`. */
  fun waiting(): List<Bundle> = store.all().values.map {
    Bundle().apply {
      putBundle("notification", it.notification)
      putBundle("trigger", it.trigger)
    }
  }

  // ── Showing ────────────────────────────────────────────────────────────

  @SuppressLint("MissingPermission")
  fun show(notification: Bundle, trigger: Bundle?) {
    val a = requireNotNull(notification.getBundle("android"))
    val built = build(notification, trigger)
    val id = requireNotNull(notification.getString("id")).hashCode()
    if (a.getBoolean("asForegroundService")) {
      AlertService.start(context, built, notification)
    } else {
      NotificationManagerCompat.from(context).notify(a.getString("tag"), id, built)
      if (joinsGroup(a)) MihrabGroup.summarise(context, built)
    }
    AlertEvents.say(context, AlertEvents.DELIVERED, notification)
  }

  private fun joinsGroup(a: Bundle) = !a.getBoolean("ongoing") && !a.getBoolean("asForegroundService")

  /** `channel`: where it is shown instead of its own. */
  fun build(n: Bundle, trigger: Bundle?, channel: String? = null): Notification {
    val a = requireNotNull(n.getBundle("android"))
    (a.keySet() - KNOWN).forEach { unknown += it; Log.w(TAG, "a field nothing is done with: android.$it") }
    val b = NotificationCompat.Builder(context, channel ?: a.getString("channelId").orEmpty())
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
    if (joinsGroup(a)) b.setGroup(MihrabGroup.KEY)
    b.setLocalOnly(a.getBoolean("localOnly"))
    // The channel has the sound; before Android 8 there is none, and it is the phone's.
    b.setDefaults(Notification.DEFAULT_ALL and Notification.DEFAULT_VIBRATE.inv())
    b.setOngoing(a.getBoolean("ongoing"))
    if (channel != null || a.getBoolean("asForegroundService")) b.setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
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
    // While the app plays the adhan, Android 12 and before do not let the alert be swiped away: a button does what the swipe did.
    if (channel != null && Build.VERSION.SDK_INT < 33) {
      n.getBundle("data")?.getString(AdhanAlarmService.OWN)?.let { b.addAction(0, it, AlertTaps.swipedAway(context, n)) }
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

  /** Every notification of the app's that is up, with what it was made of where it was made here. */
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
      AdhanAlarmService.stop(id.hashCode())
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

  // ── The start ──────────────────────────────────────────────────────────

  /**
   * As the process starts, before a receiver of it can run. The first time,
   * the alerts that wait in the library's table become ours: written down
   * here, their alarms set anew, and only then is the table deleted, so a
   * start that is cut short is made again. A tenth of a second, once.
   */
  fun begin() {
    val left = LibraryAlerts.left(context)
    if (!store.begun()) {
      store.begin(if (left) LibraryAlerts.read(context) else emptyMap())
      if (left) Log.i(TAG, "${waitingIds().size} waiting alerts moved over")
      setAgain(restarted = false)
    }
    if (left) LibraryAlerts.forget(context)
  }

  /** A receiver's work, off the main thread and one after the other; Android keeps the process until it is done. */
  fun after(receiver: BroadcastReceiver, what: OwnAlerts.() -> Unit) {
    val held = receiver.goAsync()
    queue.execute {
      try {
        what()
      } catch (t: Throwable) {
        Log.e(TAG, "an alarm's work failed", t)
      } finally {
        held?.finish()
      }
    }
  }

  companion object {
    private const val TAG = "MihrabAlerts"

    /** The alert an alarm is for, in its intent. */
    const val ALARM_ID = "notificationId"
    private val queue = Executors.newSingleThreadExecutor()

    @SuppressLint("StaticFieldLeak") // the application's context
    @Volatile private var made: OwnAlerts? = null

    /** The one of this process: what waits is held in it. */
    fun of(context: Context): OwnAlerts = made ?: synchronized(this) { made ?: OwnAlerts(context.applicationContext).also { made = it } }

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
