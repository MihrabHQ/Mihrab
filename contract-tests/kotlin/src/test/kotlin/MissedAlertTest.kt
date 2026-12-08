import app.notifee.core.boot.MissedAlert
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Issue #151: a prayer's alert whose time came while the phone was off
 * played the moment the phone was turned back on. After a restart a one-off
 * alert in the past is dropped; one still to come is set again.
 */
class MissedAlertTest {
  private val now = 1_765_000_000_000L

  @Test
  fun aOneOffThatPassedWhileOffIsDropped() {
    assertTrue(MissedAlert.dropOnRestart(now - 60_000, false, now))
    assertTrue(MissedAlert.dropOnRestart(now - 6 * 3_600_000L, false, now))
    assertTrue(MissedAlert.dropOnRestart(now, false, now))
  }

  @Test
  fun oneStillToComeIsSetAgain() {
    assertFalse(MissedAlert.dropOnRestart(now + 1, false, now))
    assertFalse(MissedAlert.dropOnRestart(now + 3_600_000L, false, now))
  }

  @Test
  fun aRepeatingAlertIsMovedOnNotDropped() {
    assertFalse(MissedAlert.dropOnRestart(now - 60_000, true, now))
  }
}
