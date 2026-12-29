package com.prayer_times

import org.junit.Assert.assertEquals
import org.junit.Test

/** How long the full-screen alert stays (#180). Minutes from when it is shown. */
class AlarmStayTest {
  private val at = 1_790_000_000_000L
  private fun min(m: Long) = m * 60_000L
  private fun stays(stay: String?, end: Long? = null, adhan: Long? = null) =
    (AlarmStay.until(stay, at, end?.let { at + min(it) }, adhan?.let(::min)) - at) / 60_000L

  @Test
  fun untilHalfAnHourBeforeTheTimeEnds() {
    assertEquals(90, stays("end", end = 120))
    // Isha, to the next Fajr.
    assertEquals(9 * 60 + 30, stays("end", end = 600))
    // A short time keeps the ten minutes the page always had, and never outlasts the prayer.
    assertEquals(10, stays("end", end = 35))
    assertEquals(6, stays("end", end = 6))
    assertEquals(60, stays("end"))
  }

  @Test
  fun theMinutesChosen_neverPastThePrayer() {
    assertEquals(30, stays("30", end = 120))
    assertEquals(60, stays("60"))
    assertEquals(45, stays("60", end = 45))
    assertEquals(10, stays(null, end = 120))
  }

  @Test
  fun asLongAsTheAdhan() {
    assertEquals(4, stays("adhan", end = 120, adhan = 4))
    assertEquals(1, stays("adhan", end = 120))
    assertEquals(10, stays("adhan", end = 120, adhan = 25))
  }

  @Test
  fun litForTenMinutesAtMost() {
    assertEquals(at + min(10), AlarmStay.litUntil(at, at + min(90)))
    assertEquals(at + min(4), AlarmStay.litUntil(at, at + min(4)))
  }
}
