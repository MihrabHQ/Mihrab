package com.prayer_times

import android.app.Application
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.time.ZoneId
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** The alerts of days the app has not made: what the app itself makes of them (`__tests__/furtherAlerts.test.ts`). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], application = Application::class)
class FurtherAlertsTest {
  private val every = mihrab.methods.REVISIONS.keys
  private val cases = JSONObject(File("../../contract-tests/alerts/further.json").readText())

  /** `line` in furtherAlerts.test.ts. */
  private fun line(a: JSONObject): String {
    val n = a.getJSONObject("notification")
    val android = n.optJSONObject("android")
    val data = n.optJSONObject("data") ?: JSONObject()
    return (listOf(
      a.getLong("at"), a.getJSONObject("trigger").getLong("timestamp"), n.getString("id"), n.optString("title"), n.optString("subtitle"), n.optString("body"),
      android?.opt("timestamp"), android?.opt("timeoutAfter"), android?.optJSONObject("style")?.getString("text"),
      android?.optJSONArray("actions")?.let { a -> (0 until a.length()).map(a::getJSONObject).joinToString(";") { x -> (listOf(x.getString("title")) + (x.optJSONObject("input")?.getJSONArray("choices")?.let(::strings) ?: emptyList())).joinToString(",") } },
    ).map { it ?: "" } + data.keys().asSequence().filter { it != "coveredUntil" }.sorted().map { "$it=${data.getString(it)}" }).joinToString("|")
  }

  private fun strings(a: JSONArray) = List(a.length()) { a.getString(it) }

  @Test fun asTheAppMakesThem() {
    assertEquals(8, cases.length())
    for (zone in cases.keys()) {
      val all = cases.getJSONArray(zone)
      for (i in 0 until all.length()) {
        val c = all.getJSONObject(i)
        val (made, _) = FurtherAlerts.make(c.getJSONObject("further"), null, c.getInt("days"), every, ZoneId.of(zone))
        val apart = strings(c.getJSONArray("alerts")).sorted().zip(made.map(::line).sorted()).firstOrNull { (want, got) -> want != got }
        assertEquals("$zone, ${c.getString("kind")}", apart?.first, apart?.second)
        assertEquals(c.getJSONArray("alerts").length(), made.size)
      }
    }
  }

  private fun further(zone: String = "Europe/Stockholm") = JSONObject(cases.getJSONArray(zone).getJSONObject(0).getJSONObject("further").toString())
  private fun make(f: JSONObject, allowed: Set<String> = every) = FurtherAlerts.make(f, null, 7, allowed, ZoneId.of("Europe/Stockholm")).first.size

  @Test fun noneWhereItMayNotAnswer() {
    assertEquals(35, make(further()))
    assertEquals("as the app is", 35, make(further(), NativeDays.MAY_ANSWER))
    assertEquals("an authority not on the list", 0, make(further(), setOf("norway")))
    assertEquals("another revision", 0, make(further().apply { getJSONObject("place").put("revision", 99) }))
    assertEquals("the last day it may answer for has gone by", 0, make(further().apply { put("to", "2027-03-01") }))
  }

  @Test fun oneMinuteOutOnOneDayAndThereIsNone() {
    for (d in 0 until 10) {
      val f = further()
      val at = f.getJSONArray("days").getJSONObject(d).getJSONObject("at")
      assertEquals(0, make(f.apply { at.put("Maghrib", at.getLong("Maghrib") + 60_000) }))
    }
  }

  @Test fun aReadersOwnMinutesAreKept() {
    val f = further()
    for (d in 0 until 10) f.getJSONArray("days").getJSONObject(d).getJSONObject("at").let { it.put("Asr", it.getLong("Asr") + 5 * 60_000) }
    fun asr(x: JSONObject) = FurtherAlerts.make(x, null, 7, every, ZoneId.of("Europe/Stockholm")).first.filter { it.getJSONObject("notification").getString("id").endsWith("-Asr") }.map { it.getLong("at") }
    assertEquals(asr(further()).map { it + 5 * 60_000 }, asr(f))
  }

  /** The app closed for good: two weeks from the plan, and then the method's own days until the day it may not go past. */
  @Test fun theAlertsGoOnWithoutTheApp() {
    val ctx: Context = ApplicationProvider.getApplicationContext()
    java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("Europe/Stockholm"))
    val f = further().put("to", "2027-04-20")
    val lastMade = f.getJSONArray("days").getJSONObject(9).getJSONObject("at")
    val done = CountDownLatch(1)
    val one = JSONObject().put("at", lastMade.getLong("Isha")).put("notification", JSONObject().put("id", "pt-1-Isha")).put("trigger", JSONObject())
    AlertPlan.save(ctx, JSONObject().put("v", 1).put("registeredUntil", lastMade.getLong("Isha") - 1).put("alerts", JSONArray().put(one)).put("further", f).toString()) { done.countDown() }
    assertTrue(done.await(5, TimeUnit.SECONDS))
    val rung = mutableListOf<Long>()
    var now = lastMade.getLong("Fajr")
    while (AlertPlan.canGoOn(ctx, now) && rung.size < 1000) {
      AlertPlan.topUp(ctx, now) { _, _, t -> rung += t.getDouble("timestamp").toLong() }
      now += 6 * 60 * 60 * 1000L
    }
    val ahead = rung.drop(1)
    // Every day from the one after the plan's to the one before the last it may answer for, five times each, once.
    assertEquals(ahead.sorted().distinct(), ahead.sorted())
    val days = ahead.groupBy { java.time.Instant.ofEpochMilli(it).atZone(ZoneId.of("Europe/Stockholm")).toLocalDate() }
    assertEquals("2027-03-10", "${days.keys.min()}")
    assertEquals("2027-04-19", "${days.keys.max()}")
    assertEquals(41, days.size)
    assertTrue(days.values.all { it.size == 5 })
    assertFalse(AlertPlan.canGoOn(ctx, now))
  }
}
