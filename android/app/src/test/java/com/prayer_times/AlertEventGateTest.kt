package com.prayer_times

import android.app.Application
import android.content.Context
import android.os.Bundle
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * When an alert is shown with the app closed, does React Native have to
 * start? Too often costs a phone's memory at every prayer; too seldom loses a
 * tap made on a widget, or lets the alerts run out.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 36], application = Application::class)
class AlertEventGateTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val now = 1_790_000_000_000L
  private val day = 24 * 60 * 60 * 1000L
  private val dismissed = 0
  private val pressed = 1
  private val actionPressed = 2
  private val delivered = 3

  private fun alert(until: Long?) = Bundle().apply {
    putBundle("data", Bundle().apply { if (until != null) putString(AlertEventGate.COVERED_UNTIL_KEY, "$until") })
  }

  private fun why(event: Int, until: Long?) = AlertEventGate.workWaiting(ctx, event, alert(until), now)

  @Test
  fun aPressAlwaysReachesTheApp() {
    assertFalse(AlertEventGate.isPassive(pressed))
    assertFalse(AlertEventGate.isPassive(actionPressed))
    assertTrue(AlertEventGate.isPassive(delivered))
    assertTrue(AlertEventGate.isPassive(dismissed))
  }

  @Test
  fun withDaysLeftAndNoTapsNothingIsStarted() {
    assertNull(why(delivered, now + 3 * day))
    assertNull("exactly two days is not under two", why(delivered, now + 2 * day))
  }

  @Test
  fun underTwoDaysLeftTheNextAreWritten() {
    assertEquals("alerts end soon", why(delivered, now + 2 * day - 1))
    assertEquals("already behind us", "alerts end soon", why(delivered, now - day))
  }

  @Test
  fun aSwipeIsNotAReasonToWriteAlerts() = assertNull(why(dismissed, now + day))

  @Test
  fun anAlertThatDoesNotSayAsksForNothing() {
    assertNull(why(delivered, null))
    assertNull(AlertEventGate.workWaiting(ctx, delivered, null, now))
    assertNull(AlertEventGate.coveredUntil(Bundle()))
  }

  @Test
  fun aTapWaitingOnAWidgetIsWrittenAtTheNextAlert() {
    WidgetLogQueue.tap(ctx, "2026-12-25", "Fajr", now)
    assertEquals("log taps waiting", why(delivered, now + 3 * day))
    // Taken by the app: the same alert has nothing more to do.
    assertEquals(listOf(WidgetLogQueue.Entry("2026-12-25", "Fajr", now)), WidgetLogQueue.take(ctx))
    assertNull(why(delivered, now + 3 * day))
    WidgetTasbihQueue.append(ctx, WidgetTasbihQueue.ACTION_INC, now)
    assertEquals("tasbih taps waiting", why(delivered, now + 3 * day))
  }

  @Test
  fun aTapTakenBackWithinAMinuteIsNoTap() {
    WidgetLogQueue.tap(ctx, "2026-12-25", "Asr", now)
    WidgetLogQueue.tap(ctx, "2026-12-25", "Asr", now + 59_000)
    assertTrue(WidgetLogQueue.read(ctx).isEmpty())
    WidgetLogQueue.tap(ctx, "2026-12-25", "Asr", now)
    WidgetLogQueue.tap(ctx, "2026-12-25", "Asr", now + 3_600_000)
    assertEquals("an hour later it is a confirmation", 1, WidgetLogQueue.read(ctx).size)
  }
}
