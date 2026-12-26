package com.prayer_times

import android.annotation.SuppressLint
import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.Icon
import android.os.Build
import android.util.Log
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.prayer_times.specs.NativeMihrabLiveActivitySpec
import com.prayer_times.contract.LiveActivityV1
import com.prayer_times.contract.WallClock
import com.prayer_times.contract.WidgetContract
import com.prayer_times.contract.WidgetPayloadV1
import org.json.JSONObject
import java.time.Instant

/**
 * Mihrab Live Activity — JS bridge for the Android Live Activity.
 *
 * Architecture (v2.3.0+, single-notification):
 *
 *   JS toggles ON  →  MihrabLiveActivityModule.display(payload)
 *                  →  ContextCompat.startForegroundService(payload)
 *                  →  MihrabLiveActivityService takes over:
 *                       startForeground(NOTIF_ID, buildNotificationFromPayload())
 *                       — the rich notification IS the FGS notification.
 *                         One notification keeps the process alive AND
 *                         shows the prayer countdown. No hidden placeholder.
 *
 *   JS toggles OFF →  MihrabLiveActivityModule.cancel()
 *                  →  context.stopService(...)
 *                  →  service.onDestroy() cancels the ticker and the notification.
 *
 * Note: the single-notification approach means NMS adds FLAG_FOREGROUND_SERVICE
 *   to NOTIF_ID. That does NOT stop promotion: NotificationManagerService
 *   grants FLAG_PROMOTED_ONGOING on the notification's own characteristics
 *   (ongoing, a title, a promotable style, not colorized, not a group summary,
 *   no custom views, channel above IMPORTANCE_MIN, POST_PROMOTED_NOTIFICATIONS)
 *   and never looks at the foreground-service flag. Seen on the Android 16
 *   emulator (API 36.1) and Android 17 (Pixel 10 Pro): the record carries
 *   FOREGROUND_SERVICE|PROMOTED_ONGOING and the status-bar chip shows the
 *   countdown. An earlier note here said the opposite; it was wrong.
 *
 * The notification builder lives in the companion object so the
 * service can build the notification on its own ticker, without going
 * back through the React module instance.
 *
 * Why foreground service: a plain `notify()` notification (a) lands in
 * the "Silent" section on most ROMs, (b) never auto-updates so the
 * progress bar stays frozen until JS reposts, and (c) is not eligible
 * for Android 16's status-bar Live Update chip. Foreground service
 * notifications fix all three.
 */
