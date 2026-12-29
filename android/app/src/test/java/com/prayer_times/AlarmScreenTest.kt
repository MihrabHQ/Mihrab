package com.prayer_times

import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config
import java.util.concurrent.TimeUnit

/**
 * The full-screen adhan. It is drawn over a locked phone by a process that
 * may have nothing else running, and what it must do is stop the sound: the
 * sound is the notification's, so stopping is cancelling exactly that one.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 31, 36], application = Application::class)
class AlarmScreenTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private val id = "prayer-1790000000000-Maghrib"

  @Before
  fun setUp() {
    shadowOf(ctx as Application).grantPermissions("android.permission.POST_NOTIFICATIONS")
    val b = if (Build.VERSION.SDK_INT >= 26) {
      nm.createNotificationChannel(NotificationChannel("adhan", "Adhan", NotificationManager.IMPORTANCE_HIGH))
      Notification.Builder(ctx, "adhan")
    } else {
      @Suppress("DEPRECATION") Notification.Builder(ctx)
    }
    nm.notify(id.hashCode(), b.setSmallIcon(R.drawable.ic_stat_prayer).build())
    nm.notify("another".hashCode(), b.build())
  }

  private fun open(vararg data: Pair<String, String>): ActivityController<PrayerAlarmActivity> {
    val fields = mapOf(
      "fsPrayer" to "Maghrib", "fsTime" to "17:08", "fsStop" to "Stop", "fsSnooze" to "Snooze", "fsSnoozeMinutes" to "10", "fsLog" to "Log",
    ) + data
    val notification = Bundle().apply {
      putString("id", id)
      putString("title", "Maghrib")
      putString("body", "17:08")
      putBundle("android", Bundle().apply { putString("channelId", "adhan") })
      putBundle("data", Bundle().apply { fields.forEach { (k, v) -> putString(k, v) } })
    }
    return Robolectric.buildActivity(PrayerAlarmActivity::class.java, Intent().putExtra("notification", notification)).setup()
  }

  private fun words(v: View): List<TextView> = when (v) {
    is TextView -> listOf(v)
    is ViewGroup -> (0 until v.childCount).flatMap { words(v.getChildAt(it)) }
    else -> emptyList()
  }
  private fun ActivityController<PrayerAlarmActivity>.press(label: String) {
    val b = words(get().window.decorView).firstOrNull { it.text.contains(label) && it.isClickable }
    assertNotNull("no button '$label' among ${words(get().window.decorView).map { it.text }}", b)
    b!!.performClick()
  }
  private fun posted() = nm.activeNotifications.map { it.id }.toSet()
  private fun startedService(): Intent? = shadowOf(ctx as Application).nextStartedService

  private fun mark(v: View): android.widget.ImageView? = when (v) {
    is android.widget.ImageView -> v
    is ViewGroup -> (0 until v.childCount).firstNotNullOfOrNull { mark(v.getChildAt(it)) }
    else -> null
  }
  private fun openedApp(screen: ActivityController<PrayerAlarmActivity>) =
    shadowOf(screen.get()).nextStartedActivity?.component?.className

  private fun launchable() {
    val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(ctx.packageName)
    val found = android.content.pm.ResolveInfo().apply {
      activityInfo = android.content.pm.ActivityInfo().apply { packageName = ctx.packageName; name = "com.prayer_times.MainActivity" }
    }
    @Suppress("DEPRECATION")
    shadowOf(ctx.packageManager).addResolveInfoForIntent(launcher, found)
  }

  @Test
  fun theMarkOpensTheAppAndStopsTheAdhan() {
    launchable()
    val screen = open()
    mark(screen.get().window.decorView)!!.performClick()
    assertEquals("com.prayer_times.MainActivity", openedApp(screen))
    assertEquals(setOf("another".hashCode()), posted())
    assertTrue(screen.get().isFinishing)
  }

  @Test
  fun theMarkKeepsAnAdhanThatIsToKeepPlaying() {
    launchable()
    val screen = open("fsKeep" to "1")
    mark(screen.get().window.decorView)!!.performClick()
    assertEquals("com.prayer_times.MainActivity", openedApp(screen))
    assertTrue(id.hashCode() in posted())
    assertTrue(screen.get().isFinishing)
  }

  @Test
  @Config(sdk = [31, 36])
  fun aLockedPhoneIsUnlockedBeforeTheAppIsShown() {
    launchable()
    val keyguard = ctx.getSystemService(Context.KEYGUARD_SERVICE) as android.app.KeyguardManager
    shadowOf(keyguard).setKeyguardLocked(true)
    val screen = open()
    mark(screen.get().window.decorView)!!.performClick()
    assertNull("the app over a locked phone", openedApp(screen))
    assertTrue("still ringing", id.hashCode() in posted())
    assertFalse(screen.get().isFinishing)
    shadowOf(keyguard).setKeyguardLocked(false)
    shadowOf(android.os.Looper.getMainLooper()).idle()
    assertEquals("com.prayer_times.MainActivity", openedApp(screen))
    assertTrue(screen.get().isFinishing)
  }

  @Test
  fun stopSilencesThisAdhanAndNothingElse() {
    val screen = open()
    screen.press("Stop")
    assertEquals(setOf("another".hashCode()), posted())
    assertTrue(screen.get().isFinishing)
    assertNull("nothing of the app is started to stop a sound", startedService())
  }

  @Test
  fun backIsStop() {
    val screen = open()
    @Suppress("DEPRECATION") screen.get().onBackPressed()
    assertFalse(id.hashCode() in posted())
  }

  @Test
  fun logIsHandedToTheAppWithWhatItNeeds_andTheSoundStops() {
    val screen = open("prayer" to "Maghrib", "targetDate" to "2026-12-25")
    screen.press("Log")
    val sent = startedService()
    assertNotNull(sent)
    assertEquals("log", sent!!.getStringExtra("action"))
    assertEquals(id, sent.getStringExtra("id"))
    assertEquals("Maghrib", sent.getBundleExtra("data")?.getString("prayer"))
    assertEquals("2026-12-25", sent.getBundleExtra("data")?.getString("targetDate"))
    assertFalse(id.hashCode() in posted())
  }

  @Test
  fun keepingTheAdhanPlaying_logClosesTheScreenOnly() {
    val screen = open("fsKeep" to "1")
    screen.press("Log")
    assertTrue(screen.get().isFinishing)
    assertTrue("the sound was stopped", id.hashCode() in posted())
  }

  @Test
  fun anAlertTakenAwayElsewhereTakesTheScreenWithIt() {
    val screen = open()
    nm.cancel(id.hashCode())
    shadowOf(android.os.Looper.getMainLooper()).idleFor(30, TimeUnit.SECONDS)
    assertTrue(screen.get().isFinishing)
  }

  @Test
  fun withNoAlertThereIsNoScreen() {
    val screen = Robolectric.buildActivity(PrayerAlarmActivity::class.java, Intent()).setup()
    assertTrue(screen.get().isFinishing)
  }

  private fun lit(screen: ActivityController<PrayerAlarmActivity>) =
    screen.get().window.attributes.flags and android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON != 0
  private fun pass(minutes: Long) = shadowOf(android.os.Looper.getMainLooper()).idleFor(minutes, TimeUnit.MINUTES)

  /** #180: lit for ten minutes, and there for as long as was chosen. */
  @Test
  fun theScreenIsLeftToGoDarkAndTheAlertStays() {
    val screen = open("fsStay" to "30")
    assertTrue(lit(screen))
    pass(9)
    assertTrue(lit(screen))
    pass(2)
    assertFalse("still lit after ten minutes", lit(screen))
    assertFalse(screen.get().isFinishing)
    // Dark, and woken again: still there, and not lit by force.
    screen.pause().stop().start().resume()
    assertFalse(lit(screen))
    assertFalse(screen.get().isFinishing)
    pass(20)
    assertTrue("stayed past what was chosen", screen.get().isFinishing)
    assertTrue("the notification is not the screen's to take", id.hashCode() in posted())
  }

  @Test
  fun wokenAfterItsTime_itIsGone() {
    val screen = open("fsStay" to "30")
    screen.pause().stop()
    pass(31)
    screen.start()
    assertTrue(screen.get().isFinishing)
  }

  @Test
  fun withNoAdhanToPlay_whileTheAdhanPlaysIsAMinute() {
    val screen = open("fsStay" to "adhan", "usesAdhan" to "0")
    pass(2)
    assertTrue(screen.get().isFinishing)
  }

  @Test
  fun anAlertFromBeforeTheChoiceStaysTenMinutes() {
    val screen = open()
    pass(9)
    assertFalse(screen.get().isFinishing)
    pass(2)
    assertTrue(screen.get().isFinishing)
  }
}
