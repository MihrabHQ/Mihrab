package com.prayer_times

import android.app.AlarmManager
import android.app.Application
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowAlarmManager

/**
 * The phone goes quiet for a prayer and comes back, with the app closed: the
 * alarms PrayerSilence sets for itself, run against Android's classes. The
 * worst it could do is leave a phone silent, so most of these are about the
 * end.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 28, 36], application = Application::class)
class PrayerSilenceTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
  private val minute = 60_000L
  private val now get() = System.currentTimeMillis()

  @Before
  fun setUp() {
    ShadowAlarmManager.setCanScheduleExactAlarms(true)
    shadowOf(nm).setNotificationPolicyAccessGranted(true)
  }

  private fun window(from: Long, to: Long) = PrayerSilence.Window(from, to, "Dhuhr", "until 13:20")
  private fun save(vararg w: PrayerSilence.Window) = PrayerSilence.saveWindows(ctx, w.toList(), "End now", "Silence")

  /** action → the time its alarm is set for. */
  private fun armed(): Map<String?, Long> =
    shadowOf(am).scheduledAlarms.associate { shadowOf(it.operation).savedIntent.action to it.triggerAtMs }

  private fun fire(action: String) = PrayerSilenceReceiver().onReceive(ctx, Intent(action))

  /** Below Android 10 the phone's own switch is what is set. */
  private fun quiet() = nm.currentInterruptionFilter == NotificationManager.INTERRUPTION_FILTER_PRIORITY

  @Test
  fun aWindowAheadIsWaitedForAndNothingIsSilentYet() {
    val start = now + 30 * minute
    save(window(start, start + 20 * minute))
    assertEquals(mapOf(PrayerSilence.ACTION_START to start), armed())
    assertFalse(PrayerSilence.isActive(ctx))
  }

  @Test
  fun insideAWindowItIsOn_andItsEndIsArmed() {
    val end = now + 20 * minute
    save(window(now - minute, end), window(end + 60 * minute, end + 80 * minute))
    assertTrue(PrayerSilence.isActive(ctx))
    assertEquals(end, armed()[PrayerSilence.ACTION_END])
    assertEquals(end + 60 * minute, armed()[PrayerSilence.ACTION_START])
  }

  @Test
  @Config(sdk = [24, 28])
  fun theEndGivesBackTheRingerItFound() {
    nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
    save(window(now - minute, now + 20 * minute))
    assertTrue(quiet())
    // The window passes: the list no longer has one for now.
    save(window(now + 60 * minute, now + 80 * minute))
    fire(PrayerSilence.ACTION_END)
    assertEquals(NotificationManager.INTERRUPTION_FILTER_ALL, nm.currentInterruptionFilter)
    assertFalse(PrayerSilence.isActive(ctx))
  }

  @Test
  @Config(sdk = [24, 28])
  fun aReaderWhoSilencedThePhoneByHandKeepsIt() {
    nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
    save(window(now - minute, now + 20 * minute))
    nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_NONE)
    PrayerSilence.clear(ctx)
    assertEquals(NotificationManager.INTERRUPTION_FILTER_NONE, nm.currentInterruptionFilter)
  }

  @Test
  @Config(sdk = [36])
  fun sinceAndroid10ItIsARuleOfItsOwn_thePhonesSwitchIsNotTouched() {
    save(window(now - minute, now + 20 * minute))
    assertEquals(NotificationManager.INTERRUPTION_FILTER_ALL, nm.currentInterruptionFilter)
    val rule = nm.automaticZenRules.values.single()
    assertEquals("Mihrab · prayer", rule.name)
    // On again tomorrow: the same rule, not one a day in the reader's settings.
    save(window(now - minute, now + 30 * minute))
    assertEquals(1, nm.automaticZenRules.size)
  }

  @Test
  fun endedEarlyItStaysEndedForTheRestOfThatWindow() {
    save(window(now - minute, now + 20 * minute))
    fire(PrayerSilence.ACTION_END_NOW)
    assertFalse(PrayerSilence.isActive(ctx))
    // A restart, a clock change, the app opened: each re-reads the list.
    fire(Intent.ACTION_BOOT_COMPLETED)
    fire(Intent.ACTION_TIMEZONE_CHANGED)
    assertFalse(PrayerSilence.isActive(ctx))
    assertFalse(PrayerSilence.ACTION_END in armed())
  }

  @Test
  fun aRestartInTheMiddleOfAWindowTurnsItOnAgain() {
    val end = now + 20 * minute
    save(window(now - minute, end))
    shadowOf(am).scheduledAlarms.toList().forEach { it.operation?.let(am::cancel) }
    fire(Intent.ACTION_BOOT_COMPLETED)
    assertEquals(end, armed()[PrayerSilence.ACTION_END])
    assertTrue(PrayerSilence.isActive(ctx))
  }

  @Test
  fun thePrayerLoggedEndsItsOwnWindow_notOneMergedWithTheNext() {
    val end = now + 20 * minute
    save(window(now - minute, end))
    assertFalse("another prayer's end", PrayerSilence.endNowIfEndsAt(ctx, end - 10 * minute))
    assertTrue(PrayerSilence.isActive(ctx))
    assertTrue(PrayerSilence.endNowIfEndsAt(ctx, end))
    assertFalse(PrayerSilence.isActive(ctx))
  }

  @Test
  fun withoutTheAccessNothingIsTurnedOn_norSaidToBe() {
    shadowOf(nm).setNotificationPolicyAccessGranted(false)
    save(window(now - minute, now + 20 * minute))
    assertFalse(PrayerSilence.isActive(ctx))
  }

  @Test
  fun aListItCannotReadIsNoList() {
    ctx.getSharedPreferences("prayer_silence", Context.MODE_PRIVATE).edit().putString("windows", "{oops").commit()
    fire(Intent.ACTION_BOOT_COMPLETED)
    assertTrue(armed().isEmpty())
  }
}
