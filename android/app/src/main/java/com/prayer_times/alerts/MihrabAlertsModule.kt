package com.prayer_times.alerts

import android.Manifest
import android.app.AlarmManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import com.prayer_times.specs.NativeMihrabAlertsSpec
import app.notifee.core.OwnEngine
import java.util.concurrent.Executors

/**
 * The alerts as JavaScript asks for them (src/native/specs/NativeMihrabAlerts.ts),
 * answered by our own code (OwnAlerts.kt).
 * One thing at a time and in the order asked: what is taken away and set anew
 * in one breath is not then taken away.
 */
class MihrabAlertsModule(private val reactContext: ReactApplicationContext) : NativeMihrabAlertsSpec(reactContext) {
  override fun getName(): String = NAME

  private val app = reactContext.applicationContext
  private val own by lazy { OwnAlerts.on ?: OwnAlerts(app) }
  private val shown = NotificationManagerCompat.from(app)

  /** JavaScript asks once, and keeps to the answer: not before the alerts are moved over. */
  override fun isOn(): Boolean {
    OwnEngine.settle()
    return OwnAlerts.on != null
  }

  private fun <T> answer(promise: Promise, what: () -> T) = queue.execute {
    try {
      promise.resolve(what().takeIf { it !is Unit })
    } catch (t: Throwable) {
      Log.e("MihrabAlerts", "a call failed", t)
      promise.reject("alerts", t)
    }
  }

  private fun of(map: ReadableMap): Bundle = requireNotNull(Arguments.toBundle(map))
  private fun strings(a: ReadableArray): List<String> = a.toArrayList().map { it as String }
  private fun list(bundles: List<Bundle>) = Arguments.createArray().apply { bundles.forEach { pushMap(Arguments.fromBundle(it)) } }

  // ── Waiting and shown ──────────────────────────────────────────────────

  override fun createTriggerNotification(notification: ReadableMap, trigger: ReadableMap, promise: Promise) = answer(promise) { own.schedule(of(notification), of(trigger)) }

  override fun displayNotification(notification: ReadableMap, promise: Promise) = answer(promise) { own.show(of(notification), null) }

  override fun getTriggerNotificationIds(promise: Promise) = answer(promise) { Arguments.createArray().apply { own.waitingIds().forEach { pushString(it) } } }

  override fun getTriggerNotifications(promise: Promise) = answer(promise) { list(own.waiting()) }

  override fun getDisplayedNotifications(promise: Promise) = answer(promise) { list(own.shown()) }

  override fun cancelWaiting(ids: ReadableArray?, promise: Promise) = answer(promise) { own.cancelWaiting(ids?.let(::strings)) }

  override fun cancelShown(ids: ReadableArray, tag: String?, promise: Promise) = answer(promise) { own.takeDown(strings(ids), tag) }

  override fun stopForegroundService(promise: Promise) = answer(promise) { AlertService.stop(app) }

  override fun getInitialNotification(promise: Promise) = answer(promise) { AlertTaps.openedBy(reactContext.currentActivity)?.let { Arguments.fromBundle(it) } }

  // ── Channels ───────────────────────────────────────────────────────────

  override fun createChannel(channel: ReadableMap, promise: Promise) = answer(promise) { if (Build.VERSION.SDK_INT >= 26) AlertChannels(app).create(of(channel)) }

  override fun deleteChannel(id: String, promise: Promise) = answer(promise) { if (Build.VERSION.SDK_INT >= 26) AlertChannels(app).delete(id) }

  override fun getChannel(id: String, promise: Promise) = answer(promise) { if (Build.VERSION.SDK_INT >= 26) AlertChannels(app).get(id)?.let { Arguments.fromBundle(it) } else null }

  // ── What is allowed ────────────────────────────────────────────────────

  private fun allowed() = Arguments.createMap().apply {
    putInt("authorizationStatus", if (shown.areNotificationsEnabled()) 1 else 0)
    val exact = Build.VERSION.SDK_INT < 31 || app.getSystemService(AlarmManager::class.java).canScheduleExactAlarms()
    putMap("android", Arguments.createMap().apply { putInt("alarm", if (exact) 1 else 0) })
  }

  override fun getNotificationSettings(promise: Promise) = answer(promise) { allowed() }

  override fun requestPermission(options: ReadableMap?, promise: Promise) {
    val asker = reactContext.currentActivity as? PermissionAwareActivity
    if (Build.VERSION.SDK_INT < 33 || asker == null) return promise.resolve(allowed())
    try {
      asker.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), ASK, PermissionListener { code, _, _ ->
        (code == ASK).also { if (it) promise.resolve(allowed()) }
      })
    } catch (e: RuntimeException) {
      promise.reject("alerts", e)
    }
  }

  override fun openAlarmPermissionSettings(promise: Promise) {
    if (Build.VERSION.SDK_INT >= 31) open(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${app.packageName}")))
    promise.resolve(null)
  }

  override fun isBatteryOptimizationEnabled(promise: Promise) = answer(promise) { !app.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(app.packageName) }

  override fun openBatteryOptimizationSettings(promise: Promise) {
    open(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
    promise.resolve(null)
  }

  /** A page some phones do not have: nothing opens then, as with the library. */
  private fun open(page: Intent) {
    val from = reactContext.currentActivity ?: return
    from.runOnUiThread {
      runCatching { app.startActivity(page.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.onFailure { Log.w("MihrabAlerts", "no such page on this phone", it) }
    }
  }

  // ── The iPhone's ───────────────────────────────────────────────────────

  override fun setNotificationCategories(categories: ReadableArray, promise: Promise) = promise.resolve(null)
  override fun getNotificationCategories(promise: Promise) = promise.resolve(Arguments.createArray())

  override fun addListener(eventName: String) = Unit
  override fun removeListeners(count: Double) = Unit

  companion object {
    const val NAME = "MihrabAlerts"
    private const val ASK = 11112
    private val queue = Executors.newSingleThreadExecutor()
  }
}
