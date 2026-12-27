package com.prayer_times

import android.app.Application
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.prayer_times.contract.WallClock
import com.prayer_times.contract.WidgetContract
import com.prayer_times.contract.WidgetContract.Day
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.File
import java.time.LocalDate
import java.util.TimeZone

/** The widgets' days after the app's last: what the app itself writes when it is opened then (`__tests__/furtherDays.test.ts`). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], application = Application::class)
class FurtherDaysTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val cases = JSONObject(File("../../contract-tests/alerts/further-days.json").readText())
  private val every = mihrab.methods.REVISIONS.keys
  private val home = TimeZone.getDefault()

  @After fun zone() = TimeZone.setDefault(home)

  private fun of(zone: String, kind: Int): JSONObject = JSONObject(cases.getJSONArray(zone).getJSONObject(kind).toString())
  private fun payload(days: JSONArray) = WidgetContract.Payload.parse(JSONObject().put("schemaVersion", 2).put("days", days).toString())!!
  private fun JSONObject.days() = payload(getJSONArray("days")).days

  /** `line` in furtherDays.test.ts. */
  private fun line(d: Day) = (listOf(d.dateKey, d.utcOffsetMinutes) + (d.prayers + listOfNotNull(d.sunrise) + d.extras).map { "${it.key}=${it.minutes}" }).joinToString(" ")

  private fun made(c: JSONObject, today: String, zone: String, allowed: Set<String> = every) =
    FurtherDays.days(c.days(), c.getJSONObject("further"), today, { it }, allowed, TimeZone.getTimeZone(zone))

  @Test fun asTheAppWritesThem() {
    assertEquals(8, cases.length())
    for (zone in cases.keys()) for (k in 0 until 3) {
      val c = of(zone, k)
      val after = c.getJSONArray("after").let { a -> List(a.length()) { a.getString(it) } }
      val all = HashMap<String, String>()
      // The card drawn on each day of three weeks, none of them with the app opened.
      for (want in after.dropLast(3)) {
        val got = made(c, want.substringBefore(" "), zone)
        assertTrue("$zone: today and tomorrow", got.count { it.dateKey >= want.substringBefore(" ") } >= 2)
        for (d in got) all.putIfAbsent(d.dateKey, line(d))?.let { assertEquals("the same day however late it is asked for", it, line(d)) }
      }
      for (want in after) all[want.substringBefore(" ")]?.let { assertEquals("$zone, ${c.getString("kind")}", want, it) }
      assertTrue(after.count { it.substringBefore(" ") in all } >= 18)
    }
  }

  private val stockholm = "Europe/Stockholm"
  /** The day after the app's last. */
  private val gone = "2027-03-26"

  @Test fun nothingIsMadeWhileTheAppsDaysReach() {
    val c = of(stockholm, 1)
    val days = c.days()
    assertSame(days, FurtherDays.days(days, c.getJSONObject("further"), "2027-03-22", { it }, every, TimeZone.getTimeZone(stockholm)))
  }

  private fun none(why: String, today: String = gone, zone: String = stockholm, allowed: Set<String> = every, change: (JSONObject) -> Unit = {}) {
    val c = of(stockholm, 1).also(change)
    assertTrue(why, made(c, today, zone, allowed).none { it.dateKey >= gone })
  }

  @Test fun noneWhereItMayNotAnswer() {
    assertTrue(made(of(stockholm, 1), gone, stockholm, NativeDays.MAY_ANSWER).any { it.dateKey == gone })
    none("an authority not on the list", allowed = setOf("norway"))
    none("another revision") { it.getJSONObject("further").getJSONObject("place").put("revision", 99) }
    none("the last day it may answer for has gone by") { it.getJSONObject("further").put("to", "2027-03-26") }
    none("fewer than ten days to prove it by") { c -> c.put("days", JSONArray(List(9) { c.getJSONArray("days").getJSONObject(21 + it) })) }
    none("the phone is in another zone than the days were written in", zone = "Europe/London")
    none("the payload names no place") { it.getJSONObject("further").getJSONObject("place").put("lat", 57.7) }
  }

  @Test fun oneMinuteOutOnOneDayAndThereIsNone() {
    for (d in 20 until 30) none("day $d") { c ->
      val row = c.getJSONArray("days").getJSONObject(d).getJSONArray("prayers").getJSONObject(3)
      row.put("minutes", row.getInt("minutes") + 1)
    }
  }

  @Test fun aNightMarkThatIsNotTheMethodsIsLeftOutAndTheRestStands() {
    val c = of(stockholm, 1)
    val row = c.getJSONArray("days").getJSONObject(25).getJSONArray("extras").let { a -> (0 until a.length()).map(a::getJSONObject).first { it.getString("key") == "Midnight" } }
    row.put("minutes", row.getInt("minutes") + 1)
    val day = made(c, gone, stockholm).first { it.dateKey == gone }
    assertEquals(listOf("Ishraq", "Lastthird", "Firstthird"), day.extras.map { it.key })
    assertEquals(5, day.prayers.size)
  }

  /** What else the payload says is of a day long gone. */
  @Test fun onlyTheTimesGoOn() {
    TimeZone.setDefault(TimeZone.getTimeZone(stockholm))
    val c = of(stockholm, 0)
    val p = payload(c.getJSONArray("days")).copy(practice = WidgetContract.Practice(streak = 40), hijri = WidgetContract.Hijri.parse(JSONObject().put("day", 1).put("month", 1).put("year", 1448).toString()))
    val low = FurtherDays.payload(p, c.getJSONObject("further"), "2027-03-24")
    assertNotNull(low.practice)
    assertEquals("2027-03-27", low.days.last().dateKey)
    val out = FurtherDays.payload(p, c.getJSONObject("further"), gone)
    assertNull(out.practice)
    assertNull(out.hijri)
    assertEquals(listOf("2027-03-25", gone, "2027-03-27", "2027-03-28", "2027-03-29"), out.days.map { it.dateKey })
  }

  /** The ongoing notification: a week of its own, then the widgets' thirty days, then the method's. */
  @Test fun theNotificationGoesOnWithTheWidgetsDays() {
    TimeZone.setDefault(TimeZone.getTimeZone(stockholm))
    val c = of(stockholm, 0)
    val all = c.days()
    val widgets = { further: Boolean -> JSONObject().put("schemaVersion", 2).put("days", c.getJSONArray("days")).apply { if (further) put("further", c.getJSONObject("further")) }.toString() }
    val la = WidgetContract.LiveActivity(schemaVersion = 2, days = all.take(7).map { d -> d.copy(prayers = d.prayers.map { it.copy(name = "the ${it.key}") }) })
    val asr = { on: String, further: Boolean -> FurtherDays.notification(la, widgets(further), on).days.firstOrNull { it.dateKey == on }?.prayers?.get(2) }
    assertSame("while its own reach", la, FurtherDays.notification(la, widgets(true), "2027-03-01"))
    assertEquals(all[12].prayers[2].minutes, asr(all[12].dateKey, true)!!.minutes)
    assertEquals("the Asr", asr(all[12].dateKey, true)!!.name)
    val want = c.getJSONArray("after").let { a -> List(a.length()) { a.getString(it) } }.first { it.startsWith("2027-04-02") }
    assertTrue("Asr=${asr("2027-04-02", true)!!.minutes} " in want)
    // No method to go on with: no day at all, never the last one again.
    val out = FurtherDays.notification(la, widgets(false), "2027-04-02")
    assertTrue(out.days.isEmpty())
    assertNull(com.prayer_times.contract.LiveActivityV1.androidPayload(out, "2027-04-02", 600))
    assertTrue(FurtherDays.notification(la, null, "2027-04-02").days.isEmpty())
  }

  /** A move found with the app closed writes the widgets' payload and not the notification's. */
  @Test fun theNotificationFollowsTheWidgetsToAnotherCity() {
    TimeZone.setDefault(TimeZone.getTimeZone(stockholm))
    val c = of(stockholm, 0)
    val all = c.days()
    val la = WidgetContract.LiveActivity(schemaVersion = 2, days = all.take(7))
    val moved = JSONArray(c.getJSONArray("days").toString())
    for (i in 0 until moved.length()) moved.getJSONObject(i).getJSONArray("prayers").let { a -> for (k in 0 until a.length()) a.getJSONObject(k).let { it.put("minutes", it.getInt("minutes") + 9) } }
    val json = { days: JSONArray -> JSONObject().put("schemaVersion", 2).put("days", days).toString() }
    val out = FurtherDays.notification(la, json(moved), all[0].dateKey, newer = true)
    assertEquals(all[0].prayers.map { it.minutes!! + 9 }, out.days[0].prayers.map { it.minutes })
    assertSame("written before it: the old city's", la, FurtherDays.notification(la, json(moved), all[0].dateKey))
    assertSame("the same days", la, FurtherDays.notification(la, json(c.getJSONArray("days")), all[0].dateKey, newer = true))
    // The same readings on another clock are other instants.
    val zone = JSONArray(c.getJSONArray("days").toString())
    for (i in 0 until zone.length()) zone.getJSONObject(i).put("utcOffsetMinutes", 180)
    assertTrue(FurtherDays.differ(la.days, json(zone)))
  }

  /** The watch, thirty-five days after the app was last opened, from a prayer's alert; and once a day. */
  @Test fun theWatchIsSentItsDays() {
    TimeZone.setDefault(TimeZone.getTimeZone(stockholm))
    val c = of(stockholm, 0)
    val json = JSONObject().put("schemaVersion", 2).put("days", c.getJSONArray("days")).put("further", c.getJSONObject("further")).toString()
    ctx.getSharedPreferences(PrayerWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE).edit().putString(WidgetPayloadSource.PREFS_KEY_V2, json).commit()
    val at = WallClock.epochMs("2027-03-30", 12 * 60)!!
    val t = JSONObject(GarminWatch.message(ctx, at)!!).getJSONArray("t")
    assertEquals(18, t.length())
    val fajr = c.getJSONArray("after").let { a -> List(a.length()) { a.getString(it) } }.first { it.startsWith("2027-03-30") }.substringAfter("Fajr=").substringBefore(" ").toInt()
    assertEquals(WallClock.epochMs("2027-03-30", fajr)!! / 1000, t.getLong(0))

    shadowOf(ctx.packageManager).installPackage(android.content.pm.PackageInfo().apply { packageName = GarminWatch.GADGETBRIDGE_PACKAGES[0] })
    GarminWatch.configure(ctx, true, "AA:BB:CC:DD:EE:FF")
    val sent = { shadowOf(ctx as Application).broadcastIntents.count { it.action == GarminWatch.ACTION } }
    // The clock of the test is today's: a payload whose days have run out by it, or have not begun, says so and nothing is sent twice.
    val prefs = ctx.getSharedPreferences(GarminWatch.PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit().putLong("last_sent_at", System.currentTimeMillis()).commit()
    GarminWatch.onPrayer(ctx)
    assertEquals("already today", 0, sent())
    prefs.edit().putLong("last_sent_at", System.currentTimeMillis() - 26 * 60 * 60_000L).commit()
    GarminWatch.onPrayer(ctx)
    assertEquals("the date has turned", LocalDate.now() <= LocalDate.parse("2027-12-29"), sent() > 0)
  }
}
