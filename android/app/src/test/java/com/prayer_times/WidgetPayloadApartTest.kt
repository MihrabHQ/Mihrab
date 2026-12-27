package com.prayer_times

import android.app.Application
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

/**
 * The place the widgets' later days are worked out at is kept out of the
 * preferences, which a backup carries (security review, Dec 2026):
 * WidgetPayloadSource has the why. Held here: the payload is stored without
 * it, the file is in the folder no backup takes, and every reader gets back
 * exactly what the app wrote.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], application = Application::class)
class WidgetPayloadApartTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val prefs get() = ctx.getSharedPreferences(PrayerWidgetProvider.PREFS_NAME, Context.MODE_PRIVATE)
  private val file get() = File(ctx.noBackupFilesDir, "widget-further.json")

  private val payload = """{"schemaVersion":2,"language":"sv","days":[{"dateKey":"2027-03-01"}]}"""
  private val further = """{"place":{"authority":"sweden","revision":1,"lat":59.3293,"lon":18.0686,"tz":"Europe/Stockholm","asrShadow":1,"corrections":{"from":"2027-01-01","to":"2027-12-31","entries":[]}},"to":"2027-12-31"}"""
  private val whole = payload.dropLast(1) + ",\"further\":" + further + "}"

  /** As PrayerWidgetModule.store does. */
  private fun store(v2: String) {
    val (rest, place) = WidgetPayloadSource.apart(v2)
    WidgetPayloadSource.keepFurther(ctx, place)
    prefs.edit().putString(WidgetPayloadSource.PREFS_KEY_V2, rest).commit()
  }

  @Test fun theWholeIsWhatTheAppWrites() {
    // The app's own JSON.stringify({ ...v2, further }): `further` is the last key.
    assertTrue(whole.endsWith(",\"further\":" + further + "}"))
    assertEquals(59.3293, JSONObject(whole).getJSONObject("further").getJSONObject("place").getDouble("lat"), 0.0)
  }

  @Test fun thePreferencesHoldNoPosition() {
    store(whole)
    val stored = prefs.getString(WidgetPayloadSource.PREFS_KEY_V2, null)!!
    assertEquals(payload, stored)
    for (word in listOf("further", "59.3293", "18.0686", "\"lat\"", "\"lon\"")) assertFalse(word, stored.contains(word))
    assertEquals(further, file.readText())
    assertTrue(file.path.startsWith(ctx.noBackupFilesDir.path))
  }

  @Test fun everyReaderGetsBackWhatWasWritten() {
    store(whole)
    assertEquals(whole, WidgetPayloadSource.v2(ctx))
    assertEquals(59.3293, FurtherDays.of(WidgetPayloadSource.v2(ctx)!!)!!.getJSONObject("place").getDouble("lat"), 0.0)
  }

  @Test fun aPayloadWithoutOneTakesTheFileAway() {
    store(whole)
    store(payload)
    assertFalse(file.exists())
    assertEquals(payload, WidgetPayloadSource.v2(ctx))
    assertNull(FurtherDays.of(WidgetPayloadSource.v2(ctx)!!))
  }

  @Test fun aRestoredPhoneHasThePayloadAndNoPlace() {
    store(whole)
    file.delete()
    WidgetPayloadSource.keepFurther(ctx, null)
    assertEquals(payload, WidgetPayloadSource.v2(ctx))
  }

  @Test fun aPayloadAnOlderBuildStoredWholeIsStillRead() {
    WidgetPayloadSource.keepFurther(ctx, null)
    prefs.edit().putString(WidgetPayloadSource.PREFS_KEY_V2, whole).commit()
    assertEquals(whole, WidgetPayloadSource.v2(ctx))
  }

  @Test fun onlyARealFurtherIsCutOff() {
    // The words inside a string are not the key, and what follows must be an object with a place.
    val tricky = """{"schemaVersion":2,"note":"x,\"further\":{\"place\":1}"}"""
    assertEquals(tricky to null, WidgetPayloadSource.apart(tricky))
    val noPlace = """{"schemaVersion":2,"further":{"to":"2027-12-31"}}"""
    assertEquals(noPlace to null, WidgetPayloadSource.apart(noPlace))
    assertEquals(payload to null, WidgetPayloadSource.apart(payload))
    assertEquals(payload to further, WidgetPayloadSource.apart(whole))
    assertEquals(whole, WidgetPayloadSource.together(payload, further))
    assertNull(WidgetPayloadSource.together(null, further))
  }
}
