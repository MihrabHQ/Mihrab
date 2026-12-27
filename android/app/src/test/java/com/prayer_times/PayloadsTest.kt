package com.prayer_times

import android.app.Application
import android.app.Notification
import android.content.Context
import android.content.Intent
import androidx.test.core.app.ApplicationProvider
import com.prayer_times.contract.WidgetContract
import com.prayer_times.contract.WallClock
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.File
import java.util.Locale

/**
 * What the app hands to the watch and to the ongoing notification, made from
 * the payload the widgets share (contract-tests/fixtures.json, the same one
 * the contract tests read).
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 31, 36], application = Application::class)
class PayloadsTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val fixture: JSONObject =
    JSONObject(File("../../contract-tests/fixtures.json").readText()).getJSONArray("decode").getJSONObject(0).getJSONObject("expected")

  /** The fixture's first day, eleven times over with the longest rows a place can have. */
  private fun payload(days: Int): WidgetContract.Payload {
    val day = fixture.getJSONArray("days").getJSONObject(0)
    val out = JSONArray()
    for (i in 0 until days) out.put(JSONObject(day.toString()).put("dateKey", "2026-09-%02d".format(Locale.ROOT, 10 + i)))
    return WidgetContract.Payload.parse(JSONObject(fixture.toString()).put("days", out).toString())!!
  }

  private val now = WallClock.epochMs("2026-09-10", 60)!!

  /**
   * Gadgetbridge sends a watch about 260 bytes and drops what is longer,
   * without a word: the watch then goes on with the days it has.
   */
  @Test
  fun aMessageToTheWatchFitsInOne() {
    for (hex in listOf(0x000000, 0xFFFFFF)) {
      val m = GarminWatch.message(payload(11), now, fahrenheit = true, accent = hex)!!
      assertTrue("${m.length} bytes: $m", m.toByteArray().size <= 260)
      assertEquals("three days of six times", 18, JSONObject(m).getJSONArray("t").length())
    }
    val x = GarminWatch.extras(payload(11), now, options = 0xFFFF)!!
    assertTrue("${x.length} bytes: $x", x.toByteArray().size <= 260)
  }

  @Test
  fun theWatchGetsNothingWhenThereIsNothingAhead() {
    assertNull(GarminWatch.message(payload(1), WallClock.epochMs("2026-09-12", 60)!!))
  }

  @Test
  fun theOngoingNotificationIsDrawnOnEveryAndroid() {
    shadowOf(ctx as Application).grantPermissions("android.permission.POST_NOTIFICATIONS")
    val t = System.currentTimeMillis()
    val p = JSONObject()
      .put("title", "Asr · 14:08").put("nextLabel", "Asr").put("nextEpochMs", t + 3_600_000).put("prevEpochMs", t - 3_600_000)
      .put("accentHex", "not a colour")
    MihrabLiveActivityModule.ensureChannelExists(ctx)
    val n: Notification = MihrabLiveActivityModule.buildNotificationFromPayload(ctx, p)
    assertNotNull(n.contentIntent)
    assertTrue("swiped away it would be gone for the day", n.flags and Notification.FLAG_ONGOING_EVENT != 0)
  }

  @Test
  fun itIsOutOfSightUntilItsWindow_butNotAtThePrayerItself() {
    val t = System.currentTimeMillis()
    val p = JSONObject().put("nextEpochMs", t + 60 * 60_000).put("showBeforeMinutes", 30).put("prevEpochMs", t - 120 * 60_000)
    assertTrue(MihrabLiveActivityModule.windowHides(p, t))
    assertTrue("half an hour before", !MihrabLiveActivityModule.windowHides(p, t + 30 * 60_000))
    assertTrue("the minute a prayer comes in", !MihrabLiveActivityModule.windowHides(JSONObject(p.toString()).put("prevEpochMs", t - 1_000), t))
    assertTrue("always shown", !MihrabLiveActivityModule.windowHides(JSONObject(p.toString()).put("showBeforeMinutes", 0), t))
  }

  @Test
  fun anUpdateOfTheAppWritesTheAlertsAgain_aRestartDoesNot() {
    val app = ctx as Application
    val services = {
      generateSequence { shadowOf(app).nextStartedService }.mapNotNull { it.component?.className?.substringAfterLast('.') }.toList()
    }
    MihrabRestartReceiver().onReceive(ctx, Intent(Intent.ACTION_MY_PACKAGE_REPLACED))
    assertTrue("AlertsResyncHeadlessService" in services())
    MihrabRestartReceiver().onReceive(ctx, Intent(Intent.ACTION_BOOT_COMPLETED))
    assertTrue("AlertsResyncHeadlessService" !in services())
  }
}
