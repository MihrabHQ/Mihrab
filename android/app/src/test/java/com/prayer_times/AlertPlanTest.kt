package com.prayer_times

import android.app.Application
import android.content.Context
import android.os.Bundle
import androidx.test.core.app.ApplicationProvider
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** The alerts made ahead (src/notifications/alertPlan.ts), registered with the app closed. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 36], application = Application::class)
class AlertPlanTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val day = 24 * 60 * 60 * 1000L
  private val now = 1_790_000_000_000L
  private val posted = mutableListOf<Pair<Bundle, Bundle>>()

  private fun alert(at: Long) = JSONObject()
    .put("at", at)
    .put(
      "notification",
      JSONObject()
        .put("id", "pt-$at-Fajr")
        .put("data", JSONObject().put("kind", "prayer_time").put("coveredUntil", "1"))
        .put("android", JSONObject().put("autoCancel", false).put("actions", JSONArray().put(JSONObject().put("title", "Log")))),
    )
    .put("trigger", JSONObject().put("type", 0).put("timestamp", at))

  private fun save(json: String) {
    val done = CountDownLatch(1)
    AlertPlan.save(ctx, json) { done.countDown() }
    assertTrue(done.await(5, TimeUnit.SECONDS))
  }

  /** Five alerts a day for `days` days after the four that are registered. */
  private fun plan(days: Int): List<Long> {
    val times = (4 until 4 + days).flatMap { d -> (1..5).map { now + d * day + it * 3_600_000L } }
    save(JSONObject().put("v", 1).put("registeredUntil", now + 4 * day - 1).put("alerts", JSONArray(times.map(::alert))).toString())
    return times
  }

  private fun topUp(at: Long): List<Long> {
    posted.clear()
    AlertPlan.topUp(ctx, at) { _, n, t -> posted += n to t }
    return posted.map { it.second.getDouble("timestamp").toLong() }
  }

  @Test
  fun everyAlertIsRegisteredOnceAndInTime() {
    val times = plan(10)
    val got = mutableListOf<Long>()
    // An alert is shown five times a day; the gate asks under two days.
    var covered = now + 4 * day - 1
    var starts = 0
    for (d in 0 until 14) for (h in 1..5) {
      val at = now + d * day + h * 3_600_000L
      if (!AlertEventGate.coverageRunsLow(covered, at)) continue
      if (!AlertPlan.hasMore(ctx, at)) { starts++; continue }
      got += topUp(at)
      covered = posted.last().first.getBundle("data")!!.getString("coveredUntil")!!.toLong()
      assertEquals("each says where the registered days end", got.last(), covered)
      assertTrue("not behind the clock", posted.all { it.second.getDouble("timestamp") > at })
    }
    assertEquals(times, got)
    assertTrue("then the app is started", starts > 0)
  }

  @Test
  fun thePhoneWasOffForDays() {
    val times = plan(10)
    val back = now + 9 * day
    assertTrue(AlertPlan.hasMore(ctx, back))
    assertEquals(times.filter { it > back && it <= back + 4 * day }, topUp(back))
    assertFalse("all behind us", AlertPlan.hasMore(ctx, now + 20 * day))
    assertEquals(emptyList<Long>(), topUp(now + 20 * day))
  }

  @Test
  fun theNextAlertHoweverFarOff() {
    val far = now + 9 * day
    assertEquals(now to far, AlertPlan.choose(listOf(far, far + 1), 0, now))
    assertEquals(now to now, AlertPlan.choose(listOf(now - 1), 0, now))
  }

  @Test
  fun forgottenWithTheAlertsOff() {
    plan(3)
    save("")
    assertFalse(AlertPlan.hasMore(ctx, now))
  }

  @Test
  fun aPlanThatCannotBeReadPromisesNothing() {
    plan(3)
    save("{\"alerts\":[{}]}")
    assertFalse(AlertPlan.hasMore(ctx, now))
  }

  @Test
  fun theGateRegistersInPlaceOfStartingTheApp() {
    val shown = Bundle().apply {
      putBundle("data", Bundle().apply { putString("coveredUntil", "${now + day}"); putString("kind", "prayer_time") })
    }
    assertEquals("alerts end soon", AlertEventGate.workWaiting(ctx, 3, shown, now))
    plan(3)
    // A Ramadan notice is not made ahead: the app writes the next.
    val other = Bundle().apply { putBundle("data", Bundle().apply { putString("coveredUntil", "${now + day}") }) }
    assertEquals("alerts end soon", AlertEventGate.workWaiting(ctx, 3, other, now))
    assertNull(AlertEventGate.workWaiting(ctx, 3, shown, now))
  }

  @Test
  fun aBundleAsReactNativeMakesIt() {
    val b = AlertPlan.bundleOf(JSONObject("""{"a":1,"b":true,"c":null,"d":["x",2,{"e":3}]}"""))
    assertEquals(1.0, b.getDouble("a"), 0.0)
    assertTrue(b.getBoolean("b"))
    assertTrue(b.containsKey("c"))
    @Suppress("DEPRECATION") val d = b.getSerializable("d") as ArrayList<*>
    assertEquals("a whole number in a list is an Int", listOf("x", 2), d.take(2))
    assertEquals(3.0, (d[2] as Bundle).getDouble("e"), 0.0)
  }
}
