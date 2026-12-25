package app.notifee.core;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.AlarmManager;
import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.Looper;
import androidx.test.core.app.ApplicationProvider;
import app.notifee.core.database.WorkDataEntity;
import app.notifee.core.database.WorkDataRepository;
import app.notifee.core.model.ChannelModel;
import app.notifee.core.model.NotificationModel;
import app.notifee.core.utility.ObjectUtils;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowAlarmManager;
import org.robolectric.shadows.ShadowAlarmManager.ScheduledAlarm;

/**
 * An adhan is an alarm the app set days ago, and nothing of the app is
 * running when it comes. These run the engine's own code against Android's
 * classes (Robolectric), on the oldest Android the app installs on and on
 * newer ones: an alert is written, waits, survives a restart, fires, and is
 * shown.
 */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = {24, 31, 36})
public class AlarmsTest {
  private static final String CHANNEL = "adhan-test";
  private Context context;
  private AlarmManager alarms;

  @Before
  public void setUp() {
    context = ApplicationProvider.getApplicationContext();
    ContextHolder.setApplicationContext(context);
    shadowOf((android.app.Application) context).grantPermissions("android.permission.POST_NOTIFICATIONS");
    alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    ShadowAlarmManager.setCanScheduleExactAlarms(true);
    WorkDataRepository.getInstance(context).deleteAll();
    Bundle channel = new Bundle();
    channel.putString("id", CHANNEL);
    channel.putString("name", "Adhan");
    channel.putInt("importance", 4);
    ChannelManager.createChannel(ChannelModel.fromBundle(channel));
  }

  private static NotificationModel alert(String id) {
    Bundle android = new Bundle();
    android.putString("channelId", CHANNEL);
    Bundle b = new Bundle();
    b.putString("id", id);
    b.putString("title", "Fajr");
    b.putString("body", "05:12");
    b.putBundle("android", android);
    b.putBundle("data", new Bundle());
    return NotificationModel.fromBundle(b);
  }

  /** As the app writes it: `type` 3 is exact and through deep sleep, 4 is an alarm clock. */
  private static Bundle at(long timestamp, int alarmType) {
    Bundle alarmManager = new Bundle();
    alarmManager.putInt("type", alarmType);
    Bundle b = new Bundle();
    b.putInt("type", 0);
    b.putLong("timestamp", timestamp);
    b.putInt("repeatFrequency", -1); // once: what the validator writes
    b.putBundle("alarmManager", alarmManager);
    return b;
  }

  private void write(String id, Bundle trigger) throws Exception {
    NotificationManager.createTriggerNotification(alert(id), trigger).get(5, TimeUnit.SECONDS);
    kept();
  }

  /** What the database holds; also waits for the writes before it. */
  private List<WorkDataEntity> kept() throws Exception {
    return new WorkDataRepository(context).getAllWithAlarmManager(true).get(5, TimeUnit.SECONDS);
  }

  private List<Long> set() {
    List<Long> out = new ArrayList<>();
    for (ScheduledAlarm a : shadowOf(alarms).getScheduledAlarms()) out.add(a.getTriggerAtMs());
    return out;
  }

  /** What Android would send when the only alarm comes. */
  private Intent fires() {
    return shadowOf(shadowOf(alarms).getScheduledAlarms().get(0).operation).getSavedIntent();
  }

  /** A restart of the phone forgets every alarm. */
  private void clearAlarms() {
    for (ScheduledAlarm a : new ArrayList<>(shadowOf(alarms).getScheduledAlarms())) alarms.cancel(a.operation);
    assertTrue(set().isEmpty());
  }

