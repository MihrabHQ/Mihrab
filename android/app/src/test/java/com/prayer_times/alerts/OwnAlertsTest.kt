package com.prayer_times.alerts

import android.app.AlarmManager
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.os.Bundle
import androidx.test.core.app.ApplicationProvider
import app.notifee.core.Notifee
import app.notifee.core.OwnEngine
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLooper
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Our own code for the alerts beside the library's: the same notifications,
 * as the app makes them (contract-tests/alerts/posted.json), shown by each and
 * compared field by field; and what becomes of an alert that waits.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [26, 34, 36], application = Application::class)
class OwnAlertsTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val file = File(ctx.noBackupFilesDir, "alerts-test.jsonl")
  private val own get() = OwnAlerts(ctx, file)
  private val shown get() = ctx.getSystemService(NotificationManager::class.java)
  private val alarms get() = shadowOf(ctx.getSystemService(AlarmManager::class.java)).scheduledAlarms
  private val samples: List<Pair<Bundle, Bundle?>> by lazy {
    val a = JSONArray(File("../../contract-tests/alerts/posted.json").readText())
    List(a.length()) { a.getJSONObject(it) }.map { Bundles.of(it.getJSONObject("notification")) to it.optJSONObject("trigger")?.let(Bundles::of) }
  }

  @Before fun fresh() {
    // The provider does this as the app starts.
    Class.forName("app.notifee.core.ContextHolder").declaredMethods.first { it.name == "setApplicationContext" }.apply { isAccessible = true }.invoke(null, ctx)
    file.delete()
    shown.cancelAll()
    shadowOf(ctx as Application).grantPermissions(android.Manifest.permission.POST_NOTIFICATIONS)
  }

  @After fun off() = OwnEngine.use(null)

  private fun byLibrary(n: Bundle): Notification {
    OwnEngine.use(null)
    val done = CountDownLatch(1)
    var wrong: Throwable? = null
    Notifee.getInstance().displayNotification(n) { e, _ -> wrong = e; done.countDown() }
    val t = System.currentTimeMillis()
    while (done.count > 0 && System.currentTimeMillis() - t < 10_000) {
      ShadowLooper.idleMainLooper()
      done.await(20, TimeUnit.MILLISECONDS)
    }
    assertNull(wrong)
    return posted(n)
  }

  private fun up(n: Bundle): Notification? = shadowOf(shown).getNotification(n.getBundle("android")!!.getString("tag"), n.getString("id").hashCode())
  private fun posted(n: Bundle): Notification = checkNotNull(up(n)) { "not shown: ${n.getString("id")}" }

  @Suppress("DEPRECATION")
  private fun said(n: Notification): Map<String, Any?> = buildMap {
    put("channel", n.channelId); put("category", n.category); put("color", n.color); put("flags", n.flags); put("group", n.group)
    put("when", n.`when`); put("timeout", n.timeoutAfter); put("visibility", n.visibility); put("priority", n.priority)
    put("defaults", n.defaults); put("icon", n.smallIcon?.resId); put("sound", n.sound); put("badge", n.badgeIconType); put("number", n.number)
    put("content", n.contentIntent != null); put("delete", n.deleteIntent != null)
    put("full screen", n.fullScreenIntent?.let { shadowOf(it).savedIntent.component?.className })
    put("actions", n.actions?.map { a -> listOf(a.title.toString(), keep(shadowOf(a.actionIntent).savedIntents.last().getBundleExtra("pressAction"))) })
    put("tap", keep(shadowOf(n.contentIntent).savedIntents.last().getBundleExtra("pressAction")))
    put("tap's notification", keep(shadowOf(n.contentIntent).savedIntents.last().getBundleExtra("notification")))
    for (k in n.extras.keySet()) if (k !in PER_BUILD) put("extra $k", keep(n.extras.get(k)))
  }

  private fun keep(v: Any?): String = when (v) {
    is Bundle -> Bundles.json(v).toString()
    else -> v.toString()
  }

  @Test fun theSameNotifications() {
    assertTrue("a real set", samples.size >= 12)
    val ours = own
    for ((n, _) in samples) {
      val theirs = said(byLibrary(Bundle(n)))
      shown.cancelAll()
      OwnEngine.use(ours)
      ours.show(Bundle(n), null)
      val mine = said(posted(n))
      // Without a moment of its own a notification says when it was built.
      val same = if (n.getBundle("android")!!.containsKey("timestamp")) emptySet() else setOf("when")
      val apart = (theirs.keys + mine.keys - same).filter { theirs[it] != mine[it] }.map { "$it: ${theirs[it]}, ours ${mine[it]}" }
      assertEquals(n.getString("id"), emptyList<String>(), apart)
      shown.cancelAll()
    }
    assertEquals("fields nothing is done with", emptySet<String>(), ours.unknown)
  }

  private fun alert(at: Long, id: String = "pt-$at-Fajr") =
    Bundles.of(JSONObject().put("id", id).put("title", "Fajr").put("data", JSONObject().put("kind", "prayer_time")).put("android", JSONObject().put("channelId", "c").put("smallIcon", "ic_stat_prayer").put("pressAction", JSONObject().put("id", "default")))) to
      Bundles.of(JSONObject().put("type", 0).put("timestamp", at).put("repeatFrequency", -1).put("alarmManager", JSONObject().put("type", 3)))

  private val now = System.currentTimeMillis()

  @Test fun itWaitsRingsOnceAndIsForgotten() {
    val o = own
    val (n, t) = alert(now + 60_000)
    o.schedule(n, t)
    assertEquals(listOf(n.getString("id")), own.waitingIds()) // read from the file, as a new process does
    assertEquals(now + 60_000, alarms.single().triggerAtMs)
    OwnEngine.use(o)
    o.ring(n.getString("id")!!)
    assertNotNull(posted(n))
    assertEquals(emptyList<String>(), own.waitingIds())
    shown.cancelAll()
    o.ring(n.getString("id")!!)
    assertNull("once", up(n))
  }

  @Test fun theSameIdIsWrittenOver() {
    val o = own
    val (n, t) = alert(now + 60_000, "a")
    o.schedule(n, t)
    val later = alert(now + 90_000, "a")
    o.schedule(later.first, later.second)
    assertEquals(1, own.waiting().size)
    assertEquals(now + 90_000, alarms.single().triggerAtMs)
  }

  @Test fun takenAway() {
    val o = own
    for (i in 1..3) alert(now + i * 60_000, "a$i").let { o.schedule(it.first, it.second) }
    o.cancelWaiting(listOf("a2", "not there"))
    assertEquals(listOf("a1", "a3"), own.waitingIds())
    assertEquals(2, alarms.size)
    o.cancelWaiting(null)
    assertEquals(emptyList<String>(), own.waitingIds())
    assertEquals(0, alarms.size)
  }

  @Test fun afterARestartWhatIsAheadIsSetAndWhatWasMissedIsDropped() {
    val o = own
    for (at in listOf(now - 60_000, now + 60_000)) alert(at).let { o.schedule(it.first, it.second) }
    alarms.toList().forEach { a -> ctx.getSystemService(AlarmManager::class.java).cancel(a.operation!!) }
    own.setAgain()
    assertEquals(listOf(now + 60_000), alarms.map { it.triggerAtMs })
    assertEquals(1, own.waitingIds().size)
  }

  @Test fun aLineCutShortCostsThatLineAlone() {
    val o = own
    for (i in 1..3) alert(now + i * 60_000, "a$i").let { o.schedule(it.first, it.second) }
    file.writeText(file.readText().dropLast(40))
    assertEquals(listOf("a1", "a2"), own.waitingIds())
    alert(now + 240_000, "a4").let { own.schedule(it.first, it.second) }
    assertEquals(listOf("a1", "a2", "a4"), own.waitingIds())
  }

  @Test fun theFileStaysSmall() {
    val o = own
    // Forty alerts written anew at each of twenty openings of the app.
    repeat(20) { for (i in 1..40) alert(now + i * 60_000, "a$i").let { o.schedule(it.first, it.second) } }
    assertEquals(40, own.waitingIds().size)
    assertTrue("${file.readLines().size} lines", file.readLines().size <= 240)
  }

  @Test fun everyWaitingAlertGoesOverAndBack() {
    val done = CountDownLatch(2)
    for (i in 1..2) alert(now + i * 60_000, "a$i").let { Notifee.getInstance().createTriggerNotification(it.first, it.second) { _, _ -> done.countDown() } }
    val t = System.currentTimeMillis()
    while (done.count > 0 && System.currentTimeMillis() - t < 10_000) { ShadowLooper.idleMainLooper(); done.await(20, TimeUnit.MILLISECONDS) }
    val o = own
    o.turn(true)
    assertEquals(setOf("a1", "a2"), own.waitingIds().toSet())
    assertEquals("none left behind", emptyList<Bundle>(), OwnEngine.heldByTheLibrary())
    assertEquals(2, alarms.size)
    o.turn(false)
    assertFalse(file.exists())
    assertEquals(setOf("a1", "a2"), OwnEngine.heldByTheLibrary().map { it.getBundle("notification")!!.getString("id") }.toSet())
    assertEquals(2, alarms.size)
  }

  private companion object {
    /** Made anew at each build, or the library's own bookkeeping. */
    val PER_BUILD = setOf("android.appInfo")
  }
}
