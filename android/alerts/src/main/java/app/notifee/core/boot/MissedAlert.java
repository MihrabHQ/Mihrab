package app.notifee.core.boot;

/**
 * Mihrab: what becomes of a scheduled alert when its alarm is set again after
 * the phone restarts (issue #151).
 *
 * Android forgets every alarm when it shuts down, so on boot the engine sets
 * each kept alert again (NotifeeAlarmManager.rescheduleNotifications). A
 * repeating alert moves on to its next time. A one-off alert has no next
 * time, and the engine set it for the time it already had — in the past, if
 * that time came while the phone was off — and Android fires an alarm set
 * for the past at once. So the adhan of a prayer that began while the phone
 * was off played the moment it was turned back on, as if the prayer were
 * beginning then.
 *
 * Every alert Mihrab schedules is a one-off (prayers, reminders, the night
 * marks, iqamah, fasting): one whose time has passed is dropped, not played
 * late. The app writes the next days' alerts again the next time it runs.
 *
 * Android-free, so contract-tests/kotlin runs it on the JVM.
 */
public final class MissedAlert {
  private MissedAlert() {}

  /**
   * Whether an alert kept for `timestamp` (epoch ms) is to be dropped rather
   * than set again at `now`: a one-off whose time has passed. A repeating
   * alert is never dropped: it is moved to its next time instead.
   */
  public static boolean dropOnRestart(long timestamp, boolean repeats, long now) {
    return !repeats && timestamp <= now;
  }
}