  private android.app.NotificationManager shade() {
    return (android.app.NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
  }

  @Test
  public void anAlertIsSetForItsMinuteAndWakesThePhone() throws Exception {
    long when = System.currentTimeMillis() + 3_600_000;
    write("fajr", at(when, 3));
    ScheduledAlarm a = shadowOf(alarms).getScheduledAlarms().get(0);
    assertEquals(when, a.getTriggerAtMs());
    assertEquals(AlarmManager.RTC_WAKEUP, a.getType());
    assertTrue("held back in deep sleep", a.isAllowWhileIdle());
    assertEquals(1, kept().size());
  }

  @Test
  public void anAlarmClockIsShownAsOne() throws Exception {
    long when = System.currentTimeMillis() + 3_600_000;
    write("fajr", at(when, 4));
    assertNotNull(alarms.getNextAlarmClock());
    assertEquals(when, alarms.getNextAlarmClock().getTriggerTime());
  }

  @Test
  public void theAlarmNamesTheReceiverAnInstalledAppHasWaiting() throws Exception {
    write("fajr", at(System.currentTimeMillis() + 60_000, 3));
    // An update that renames this class silences every alert already set.
    assertEquals(new ComponentName(context, "app.notifee.core.NotificationAlarmReceiver"), fires().getComponent());
    assertEquals("fajr", fires().getStringExtra("notificationId"));
  }

  @Test
  public void aRestartSetsThemAgain_andDropsWhatWasMissed() throws Exception {
    long now = System.currentTimeMillis();
    write("dhuhr", at(now + 7_200_000, 3));
    write("asr", at(now + 14_400_000, 3));
    // Fajr came while the phone was off: written, and its time behind us.
    WorkDataRepository.insertTriggerNotification(alert("fajr"), at(now - 60_000, 3), true);
    kept();
    clearAlarms();

    new RebootBroadcastReceiver().onReceive(context, new Intent(Intent.ACTION_BOOT_COMPLETED));
    waitFor(() -> set().size() == 2);

    assertTrue(set().contains(now + 7_200_000));
    assertTrue(set().contains(now + 14_400_000));
    waitFor(() -> kept().size() == 2);
    for (WorkDataEntity e : kept()) assertFalse("a missed Fajr is kept", "fajr".equals(e.getId()));
  }

  @Test
  public void oneUnreadableAlertDoesNotStopTheRestAfterARestart() throws Exception {
    long now = System.currentTimeMillis();
    Bundle noTime = new Bundle();
    noTime.putInt("repeatFrequency", -1);
    new WorkDataRepository(context)
        .insert(new WorkDataEntity("aaa-broken", ObjectUtils.bundleToBytes(new Bundle()), ObjectUtils.bundleToBytes(noTime), true));
    write("maghrib", at(now + 3_600_000, 3));
    clearAlarms();
    new RebootBroadcastReceiver().onReceive(context, new Intent(Intent.ACTION_BOOT_COMPLETED));
    waitFor(() -> set().contains(now + 3_600_000));
  }

  @Test
  public void itFires_isShown_andIsForgotten() throws Exception {
    write("isha", at(System.currentTimeMillis() + 1_000, 3));
    new NotificationAlarmReceiver().onReceive(context, fires());
    // By its own number, as an update of the app finds it to take it away.
    waitFor(() -> shadowOf(shade()).getNotification("isha".hashCode()) != null);
    Notification shown = shadowOf(shade()).getNotification("isha".hashCode());
    assertEquals("Fajr", String.valueOf(shown.extras.getCharSequence(Notification.EXTRA_TITLE)));
    if (android.os.Build.VERSION.SDK_INT >= 26) assertEquals(CHANNEL, shown.getChannelId());
    waitFor(() -> kept().isEmpty());
  }

  @Test
  public void anAlertThatWasCancelledShowsNothingWhenItsAlarmComes() throws Exception {
    write("isha", at(System.currentTimeMillis() + 1_000, 3));
    Intent late = fires();
    WorkDataRepository.getInstance(context).deleteById("isha");
    assertTrue(kept().isEmpty());
    new NotificationAlarmReceiver().onReceive(context, late);
    settle();
    assertEquals(0, shadowOf(shade()).size());
  }

  @Test
  @Config(sdk = 36)
  public void anAlertCancelledAndWrittenAgainAtOnceIsStillThere() throws Exception {
    // How the app rewrites its reminders, two hundred times over: with the
    // deletes and the inserts on threads of their own some came out empty.
    WorkDataRepository db = WorkDataRepository.getInstance(context);
    for (int i = 0; i < 200; i++) {
      db.deleteById("dhikr-" + i);
      WorkDataRepository.insertTriggerNotification(
          alert("dhikr-" + i), at(System.currentTimeMillis() + 60_000, 3), true);
      db.deleteById("dhikr-" + i);
      WorkDataRepository.insertTriggerNotification(
          alert("dhikr-" + i), at(System.currentTimeMillis() + 60_000, 3), true);
    }
    assertEquals(200, kept().size());
  }

  @Test
  @Config(sdk = {31, 36})
  public void withoutTheExactAlarmPermission_anExactOneIsKeptAndSetWhenItIsGiven() throws Exception {
    long when = System.currentTimeMillis() + 3_600_000;
    ShadowAlarmManager.setCanScheduleExactAlarms(false);
    write("fajr", at(when, 3));
    assertTrue(set().isEmpty());
    assertEquals("nothing is left to set later", 1, kept().size());

    ShadowAlarmManager.setCanScheduleExactAlarms(true);
    new AlarmPermissionBroadcastReceiver()
        .onReceive(context, new Intent(AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED));
    waitFor(() -> set().contains(when));
  }

  @Test
  public void whatIsKeptReadsBackAsItWasWritten() {
    Bundle back = ObjectUtils.bytesToBundle(ObjectUtils.bundleToBytes(alert("fajr").toBundle()));
    assertEquals("Fajr", back.getString("title"));
    assertEquals(CHANNEL, back.getBundle("android").getString("channelId"));
  }

  private interface Check {
    boolean holds() throws Exception;
  }

  /** The engine works on its own threads: up to five seconds for `check` to hold. */
  private static void waitFor(Check check) throws Exception {
    for (int i = 0; i < 250; i++) {
      shadowOf(Looper.getMainLooper()).idle();
      if (check.holds()) return;
      Thread.sleep(20);
    }
    assertTrue("did not happen in five seconds", check.holds());
  }

  private static void settle() throws Exception {
    for (int i = 0; i < 20; i++) {
      shadowOf(Looper.getMainLooper()).idle();
      Thread.sleep(20);
    }
  }
}