class MihrabLiveActivityModule(private val reactContext: ReactApplicationContext) :
  NativeMihrabLiveActivitySpec(reactContext) {

  override fun getName(): String = NAME

  // ── Public API ────────────────────────────────────────────────────

  /**
   * The payload as the notification draws it, from an app that does not
   * send the shared one. It is the whole truth then, so a shared payload
   * kept from an earlier [displayV2] must not outrank it on a restart.
   */
  override fun display(payloadJson: String, promise: Promise) {
    clearPayloadV2(reactContext)
    show(payloadJson, promise)
  }

  private fun show(payloadJson: String, promise: Promise) {
    try {
      val p = JSONObject(payloadJson)
      Log.i(
        NAME,
        "display: nextLabel=${p.optString("nextLabel")} epochMs=${p.optLong("nextEpochMs")} prevEpochMs=${p.optLong("prevEpochMs")}"
      )
      // Make sure the channel exists before the FGS posts. JS also
      // creates it via notifee on app boot, but on first install the
      // FGS may try to post before notifee has run.
      ensureChannelExists(reactContext)
      ensureFgsChannelExists(reactContext)
      // Persist before starting the service so the restart receiver can
      // revive the Live Activity after an app update or device reboot.
      savePayload(reactContext, payloadJson)
      // "Show from", not yet: no service start (see `hideUntilWindow`).
      if (windowHides(p, System.currentTimeMillis())) {
        MihrabLiveActivityService.hideUntilWindow(reactContext, payloadJson)
        promise.resolve(null)
        return
      }
      val intent = Intent(reactContext, MihrabLiveActivityService::class.java).apply {
        putExtra(MihrabLiveActivityService.EXTRA_PAYLOAD, payloadJson)
      }
      try {
        ContextCompat.startForegroundService(reactContext, intent)
        Log.i(NAME, "display: foreground service started")
        promise.resolve(null)
      } catch (se: SecurityException) {
        Log.w(NAME, "display: foreground service start denied", se)
        promise.reject("PERM_DENIED", "Foreground service start denied", se)
      } catch (ise: IllegalStateException) {
        // Android 12+ throws when starting a foreground service from
        // the background outside an allowlisted path. Fall back to a
        // plain notify() so the user still sees something — progress
        // bar won't tick in this fallback path, but at least the
        // notification appears.
        Log.w(NAME, "display: FGS blocked from background; falling back to notify()", ise)
        runCatching {
          if (!windowHides(p, System.currentTimeMillis())) {
            val notif = buildNotificationFromPayload(reactContext, p)
            NotificationManagerCompat.from(reactContext).notify(NOTIF_ID, notif)
          }
        }
        promise.resolve(null)
      }
    } catch (e: Throwable) {
      Log.e(NAME, "display: failed", e)
      promise.reject("DISPLAY_FAILED", e.message, e)
    }
  }

  /**
   * THE SHARED PAYLOAD (the contract's `LiveActivity`, docs/rewrite-plan.md
   * step 1.5) — the one the app now builds for both platforms.
   *
   * Adapted here, for this minute and this device's zone, into the payload
   * the notification has always drawn (`LiveActivityV1`), and kept: a start
   * with no payload handed in — the service's restart, the wake alarm, a
   * reboot, an action button — adapts it again for ITS minute
   * ([currentPayload]), so the card rolls onto the right day, estimated
   * days included, without the app. The next prayer's instant comes from
   * its day and minutes, not from "HH:mm" re-parsed on today.
   *
   * NOTHING AHEAD takes the card down, as [cancel] does but keeping the
   * payload and the setting: a countdown to a time that has passed is
   * wrong, and the app re-arms it with the next days on its next sync.
   */
  override fun displayV2(liveActivityJson: String, promise: Promise) {
    try {
      val la = WidgetContract.LiveActivity.parse(liveActivityJson)
      if (la == null) {
        promise.reject("DECODE_FAILED", "LiveActivity payload could not be read")
        return
      }
      savePayloadV2(reactContext, liveActivityJson)
      val adapted = adaptNow(la)
      if (adapted == null) {
        Log.i(NAME, "displayV2: nothing ahead to count down to; taking the card down until the next sync")
        takeDown(reactContext)
        promise.resolve(null)
        return
      }
      show(adapted.toString(), promise)
    } catch (e: Throwable) {
      Log.e(NAME, "displayV2: failed", e)
      promise.reject("DISPLAY_FAILED", e.message, e)
    }
  }

  /**
   * Forget the one-occurrence override, and repaint the card without it.
   *
   * The row on the home screen that shows an overridden prayer carries the
   * way back, and pressing it has to reach BOTH copies: JS clears its own,
   * this clears the one the card's button reads. Clearing only the first
   * would leave the button still saying "· once" for a prayer the app had
   * just put back to its standing setting — two answers again, which is
   * the thing this whole control exists to stop.
   *
   * Repaints immediately rather than waiting for the next tick, because the
   * user is looking at the row they just pressed and may well have the
   * shade open over it.
   */
  /**
   * Set the one-occurrence override from outside the card — the reminder's
   * "Skip adhan" button (issue #152) — and repaint the card with it.
   *
   * The JS half is written first by the caller; this is the copy the card's
   * own button reads, so it starts its cycle from what the prayer will now
   * actually do instead of from the standing setting.
   */
  override fun setAlertOverride(epochMs: Double, key: String, mode: String, promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val epoch = epochMs.toLong()
      val payload = currentPayload(reactContext)?.let { JSONObject(it) }
      val base = payload?.let { LiveActivityAlertModes.baseModeFor(it, key) } ?: ""
      LiveActivityAlertModes.store(prefs, epoch, key, LiveActivityAlertModes.coerce(key, mode), base)
      runCatching {
        if (payload != null && !windowHides(payload, System.currentTimeMillis())) {
          NotificationManagerCompat.from(reactContext).notify(
            NOTIF_ID,
            buildNotificationFromPayload(reactContext, payload),
          )
        }
      }.onFailure { Log.w(NAME, "re-post after setting override failed", it) }
      promise.resolve(null)
    } catch (t: Throwable) {
      promise.reject("E_SET_OVERRIDE", t)
    }
  }

  override fun clearAlertOverride(promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      prefs.edit()
        .remove(LiveActivityAlertModes.KEY_OVERRIDE_EPOCH)
        .remove(LiveActivityAlertModes.KEY_OVERRIDE_MODE)
        .remove(LiveActivityAlertModes.KEY_OVERRIDE_NAME)
        .remove(LiveActivityAlertModes.KEY_OVERRIDE_DATE)
        .remove(MihrabLiveActivityActionReceiver.KEY_MUTED_EPOCH)
        .apply()
      runCatching {
        val payload = currentPayload(reactContext)?.let { JSONObject(it) }
        if (payload != null && !windowHides(payload, System.currentTimeMillis())) {
          NotificationManagerCompat.from(reactContext).notify(
            NOTIF_ID,
            buildNotificationFromPayload(reactContext, payload),
          )
        }
      }.onFailure { Log.w(NAME, "re-post after clearing override failed", it) }
      promise.resolve(null)
    } catch (t: Throwable) {
      promise.reject("E_CLEAR_OVERRIDE", t)
    }
  }

  /**
   * Whether Android will show the card as a Live Update — the status-bar
   * chip and the always-on display. A person can turn "Live Updates" off
   * for one app in the system's settings, and then the card is an
   * ordinary notification with nothing in the app to say why.
   * `supported` is false below Android 16, where there is no chip.
   */
  override fun promotionStatus(promise: Promise) {
    try {
      val nm = reactContext.getSystemService(android.app.NotificationManager::class.java)
      val supported = Build.VERSION.SDK_INT >= 36
      val map = com.facebook.react.bridge.Arguments.createMap()
      map.putBoolean("supported", supported)
      map.putBoolean("notifications", nm?.areNotificationsEnabled() ?: true)
      map.putBoolean("promoted", if (supported && nm != null) canPostPromoted(nm) else true)
      promise.resolve(map)
    } catch (t: Throwable) {
      promise.reject("E_PROMOTION_STATUS", t)
    }
  }

  /** The system's Live Updates switch for this app; its notification settings where that is what is off, or that page is missing. */
  override fun openPromotionSettings(promise: Promise) {
    fun open(action: String) = reactContext.startActivity(
      Intent(action)
        .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, reactContext.packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    )
    try {
      // Notifications off altogether is fixed one page up from the Live
      // Updates switch, which is greyed out until they are on.
      val nm = reactContext.getSystemService(android.app.NotificationManager::class.java)
      val notificationsOn = nm?.areNotificationsEnabled() ?: true
      val opened = notificationsOn && Build.VERSION.SDK_INT >= 36 &&
        runCatching { open("android.settings.APP_NOTIFICATION_PROMOTION_SETTINGS") }.isSuccess
      if (!opened) open(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS)
      promise.resolve(null)
    } catch (t: Throwable) {
      promise.reject("E_PROMOTION_SETTINGS", t)
    }
  }

  @SuppressLint("NewApi")
  private fun canPostPromoted(nm: android.app.NotificationManager): Boolean =
    runCatching { nm.canPostPromotedNotifications() }.getOrDefault(true)

  override fun cancel(promise: Promise) {
    try {
      // Clear persisted payload so the restart receiver doesn't revive
      // the Live Activity after an update / reboot when the user has
      // explicitly turned it off.
      clearPayload(reactContext)
      takeDown(reactContext)
      promise.resolve(null)
    } catch (e: Throwable) {
      promise.reject("CANCEL_FAILED", e.message, e)
    }
  }

  // ── Companion: notification building (static so the service can
  //    rebuild on each tick without going through the JS bridge) ────

  companion object {
    const val NAME = "MihrabLiveActivity"

    // SharedPreferences key/name used to persist the last payload across
    // process death (app update, device boot). The restart receiver reads
    // these to revive the Live Activity without requiring the app to open.
    const val PREFS_NAME = "mihrab_live_activity"
    const val PREF_KEY_PAYLOAD = "last_payload"
    const val PREF_KEY_ENABLED = "enabled"
    /** The shared payload [displayV2] was last given (step 1.5). */
    const val PREF_KEY_PAYLOAD_V2 = "last_payload_v2"
    /** When it was given, epoch ms. */
    private const val PREF_KEY_PAYLOAD_V2_AT = "last_payload_v2_at"

    fun savePayloadV2(context: android.content.Context, liveActivityJson: String) {
      context.getSharedPreferences(PREFS_NAME, android.content.Context.MODE_PRIVATE)
        .edit()
        .putString(PREF_KEY_PAYLOAD_V2, liveActivityJson)
        .putLong(PREF_KEY_PAYLOAD_V2_AT, System.currentTimeMillis())
        .apply()
    }

    fun clearPayloadV2(context: android.content.Context) {
      context.getSharedPreferences(PREFS_NAME, android.content.Context.MODE_PRIVATE)
        .edit()
        .remove(PREF_KEY_PAYLOAD_V2)
        .apply()
    }

    /** The stored shared payload, when the feature is on and the app wrote one. */
    fun loadPayloadV2(context: android.content.Context): String? {
      val prefs = context.getSharedPreferences(PREFS_NAME, android.content.Context.MODE_PRIVATE)
      if (!prefs.getBoolean(PREF_KEY_ENABLED, false)) return null
      return prefs.getString(PREF_KEY_PAYLOAD_V2, null)
    }

    /**
     * "SHOW FROM" — the card out of sight until shortly before the prayer.
     *
     * With `showBeforeMinutes` set, the Live Activity is not drawn at all —
     * no notification, no status-bar chip, nothing on the lock screen or
     * the always-on display — until that many minutes before the next
     * prayer. The service does not run in between: it arms an exact alarm
     * for the moment the window opens and stops, and once the prayer has
     * come in (after the card's "Now" moment) it goes again until the next
     * window. 0 is the card all day, as it has always been.
     *
     * The instant the card is to come up, or 0 when it is up all day.
     */
    fun windowOpensAt(p: JSONObject): Long {
      val before = p.optInt("showBeforeMinutes", 0)
      if (before <= 0) return 0L
      val next = p.optLong("nextEpochMs", 0L)
      if (next <= 0L) return 0L
      return next - before * 60_000L
    }

    /** True while the card is to stay out of sight at `now`. */
    fun windowHides(p: JSONObject, now: Long): Boolean {
      val opens = windowOpensAt(p)
      if (opens <= 0L || now >= opens) return false
      // Just after a prayer the card says "<prayer> · Now" for a moment
      // (`ARRIVED_MS`); that moment is shown even when the next window is
      // hours away, so the card does not vanish the instant the adhan goes.
      val prev = p.optLong("prevEpochMs", 0L)
      if (prev > 0L && now - prev in 0 until MihrabLiveActivityService.ARRIVED_MS) return false
      return true
    }

    /** The shared payload as the notification draws it at this minute; null when nothing is ahead. */
    fun adaptNow(la: WidgetContract.LiveActivity): JSONObject? {
      val now = System.currentTimeMillis()
      return LiveActivityV1.androidPayload(la, WallClock.dateKey(now), WallClock.minutesOf(now))
    }

    /**
     * What to draw when no payload is handed in — the service's restart, the
     * wake alarm, a reboot, an action button: the stored shared payload
     * adapted for this minute, else (an app that sent none, or one that does
     * not read) the last payload shown. Null when the feature is off, or when
     * the shared payload has nothing ahead: that card is taken down, not
     * drawn from an older payload counting to a time already gone.
     */
    fun currentPayload(context: android.content.Context): String? {
      val v2 = loadPayloadV2(context)
      if (v2 != null) {
        val la = try {
          WidgetContract.LiveActivity.parse(v2)
        } catch (e: Exception) {
          Log.w(NAME, "stored LiveActivity payload could not be read; drawing the last one shown", e)
          null
        }
        if (la != null) return adaptNow(goneOn(context, la))?.toString()
      }
      return loadPayload(context)
    }

    /** The payload with the days after its own, from the widgets' payload written beside it (FurtherDays.kt). */
    private fun goneOn(context: android.content.Context, la: WidgetContract.LiveActivity): WidgetContract.LiveActivity {
      val prefs = context.getSharedPreferences(PrayerWidgetProvider.PREFS_NAME, android.content.Context.MODE_PRIVATE)
      return FurtherDays.notification(
        la, prefs.getString(WidgetPayloadSource.PREFS_KEY_V2, null), WallClock.dateKey(System.currentTimeMillis()), widgetsAreNewer(context),
      )
    }

    private fun widgetsAreNewer(context: android.content.Context): Boolean =
      context.getSharedPreferences(PrayerWidgetProvider.PREFS_NAME, android.content.Context.MODE_PRIVATE).getLong(WidgetPayloadSource.PREFS_KEY_V2_AT, 0L) >
        context.getSharedPreferences(PREFS_NAME, android.content.Context.MODE_PRIVATE).getLong(PREF_KEY_PAYLOAD_V2_AT, 0L)

    /**
     * The widgets' payload has just been written. The card's own is Today's to
     * write, and with the app closed there is no Today: moved to another city
     * by the background task, the widgets and the alerts were the new city's
     * and the card went on with the old one's times. It is drawn again from
     * the widgets' days where they are not its own.
     */
    fun followWidgets(context: android.content.Context, widgets: String) {
      try {
        val la = WidgetContract.LiveActivity.parse(loadPayloadV2(context)) ?: return
        if (!widgetsAreNewer(context) || !FurtherDays.differ(la.days.filter { !it.estimated }, widgets)) return
        currentPayload(context)?.let { MihrabLiveActivityService.redraw(context, it) }
      } catch (t: Throwable) {
        Log.w(NAME, "the card could not follow the widgets' new days", t)
      }
    }

    /** Whether the app sent the shared payload, whose days are dated. */
    fun hasDatedDays(context: android.content.Context): Boolean = loadPayloadV2(context) != null

    /**
     * Take the card down without touching the setting or the stored payload:
     * the service, its wake alarm (cancelled here too — `stopService` on a
     * service that is not running reaches no `onDestroy`), and the
     * notification, in case the service never ran (a blocked background
     * start fell back to `notify()`) or has already gone.
     */
    fun takeDown(context: android.content.Context) {
      context.stopService(Intent(context, MihrabLiveActivityService::class.java))
      MihrabLiveActivityService.cancelWakeAlarm(context)
      runCatching { NotificationManagerCompat.from(context).cancel(NOTIF_ID) }
    }

    fun savePayload(context: android.content.Context, payloadJson: String) {
      context.getSharedPreferences(PREFS_NAME, android.content.Context.MODE_PRIVATE)
        .edit()
        .putString(PREF_KEY_PAYLOAD, payloadJson)
        .putBoolean(PREF_KEY_ENABLED, true)
        .apply()
    }

    fun clearPayload(context: android.content.Context) {
      context.getSharedPreferences(PREFS_NAME, android.content.Context.MODE_PRIVATE)
        .edit()
        .remove(PREF_KEY_PAYLOAD)
        .remove(PREF_KEY_PAYLOAD_V2)
        .putBoolean(PREF_KEY_ENABLED, false)
        .apply()
    }

    fun loadPayload(context: android.content.Context): String? {
      val prefs = context.getSharedPreferences(PREFS_NAME, android.content.Context.MODE_PRIVATE)
      if (!prefs.getBoolean(PREF_KEY_ENABLED, false)) return null
      return prefs.getString(PREF_KEY_PAYLOAD, null)
    }
    // v3 — bumped in beta.9 to IMPORTANCE_HIGH (sound + vibration off
    // explicitly) so the Android 16 status-bar chip can promote us.
    // Channel importance must match what JS creates in liveActivity.ts.
    const val CHANNEL_ID = "mihrab_live_activity_v3"
    /** On a built card: the system keeps it current between events (MetricStyle, screen on). */
    const val EXTRA_SELF_TICKING = "mihrab.selfTicking"
    const val NOTIF_ID = 0xA1B2

    // Foreground-service placeholder notification (beta.10+ dual-notification
    // architecture). This notification is posted via startForeground() to
    // keep the process alive; it uses a separate low-importance channel so
    // it stays silent and out of the way. The rich chip notification
    // (NOTIF_ID) is posted via regular notify() on this same channel.
    const val FGS_NOTIF_ID = 0xA1B3
    // v2 — IMPORTANCE_NONE so the placeholder never appears in the shade.
    const val FGS_CHANNEL_ID = "mihrab_fgs_v2"

    /** Ensure the channel exists with the right importance before any
     *  startForeground call. */
    @JvmStatic
    fun ensureChannelExists(ctx: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val nm = ctx.getSystemService(android.app.NotificationManager::class.java)
        ?: return
      if (nm.getNotificationChannel(CHANNEL_ID) != null) return
      val ch = android.app.NotificationChannel(
        CHANNEL_ID,
        ctx.getString(R.string.live_activity_channel_name),
        android.app.NotificationManager.IMPORTANCE_HIGH,
      ).apply {
        description = ctx.getString(R.string.live_activity_channel_desc)
        setSound(null, null) // silent — passive countdown only
        enableVibration(false)
        setShowBadge(false)
        // No heads-up popup — silently slots into the shade.
        // setBypassDnd intentionally NOT called so the chip respects DnD.
      }
      nm.createNotificationChannel(ch)
    }

    /** Ensure the hidden FGS placeholder channel exists.
     *  IMPORTANCE_NONE suppresses the placeholder completely from the
     *  notification shade. The rich chip notification on CHANNEL_ID
     *  (IMPORTANCE_HIGH) is the only user-visible notification. */
    @JvmStatic
    fun ensureFgsChannelExists(ctx: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val nm = ctx.getSystemService(android.app.NotificationManager::class.java)
        ?: return
      if (nm.getNotificationChannel(FGS_CHANNEL_ID) != null) return
      val ch = android.app.NotificationChannel(
        FGS_CHANNEL_ID,
        ctx.getString(R.string.live_activity_fgs_channel_name),
        android.app.NotificationManager.IMPORTANCE_NONE,
      ).apply {
        description = ctx.getString(R.string.live_activity_fgs_channel_desc)
        setSound(null, null)
        enableVibration(false)
        setShowBadge(false)
      }
      nm.createNotificationChannel(ch)
    }

    /** Build the minimal FGS placeholder notification. Posted via
     *  startForeground() to satisfy Android's FGS requirement and keep
     *  the process alive. The IMPORTANCE_NONE channel suppresses it from
     *  the notification shade on Android 8+.
     *  @param fgsText Localised "Prayer countdown active" string passed
     *    from JS so it respects the app's language setting. Falls back to
     *    the Android string resource (device locale) if absent. */
    @JvmStatic
    fun buildFgsNotification(ctx: Context, fgsText: String? = null): Notification {
      val tap = Intent(ctx, AppActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      val pi = PendingIntent.getActivity(
        ctx, 1, tap,
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
      )
      val text = if (!fgsText.isNullOrEmpty()) fgsText
                 else ctx.getString(R.string.live_activity_countdown_active)
      return NotificationCompat.Builder(ctx, FGS_CHANNEL_ID)
        .setSmallIcon(R.drawable.ic_stat_prayer)
        .setContentTitle(ctx.getString(R.string.app_name))
        .setContentText(text)
        .setContentIntent(pi)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .setPriority(NotificationCompat.PRIORITY_MIN)
        .setVisibility(NotificationCompat.VISIBILITY_SECRET)
        .build()
    }

    /**
     * Render a single-line text progress bar with the percentage on the
     * same line: "████████████░░░░░░░░  52%"
     *
     * Uses Unicode FULL BLOCK (U+2588) for filled and LIGHT SHADE (U+2591)
     * for empty. 20 cells wide — readable at notification text size on any
     * screen density. Works on every Android shell including GrapheneOS
     * because it is plain text in setContentText, not a RemoteView.
     */
    /**
     * Format a millisecond delta as "1h 23m" or "45m".
     * Used in the notification subText alongside the percentage so the
     * countdown and percentage are in the same right-anchored row.
     */
    /** Join non-empty parts with a middle dot for the header subtext. */
    private fun joinDot(vararg parts: String): String =
      parts.filter { it.isNotEmpty() }.joinToString(" · ")

    private fun formatRemaining(deltaMs: Long): String {
      val totalSec = (deltaMs / 1000).coerceAtLeast(0)
      val h = totalSec / 3600
      val m = (totalSec % 3600) / 60
      return if (h > 0) "${h}h ${m}m" else "${m}m"
    }

    /**
     * The countdown's clock: the platform's own, or none.
     *
     * With the screen on, a chronometer counting down to `nextEpochMs` draws
     * H:MM:SS in the header and ticks every second with no app involvement.
     * On the always-on display it does not tick — it froze at the second the
     * screen went off and stayed there, on every design. So with the screen
     * off (`ambient`) there is no chronometer at all: the card says the hours
     * and minutes in its own text, and MihrabLiveActivityService re-posts it
     * at each minute until the screen comes back on.
     */
    private fun ambientCountdown(builder: Notification.Builder, ambient: Boolean, nextEpochMs: Long) {
      if (ambient) {
        builder.setUsesChronometer(false).setShowWhen(false)
      } else {
        builder
          .setUsesChronometer(true)
          .setChronometerCountDown(true)
          .setWhen(nextEpochMs)
          .setShowWhen(true)
      }
    }

    /**
     * The countdown on the always-on display, where nothing ticks to keep
     * seconds true: "2h+" while an hour or more is left, then the minutes
     * with the seconds as "--" ("15:--"). Each is re-posted when it changes;
     * the seconds come back with the screen.
     */
    private fun formatAmbient(deltaMs: Long): String {
      val totalSec = (deltaMs / 1000).coerceAtLeast(0)
      val h = totalSec / 3600
      val m = (totalSec % 3600) / 60
      // An hour or more: the whole hours only, "2h+", which changes once an
      // hour — so the service wakes the phone once an hour for it rather
      // than once a minute all night (`untilAmbientChange`). Under an hour,
      // the minutes, re-posted as each one passes.
      return if (h > 0) "${h}h+" else "$m:--"
    }

    /** Top-level entry point — used by both the JS bridge (as a
     *  fallback when foreground-service start is denied) and by the
     *  MihrabLiveActivityService on its periodic ticker.
     *  Returns a Pair of (richNotification, fgsText) so callers can
     *  rebuild the FGS placeholder with the same localized string. */
    @JvmStatic
    fun buildNotificationFromPayload(ctx: Context, p: JSONObject): Notification {
      val nextLabel = p.optString("nextLabel", "")
      val nextEpochMs = p.optLong("nextEpochMs", 0L)
      val prevEpochMs = p.optLong("prevEpochMs", 0L)
      // When system colours are on, follow the LIVE Material You accent,
      // resolved fresh on every (re)post — so the tint matches the app and
      // auto-updates when the wallpaper colour changes, without reopening the
      // app. Otherwise use the app's chosen brand accent from the payload.
      val accentInt = if (p.optBoolean("systemAccent", false)) {
        resolveSystemAccent(ctx)
      } else {
        parseColor(p.optString("accentHex", "#22C55E"), Color.parseColor("#22C55E"))
      }
      val progressPct = computeProgressPercent(prevEpochMs, nextEpochMs)
      // JS sends title as the combined "Asr · 17:08" string; falls back to
      // just the label if the title field is absent.
      val title = p.optString("title", nextLabel)

      val tap = Intent(ctx, AppActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      val pi = PendingIntent.getActivity(
        ctx, 0, tap,
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
      )

      return when {
        Build.VERSION.SDK_INT >= 37 -> {
          // Android 17+ path: full Live Update feature set — direct (non-
          // reflective) promotion APIs, ProgressStyle with per-prayer points +
          // tracker icon (timeline design) OR MetricStyle with a system-ticking
          // TimeDifference countdown (countdown design), plus Semantic Color for
          // the imminent (<5 min) state. Falls back to buildAndroid16 on error.
          buildAndroid17(ctx, p, nextEpochMs, accentInt, progressPct, title, pi)
        }
        Build.VERSION.SDK_INT >= 36 -> {
          // Android 16 path (UNCHANGED): native Notification.ProgressStyle day
          // timeline + reflective chip APIs. Kept exactly as-is for Android 16
          // users. Falls back to the plain progress bar inside buildAndroid16.
          buildAndroid16(ctx, p, nextEpochMs, accentInt, progressPct, title, pi)
        }
        else -> {
          // Pre-36 path: custom RemoteViews layout. No chip on these versions.
          val contentView = buildContentView(ctx, title, nextEpochMs, progressPct)
          buildLegacy(ctx, nextEpochMs, accentInt, progressPct, title, pi, contentView)
        }
      }
    }

    /** Extract the localised FGS placeholder text from a payload JSON.
     *  Called by MihrabLiveActivityService so the FGS notification text
     *  matches the app's selected language (set by JS via i18n). */
    @JvmStatic
    fun fgsTextFromPayload(p: JSONObject): String? =
      p.optString("fgsText", "").takeIf { it.isNotEmpty() }

    // ── Custom RemoteViews content layout ───────────────────────────

    /**
     * Build the custom notification content view:
     *
     *   [Asr · 17:08          ↓ 1h 23m  |  52%]
     *   [████████████░░░░░░░░░░░░░░░░░░░░░░░░░]
     *
     * Prayer title is left-weighted (layout_weight=1); countdown+percentage
     * is right-pinned. Used with DecoratedCustomViewStyle so the standard
     * header chrome (app icon, app name) is still rendered by the system.
     *
     * Returns null on any error so callers fall back to the standard template.
     * On hardened shells that strip custom RemoteViews (GrapheneOS, some MIUI
     * builds), the standard setContentTitle/setContentText fields are shown.
     */
    /** Build a RemoteViews for the collapsed notification content area.
     *  [rightText] overrides the default full countdown+percentage string —
     *  pass just "$progressPct%" for Android 16 (countdown lives in subText),
     *  or null for the full "↓ time | pct%" used by the pre-36 legacy path. */
    private fun buildContentView(
      ctx: Context,
      title: String,
      nextEpochMs: Long,
      progressPct: Int,
      rightText: String? = null,
    ): RemoteViews? = try {
      val rv = RemoteViews(ctx.packageName, R.layout.notification_live_activity)
      rv.setTextViewText(R.id.la_prayer_title, title)
      rv.setTextViewText(
        R.id.la_countdown_pct,
        rightText ?: "↓ ${formatRemaining(nextEpochMs - System.currentTimeMillis())}  |  $progressPct%",
      )
      rv.setProgressBar(R.id.la_progress, 100, progressPct, false)
      rv
    } catch (t: Throwable) {
      Log.w(NAME, "buildContentView failed, using standard template", t)
      null
    }

    // ── Android 16+ path ────────────────────────────────────────────

    @SuppressLint("NewApi")
    private fun buildAndroid16(
      ctx: Context,
      p: JSONObject,
      nextEpochMs: Long,
      accentInt: Int,
      progressPct: Int,
      title: String,
      contentIntent: PendingIntent,
    ): Notification {
      try {
        val now = System.currentTimeMillis()
        // The screen is off: the always-on display, where the platform's
        // chronometer does not tick (see `ambientCountdown`).
        val ambient = p.optBoolean("ambient", false)
        val remaining = nextEpochMs - now
        val countdown = when {
          ambient -> formatAmbient(remaining)
          else -> formatRemaining(remaining)
        }
        val shortText = when {
          ambient -> formatAmbient(remaining)
          else -> formatRemainingShort(remaining)
        }
        val nextLabel = p.optString("nextLabel", "")
        // THE PRAYER'S NAME, AND NOT A SECOND COUNTDOWN.
        //
        // This used to be the name with the countdown interpolated after it,
        // and every one of these cards also runs `setUsesChronometer(true)` with
        // `setChronometerCountDown(true)`, which is the platform drawing the
        // same countdown in the header slot, to the second, for free. So the
        // card carried two countdowns to one prayer: a live H:MM:SS ticking
        // in the corner and a stale minute-resolution copy of it in the
        // title, which only moved when the service re-posted. They disagreed
        // for most of every minute.
        //
        // The chronometer is the better of the two — it has the seconds, it
        // costs no re-posts, and it is what the system keeps ticking on the
        // always-on display — so it is the countdown now, and the title is
        // the one thing it cannot say: which prayer this is counting to.
        val inlineTitle = if (nextLabel.isNotEmpty()) nextLabel else title

        // Two designs, both NOT colorized (a colorized notification is not
        // eligible for the status-bar chip) and both keeping the chip + AOD:
        //   'timeline'  — full ProgressStyle prayer-day timeline + inline title.
        //   'countdown' — countdown-focused: big countdown title + prayer/time.
        val design = p.optString("design", "countdown")
        val nextTime = p.optString("nextTime", "")
        // What the card DRAWS: the time as the user reads a clock. `nextTime`
        // is its canonical 24-hour twin, text only, and stands in for
        // payloads from app builds before issue #18.
        val nextTimeText =
          p.optString("nextTimeDisplay", "").ifEmpty { nextTime }

        val builder = Notification.Builder(ctx, CHANNEL_ID)
          .setSmallIcon(R.drawable.ic_stat_prayer)
          .setColor(accentInt)
          // NEVER colorize. A colorized notification is not eligible for the
          // status-bar chip or the always-on display — Verdant tints the app
          // and the shade accent via setColor above; the Live Activity card
          // itself stays a promotable template.
          .setColorized(false)
          .setOngoing(true)
          .setOnlyAlertOnce(true)
          // Silent as a notification, not only by its channel: the channel
          // is HIGH for the Android 16 chip, and on a HIGH channel a FRESH
          // post peeks — a heads-up card over the hero for a few seconds on
          // every launch after the process had been killed (the card is the
          // foreground service's own, gone with the process, posted anew).
          // A silent notification never peeks; only-alert-once covers the
          // re-posts after it. The platform builder has no setSilent: this
          // is what NotificationCompat's does — no sound, no vibration, and
          // a group of one whose alerting is left to a summary that does
          // not exist (Notification.suppressAlertingDueToGrouping).
          .setSound(null)
          .setVibrate(null)
          .setDefaults(0)
          .setGroup("mihrab_live_activity_silent")
          .setGroupAlertBehavior(Notification.GROUP_ALERT_SUMMARY)
          .setLocalOnly(false)
          .setCategory(Notification.CATEGORY_NAVIGATION)
          .setVisibility(Notification.VISIBILITY_PUBLIC)
          // The seconds, drawn by the platform rather than by us.
          //
          // A chronometer counting down to `nextEpochMs` advances on its own,
          // in the header slot, with no app involvement at all. Before this,
          // the service baked H:MM:SS into the title and had to
          // re-post the entire notification once a second to move it — 3600
          // rebuilds an hour for as long as the screen was on. The text this
          // builder produces is now minute-resolution and the chronometer
          // carries the seconds, so a post a minute is enough.
          //
          // `setShowWhen(true)` is required with it: without it the header
          // slot is not drawn and the chronometer has nowhere to render.
          // Attached below, and only while the screen is on.
          .setContentIntent(contentIntent)
        ambientCountdown(builder, ambient, nextEpochMs)

        if (design == "countdown") {
          // The live countdown is the prominent title (the largest text the
          // standard template renders — keeping it a standard base template,
          // not custom RemoteViews, is what preserves the Android 16
          // promoted-ongoing chip + always-on display; a custom view of any
          // kind disqualifies the chip, as does a title size span being
          // stripped). The next prayer's name + clock time sit beneath it.
          builder.setContentTitle(countdown)
          val sub = when {
            nextLabel.isNotEmpty() && nextTimeText.isNotEmpty() ->
              "$nextLabel · $nextTimeText"
            nextLabel.isNotEmpty() -> nextLabel
            else -> title
          }
          builder.setContentText(sub)
          // Simple linear progress toward the next prayer (no day timeline).
          builder.setProgress(100, progressPct, false)
        } else {
          // timeline (default) or markers: inline countdown in the title + the
          // bar over the next three events. 'markers' additionally draws a
          // point at each of them and a tracker icon at "now" — all native
          // ProgressStyle APIs (Android 16), so the chip + AOD eligibility is
          // identical.
          val dayStyle = buildNextEventsProgressStyle(
            p, accentInt,
            addPoints = design == "markers",
            trackerIcon = if (design == "markers") {
              Icon.createWithResource(ctx, R.drawable.ic_stat_prayer)
            } else null,
          )
          builder.setContentTitle(
            when {
              // On the always-on display the name carries the hours and
              // minutes itself: there is no ticking chronometer beside it.
              ambient -> "$inlineTitle · $countdown"
              dayStyle != null -> inlineTitle
              else -> "$inlineTitle · $progressPct%"
            },
          )
          // Actual prayer time shown small/grey in the header (next to app name).
          if (nextTimeText.isNotEmpty()) builder.setSubText(nextTimeText)
          if (dayStyle != null) {
            builder.setStyle(dayStyle)
          } else {
            builder.setProgress(100, progressPct, false)
          }
        }

        tryAttachShortCriticalText(builder, shortText)
        tryRequestPromotedOngoing(builder)

        return builder.build()
      } catch (t: Throwable) {
        Log.w(NAME, "Android 16 path failed, falling back to legacy", t)
        return buildLegacy(
          ctx, nextEpochMs, accentInt, progressPct, title, contentIntent, null,
        )
      }
    }

    // ── Android 17+ path ────────────────────────────────────────────
    //
    // Uses the real Live Update APIs directly (compileSdk 37): no reflection
    // for promotion, a richer ProgressStyle (per-prayer points + tracker icon),
    // an alternative MetricStyle countdown that the system ticks on its own
    // (Notification.Metric.TimeDifference), and the new Semantic Color API to
    // flag an imminent prayer. Both designs stay chip- and AOD-eligible:
    // ProgressStyle/MetricStyle are first-class promotable templates, we never
    // colorize or attach custom RemoteViews, and the channel is IMPORTANCE_HIGH.

    @SuppressLint("NewApi")
    private fun buildAndroid17(
      ctx: Context,
      p: JSONObject,
      nextEpochMs: Long,
      accentInt: Int,
      progressPct: Int,
      title: String,
      contentIntent: PendingIntent,
    ): Notification {
      try {
        val now = System.currentTimeMillis()
        val remaining = nextEpochMs - now
        // Screen off: the always-on display, where neither the chronometer
        // nor a TimeDifference metric ticks. See `ambientCountdown`.
        val ambient = p.optBoolean("ambient", false)
        val countdown = when {
          ambient -> formatAmbient(remaining)
          else -> formatRemaining(remaining)
        }
        val shortText = when {
          ambient -> formatAmbient(remaining)
          else -> formatRemainingShort(remaining)
        }
        val nextLabel = p.optString("nextLabel", "")
        val nextTime = p.optString("nextTime", "")
        // See the note in the other builder: `nextTimeText` is what is drawn.
        val nextTimeText =
          p.optString("nextTimeDisplay", "").ifEmpty { nextTime }
        val design = p.optString("design", "countdown")
        val prevEpochMs = p.optLong("prevEpochMs", 0L)
        // "It's <prayer> time" — brief SAFE (green) state for ~90s right after a
        // prayer instant. The just-passed prayer's localised name is looked up
        // from the day rows by its epoch.
        val sinceArrival = if (prevEpochMs > 0L) now - prevEpochMs else Long.MAX_VALUE
        val justArrived = sinceArrival in 0 until 90_000L
        val arrivedLabel = if (justArrived) labelForEpoch(p, prevEpochMs) else ""
        val nowWord = p.optString("nowWord", "Now")
        val nextKey = p.optString("nextKey", "")
        // "time" by default, not "off". This was a user setting with a
        // "None" choice; it is not one any more — the next prayer's clock
        // time is the one fact a falling countdown does not carry, so it is
        // always beside it. Defaulting here rather than only in the payload
        // means a card rebuilt from a stored payload written by an older
        // build gets it too, without a migration.
        val secondMetric = p.optString("secondMetric", "time")
        // Hijri date shown next to the next prayer (in the header subtext).
        val hijri = if (p.optBoolean("showHijri", false)) p.optString("hijriLabel", "") else ""
        // On arrival, flag SAFE green regardless of the brand/Material accent.
        val effectiveAccent = if (justArrived) Color.parseColor("#22C55E") else accentInt

        val prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        // What the upcoming event is set to, and whether that answer came
        // from the standing per-prayer setting or from a tap on this card.
        // The two look different on the button on purpose — see the label
        // built with the action below.
        val alertMode = LiveActivityAlertModes.effectiveMode(prefs, p, nextEpochMs, nextKey)
        // Overridden means DIFFERENT FROM THE ROW, not merely stored. The
        // override is written against an instant and the standing setting can
        // move under it — set Fajr to silent on the card, then set the Fajr
        // row to silent on the home screen, and the two now say the same
        // thing. Marking that "· once" would tell the reader their permanent
        // setting had not taken, which is the opposite of what happened.
        val alertOverridden = LiveActivityAlertModes.isOverridden(prefs, p, nextEpochMs, nextKey)
        // User-toggled: when hidden, keep the card in the shade but drop it off
        // the lock screen / always-on display (VISIBILITY_SECRET) and skip the
        // status-bar chip promotion below. Independent of the master on/off.
        val aodHidden = prefs.getBoolean(MihrabLiveActivityActionReceiver.KEY_AOD_HIDDEN, false)

        val builder = Notification.Builder(ctx, CHANNEL_ID)
          .setSmallIcon(R.drawable.ic_stat_prayer)
          .setColor(effectiveAccent)
          // NEVER colorize — same rule as Android 16: colorized cards lose
          // the chip, the AOD, and (on some shells) the action buttons.
          // Verdant reaches this surface only as setColor (accent tint).
          .setColorized(false)
          .setOngoing(true)
          .setOnlyAlertOnce(true)
          .setLocalOnly(false)
          .setCategory(Notification.CATEGORY_NAVIGATION)
          .setVisibility(
            if (aodHidden) Notification.VISIBILITY_SECRET
            else Notification.VISIBILITY_PUBLIC,
          )
          .setShowWhen(false)
          .setContentIntent(contentIntent)

        val name = if (nextLabel.isNotEmpty()) nextLabel else title
        val arrivedTitle =
          if (justArrived && arrivedLabel.isNotEmpty()) "$arrivedLabel · $nowWord"
          else null
        // The status-bar chip in the moment the card says "<prayer> · Now":
        // the same word, not the hours to the prayer AFTER it — which is
        // what it showed, under a card announcing this one.
        val chipText = if (arrivedTitle != null) nowWord else shortText
        // Whether the PLATFORM is already animating the countdown for this
        // card. MetricStyle's TimeDifference is system-ticked, so a
        // chronometer on top of it would show the same number twice. Every
        // other branch bakes a minute-resolution string and wants the
        // chronometer to carry the seconds — see the attach below.
        var systemTicked = false
        if (design == "countdown") {
          // MetricStyle (Android 17) for BOTH screen-on and AOD, so the card
          // looks identical in both states. Built via REFLECTION so the same
          // source compiles against compileSdk 36 (the F-Droid build); there it
          // returns null and we fall back to the standard big-countdown. The
          // TimeDifference value is system-ticked (H:MM:SS, the system handles
          // the AOD cadence) and the critical metric drives the status-bar chip.
          val inWord = p.optString("inWord", "In")
          val atWord = p.optString("atWord", "At")
          // The "At" metric is a FixedTime, which the SYSTEM formats by the
          // device's 12/24-hour setting. When the app's clock says otherwise
          // (Settings → Appearance), the card would read "Maghrib · 17:31"
          // over "At 5:31 PM"; the app's own text is used instead, so both
          // agree. The app's clock is read off the payload: a 12-hour time is
          // written differently from its canonical 24-hour twin, a 24-hour
          // one is not. A payload with no `nextTimeDisplay` (before #18)
          // says nothing, and keeps the system's.
          val appHour12 = p.has("nextTimeDisplay") && nextTimeText.isNotEmpty() && nextTimeText != nextTime
          val atText = nextTimeText.takeIf {
            p.has("nextTimeDisplay") && it.isNotEmpty() &&
              appHour12 == android.text.format.DateFormat.is24HourFormat(ctx)
          }
          // ON THE ALWAYS-ON DISPLAY THE NAME IS A METRIC'S LABEL, NOT THE
          // TITLE.
          //
          // The title sits in the card's top line, sized to its text — and
          // on the always-on display that box can keep the width of an
          // EARLIER name. Seen on a Pixel (Android 17): "Dhuhr" drawn in a
          // box exactly as wide as "Fajr" had been, so it read "D…", and
          // "Maghrib" after "Asr" read "M…". The text was right and the
          // length was not the cause; the width had not followed it. That is
          // the system's view, out of this app's reach, so the name moves to
          // where the width cannot go stale: the metrics are two columns of
          // fixed width, and the name becomes the label over its own time —
          // "Dhuhr 12:42 | In 3h+". The title becomes the app's name, which
          // never changes. With the screen on the card is as it was.
          val nameAsMetricLabel = ambient && secondMetric == "time"
          val metricAtWord = when {
            !nameAsMetricLabel -> atWord
            arrivedTitle != null -> arrivedLabel
            else -> name
          }
          val metricAtText = if (nameAsMetricLabel && arrivedTitle != null) nowWord else atText
          val ms = tryBuildCountdownMetricStyle(
            nextEpochMs, inWord, secondMetric, metricAtWord, metricAtText,
            ambientText = if (ambient) countdown else null,
          )
          if (ms != null) {
            val (style, hasSecond) = ms
            if (hasSecond && nameAsMetricLabel) {
              builder.setContentTitle(appLabel(ctx))
              if (hijri.isNotEmpty()) builder.setSubText(hijri)
            } else if (hasSecond) {
              // [At · 17:35 | In · 3:13:09]; subtext carries the Hijri.
              builder.setContentTitle(arrivedTitle ?: name)
              if (hijri.isNotEmpty()) builder.setSubText(hijri)
            } else {
              // Single big countdown: name + Hijri on the title line, time below.
              builder.setContentTitle(arrivedTitle ?: joinDot(name, hijri))
              if (nextTimeText.isNotEmpty()) builder.setSubText(nextTimeText)
            }
            builder.setStyle(style)
            systemTicked = true
          } else {
            builder.setContentTitle(arrivedTitle ?: "$name · $countdown")
            val sub = joinDot(nextTimeText, hijri)
            if (sub.isNotEmpty()) builder.setSubText(sub)
            builder.setProgress(100, progressPct, false)
            tryAttachShortCriticalText(builder, chipText)
          }
        } else {
          // timeline (default) or markers: the segmented ProgressStyle bar
          // over the next three events (all Android 16 APIs, so this compiles
          // on compileSdk 36 too). 'markers' adds a point at each of them
          // plus a tracker icon at "now".
          val dayStyle = buildNextEventsProgressStyle(
            p, effectiveAccent,
            addPoints = design == "markers",
            trackerIcon = if (design == "markers") {
              Icon.createWithResource(ctx, R.drawable.ic_stat_prayer)
            } else null,
          )
          // The prayer's name alone — the chronometer below carries the
          // countdown, to the second and without a re-post. See the same
          // note on `inlineTitle` in the Android 16 builder above: two
          // countdowns to one prayer, one of them a minute-resolution copy
          // that disagreed with the other for most of every minute.
          val inlineName = when {
            arrivedTitle != null -> arrivedTitle
            nextLabel.isNotEmpty() -> nextLabel
            else -> title
          }
          // On the always-on display the name carries the hours and minutes
          // itself: no chronometer ticks there (`ambientCountdown`).
          val inlineTitle =
            if (ambient && arrivedTitle == null) "$inlineName · $countdown"
            else inlineName
          if (dayStyle != null) {
            builder.setContentTitle(inlineTitle)
            val sub = joinDot(nextTimeText, hijri)
            if (sub.isNotEmpty()) builder.setSubText(sub)
            builder.setStyle(dayStyle)
          } else {
            builder.setContentTitle("$inlineTitle · $progressPct%")
            builder.setProgress(100, progressPct, false)
          }
          tryAttachShortCriticalText(builder, chipText)
        }

        // The seconds, drawn by the platform. Same reasoning as the Android 16
        // path: a chronometer counting down to `nextEpochMs` advances on its
        // own, so the service posts once a minute instead of once a second.
        // Skipped when MetricStyle already ticks the countdown itself.
        if (!systemTicked) ambientCountdown(builder, ambient, nextEpochMs)
        // Nothing on this card moves by re-posting it: the system ticks the
        // countdown and there is no bar. The service reads this and wakes
        // only when the card's words change (`tickDelay`).
        if (systemTicked && !ambient) {
          builder.addExtras(android.os.Bundle().apply { putBoolean(EXTRA_SELF_TICKING, true) })
        }

        // The alert-mode action — the same control as the home row, for one
        // occurrence. One tap cycles the upcoming event through the modes
        // its row allows: three for a prayer, two for Sunrise and the night
        // marks, which have no adhan to offer.
        //
        // THE LABEL IS THE STATE, NOT THE VERB. It reads "Adhan", "Alert" or
        // "Silent" — the three words printed under the glyph on the home row
        // — because the first thing this button has to do is answer a
        // question the reader already has: what is going to happen at Fajr?
        // The button it replaced could not answer that. It said "Mute next
        // adhan" over a prayer somebody had already set to the plain alert.
        //
        // The "· once" marker appears only while an override is actually
        // live. With none, the button is reporting the standing setting and
        // marking that temporary would be the same lie in reverse.
        //
        // Independent of the rest so a failure can't break the card.
        if (p.optBoolean("alertActionEnabled", false) && nextKey.isNotEmpty()) {
          runCatching {
            val stateWord = when (alertMode) {
              LiveActivityAlertModes.ADHAN -> p.optString("alertLabelAdhan", "Adhan")
              LiveActivityAlertModes.SILENT -> p.optString("alertLabelSilent", "Silent")
              else -> p.optString("alertLabelNotification", "Alert")
            }
            val actionLabel =
              if (alertOverridden) joinDot(stateWord, p.optString("alertOnceWord", "once"))
              else stateWord
            // Epoch and key only. The receiver reads the current mode back
            // from the same two sources this builder did, so a PendingIntent
            // the system kept from an earlier post cannot apply a mode that
            // has since moved on.
            val cycleIntent = Intent(ctx, MihrabLiveActivityActionReceiver::class.java).apply {
              action = MihrabLiveActivityActionReceiver.ACTION_TOGGLE_MUTE_NEXT
              putExtra(MihrabLiveActivityActionReceiver.EXTRA_EPOCH, nextEpochMs)
              putExtra(MihrabLiveActivityActionReceiver.EXTRA_NAME, nextKey)
            }
            val cyclePi = PendingIntent.getBroadcast(
              ctx, 0x4D55, cycleIntent,
              PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            val actIcon = Icon.createWithResource(ctx, R.drawable.ic_stat_prayer)
            builder.addAction(
              Notification.Action.Builder(actIcon, actionLabel, cyclePi).build(),
            )
          }
        }

        // Second action: hide/show the card on the lock screen / AOD. Native-
        // only toggle — the notification stays in the shade; only its
        // lock-screen visibility (and the chip) flips. Independent of the
        // master on/off setting and of the mute action above.
        if (p.optBoolean("aodActionEnabled", false)) {
          runCatching {
            val aodLabel =
              if (aodHidden) p.optString("aodShowLabel", "Show on lock screen")
              else p.optString("aodHideLabel", "Hide on lock screen")
            val aodIntent = Intent(ctx, MihrabLiveActivityActionReceiver::class.java).apply {
              action = MihrabLiveActivityActionReceiver.ACTION_TOGGLE_AOD
            }
            val aodPi = PendingIntent.getBroadcast(
              ctx, 0x414F, aodIntent,
              PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            val aodIcon = Icon.createWithResource(ctx, R.drawable.ic_stat_prayer)
            builder.addAction(
              Notification.Action.Builder(aodIcon, aodLabel, aodPi).build(),
            )
          }
        }

        // Promotion to the status-bar chip / AOD. Reflective (tryRequest…) so
        // this compiles against compileSdk 36 for the F-Droid build too. Skip it
        // when the user has hidden the card from the lock screen / AOD.
        if (!aodHidden) tryRequestPromotedOngoing(builder)
        return builder.build()
      } catch (t: Throwable) {
        Log.w(NAME, "Android 17 path failed, falling back to Android 16 path", t)
        return buildAndroid16(ctx, p, nextEpochMs, accentInt, progressPct, title, contentIntent)
      }
    }

    /** The app's own name, as the launcher shows it — a title that never changes. */
    private fun appLabel(ctx: Context): String =
      runCatching { ctx.applicationInfo.loadLabel(ctx.packageManager).toString() }
        .getOrNull()
        ?.takeIf { it.isNotBlank() }
        ?: "Mihrab"

    /** Localised name of the event whose instant is closest to [epochMs]
     *  (within 2 min), looked up from the payload's day rows. "" if none. */
    private fun labelForEpoch(p: JSONObject, epochMs: Long): String {
      return try {
        val days = p.optJSONArray("days") ?: return ""
        var best = ""
        var bestDiff = Long.MAX_VALUE
        for (i in 0 until days.length()) {
          val day = days.optJSONObject(i) ?: continue
          val dateKey = day.optString("dateKey")
          // Sunrise and the enabled night marks are candidates too. They pass
          // like anything else, and the card's "It's <name>" moment went blank
          // on them — the name was only ever looked for among the five salāh.
          val candidates = mutableListOf<JSONObject>()
          day.optJSONArray("rows")?.let { rows ->
            for (j in 0 until rows.length()) rows.optJSONObject(j)?.let(candidates::add)
          }
          day.optJSONObject("sunriseRow")?.let(candidates::add)
          day.optJSONArray("extraRows")?.let { extra ->
            for (j in 0 until extra.length()) extra.optJSONObject(j)?.let(candidates::add)
          }
          for (r in candidates) {
            val e = epochOfRow(dateKey, r)
            if (e <= 0L) continue
            val d = kotlin.math.abs(e - epochMs)
            if (d < bestDiff) {
              bestDiff = d
              best = r.optString("name").ifEmpty { r.optString("key") }
            }
          }
        }
        if (bestDiff <= 120_000L) best else ""
      } catch (t: Throwable) {
        ""
      }
    }

    /**
     * Build the Android 17 countdown MetricStyle entirely via REFLECTION, so the
     * same source compiles against compileSdk 36 (the F-Droid build) as well as
     * 37 (Play / GitHub). Returns (style, hasSecondMetric) or null when the
     * MetricStyle APIs aren't available (API < 37) or anything goes wrong — the
     * caller then falls back to a standard big-countdown notification.
     *
     * Verified signatures (android.jar 37):
     *   Notification.MetricStyle()  .addMetric(Metric) .setMetrics(List)
     *                               .setCriticalMetric(int)
     *   Notification.Metric(MetricValue value, CharSequence label)
     *   Metric.TimeDifference.forTimer(Instant, int)  FORMAT_CHRONOMETER
     *   Metric.FixedTime(LocalTime)
     *   Metric.FixedText(CharSequence)
     *
     * @param atText the "At" value as text, when the system's clock format
     *   would disagree with the app's; null to let the system format it.
     */
    private fun tryBuildCountdownMetricStyle(
      nextEpochMs: Long,
      inWord: String,
      secondKind: String,
      atWord: String,
      atText: String?,
      /** Screen off: this, fixed, instead of the ticking TimeDifference. */
      ambientText: String? = null,
    ): Pair<Notification.Style, Boolean>? {
      val api = metricApi ?: return null
      return try {

        // Always the chronometer format: the system shows H:MM:SS while the
        // screen is on and H:MM on the Always-On Display (it drops the seconds
        // there itself), so the full hours and minutes are always visible. The
        // adaptive format collapsed to a coarse "4h" on AOD.
        //
        // Except on the always-on display, where the system did NOT tick it
        // (Android 17 as first released): the value froze at whatever second
        // the screen went off. There the service re-posts the card when the
        // number changes instead (MihrabLiveActivityService, `screenOn`), and
        // the value is one that does not move.
        //
        // A PAUSED TIMER, NOT TEXT. It was a FixedText ("15:--"), and on a
        // Pixel (Android 17, November 2026) the always-on card was seen with
        // "In" over nothing at all, and the title cut to "Mih…": a card
        // drawn for the screen-on content — a title the length of the
        // prayer's name, a timer — and then handed the always-on content,
        // which kept the old sizes. A text value is another view than a
        // timer's, and the one it was put into had never been measured. A
        // paused timer is the SAME kind of value as the running one, so
        // nothing is swapped: whole hours ("2h") while an hour or more is
        // left, then the minutes ("15m"), in the system's own short form.
        val paused = if (ambientText != null) pausedTimer(api, nextEpochMs) else null
        val timer = if (paused != null) {
          paused
        } else if (ambientText != null) {
          api.fixedText.newInstance(ambientText as CharSequence)
        } else {
          api.forTimer.invoke(
            null,
            Instant.ofEpochMilli(nextEpochMs),
            api.fmtChrono,
          )
        }
        val countdownMetric = api.metric.newInstance(timer, inWord as CharSequence)

        val second: Any? = when (secondKind) {
          "time" -> {
            // The clock time of the instant itself (step 1.7), not the
            // "HH:mm" text parsed back.
            if (atText != null) {
              api.metric.newInstance(api.fixedText.newInstance(atText as CharSequence), atWord as CharSequence)
            } else if (nextEpochMs <= 0L) null else {
              val lt = Instant.ofEpochMilli(nextEpochMs)
                .atZone(java.time.ZoneId.systemDefault())
                .toLocalTime()
                .withSecond(0)
                .withNano(0)
              api.metric.newInstance(api.fixedTime.newInstance(lt), atWord as CharSequence)
            }
          }
          // A "Since Asr 1:12" stopwatch used to be offered here as a third
          // choice. It was dropped: the countdown card is one number falling
          // to zero, and a second clock climbing away from it beside the
          // first reads as a contradiction rather than as more information.
          else -> null
        }

        val ms = api.style.newInstance()
        if (second != null) {
          api.setMetrics.invoke(ms, arrayListOf(second, countdownMetric))
          api.setCritical.invoke(ms, 1)
        } else {
          api.addMetric.invoke(ms, countdownMetric)
          api.setCritical.invoke(ms, 0)
        }
        Pair(ms as Notification.Style, second != null)
      } catch (t: Throwable) {
        Log.w(NAME, "MetricStyle could not be built, using fallback", t)
        null
      }
    }

    /**
     * What is left, as a timer that is not running: whole hours while there
     * is an hour or more (the card is re-posted once an hour then), the
     * minutes after that (once a minute). Null where the platform has no
     * paused timer; the caller falls back to text.
     */
    private fun pausedTimer(api: MetricApi, nextEpochMs: Long): Any? {
      val make = api.forPausedTimer ?: return null
      return runCatching {
        make.invoke(null, ambientLeft(nextEpochMs - System.currentTimeMillis()), api.fmtAdaptive)
      }.getOrNull()
    }

    /**
     * `formatAmbient`'s rule, as a duration — with the minutes ROUNDED UP.
     *
     * The text said "2:--" with 2:59 left: the dashes were the seconds it
     * was not showing. "2m" has no dashes, and rounded down it said "0m"
     * for the whole last minute, which reads as the prayer having come. So
     * a started minute counts: "3m" until two are left, "1m" through the
     * last one, and never zero while there is time. The hours stay whole
     * and rounded down ("1h" from 1:59 to 1:00), as "1h+" was.
     */
    @JvmStatic
    fun ambientLeft(deltaMs: Long): java.time.Duration {
      if (deltaMs <= 0L) return java.time.Duration.ZERO
      if (deltaMs >= 3_600_000L) return java.time.Duration.ofHours(deltaMs / 3_600_000L)
      return java.time.Duration.ofMinutes(((deltaMs + 59_999L) / 60_000L).coerceAtMost(59L))
    }

    /**
     * The MetricStyle classes, constructors and methods, looked up ONCE.
     * `tryBuildCountdownMetricStyle` used to do these twelve lookups on
     * every post of the card. Null where the platform has no MetricStyle
     * (below API 37), and then it is not asked again.
     */
    private class MetricApi(
      val style: java.lang.reflect.Constructor<*>,
      val metric: java.lang.reflect.Constructor<*>,
      val fixedText: java.lang.reflect.Constructor<*>,
      val fixedTime: java.lang.reflect.Constructor<*>,
      val forTimer: java.lang.reflect.Method,
      val fmtChrono: Int,
      /** A timer that stands still, for the always-on display; null if the platform has none. */
      val forPausedTimer: java.lang.reflect.Method?,
      val fmtAdaptive: Int,
      val addMetric: java.lang.reflect.Method,
      val setMetrics: java.lang.reflect.Method,
      val setCritical: java.lang.reflect.Method,
    )

    private val metricApi: MetricApi? by lazy {
      try {
        val msCls = Class.forName("android.app.Notification\$MetricStyle")
        val metricCls = Class.forName("android.app.Notification\$Metric")
        val mvCls = Class.forName("android.app.Notification\$Metric\$MetricValue")
        val tdCls = Class.forName("android.app.Notification\$Metric\$TimeDifference")
        MetricApi(
          style = msCls.getConstructor(),
          metric = metricCls.getConstructor(mvCls, CharSequence::class.java),
          fixedText = Class.forName("android.app.Notification\$Metric\$FixedText")
            .getConstructor(CharSequence::class.java),
          fixedTime = Class.forName("android.app.Notification\$Metric\$FixedTime")
            .getConstructor(java.time.LocalTime::class.java),
          forTimer = tdCls.getMethod("forTimer", Instant::class.java, Int::class.javaPrimitiveType),
          fmtChrono = tdCls.getField("FORMAT_CHRONOMETER").getInt(null),
          forPausedTimer = runCatching {
            tdCls.getMethod("forPausedTimer", java.time.Duration::class.java, Int::class.javaPrimitiveType)
          }.getOrNull(),
          fmtAdaptive = runCatching { tdCls.getField("FORMAT_ADAPTIVE").getInt(null) }.getOrDefault(1),
          addMetric = msCls.getMethod("addMetric", metricCls),
          setMetrics = msCls.getMethod("setMetrics", java.util.List::class.java),
          setCritical = msCls.getMethod("setCriticalMetric", Int::class.javaPrimitiveType),
        )
      } catch (t: Throwable) {
        Log.i(NAME, "no MetricStyle on this Android; the countdown card uses the standard template")
        null
      }
    }

    /** How many events ahead the bar reaches. Three is the most a strip that
     *  narrow can label at a glance, and enough to show the shape of the
     *  evening — a long wait, then two short ones. */
    private const val AHEAD = 3

    /**
     * Every dated instant in the payload's window, sorted: the five salāh,
     * Sunrise, and the night marks the user turned on. Their presence in the
     * payload IS the toggle — the JS side only sends the ones that are on.
     */
    private fun datedEvents(p: JSONObject): List<Long> {
      val days = p.optJSONArray("days") ?: return emptyList()
      val out = ArrayList<Long>()
      for (i in 0 until days.length()) {
        val day = days.optJSONObject(i) ?: continue
        val dateKey = day.optString("dateKey")
        if (dateKey.isEmpty()) continue
        val add = { row: JSONObject ->
          val e = epochOfRow(dateKey, row)
          if (e > 0L) out.add(e)
          Unit
        }
        day.optJSONArray("rows")?.let { rows ->
          for (j in 0 until rows.length()) {
            rows.optJSONObject(j)?.let { add(it) }
          }
        }
        day.optJSONObject("sunriseRow")?.let { add(it) }
        day.optJSONArray("extraRows")?.let { extra ->
          for (j in 0 until extra.length()) {
            extra.optJSONObject(j)?.let { add(it) }
          }
        }
      }
      out.sort()
      return out
    }

    /**
     * Build a native [Notification.ProgressStyle] bar over WHAT IS COMING
     * (Android 16+):
     *
     *   ●━━━━━━━◆━━━━━━━━━━━━━━━━━━━━━━━●━━━━━━━━━━━━━━━━━●━━━━━━━━━━━━━━●
     *   Dhuhr   now                     Asr             Maghrib      Isha
     *
     * The bar runs from the event just passed to the third one ahead, and the
     * three gaps are drawn to scale against each other — so the picture says
     * how long is left of this interval AND how that compares with the two
     * after it. At a glance in the afternoon: a long wait to Asr, a shorter
     * one to Maghrib, a short one to Isha.
     *
     * ── WHY NOT THE WHOLE DAY ─────────────────────────────────────────
     *
     * It used to be the whole solar day, midnight of one night to midnight of
     * the next, with all six events inside it. That is a lovely diagram and a
     * poor instrument: nine tenths of it is time you are not waiting for, the
     * interval you actually care about is a sliver, and the night — the
     * longest gap by hours — took the width that would have made the evening
     * legible. A Live Activity is read in two seconds while something else is
     * happening; it should answer "how long, and then what".
     *
     * Every event the user turned on counts here, night marks included. The
     * day timeline left them out deliberately, on the grounds that they were
     * not among "the six" — but this bar is about what is next, and what is
     * next is whatever the toggles say it is.
     *
     * Returns null when nothing is ahead in the payload window (the caller
     * falls back to a plain linear bar).
     */
    @SuppressLint("NewApi")
    private fun buildNextEventsProgressStyle(
      p: JSONObject,
      accentInt: Int,
      // Optional per-event points + tracker icon (Android 16 APIs). Default off
      // to keep the clean bar; both buildAndroid16 and buildAndroid17 use it.
      addPoints: Boolean = false,
      trackerIcon: Icon? = null,
    ): Notification.ProgressStyle? {
      if (Build.VERSION.SDK_INT < 36) return null
      return try {
        val now = System.currentTimeMillis()
        val events = datedEvents(p)
        val upcoming = events.filter { it > now }.take(AHEAD)
        if (upcoming.isEmpty()) return null

        // The left edge is the event just gone, so there is something filled
        // to read as "how far through". Before the window's first event there
        // is nothing behind us, so an hour is assumed — the same fallback the
        // progress fraction uses when it has no previous prayer.
        val start = events.lastOrNull { it <= now } ?: (upcoming.first() - 3600_000L)
        val marks = ArrayList<Long>(upcoming.size + 1).apply {
          add(start)
          addAll(upcoming)
        }

        val rawLens = (0 until marks.size - 1).map {
          (marks[it + 1] - marks[it]).coerceAtLeast(1L)
        }
        val rawTotal = rawLens.sum().toDouble()
        val n = rawLens.size
        // Proportional, but with a floor: a twelve-minute Maghrib→Isha beside
        // a five-hour Isha→Fajr would otherwise be a hairline nobody can see,
        // and a gap you cannot see is a gap the bar is not telling you about.
        // Capped so the floors can never take more than about two thirds of
        // the bar, which is what keeps the long gaps honestly long.
        val minShare = minOf(0.12, 0.66 / n)
        val floorLen = rawTotal * minShare
        val adjLens = rawLens.map { maxOf(it.toDouble(), floorLen) }
        val adjTotal = adjLens.sum()
        val unit = 100_000.0
        val segUnits = adjLens.map { (it / adjTotal * unit).toInt().coerceAtLeast(1) }
        val segments = segUnits.map {
          Notification.ProgressStyle.Segment(it).setColor(accentInt)
        }

        // "Now" remapped into the same floored space, so the filled edge lands
        // at the real moment within the gap we are actually in — which, with
        // the left edge one event behind, is always the first segment.
        var progressUnits = 0
        for (i in 0 until n) {
          val segStart = marks[i]
          val segEnd = marks[i + 1]
          if (now >= segEnd) {
            progressUnits += segUnits[i]
          } else if (now > segStart) {
            val frac = (now - segStart).toDouble() / (segEnd - segStart).toDouble()
            progressUnits += (segUnits[i] * frac).toInt()
            break
          } else {
            break
          }
        }

        val style = Notification.ProgressStyle()
          .setProgress(progressUnits)
          .setProgressSegments(segments)

        // A point at each event the bar reaches, the far end included: unlike
        // the day timeline, whose last mark was a notional midnight, every
        // mark here IS an event.
        if (addPoints) {
          val points = ArrayList<Notification.ProgressStyle.Point>(n)
          var cum = 0
          for (i in 0 until n) {
            cum += segUnits[i]
            points.add(Notification.ProgressStyle.Point(cum).setColor(accentInt))
          }
          if (points.isNotEmpty()) style.setProgressPoints(points)
        }
        if (trackerIcon != null) style.setProgressTrackerIcon(trackerIcon)

        style
      } catch (t: Throwable) {
        Log.w(NAME, "buildNextEventsProgressStyle failed", t)
        null
      }
    }

    /**
     * A row's instant on `dateKey`, from its minutes (step 1.7), through
     * `WallClock`. 0 without a time.
     */
    private fun epochOfRow(dateKey: String, row: JSONObject): Long {
      val minutes = WidgetPayloadV1.minutesOf(row) ?: return 0L
      return WallClock.epochMs(dateKey, minutes) ?: 0L
    }

    // ── Pre-Android 16 path ─────────────────────────────────────────

    private fun buildLegacy(
      ctx: Context,
      nextEpochMs: Long,
      accentInt: Int,
      progressPct: Int,
      title: String,
      contentIntent: PendingIntent,
      contentView: RemoteViews?,
    ): Notification {
      val countdown = "↓ ${formatRemaining(nextEpochMs - System.currentTimeMillis())}  |  $progressPct%"
      val builder = NotificationCompat.Builder(ctx, CHANNEL_ID)
        .setSmallIcon(R.drawable.ic_stat_prayer)
        .setColor(accentInt)
        // Never colorize the Live Activity card — see buildAndroid16.
        .setColorized(false)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .setLocalOnly(false)
        .setCategory(NotificationCompat.CATEGORY_PROGRESS)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setPriority(NotificationCompat.PRIORITY_DEFAULT)
        // Standard fields — accessibility text + fallback for hardened shells.
        .setContentTitle(title)
        .setContentText(countdown)
        .setContentIntent(contentIntent)
        .setShowWhen(false)

      if (contentView != null) {
        // Custom layout handles the progress bar — don't call setProgress()
        // or a second bar appears below the custom content view.
        builder.setCustomContentView(contentView)
        builder.setStyle(NotificationCompat.DecoratedCustomViewStyle())
      } else {
        builder.setProgress(100, progressPct, false)
      }

      return builder.build()
    }

    // ── Reflection helpers for Android 16 chip APIs ─────────────────

    /**
     * The status-bar chip's text and the request to be promoted (Android
     * 16's `setShortCriticalText` / `setRequestPromotedOngoing`).
     *
     * Called directly. These were found by walking every public method of
     * `Notification.Builder` and matching candidate names — written when
     * the API was a preview whose names were still moving — and the walk
     * ran twice on every post, with a log line each. compileSdk has both
     * now, and both callers are behind an API 36 check.
     */
    @SuppressLint("NewApi")
    private fun tryAttachShortCriticalText(
      builder: Notification.Builder,
      text: String,
    ) {
      if (text.isEmpty() || Build.VERSION.SDK_INT < 36) return
      runCatching { builder.setShortCriticalText(text) }
        .onFailure { Log.w(NAME, "setShortCriticalText failed", it) }
    }

    /**
     * `setRequestPromotedOngoing` by reflection, looked up once. It is not in
     * the public android-36 platform F-Droid compiles against (its recipe
     * lowers compileSdk to 36), so a direct call fails their build (issue
     * #131); on the phone it exists from Android 16.
     */
    private val requestPromotedOngoing: java.lang.reflect.Method? by lazy {
      runCatching {
        Notification.Builder::class.java.getMethod("setRequestPromotedOngoing", Boolean::class.javaPrimitiveType)
      }.getOrNull()
    }

    private fun tryRequestPromotedOngoing(builder: Notification.Builder) {
      if (Build.VERSION.SDK_INT < 36) return
      val method = requestPromotedOngoing ?: return
      runCatching { method.invoke(builder, true) }
        .onFailure { Log.w(NAME, "setRequestPromotedOngoing failed", it) }
    }

    // ── Small helpers ───────────────────────────────────────────────

    /** Current progress between `prev` and `next` epochs as a 0..100
     *  integer. The bar advances every time we call this — the service
     *  re-calls it every minute so the bar actually animates. */
    private fun computeProgressPercent(prevEpochMs: Long, nextEpochMs: Long): Int {
      if (nextEpochMs <= 0L || prevEpochMs <= 0L) return 0
      val span = nextEpochMs - prevEpochMs
      if (span <= 0L) return 0
      val done = System.currentTimeMillis() - prevEpochMs
      val pct = ((done.toDouble() / span.toDouble()) * 100.0)
      return pct.coerceIn(0.0, 100.0).toInt()
    }

    /** Short human duration for the status-bar chip — at most ~7 chars. */
    private fun formatRemainingShort(ms: Long): String {
      if (ms <= 0L) return "Now"
      val totalMin = (ms / 60_000L).toInt()
      if (totalMin < 1) return "<1m"
      val h = totalMin / 60
      val m = totalMin % 60
      return if (h <= 0) "${m}m" else "${h}h ${m}m"
    }

    private fun parseColor(hex: String, fallback: Int): Int =
      try { Color.parseColor(if (hex.startsWith("#")) hex else "#$hex") }
      catch (_: Throwable) { fallback }

    /**
     * Resolve the device's current Material You system accent as an ARGB int.
     * Read fresh from the context each call so re-posts pick up wallpaper
     * colour changes. Uses the platform `system_accent1_600` resource (the same
     * source the home-screen widget uses) on Android 12+, falling back to the
     * AppTheme's colorPrimary, then brand green.
     */
    private fun resolveSystemAccent(ctx: Context): Int {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        runCatching {
          return ContextCompat.getColor(ctx, android.R.color.system_accent1_600)
        }
      }
      runCatching {
        val wrapped = android.view.ContextThemeWrapper(ctx.applicationContext, R.style.AppTheme)
        val ta = wrapped.obtainStyledAttributes(intArrayOf(android.R.attr.colorPrimary))
        try {
          return ta.getColor(0, Color.parseColor("#22C55E"))
        } finally {
          ta.recycle()
        }
      }
      return Color.parseColor("#22C55E")
    }
  }
}
