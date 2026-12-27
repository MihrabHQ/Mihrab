package com.prayer_times.alerts

import android.app.AlarmManager
import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.database.sqlite.SQLiteDatabase
import android.os.Bundle
import android.os.Parcel
import androidx.test.core.app.ApplicationProvider
import app.notifee.core.NotificationAlarmReceiver
import org.json.JSONArray
import org.json.JSONObject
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
import org.robolectric.annotation.Config
import java.io.File

/**
 * The alerts as the app makes them (contract-tests/alerts/posted.json), shown,
 * and held field by field to what notifee made of the same ones before it was
 * taken out (library-android.json); and what becomes of an alert that waits.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [26, 34, 36], application = Application::class)
class OwnAlertsTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val file = File(ctx.noBackupFilesDir, "alerts-test.jsonl")
  private val own get() = OwnAlerts(ctx, file)
  private val library = JSONObject(File("../../contract-tests/alerts/library-android.json").readText())
  private val shown get() = ctx.getSystemService(NotificationManager::class.java)
  private val alarms get() = shadowOf(ctx.getSystemService(AlarmManager::class.java)).scheduledAlarms
  private val samples: List<Pair<Bundle, Bundle?>> by lazy {
    val a = JSONArray(File("../../contract-tests/alerts/posted.json").readText())
    List(a.length()) { a.getJSONObject(it) }.map { Bundles.of(it.getJSONObject("notification")) to it.optJSONObject("trigger")?.let(Bundles::of) }
  }

  @Before fun fresh() {
    file.delete()
    shown.cancelAll()
    shadowOf(ctx as Application).grantPermissions(android.Manifest.permission.POST_NOTIFICATIONS)
  }

  private fun up(n: Bundle): Notification? = shadowOf(shown).getNotification(n.getBundle("android")!!.getString("tag"), n.getString("id").hashCode())
  private fun posted(n: Bundle): Notification = checkNotNull(up(n)) { "not shown: ${n.getString("id")}" }

  @Suppress("DEPRECATION")
  private fun said(n: Notification): Map<String, Any?> = buildMap {
    put("channel", n.channelId); put("category", n.category); put("color", n.color); put("flags", n.flags); put("group", n.group)
    put("when", n.`when`); put("timeout", n.timeoutAfter); put("visibility", n.visibility); put("priority", n.priority)
    put("defaults", n.defaults); put("icon", n.smallIcon?.resId?.let(ctx.resources::getResourceEntryName)); put("sound", n.sound); put("badge", n.badgeIconType); put("number", n.number)
    put("content", n.contentIntent != null); put("delete", n.deleteIntent != null)
    put("full screen", n.fullScreenIntent?.let { shadowOf(it).savedIntent.component?.className })
    put("actions", n.actions?.map { a -> listOf(a.title.toString(), keep(shadowOf(a.actionIntent).savedIntents.last().getBundleExtra("pressAction")),
      a.allowGeneratedReplies.takeIf { a.remoteInputs != null }, a.remoteInputs?.map { r -> listOf(r.label, r.allowFreeFormInput, r.choices?.toList()) }) })
    put("tap", keep(shadowOf(n.contentIntent).savedIntents.last().getBundleExtra("pressAction")))
    put("tap's notification", keep(shadowOf(n.contentIntent).savedIntents.last().getBundleExtra("notification")))
    for (k in n.extras.keySet()) if (k !in PER_BUILD) put("extra $k", keep(n.extras.get(k)))
  }

  private fun keep(v: Any?): String = when (v) {
    is Bundle -> Bundles.json(v).toString()
    else -> v.toString()
  }

  @Test fun theSameNotifications() {
    val ours = own
    val made = library.getJSONObject("shown")
    for ((n, _) in samples) {
      val theirs = made.getJSONObject(n.getString("id")!!)
      // The library put every entry of an alert's data on what it showed: so for those it never saw.
      for (k in SINCE) n.getBundle("data")?.getString(k)?.let { theirs.put("extra $k", it) }
      ours.show(Bundle(n), null)
      val mine = said(posted(n)).filterValues { it != null && "$it" != "null" }.mapValues { (_, v) -> if ("$v" == keep(n)) "THE ALERT" else "$v" }
      // Not kept: when one without a moment of its own was built, and what only some versions of Android say.
      val apart = (theirs.keys().asSequence().toSet() + mine.keys - NOT_KEPT)
        .filter { it != "when" || theirs.has(it) }.filter { theirs.opt(it) != mine[it] }.map { "$it: ${theirs.opt(it)}, ours ${mine[it]}" }
      assertEquals(n.getString("id"), emptyList<String>(), apart)
      shown.cancelAll()
    }
    assertEquals("every one that was compared", made.length(), samples.size)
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
    own.setAgain(restarted = true)
    assertEquals(listOf(now + 60_000), alarms.map { it.triggerAtMs })
    assertEquals(1, own.waitingIds().size)
  }

  @Test fun oneThatIsLateStillWaitsWhereNothingWasRestarted() {
    alert(now - 5_000).let { own.schedule(it.first, it.second) }
    own.setAgain(restarted = false)
    assertEquals(1, own.waitingIds().size)
    assertEquals(1, alarms.size)
  }

  // ── Channels ───────────────────────────────────────────────────────────

  private val channels = listOf(
    """{"id":"a","name":"Adhan","importance":4,"sound":"adhan","vibration":true,"lights":true,"badge":true,"bypassDnd":false}""",
    """{"id":"b","name":"Quiet","description":"No sound","importance":2,"vibration":false,"lights":false,"badge":false}""",
    """{"id":"c","name":"The phone's","importance":3,"sound":"default","vibrationPattern":[300,500],"lightColor":"#ff112233","visibility":1}""",
    """{"id":"d","name":"Its own file","importance":4,"sound":"content://media/tone/1","bypassDnd":true}""",
    """{"id":"e","name":"No such file","importance":4,"sound":"not_there"}""",
  ).map { Bundles.of(JSONObject(it)) }

  private fun facts(c: NotificationChannel) = listOf(c.id, c.name, c.description, c.importance, c.sound, c.audioAttributes?.let { "${it.usage}, ${it.contentType}" }, c.vibrationPattern?.toList(), c.shouldVibrate(), c.shouldShowLights(), c.lightColor, c.canShowBadge(), c.canBypassDnd(), c.lockscreenVisibility).joinToString(" | ")

  @Test fun theSameChannels() {
    val ours = AlertChannels(ctx)
    for (c in channels) {
      val id = c.getString("id")!!
      val theirs = library.getJSONObject("channels").getJSONObject(id)
      ours.create(Bundle(c))
      assertEquals(theirs.getString("made"), facts(shown.getNotificationChannel(id)))
      val got = Bundles.json(ours.get(id)!!)
      for (k in got.keys()) assertEquals("$id $k", "${theirs.getJSONObject("read").opt(k)}", "${got.get(k)}")
      ours.delete(id)
      assertNull(shown.getNotificationChannel(id))
    }
    assertNull(ours.get("none"))
  }

  // ── Taps ───────────────────────────────────────────────────────────────

  private fun press(intent: Intent) {
    if (intent.component!!.className == AlertTapActivity::class.java.name) Robolectric.buildActivity(AlertTapActivity::class.java, intent).create()
    else Robolectric.buildService(AlertTapService::class.java, intent).create().startCommand(0, 1)
  }

  @Test fun aTapOpensTheAppAndSaysWhatWasTapped() {
    val n = samples.first { it.first.getBundle("android")!!.getBundle("pressAction") != null }.first
    own.show(Bundle(n), null)
    press(shadowOf(posted(n).contentIntent).savedIntents.last())
    val tap = AlertTaps.openedBy(null)!!
    assertEquals(n.getString("id"), tap.getBundle("notification")!!.getString("id"))
    assertEquals("default", tap.getBundle("pressAction")!!.getString("id"))
    assertNull("once", AlertTaps.openedBy(null))
  }

  @Test fun aButtonIsHeardWithoutOpeningTheApp() {
    val n = samples.first { (it.first.getBundle("android")!!.get("actions") as? List<*>)?.isNotEmpty() == true }.first
    own.show(Bundle(n), null)
    val button = shadowOf(posted(n).actions.first().actionIntent)
    assertEquals("no page of the app's", 1, button.savedIntents.size)
    press(button.savedIntents.single())
    assertNull(AlertTaps.openedBy(null))
    if (!n.getBundle("android")!!.getBoolean("autoCancel")) return
    // Off the main thread (AlertTaps.heard), so soon, not at once.
    val until = System.currentTimeMillis() + 5_000
    while (up(n) != null && System.currentTimeMillis() < until) Thread.sleep(10)
    assertNull("taken down", up(n))
  }

  @Test fun everyButtonHasATapOfItsOwn() {
    for ((n, _) in samples) {
      own.show(Bundle(n), null)
      val p = posted(n)
      val taps = listOfNotNull(p.contentIntent, p.deleteIntent) + p.actions.orEmpty().map { it.actionIntent }
      assertEquals(n.getString("id"), taps.size, taps.map { shadowOf(it).savedIntents.last().dataString }.toSet().size)
    }
  }

  // ── The download's service ─────────────────────────────────────────────

  @Test fun aDownloadRunsUnderItsServiceUntilItIsStopped() {
    val n = Bundles.of(JSONObject("""{"id":"quran-download","title":"Al-Baqarah","android":{"channelId":"c","smallIcon":"ic_stat_prayer","asForegroundService":true,"foregroundServiceTypes":[1],"ongoing":true,"onlyAlertOnce":true,"progress":{"max":100,"current":1}}}"""))
    own.show(Bundle(n), null)
    val start = shadowOf(ctx as Application).nextStartedService
    assertEquals(AlertService::class.java.name, start.component!!.className)
    val service = Robolectric.buildService(AlertService::class.java, start).create().startCommand(0, 1)
    assertEquals("quran-download".hashCode(), shadowOf(service.get()).lastForegroundNotificationId)
    AlertService.stop(ctx)
    service.withIntent(shadowOf(ctx as Application).nextStartedService).startCommand(0, 2)
    assertTrue(shadowOf(service.get()).isStoppedBySelf)
    assertTrue(shadowOf(service.get()).isForegroundStopped)
  }

  // ── On show ────────────────────────────────────────────────────────────

  @Test fun whatIsUpIsListedAndTakenDown() {
    val n = samples.first { it.second != null }
    own.show(Bundle(n.first), n.second)
    val up = own.shown().single { it.getString("id") == n.first.getString("id") }
    assertEquals(keep(n.first), keep(up.getBundle("notification")))
    assertEquals(keep(n.second), keep(up.getBundle("trigger")))
    own.takeDown(listOf(n.first.getString("id")!!), null)
    assertNull(up(n.first))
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

  // ── An update from 2.47 or before ──────────────────────────────────────

  private val table get() = ctx.getDatabasePath("notifee_core_database")

  /** The table as notifee's Room made it, with what it kept: each a Bundle, as a Parcel writes it. */
  private fun leftByTheLibrary(vararg rows: Triple<String, ByteArray?, ByteArray?>) {
    table.parentFile!!.mkdirs()
    SQLiteDatabase.openOrCreateDatabase(table, null).use { db ->
      db.execSQL("CREATE TABLE `work_data` (`id` TEXT NOT NULL, `notification` BLOB, `trigger` BLOB, `with_alarm_manager` INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(`id`))")
      for ((id, n, t) in rows) db.execSQL("INSERT INTO work_data VALUES (?, ?, ?, 1)", arrayOf<Any?>(id, n, t))
    }
  }

  private fun bytes(b: Bundle): ByteArray = Parcel.obtain().let { p -> p.writeBundle(b); p.marshall().also { p.recycle() } }
  private fun row(at: Long, id: String) = alert(at, id).let { Triple(id, bytes(it.first), bytes(it.second)) }

  @Test fun theFirstStartTakesOverWhatTheLibraryLeft() {
    leftByTheLibrary(row(now + 60_000, "a1"), row(now + 120_000, "a2"), Triple("unreadable", null, null))
    val first = own
    first.begin()
    assertEquals(listOf("a1", "a2"), own.waitingIds())
    assertEquals(setOf(now + 60_000, now + 120_000), alarms.map { it.triggerAtMs }.toSet())
    assertFalse("the table is gone", table.exists())
    first.ring("a1")
    assertNotNull(posted(alert(now + 60_000, "a1").first))
    // The next start finds them as they are.
    own.begin()
    assertEquals(listOf("a2"), own.waitingIds())
  }

  @Test fun aTableThatCannotBeReadStopsNothing() {
    table.parentFile!!.mkdirs()
    table.writeText("not a database")
    own.begin()
    assertEquals(emptyList<String>(), own.waitingIds())
    alert(now + 60_000, "a1").let { own.schedule(it.first, it.second) }
    assertEquals(listOf("a1"), own.waitingIds())
  }

  /** An alarm set before the update comes to the same name, and is the one a new setting replaces and a cancelling takes away. */
  @Test fun anAlarmSetBeforeTheUpdateIsOurs() {
    val door = Intent(ctx, NotificationAlarmReceiver::class.java).putExtra("notificationId", "a1")
    val before = android.app.PendingIntent.getBroadcast(ctx, "a1".hashCode(), door, android.app.PendingIntent.FLAG_UPDATE_CURRENT or android.app.PendingIntent.FLAG_MUTABLE)
    ctx.getSystemService(AlarmManager::class.java).setExact(AlarmManager.RTC_WAKEUP, now + 30_000, before)
    alert(now + 60_000, "a1").let { own.schedule(it.first, it.second) }
    assertEquals(listOf(now + 60_000), alarms.map { it.triggerAtMs })
    own.cancelWaiting(listOf("a1"))
    assertEquals(0, alarms.size)
  }

  private companion object {
    /** Made anew at each build, or said by some versions of Android only. */
    val PER_BUILD = setOf("android.appInfo")
    /** Entries of an alert's data that came after the library was taken out. */
    val SINCE = setOf(AdhanAlarmService.OWN)
    val NOT_KEPT = setOf("extra android.shortCriticalText", "extra android.reduced.images")
  }
}
