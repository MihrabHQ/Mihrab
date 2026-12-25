package com.prayer_times

import android.app.AlarmManager
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.util.AtomicFile
import android.util.Log
import app.notifee.core.Notifee
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * The prayer alerts made ahead, and the registering of more of them with the
 * app closed (src/notifications/alertPlan.ts; the iPhone's is AlertPlan.swift).
 *
 * JavaScript registers four days of alerts and leaves up to ten more here,
 * made to the last word and sound. When an alert is shown with little of the
 * registered days left, the next four are registered from this file. No time
 * is worked out here and nothing is known of settings or the reader's record:
 * an alert is posted as it was made. When the file has no more, the days after
 * are made where the authority's own method is on this side and gives the
 * app's days again to the minute (FurtherAlerts.kt; no authority yet); else
 * JavaScript is started, as it was every second day before.
 *
 * The file says what the alerts say and, for those further days alone, the
 * place on the authority's list they are computed at. It is in no backup.
 */
object AlertPlan {
  private const val TAG = "MihrabAlertPlan"
  private const val PREFS = "mihrab_alert_plan"
  /** The last instant whose alerts are registered, and the last one held (epoch ms). */
  private const val REGISTERED = "registeredUntil"
  private const val HELD = "heldUntil"
  /** Whether more may be made here once those have run out. */
  private const val FURTHER = "further"
  /** Days made at a time. */
  private const val FURTHER_DAYS = 10

  /** Days registered at a time; `ALERT_DAYS` in alertPlan.ts. */
  const val REGISTER_AHEAD_MS = 4L * 24 * 60 * 60 * 1000

  private val queue = Executors.newSingleThreadExecutor()

  private fun file(context: Context) = AtomicFile(File(context.noBackupFilesDir, "alert-plan.json"))
  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** Keep the list, or forget it (an empty one). Done when `done` is called, from another thread. */
  fun save(context: Context, json: String, done: (Throwable?) -> Unit) = queue.execute {
    try {
      // Nothing is promised from a file that is being replaced.
      prefs(context).edit().clear().commit()
      val file = file(context)
      if (json.isEmpty()) {
        file.delete()
      } else {
        val plan = JSONObject(json)
        val held = instants(plan.getJSONArray("alerts")).maxOrNull() ?: 0L
        val out = file.startWrite()
        try {
          out.write(json.toByteArray())
          file.finishWrite(out)
        } catch (t: Throwable) {
          file.failWrite(out)
          throw t
        }
        val further = plan.optJSONObject("further")?.let(FurtherAlerts::possible) ?: false
        prefs(context).edit().putLong(REGISTERED, plan.getLong(REGISTERED)).putLong(HELD, held).putBoolean(FURTHER, further).commit()
      }
      done(null)
    } catch (t: Throwable) {
      done(t)
    }
  }

  /** Are there alerts here that are not registered yet, and still ahead? */
  fun hasMore(context: Context, now: Long): Boolean {
    val p = prefs(context)
    return p.getLong(HELD, 0) > maxOf(p.getLong(REGISTERED, 0), now)
  }

  /** Can the alerts be gone on with, without JavaScript: from what it left, or by making more? */
  fun canGoOn(context: Context, now: Long): Boolean = hasMore(context, now) || prefs(context).getBoolean(FURTHER, false)

  /** The days after the last that are held, in place of those; none of them where the method is not the app's to the minute. */
  private fun makeMore(context: Context) {
    val file = file(context)
    val plan = JSONObject(String(file.readFully()))
    val further = plan.getJSONObject("further")
    val (alerts, last) = FurtherAlerts.make(further, if (plan.isNull("madeTo")) null else plan.getString("madeTo"), FURTHER_DAYS)
    if (alerts.isEmpty()) {
      // Not to be asked again: the next alert shown starts JavaScript.
      prefs(context).edit().putBoolean(FURTHER, false).commit()
      return
    }
    plan.put("alerts", JSONArray(alerts)).put("madeTo", last)
    val out = file.startWrite()
    try {
      out.write(plan.toString().toByteArray())
      file.finishWrite(out)
    } catch (t: Throwable) {
      file.failWrite(out)
      throw t
    }
    prefs(context).edit().putLong(HELD, alerts.maxOf { it.getLong("at") }).commit()
    Log.i(TAG, "made ${alerts.size} alerts, to $last, without the app")
  }

  /**
   * Register the next days, on a thread of its own. A run that fails leaves
   * nothing promised, so the next alert shown starts JavaScript.
   */
  fun topUpLater(context: Context, now: Long) = queue.execute {
    try {
      Log.i(TAG, "registered ${topUp(context, now, ::post)} alerts, without the app")
    } catch (t: Throwable) {
      Log.w(TAG, "the next alerts were not registered", t)
      prefs(context).edit().clear().commit()
    }
  }

  /** How many were registered. */
  fun topUp(context: Context, now: Long, post: (Context, Bundle, Bundle) -> Unit): Int {
    if (!hasMore(context, now) && canGoOn(context, now)) makeMore(context)
    if (!hasMore(context, now)) return 0
    val p = prefs(context)
    val alerts = JSONObject(String(file(context).readFully())).getJSONArray("alerts")
    val (after, until) = choose(instants(alerts), p.getLong(REGISTERED, 0), now)
    var added = 0
    for (i in 0 until alerts.length()) {
      val alert = alerts.getJSONObject(i)
      val at = alert.getLong("at")
      if (at <= after || at > until) continue
      val notification = bundleOf(alert.getJSONObject("notification"))
      // Where the registered days end now: what the next top-up is asked by.
      notification.getBundle("data")?.let {
        if (it.containsKey(AlertEventGate.COVERED_UNTIL_KEY)) it.putString(AlertEventGate.COVERED_UNTIL_KEY, "$until")
      }
      post(context, notification, bundleOf(alert.getJSONObject("trigger")))
      added++
    }
    p.edit().putLong(REGISTERED, until).commit()
    return added
  }

  /**
   * From after which instant, up to and including which. Always at least one
   * alert, however far off, and `until` is an alert's own instant.
   */
  fun choose(times: List<Long>, registered: Long, now: Long): Pair<Long, Long> {
    val after = maxOf(registered, now)
    val further = times.filter { it > after }.sorted()
    if (further.isEmpty()) return after to after
    return after to (further.lastOrNull { it <= now + REGISTER_AHEAD_MS } ?: further.first())
  }

  private fun instants(alerts: JSONArray) = List(alerts.length()) { alerts.getJSONObject(it).getLong("at") }

  /** Through the alerts' engine, as `createTriggerNotification` does. Waits for it: its answer is the promise. */
  private fun post(context: Context, notification: Bundle, trigger: Bundle) {
    exactOnlyIfAllowed(context, trigger)
    val done = CountDownLatch(1)
    val ok = AtomicBoolean(false)
    Notifee.getInstance().createTriggerNotification(notification, trigger) { e, _ ->
      ok.set(e == null)
      done.countDown()
    }
    check(done.await(10, TimeUnit.SECONDS) && ok.get()) { "not registered: ${notification.getString("id")}" }
  }

  // AlarmType in src/native/notifee: SET_AND_ALLOW_WHILE_IDLE, and the exact one.
  private const val INEXACT = 1.0

  /** The permission for exact alarms may have been taken away since the alert was made. */
  private fun exactOnlyIfAllowed(context: Context, trigger: Bundle) {
    if (Build.VERSION.SDK_INT < 31) return
    if (context.getSystemService(AlarmManager::class.java)?.canScheduleExactAlarms() != false) return
    trigger.getBundle("alarmManager")?.putDouble("type", INEXACT)
  }

  /**
   * As React Native makes a Bundle of what JavaScript hands over
   * (`Arguments.toBundle`): a number is a Double — and in a list a whole one
   * is an Int, which the alerts' engine casts it to as the alert is shown.
   */
  fun bundleOf(o: JSONObject): Bundle = Bundle().apply {
    for (key in o.keys()) {
      when (val v = o.get(key)) {
        JSONObject.NULL -> putString(key, null)
        is Boolean -> putBoolean(key, v)
        is Number -> putDouble(key, v.toDouble())
        is String -> putString(key, v)
        is JSONObject -> putBundle(key, bundleOf(v))
        is JSONArray -> putSerializable(key, arrayOf(v))
      }
    }
  }

  private fun arrayOf(a: JSONArray): ArrayList<Any?> = ArrayList<Any?>().apply {
    for (i in 0 until a.length()) {
      add(
        when (val v = a.get(i)) {
          JSONObject.NULL -> null
          is Number -> v.toDouble().let { d -> if (d == Math.rint(d) && Math.abs(d) <= Int.MAX_VALUE) d.toInt() else d }
          is JSONObject -> bundleOf(v)
          is JSONArray -> arrayOf(v)
          else -> v
        },
      )
    }
  }
}
