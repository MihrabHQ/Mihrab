package com.prayer_times

import android.app.AlarmManager
import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationManagerCompat
import com.prayer_times.contract.WallClock
import com.prayer_times.contract.WidgetPayloadV1
import org.json.JSONObject

/**
 * Mihrab Live Activity foreground service.
 *
 * Why a foreground service: the OS keeps the app process alive while
 * the service is up, so our internal Handler can re-post the rich
 * notification once a minute and the progress bar actually advances
 * without anyone opening the app.
 *
 * Dual-notification architecture (v2.1.0-beta.10+):
 *
 *   Notification A — FGS placeholder (FGS_NOTIF_ID, mihrab_fgs_v1 channel,
 *     IMPORTANCE_MIN): posted via startForeground(). This satisfies
 *     Android's foreground-service requirement and keeps the process alive.
 *     It is intentionally silent and hidden — users never see it.
 *
 *   Notification B — rich chip notification (NOTIF_ID, mihrab_live_activity_v3
 *     channel, IMPORTANCE_HIGH): posted via regular notify(). Because it is
 *     NOT the FGS notification, NMS does NOT add FLAG_FOREGROUND_SERVICE to
 *     it, which means NMS CAN set FLAG_PROMOTED_ONGOING on it — making it
 *     eligible for the Android 16 status-bar Live Update chip.
 *
 * KEY INSIGHT (confirmed by inspecting EasyPark's live StatusBarNotification):
 *   FLAG_PROMOTED_ONGOING and FLAG_FOREGROUND_SERVICE are mutually exclusive.
 *   NMS only promotes regular notify() notifications to the chip — never FGS
 *   notifications. EasyPark's chip works because their parking notification is
 *   posted via notify(), not startForeground().
 *
 * Lifecycle:
 *  - JS toggles Live Activity ON  → MihrabLiveActivityModule.display(json)
 *      → ContextCompat.startForegroundService(...) with the payload as
 *        an Intent extra. The service calls startForeground() with the
 *        FGS placeholder, then notify() with the rich chip notification,
 *        then schedules its own per-minute ticker.
 *  - Every minute the ticker re-posts the rich notification (NOTIF_ID)
 *    via notify() so the progress bar advances (progress value is
 *    recomputed each tick from prevEpochMs / nextEpochMs).
 *  - JS pushes a fresh payload (e.g. when a prayer time passes) →
 *      service updates its cached payload and re-posts immediately.
 *  - JS toggles Live Activity OFF → MihrabLiveActivityModule.cancel()
 *      → context.stopService(serviceIntent), service onDestroy() cancels
 *        the ticker and removes both notifications.
 *
 * Foreground service type: `specialUse` (Android 14+ requires a type).
 * The manifest declares the property with subtype `prayerCountdown` so
 * the platform / Play Store has a documented justification.
 */
class MihrabLiveActivityService : Service() {
  /** The rich notification is held back until the app is left (see onStartCommand). */
  @Volatile private var richPending = false

  /** Stopping until the "show from" window opens: the alarm for that moment stays armed (see `sleepUntilWindow`). */
  @Volatile private var sleepingUntilWindow = false
  /**
   * Whether this instance has a notification of its own up (rich or the
   * placeholder). Going out of sight from there is `stopForeground`; only
   * a fresh start, which Android holds to `startForeground`, needs the
   * placeholder first.
   */
  private var inForeground = false

  /** The newest start handed over. Stopped by it, a service with another start on its way is left up to answer that one. */
  private var lastStart = 0

  private val handler = Handler(Looper.getMainLooper())
  private var ticker: Runnable? = null
  /** Most recent JSON payload pushed by JS. The ticker rebuilds the
   *  notification from this every minute. */
  @Volatile private var lastPayload: String? = null

  /** True while the screen is interactive. With it on, the platform's
   *  chronometer ticks the seconds; with it off — the always-on display,
   *  where that chronometer freezes — the card shows hours and minutes as
   *  text and is re-posted at each minute (`ambient` in the payload). */
  @Volatile private var screenOn = true

  /** Next-prayer epoch the deep-sleep wake alarm is currently set for. Lets
   *  the ticker skip re-arming the exact alarm every tick — it only
   *  reschedules when the upcoming prayer actually changes. */
  @Volatile private var lastAlarmEpoch = 0L

  /** The card as last built keeps itself current (`EXTRA_SELF_TICKING`); see `tickDelay`. */
  @Volatile private var selfTicking = false

  /** The stored payload last compared in `persistIfAdvanced`, and its instant. */
  private var persistedRef: String? = null
  private var persistedNext = -1L

  /** Flips [screenOn] and re-posts immediately so the countdown switches
   *  between the per-second and per-minute formats the instant the screen
   *  turns on or off. */
  private val screenReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      when (intent?.action) {
        Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> screenOn = true
        Intent.ACTION_SCREEN_OFF -> screenOn = false
        // The clock or its zone moved: the card's "At 17:02" is a wall
        // time worked out when it was built, and the tick is counted from
        // then. The minute's re-post used to put both right within the
        // minute; a card that is not re-posted every minute is told.
        Intent.ACTION_TIMEZONE_CHANGED, Intent.ACTION_TIME_CHANGED -> Unit
        else -> return
      }
      repostNow()
      scheduleTicker()
      scheduleMinuteAlarm()
    }
  }

  override fun onCreate() {
    super.onCreate()
    running = this
    screenOn = (getSystemService(Context.POWER_SERVICE) as? PowerManager)?.isInteractive ?: true
    runCatching {
      registerReceiver(
        screenReceiver,
        IntentFilter().apply {
          addAction(Intent.ACTION_SCREEN_ON)
          addAction(Intent.ACTION_SCREEN_OFF)
          addAction(Intent.ACTION_USER_PRESENT)
          addAction(Intent.ACTION_TIMEZONE_CHANGED)
          addAction(Intent.ACTION_TIME_CHANGED)
        },
      )
    }
  }

  /**
   * Material You wallpaper-colour changes (and light/dark switches) arrive as
   * a configuration change. Re-post immediately so a system-accent Live
   * Activity picks up the new colour without waiting for the next tick or the
   * app being reopened.
   */
  override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
    super.onConfigurationChanged(newConfig)
    repostNow()
  }

  /** Rebuild + re-post the rich notification from the cached payload now. */
  private fun repostNow() {
    if (richPending) return
    val payload = lastPayload ?: return
    // The clock moved (or the screen came on) out of the "show from"
    // window: down until it opens, rather than a card re-posted for it.
    val hides = runCatching {
      MihrabLiveActivityModule.windowHides(JSONObject(payload), System.currentTimeMillis())
    }.getOrDefault(false)
    if (hides) {
      sleepUntilWindow(payload, null)
      return
    }
    runCatching {
      NotificationManagerCompat.from(this)
        .notify(MihrabLiveActivityModule.NOTIF_ID, build(payload))
    }
  }

  /** An alarm, with the card up: on to what is current now, or out of sight. */
  private fun onAlarm(stored: String) {
    val payload = recomputeFromDays(stored) ?: tryAdvanceToNextPrayer(stored) ?: stored
    if (MihrabLiveActivityModule.windowHides(JSONObject(payload), System.currentTimeMillis())) {
      sleepUntilWindow(payload, null)
      return
    }
    take(payload)
  }

  /** Another city's days, on the card that is up. */
  private fun take(payload: String) {
    lastPayload = payload
    persistIfAdvanced(payload)
    repostNow()
    scheduleTicker()
    scheduleWakeAlarm(payload)
    scheduleMinuteAlarm()
  }

  /** The rich notification as the foreground service's own. */
  private fun postRichForeground(payload: String) {
    try {
      val richNotif = build(payload)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        startForeground(
          MihrabLiveActivityModule.NOTIF_ID,
          richNotif,
          ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE,
        )
      } else {
        startForeground(MihrabLiveActivityModule.NOTIF_ID, richNotif)
      }
      inForeground = true
      Log.i(TAG, "startForeground posted rich notification id=${MihrabLiveActivityModule.NOTIF_ID}")
    } catch (t: Throwable) {
      Log.w(TAG, "startForeground failed", t)
      // A start not answered with one kills the app 30 seconds on.
      if (!inForeground) startOnPlaceholder()
    }
  }

  /** The quiet placeholder as the foreground service's own, for now. */
  private fun startOnPlaceholder() {
    runCatching {
      MihrabLiveActivityModule.ensureFgsChannelExists(this)
      val placeholder = androidx.core.app.NotificationCompat.Builder(this, MihrabLiveActivityModule.FGS_CHANNEL_ID)
        .setSmallIcon(R.drawable.ic_stat_prayer)
        .setSilent(true)
        .build()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        startForeground(MihrabLiveActivityModule.FGS_NOTIF_ID, placeholder, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
      } else {
        startForeground(MihrabLiveActivityModule.FGS_NOTIF_ID, placeholder)
      }
      inForeground = true
    }.onFailure { Log.w(TAG, "placeholder startForeground failed", it) }
  }

  /** The app has been left: the held-back rich notification goes up now. */
  private fun flushPendingRich() {
    if (!richPending) return
    val payload = lastPayload ?: return
    richPending = false
    postRichForeground(payload)
    // The placeholder is the service's own until the rich one has taken
    // over; cancelled at once it stayed, so a beat later.
    handler.postDelayed({
      runCatching { NotificationManagerCompat.from(this).cancel(MihrabLiveActivityModule.FGS_NOTIF_ID) }
    }, 600)
    // The ticker stood down while it was held back.
    scheduleTicker()
    Log.i(TAG, "rich notification posted on leaving the app")
  }

  /**
   * Write an advance down, whenever the card has moved on from what is
   * stored.
   *
   * THE WALK USED TO LIVE ONLY IN MEMORY. `lastPayload` is a field on this
   * service; everything that rebuilds the card from OUTSIDE it — both action
   * buttons, which re-post the moment they are pressed — reads the PERSISTED
   * payload, and that was whatever JS last wrote. Open the app at the First
   * Third, lock the phone, press the button an hour later and the card was
   * rebuilt from a payload naming an event that had already passed: it jumped
   * backwards onto a countdown running the wrong way (`-40:19`), and the
   * button went with it, aiming the override at an event nobody can be
   * alerted at any more. It also handed the headless task that event's name
   * for the title of the alert it was re-creating.
   *
   * Called from BOTH places that advance, because there are two and covering
   * one is the same bug with a smaller window. The ticker is the obvious one.
   * The other is `onStartCommand`: the exact wake alarm fires at a prayer
   * boundary and re-enters here, and in doze that is the ONLY one that runs —
   * the handler ticker is suspended, so for a phone in a pocket the alarm
   * path is the normal case and the ticker is the exception.
   *
   * Compares the instant rather than the string, and writes only when it has
   * changed, so this costs one prefs read a minute and a write a few times a
   * day.
   */
  private fun persistIfAdvanced(candidate: String) {
    runCatching {
      val next = JSONObject(candidate).optLong("nextEpochMs", 0L)
      if (next <= 0L) return
      val storedJson = MihrabLiveActivityModule.loadPayload(this)
      // The preferences hand back the same String until it is written
      // again, so a payload already read is not parsed a second time —
      // this ran every minute over a thirty-day schedule.
      val stored = if (storedJson != null && storedJson === persistedRef) {
        persistedNext
      } else {
        storedJson?.let { JSONObject(it).optLong("nextEpochMs", -1L) } ?: -1L
      }
      persistedRef = storedJson
      persistedNext = stored
      if (stored == next) return
      MihrabLiveActivityModule.savePayload(this, candidate)
      Log.i(TAG, "persisted advance: nextEpochMs $stored -> $next")
    }.onFailure { Log.w(TAG, "persist advanced payload failed", it) }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    lastStart = startId
    if (intent?.hasExtra(EXTRA_PAYLOAD) != true) return begin(intent, startId)
    val how = if (endOnceUp) START_NOT_STICKY.also { stopWithoutPayload(startId) } else begin(intent, startId)
    // Answered, and only now: until here a `stop` waits for it.
    val end = synchronized(startLock) {
      askedAt = 0L
      endOnceUp.also { endOnceUp = false }
    }
    if (!end) return how
    cancelWakeAlarm(this)
    stopSelf(startId)
    return START_NOT_STICKY
  }

  private fun begin(intent: Intent?, startId: Int): Int {
    // Payload source: a fresh push from JS (EXTRA_PAYLOAD), or — when the OS or
    // our own wake-alarm restarted us with no extra — the stored one
    // (`currentPayload`). This is what lets the exact alarm below
    // revive/advance the notification during deep sleep without the app
    // being opened.
    val incoming = intent?.getStringExtra(EXTRA_PAYLOAD)
      ?: MihrabLiveActivityModule.currentPayload(this)
    if (incoming == null) {
      stopWithoutPayload(startId)
      return START_NOT_STICKY
    }
    // Advance to the interval that is current *right now* before the first
    // paint — critical when an exact alarm woke us at a prayer boundary
    // during doze (otherwise we'd briefly repaint the just-elapsed prayer).
    val payload = recomputeFromDays(incoming)
      ?: tryAdvanceToNextPrayer(incoming)
      ?: incoming
    lastPayload = payload
    sleepingUntilWindow = false
    // The wake-alarm path. In doze this is the only advance that runs.
    persistIfAdvanced(payload)
    // Channel safety net — required on Android 8+ before startForeground.
    // The JS bridge creates them too, but the service can run independent
    // of that path (system-restarted instance after OOM, etc.).
    MihrabLiveActivityModule.ensureChannelExists(this)
    MihrabLiveActivityModule.ensureFgsChannelExists(this)

    // "Show from": not yet. Down, with an alarm for the moment it opens.
    if (MihrabLiveActivityModule.windowHides(JSONObject(payload), System.currentTimeMillis())) {
      sleepUntilWindow(payload, startId)
      return START_NOT_STICKY
    }

    // Single-notification architecture (v2.5.0): the rich ProgressStyle
    // notification IS the foreground-service notification. On this platform
    // it is still eligible for the Android 16 status-bar Live Update chip.
    //
    // NOT WHILE THE PERSON IS LOOKING AT THE APP. A promoted (Live Update)
    // notification peeks as a heads-up card the first time it is posted —
    // the platform's doing, silent or not — and after the process had been
    // killed its first post was the app's own launch: a card over the hero
    // for a few seconds, every morning. So when the rich notification is
    // not up and the app is in front, the service starts on the quiet
    // placeholder instead and posts the rich one as the app is left
    // (`MainActivity.onPause` → `appPaused`), where a Live Update coming
    // up is what the person expects. Up already (an update), or the app
    // not in front (a restart in the background, the wake alarm), it is
    // posted at once as before.
    val richUp = runCatching {
      (getSystemService(NOTIFICATION_SERVICE) as android.app.NotificationManager)
        .activeNotifications.any { it.id == MihrabLiveActivityModule.NOTIF_ID }
    }.getOrDefault(false)
    if (!richUp && MainActivity.resumed) {
      richPending = true
      startOnPlaceholder()
      Log.i(TAG, "rich notification held back: the app is in front")
    } else {
      richPending = false
      postRichForeground(payload)
    }

    scheduleTicker()
    // Wake the device at the next prayer so the countdown advances even in
    // deep sleep, when the Handler ticker (uptime-based) is suspended.
    scheduleWakeAlarm(payload)
    // And, with the screen off, at the next minute: the always-on display
    // shows the hours and minutes as text, which only moves when re-posted.
    scheduleMinuteAlarm()
    // START_STICKY so the system restarts the service if the OS kills it
    // for memory. That restart has no extra, and draws from the stored
    // payload — the shared one adapted for that minute, else the last one
    // shown (`MihrabLiveActivityModule.currentPayload`).
    return START_STICKY
  }

  /**
   * Started with nothing to draw: the feature was turned off, or nothing is
   * ahead, and the wake alarm or the system started this anyway.
   *
   * A service started with `startForegroundService` MUST reach
   * `startForeground` before it stops: the system kills the app otherwise
   * (ForegroundServiceDidNotStartInTimeException), and stopping first counts
   * as not reaching it. So: a silent placeholder, then down, and the alarm
   * that may have started us is cancelled so it does not do it again.
   */
  private fun stopWithoutPayload(startId: Int) {
    Log.i(TAG, "started with no payload to draw; stopping")
    runCatching {
      MihrabLiveActivityModule.ensureFgsChannelExists(this)
      val placeholder = androidx.core.app.NotificationCompat.Builder(this, MihrabLiveActivityModule.FGS_CHANNEL_ID)
        .setSmallIcon(R.drawable.ic_stat_prayer)
        .setSilent(true)
        .build()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        startForeground(MihrabLiveActivityModule.FGS_NOTIF_ID, placeholder, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
      } else {
        startForeground(MihrabLiveActivityModule.FGS_NOTIF_ID, placeholder)
      }
    }.onFailure { Log.w(TAG, "placeholder startForeground failed", it) }
    cancelWakeAlarm(this)
    stopSelf(startId)
  }

  /**
   * Out of sight until the "show from" window opens (`windowOpensAt`).
   *
   * The service stops rather than sitting on a hidden notification: a
   * foreground service always has one, and even the quietest shows in the
   * shade and in the system's "running in background" list. So the rich
   * notification comes down, an exact alarm is armed for the moment the
   * window opens — the prayer's own wake alarm, after which a service may
   * be started from the background (`alarm`) — and the
   * service ends. A service started with `startForegroundService` must reach
   * `startForeground` before it stops, hence the placeholder first.
   *
   * `onDestroy` leaves the window alarm armed when it sees this flag;
   * turning the feature off goes through `takeDown`, which cancels it.
   */
  internal fun sleepUntilWindow(payload: String, startId: Int?) {
    val opens = runCatching { MihrabLiveActivityModule.windowOpensAt(JSONObject(payload)) }.getOrDefault(0L)
    Log.i(TAG, "out of sight until the window opens at $opens")
    sleepingUntilWindow = true
    richPending = false
    ticker?.let { handler.removeCallbacks(it) }
    ticker = null
    // Already up (the card's "Now" moment ending, or the app sending a
    // payload to a running service): down with what is showing. The
    // placeholder only for a fresh start, which must reach startForeground —
    // and it is seen: Android raises a foreground service's channel to at
    // least LOW, so "Prayer countdown (system)" flashed in the shade and the
    // status bar each time (reported 13 Nov 2026). Fresh starts out of the
    // window are avoided where they come from (`hideUntilWindow`).
    if (inForeground) {
      runCatching { stopForeground(Service.STOP_FOREGROUND_REMOVE) }
      inForeground = false
    } else {
      startOnPlaceholder()
    }
    runCatching { NotificationManagerCompat.from(this).cancel(MihrabLiveActivityModule.NOTIF_ID) }
    runCatching {
      val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
      am.cancel(minuteAlarmPendingIntent(this))
      if (opens > System.currentTimeMillis()) armAt(am, opens, wakeAlarmPendingIntent(this))
    }.onFailure { Log.w(TAG, "arming the window alarm failed", it) }
    stopSelf(startId ?: lastStart)
  }

  /** Re-post the notification once a minute so the progress bar /
   *  chronometer advance. The Notification's own chronometer ticks
   *  every second on its own via setUsesChronometer(true); the progress
   *  bar is what needs a fresh post.
   *
   *  Auto-advance: if the current `nextEpochMs` has passed (i.e. the
   *  prayer time has been reached), the ticker advances to the next
   *  prayer in `rows[]` so the notification updates without the user
   *  needing to open the app. */
  private fun scheduleTicker() {
    ticker?.let { handler.removeCallbacks(it) }
    val tick = Runnable {
      val payload = lastPayload
      if (payload != null) {
        // Recompute the current prayer interval from the absolute, dated
        // multi-day schedule (`days[]`) when present — this rolls the
        // countdown onto the correct day's times (including the overnight
        // Isha→Fajr interval) without the app being reopened, which is the
        // fix for the times going stale after ~24h. When no `days[]` is
        // present (older payloads), fall back to the single-day HH:MM advance.
        // Past the last of the days it holds: those after them, from the stored
        // payload (`currentPayload`), or the card is taken down — the last
        // day's times drawn again tomorrow would be a wrong minute.
        val dated = MihrabLiveActivityModule.hasDatedDays(this)
        val advancedPayload = recomputeFromDays(payload)
          ?: if (dated) MihrabLiveActivityModule.currentPayload(this) else tryAdvanceToNextPrayer(payload)
        if (dated && advancedPayload == null) {
          MihrabLiveActivityModule.takeDown(this)
          return@Runnable
        }
        val currentPayload = if (advancedPayload != null) {
          lastPayload = advancedPayload
          advancedPayload
        } else {
          payload
        }
        try {
          // Held back while the app is in front: nothing to re-post yet.
          if (richPending) return@Runnable
          // The prayer has come in and the card has had its "Now" moment:
          // out of sight until the next window.
          if (MihrabLiveActivityModule.windowHides(JSONObject(currentPayload), System.currentTimeMillis())) {
            sleepUntilWindow(currentPayload, null)
            return@Runnable
          }
          val notif = build(currentPayload)
          NotificationManagerCompat.from(this)
            .notify(MihrabLiveActivityModule.NOTIF_ID, notif)
          // Keep the wake alarm aligned with the next prayer, but only re-arm
          // it when that prayer actually changes (not every 1s screen-on tick).
          val nextEpoch = JSONObject(currentPayload).optLong("nextEpochMs", 0L)
          if (nextEpoch != lastAlarmEpoch) {
            lastAlarmEpoch = nextEpoch
            scheduleWakeAlarm(currentPayload)
          }
          // Outside that branch on purpose. `lastAlarmEpoch` is a field, so
          // it says "changed since THIS service instance last looked" — and
          // the alarm path above can have advanced and set it already, which
          // would leave the tick with nothing to do and the write unmade.
          // What decides here is the stored payload itself.
          persistIfAdvanced(currentPayload)
        } catch (t: Throwable) {
          Log.w(TAG, "ticker re-post failed", t)
        }
      }
      // Self-rescheduling tick, while it is still the current one — and
      // only while the screen is on. With it off the ambient alarm
      // (`scheduleMinuteAlarm`) is the one re-post: when the CPU happened
      // to be awake, both used to fire for the same change and post twice.
      val next = ticker
      if (next != null && screenOn) handler.postDelayed(next, tickDelay())
    }
    ticker = tick
    if (screenOn) handler.postDelayed(tick, tickDelay())
  }

  /**
   * How long until the card next needs building, screen on.
   *
   * A minute, for a card with a bar: the bar's position is the app's to
   * move. The countdown card on Android 17 has none — a MetricStyle whose
   * countdown the system ticks — and between events not one character of
   * it changes, yet it was rebuilt and re-posted every minute the screen
   * was on, sixty binder calls and sixty re-layouts of the card an hour
   * to draw the same thing. That card (`selfTicking`) now waits for what
   * does change it: the prayer coming in, and the end of the "Now" moment
   * after it. A change of setting, of the alert override, of the system's
   * colours or of the clock re-posts on its own path, as before.
   *
   * Capped at a quarter of an hour: four posts an hour instead of sixty,
   * and anything this has not thought of is put right within that.
   */
  private fun tickDelay(): Long {
    if (!selfTicking) return TICK_MS
    val p = lastPayload?.let { runCatching { JSONObject(it) }.getOrNull() } ?: return TICK_MS
    val now = System.currentTimeMillis()
    val next = p.optLong("nextEpochMs", 0L)
    val prev = p.optLong("prevEpochMs", 0L)
    var at = if (next > now) next + 1000L else now + TICK_MS
    if (prev > 0L && now - prev in 0 until ARRIVED_MS) at = minOf(at, prev + ARRIVED_MS + 500L)
    return (at - now).coerceIn(1000L, SELF_TICKING_MAX_MS)
  }

  /**
   * A row's instant on `dateKey`, from its minutes (step 1.7) — the adapter
   * writes them, 1440 and past for a night mark after midnight — through
   * `WallClock`, which also takes the earlier instant on the night the
   * clocks go back. 0 without a time.
   */
  private fun epochOfRow(dateKey: String, row: JSONObject): Long {
    val minutes = WidgetPayloadV1.minutesOf(row) ?: return 0L
    return WallClock.epochMs(dateKey, minutes) ?: 0L
  }

  /** The first instant after `referenceMs` at `minutes` past a midnight: today's, or tomorrow's. */
  private fun nextEpochFor(minutes: Int, referenceMs: Long): Long {
    // A night mark after midnight carries 1440 and more; as a time of day it
    // is the same clock reading, and which day's is decided below. Unfolded,
    // it skipped tonight's occurrence and landed two days out.
    val m = Math.floorMod(minutes, WallClock.MINUTES_PER_DAY)
    val key = WallClock.dateKey(referenceMs)
    val today = WallClock.epochMs(key, m) ?: return 0L
    if (today > referenceMs) return today
    return WallClock.epochMs(key, m + WallClock.MINUTES_PER_DAY) ?: 0L
  }

  /**
   * Recompute the current prayer interval from the multi-day `days[]`
   * schedule. Builds a chronological, absolutely-dated list of every event
   * (the five salāh, Sunrise, and the night marks the user turned on, across
   * all supplied days), then picks the next event after `now` and the most
   * recent event at/before `now`. This is what lets the Live Activity advance
   * to the correct day's times — and render the correct overnight Isha→Fajr
   * progress — without the app being reopened.
   *
   * Returns an updated payload JSON, or null when there is no `days[]` data or
   * no future event remains in the window (caller then falls back to the
   * single-day HH:MM advance).
   */
  private fun recomputeFromDays(payload: String): String? {
    return try {
      val p = JSONObject(payload)
      val days = p.optJSONArray("days") ?: return null
      if (days.length() == 0) return null

      data class Ev(
        val epoch: Long,
        val key: String,
        val name: String,
        /** CANONICAL 24-hour `HH:mm` — text only; the instant is `epoch`. */
        val time: String,
        /** The same instant as the user reads it (issue #18). */
        val display: String,
        val dateKey: String,
      )
      val events = mutableListOf<Ev>()
      for (i in 0 until days.length()) {
        val day = days.optJSONObject(i) ?: continue
        val dateKey = day.optString("dateKey")
        if (dateKey.isEmpty()) continue
        day.optJSONArray("rows")?.let { rows ->
          for (j in 0 until rows.length()) {
            val r = rows.optJSONObject(j) ?: continue
            val t = r.optString("time")
            val e = epochOfRow(dateKey, r)
            if (e > 0L) {
              events.add(
                Ev(e, r.optString("key"), r.optString("name"), t, drawn(r, t), dateKey),
              )
            }
          }
        }
        day.optJSONObject("sunriseRow")?.let { sr ->
          val t = sr.optString("time")
          val e = epochOfRow(dateKey, sr)
          if (e > 0L) {
            events.add(
              Ev(
                e,
                sr.optString("key", "Sunrise"),
                sr.optString("name", "Sunrise"),
                t,
                drawn(sr, t),
                dateKey,
              ),
            )
          }
        }
        // The night marks the user turned on — First Third, Islamic Midnight,
        // the Last Third. They are only ever in the payload BECAUSE they were
        // enabled, and a toggle that means "tell me about the Last Third"
        // means this card counts down to it like anything else. Left out, the
        // ticker could neither land on one nor step off it: the card sat on a
        // time that had passed until the app was opened, which is exactly how
        // the First Third → Fajr hand-over was reported.
        day.optJSONArray("extraRows")?.let { extra ->
          for (j in 0 until extra.length()) {
            val r = extra.optJSONObject(j) ?: continue
            val t = r.optString("time")
            val e = epochOfRow(dateKey, r)
            if (e > 0L) {
              events.add(
                Ev(e, r.optString("key"), r.optString("name"), t, drawn(r, t), dateKey),
              )
            }
          }
        }
      }
      if (events.isEmpty()) return null
      events.sortBy { it.epoch }

      val now = System.currentTimeMillis()
      val next = events.firstOrNull { it.epoch > now } ?: return null
      val prev = events.lastOrNull { it.epoch <= now }

      val updated = JSONObject(payload)
      updated.put("nextEpochMs", next.epoch)
      if (prev != null) updated.put("prevEpochMs", prev.epoch)
      updated.put("nextKey", next.key)
      updated.put("nextLabel", next.name)
      updated.put("nextTime", next.time)
      updated.put("nextTimeDisplay", next.display)
      updated.put("title", "${next.name} · ${next.display}")
      // NOTHING TO CLEAR HERE ANY MORE. This used to switch off a payload
      // flag when the walk stepped onto Sunrise or a night mark, because the
      // action was a "Mute next adhan" button that JS had enabled for
      // whatever was next at sync time, and a hop it knew nothing about
      // could leave that button pointed at a time that must never sound the
      // adhan. The button is a three-way alert-mode control now and the
      // guard travels with the row instead: the modes an event may hold are
      // decided from its own key, on every build, by
      // LiveActivityAlertModes.modesFor. A hop cannot outrun that.

      // Swap the displayed prayer list to the day currently in progress so any
      // list rendering (and the notifee fallback path) reflects today's times.
      val currentDateKey = prev?.dateKey ?: next.dateKey
      for (i in 0 until days.length()) {
        val day = days.optJSONObject(i) ?: continue
        if (day.optString("dateKey") == currentDateKey) {
          day.optJSONArray("rows")?.let { updated.put("rows", it) }
          day.optJSONObject("sunriseRow")?.let { updated.put("sunriseRow", it) }
          day.optJSONArray("extraRows")?.let { updated.put("extraRows", it) }
          break
        }
      }

      // The Hijri date of the day the NEXT prayer falls on, as the app sends
      // it (`liveActivityAndroidPayload`) and as Today's date bar shows it.
      // It was the civil date: after Isha, with Today already on tomorrow
      // ("21 Ramadan"), the card said "Subh · 20 Ramadan" beside tomorrow's
      // Subh. Between midnight and Fajr the next prayer is today's, so the
      // date is today's — what the civil date was there for.
      // The day's key comes from the payload itself, never from a Calendar:
      // a Thai phone wrote 2569 and an Arabic one Arabic-Indic digits.
      val nowDateKey = next.dateKey
      // UNLESS THE READER SET THE DATE TO CHANGE AT MAGHRIB (`hijriFromMaghrib`,
      // Settings → Calendar & Ramadan). Then, while the Maghrib that last
      // passed is on the same card as the next event — ʿIshāʾ or the First
      // Third still ahead, even past midnight — the date is the day AFTER
      // that card's. Once the next event is on a later card (Fajr, the small
      // hours' night marks, an Imsak the evening before) that card's own
      // date is already the night's, and nothing is added. Found without
      // this, the first time the feature was run: the adapter's answer
      // (`LiveActivityV1`) was right and this walk put the civil day's back.
      val turned =
        p.optBoolean("hijriFromMaghrib", false) &&
          events.lastOrNull { it.key == "Maghrib" && it.epoch <= now }?.dateKey == nowDateKey
      var hijriAt = -1
      for (i in 0 until days.length()) {
        if (days.optJSONObject(i)?.optString("dateKey") == nowDateKey) {
          hijriAt = if (turned) i + 1 else i
          break
        }
      }
      if (hijriAt >= 0) {
        val dayHijri = days.optJSONObject(hijriAt)?.optString("hijriLabel", "") ?: ""
        // Turned onto a day the payload does not carry: no date, not a wrong one.
        if (dayHijri.isNotEmpty() || turned) updated.put("hijriLabel", dayHijri)
      }
      updated.toString()
    } catch (t: Throwable) {
      Log.w(TAG, "recomputeFromDays failed", t)
      null
    }
  }

  // A THIRD COPY OF "which of these is not a prayer" used to live here, for
  // the flag the two walks above no longer clear. Three copies of one list is
  // how the First Third came to be missing from one of them — the evening
  // mark was, for a while, the single event an auto-advance could still hand
  // the adhan. There are two copies now, LiveActivityAlertModes.kt and
  // src/types/prayer.ts, and a test holds them to each other.

  /**
   * If `nextEpochMs` in the cached payload has passed, find the next event
   * still ahead — across the five salāh, Sunrise and whichever night marks
   * the user turned on — and return an updated payload JSON string. Returns
   * null when no advance is needed or when nothing in the payload resolves
   * to a time at all.
   *
   * This is the fallback for payloads with no dated `days[]`; the ticker
   * prefers `recomputeFromDays`, which knows which day each time belongs to.
   */
  private fun tryAdvanceToNextPrayer(payload: String): String? {
    return try {
      val p = org.json.JSONObject(payload)
      val now = System.currentTimeMillis()
      val nextEpochMs = p.optLong("nextEpochMs", 0L)

      // Not yet time to advance — current prayer is still in the future.
      if (nextEpochMs > 0L && now < nextEpochMs) return null

      val rows = p.optJSONArray("rows") ?: return null
      val currentKey = p.optString("nextKey", "")

      // Collect rows into an ordered list.
      data class Row(
        val key: String,
        val name: String,
        /** CANONICAL 24-hour `HH:mm` — text only now. */
        val time: String,
        /** The same instant as the user reads it (issue #18). */
        val display: String,
        /** Minutes after midnight — what the walk places it by (step 1.7). */
        val minutes: Int?,
      )
      val rowList = mutableListOf<Row>()
      for (i in 0 until rows.length()) {
        val r = rows.getJSONObject(i)
        val t = r.optString("time")
        rowList.add(Row(r.optString("key"), r.optString("name"), t, drawn(r, t), WidgetPayloadV1.minutesOf(r)))
      }
      if (rowList.isEmpty()) return null

      // Sunrise and the enabled night marks are events like any other here.
      // They live outside `rows` in the payload only because the card draws
      // them differently; a walk that leaves them out cannot land on one, and
      // — worse — cannot step OFF one either, which left the card sitting on
      // a First Third that had already passed until the app was opened.
      p.optJSONObject("sunriseRow")?.let { sr ->
        val t = sr.optString("time", "")
        if (t.isNotEmpty()) {
          rowList.add(
            Row(
              sr.optString("key", "Sunrise"),
              sr.optString("name", "Sunrise"),
              t,
              drawn(sr, t),
              WidgetPayloadV1.minutesOf(sr),
            ),
          )
        }
      }
      p.optJSONArray("extraRows")?.let { extra ->
        for (i in 0 until extra.length()) {
          val r = extra.optJSONObject(i) ?: continue
          val t = r.optString("time", "")
          if (t.isNotEmpty()) {
            rowList.add(Row(r.optString("key"), r.optString("name"), t, drawn(r, t), WidgetPayloadV1.minutesOf(r)))
          }
        }
      }

      // The next event is the earliest one still ahead, not the next one in
      // the list. Display order is not the clock: Islamic Midnight and the
      // Last Third are drawn after Isha and belong to the small hours, the
      // First Third is drawn last and falls that same evening. And because
      // `nextEpochFor` rolls a time that has already passed forward a day,
      // "earliest still ahead" wraps onto tomorrow on its own — the walk no
      // longer freezes after Isha waiting for a Fajr special case.
      val next = rowList
        .mapNotNull { r -> r.minutes?.let { r to nextEpochFor(it, now) } }
        .filter { it.second > now }
        .minByOrNull { it.second }

      if (next != null) {
        val (row, epochMs) = next
        val updated = org.json.JSONObject(payload)
        updated.put("prevEpochMs", nextEpochMs)
        updated.put("nextEpochMs", epochMs)
        updated.put("nextKey", row.key)
        updated.put("nextLabel", row.name)
        updated.put("nextTime", row.time)
        updated.put("nextTimeDisplay", row.display)
        updated.put("title", "${row.name} · ${row.display}")
        // Same as the `days[]` walk above: the flag this used to clear is
        // gone, and the guard it stood for now travels on the row.
        Log.i(TAG, "Auto-advance: $currentKey → ${row.key} @ ${row.time} (epoch=$epochMs)")
        return updated.toString()
      }

      Log.i(TAG, "Auto-advance: nothing ahead of $currentKey — freezing")
      null
    } catch (t: Throwable) {
      Log.w(TAG, "tryAdvanceToNextPrayer failed", t)
      null
    }
  }

  /**
   * What a row should be DRAWN as — issue #18.
   *
   * Rows carry both: `time` is canonical 24-hour `HH:mm` (text only since
   * step 1.7 — the walks place a row by its minutes), and `display` is the
   * same instant written
   * the way the user reads a clock. Payloads from app builds before the
   * setting existed have no `display`, so the canonical string stands in.
   */
  private fun drawn(o: org.json.JSONObject, fallback: String): String =
    o.optString("display", "").ifEmpty { fallback }


  /** Build the notification fresh on each tick so the progress bar
   *  value reflects the current wall clock. Delegates to the module's
   *  static builder so the same code path is used as when JS posts
   *  the initial notification. */
  private fun build(payload: String): Notification {
    val o = JSONObject(payload)
    // No baked-in seconds, ever: the platform draws them — a chronometer
    // counting down to `nextEpochMs` (Android 16) or a system-ticked
    // TimeDifference metric (Android 17) — so the text this builds only has
    // to survive until the next tick.
    // Screen off: no chronometer (it freezes on the always-on display), the
    // hours and minutes as text instead. See `ambientCountdown`.
    o.put("ambient", !screenOn)
    val notif = MihrabLiveActivityModule.buildNotificationFromPayload(this, o)
    selfTicking = notif.extras?.getBoolean(MihrabLiveActivityModule.EXTRA_SELF_TICKING, false) == true
    return notif
  }

  /**
   * Tick cadence, screen on: once a minute. (Screen off there is no tick;
   * see `untilAmbientChange`.)
   *
   * It used to be once a SECOND while the screen was interactive, because
   * the H:MM:SS countdown was a string this service formatted and the only
   * way to advance it was to build and post the whole notification again.
   * That is 3600 posts an hour, each one parsing a thirty-day payload three
   * times, rebuilding a ProgressStyle and making a binder call into
   * NotificationManagerService — and it ran whenever the screen was on,
   * whether or not the app was in front, for as long as the feature was
   * enabled (audit, docs/design/background-power.md, 2026-08-24).
   *
   * The platform will animate a countdown for free. So the seconds are the
   * platform's job, and this ticker only exists for the things that really
   * do need rebuilding: the progress bar's position, which crawls across a
   * multi-hour interval, and the rollover onto the next prayer. A minute is
   * finer than either needs.
   */
  /**
   * With the screen off the card's text changes only at a few instants, and
   * the service wakes the phone for exactly those (`formatAmbient`):
   *
   *  - an hour or more left, it says the whole hours ("2h+"), so the next
   *    change is when the time left drops under the next whole hour — one
   *    wake an hour for most of the night, where this used to be one a
   *    minute all night long (the cost the background-power audit set out
   *    to avoid);
   *  - under an hour, it says the minutes ("42:--"), and the next change is
   *    the next whole minute.
   */
  private fun untilAmbientChange(): Long {
    val now = System.currentTimeMillis()
    // Just after a prayer the card says "<prayer> · Now" for 90 s
    // (`justArrived` in the builder). The next change of the countdown can
    // be an hour away, and the "Now" stayed on the always-on display all
    // that time; wake when it is due to go.
    val prev = lastPayload?.let { runCatching { JSONObject(it).optLong("prevEpochMs", 0L) }.getOrNull() } ?: 0L
    if (prev > 0L && now - prev in 0 until ARRIVED_MS) return prev + ARRIVED_MS - now + 500L
    val next = lastPayload?.let { runCatching { JSONObject(it).optLong("nextEpochMs", 0L) }.getOrNull() } ?: 0L
    val left = next - now
    if (left <= 0) return 60_000L + 500L
    val step = if (left >= 3_600_000L) 3_600_000L else 60_000L
    val into = left % step
    return (if (into == 0L) step else into) + 500L
  }

  /**
   * The ambient re-post, when the phone sleeps. The Handler ticker runs on
   * uptime and stops while the CPU does, which on the always-on display is
   * most of the time; this alarm comes at the next change of
   * the card's text (`untilAmbientChange`), and `onAlarm` re-posts from
   * the stored payload and arms the next one. Only with the screen off: with
   * it on the chronometer ticks by itself.
   *
   * In deep Doze Android allows an app's allow-while-idle alarms only about
   * once every nine minutes, so in the last hour before a prayer the minutes
   * on the always-on display can run up to ~9 minutes behind there. The
   * prayer's own wake alarm (`scheduleWakeAlarm`) still rolls the card over
   * on time; and it never shows a frozen second.
   */
  private fun scheduleMinuteAlarm() {
    runCatching {
      val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
      val pi = minuteAlarmPendingIntent(this)
      if (screenOn || lastPayload == null) {
        am.cancel(pi)
        return
      }
      armAt(am, System.currentTimeMillis() + untilAmbientChange(), pi)
    }.onFailure { Log.w(TAG, "scheduleMinuteAlarm failed", it) }
  }

  /**
   * Schedule an exact, wake-the-device alarm at the next prayer instant. The
   * Handler ticker (SystemClock.uptimeMillis based) is suspended while the
   * device sleeps, so without this the countdown/progress would freeze
   * overnight until the screen next turned on. The alarm (`alarm`) draws from
   * the stored payload as it stands then, so the notification rolls over
   * exactly when a prayer passes.
   */
  private fun scheduleWakeAlarm(payload: String) {
    try {
      val nextEpochMs = JSONObject(payload).optLong("nextEpochMs", 0L)
      val now = System.currentTimeMillis()
      if (nextEpochMs <= now) return
      val am = getSystemService(Context.ALARM_SERVICE) as AlarmManager
      armAt(am, nextEpochMs + 1000L, wakeAlarmPendingIntent(this))
    } catch (t: Throwable) {
      Log.w(TAG, "scheduleWakeAlarm failed", t)
    }
  }

  override fun onDestroy() {
    super.onDestroy()
    if (running === this) running = null
    runCatching { unregisterReceiver(screenReceiver) }
    // Asleep until the window opens: the alarm for that moment is the way back.
    if (!sleepingUntilWindow) cancelWakeAlarm(this)
    ticker?.let { handler.removeCallbacks(it) }
    ticker = null
    runCatching {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        stopForeground(STOP_FOREGROUND_REMOVE)
      } else {
        @Suppress("DEPRECATION")
        stopForeground(true)
      }
    }
    runCatching {
      NotificationManagerCompat.from(this).cancel(MihrabLiveActivityModule.NOTIF_ID)
    }
    Log.i(TAG, "onDestroy — service stopped, both notifications cancelled")
  }

  override fun onBind(intent: Intent?): IBinder? = null

  companion object {
    const val TAG = "MihrabLiveActivitySvc"
    /** The running instance, for `appPaused`. */
    @Volatile private var running: MihrabLiveActivityService? = null

    /**
     * The card is to stay out of sight: take it down and arm the alarm for the
     * moment the window opens — WITHOUT starting the service. Starting it
     * would have to put a notification up (`startForeground`) only to take it
     * straight down again, and that one is seen. A running instance goes out
     * of sight itself; otherwise the card and the minute alarm are cleared
     * and the window alarm, the service's own restart, is armed.
     */
    fun hideUntilWindow(context: Context, payload: String) {
      val instance = running
      if (instance != null) {
        Handler(Looper.getMainLooper()).post { instance.sleepUntilWindow(payload, null) }
        return
      }
      val opens = runCatching { MihrabLiveActivityModule.windowOpensAt(org.json.JSONObject(payload)) }.getOrDefault(0L)
      runCatching { NotificationManagerCompat.from(context).cancel(MihrabLiveActivityModule.NOTIF_ID) }
      runCatching {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        am.cancel(minuteAlarmPendingIntent(context))
        if (opens > System.currentTimeMillis()) armAt(am, opens, wakeAlarmPendingIntent(context))
      }.onFailure { Log.w(TAG, "arming the window alarm failed", it) }
      Log.i(TAG, "out of sight until $opens, without a service start")
    }

    /** The card drawn from this payload now, by the instance that has it up; out of sight, its window is set anew. */
    fun redraw(context: Context, payload: String) {
      if (MihrabLiveActivityModule.windowHides(JSONObject(payload), System.currentTimeMillis())) {
        hideUntilWindow(context, payload)
        return
      }
      val instance = running
      if (instance != null) Handler(Looper.getMainLooper()).post { instance.take(payload) }
      else start(context, payload)
    }

    private val startLock = Any()
    /** When a start was asked for that `onStartCommand` is not through with yet; 0: none. */
    @Volatile private var askedAt = 0L
    @Volatile private var endOnceUp = false

    /** Every start of the service is here: `stop` has to know of one on its way. Refused in the background, it throws. */
    fun start(context: Context, payload: String) {
      synchronized(startLock) {
        endOnceUp = false
        askedAt = SystemClock.elapsedRealtime()
      }
      try {
        androidx.core.content.ContextCompat.startForegroundService(
          context, Intent(context, MihrabLiveActivityService::class.java).putExtra(EXTRA_PAYLOAD, payload),
        )
      } catch (t: Throwable) {
        askedAt = 0L
        throw t
      }
    }

    /**
     * Stopped before it has answered its start with a notification, a service
     * takes the app down with it: switched on and off again at once, or two
     * payloads close together, the second with nothing ahead. So one still on
     * its way is told, and stops as soon as it is up.
     */
    fun stop(context: Context) = synchronized(startLock) {
      val asked = askedAt
      if (asked != 0L && SystemClock.elapsedRealtime() - asked < START_MS) endOnceUp = true
      else context.stopService(Intent(context, MihrabLiveActivityService::class.java))
      Unit
    }
    /** How long the system waits for that answer; an older start is not coming. */
    private const val START_MS = 30_000L

    /** MainActivity.onPause: a rich notification held back while the app was in front goes up. */
    fun appPaused() {
      running?.flushPendingRich()
    }
    const val EXTRA_PAYLOAD = "payload"
    /** Request code for the deep-sleep wake alarm (distinct from the widget's
     *  alarm request codes in PrayerWidgetProvider). */
    const val ALARM_REQUEST_CODE = 0xA1B4
    /** Request code for the screen-off minute re-post. */
    const val MINUTE_ALARM_REQUEST_CODE = 0xA1B5
    /**
     * Tick cadence, screen on or off. The seconds are drawn by the platform
     * (chronometer / TimeDifference metric); this only moves the progress bar
     * and rolls onto the next prayer. See `tickInterval`.
     */
    const val TICK_MS = 60_000L
    /** The longest a card that keeps itself current goes without a re-post (`tickDelay`). */
    const val SELF_TICKING_MAX_MS = 15 * 60_000L
    /** How long the card says "<prayer> · Now" after a prayer — the builder's `justArrived`. */
    const val ARRIVED_MS = 90_000L

    /**
     * An alarm of the card's has gone off (`LiveActivityAlarmReceiver`).
     *
     * THE ALARMS STARTED THE SERVICE ITSELF, and that killed the app on some
     * phones: `startForegroundService` gives the process 30 seconds to put
     * its notification up from the moment the SYSTEM starts it, and a phone
     * that keeps an app frozen in the background (reported from a Samsung,
     * 30 Dec 2026, at the opening of a "show from" window) lets them run out
     * before one line of ours has run. A broadcast has no such promise in it:
     * by the time this is called the process is awake, and only then is the
     * service started. And mostly it is not: the card that is up is redrawn
     * by the instance that has it, and one that is to stay out of sight
     * needs no start at all.
     */
    fun alarm(context: Context) {
      val payload = MihrabLiveActivityModule.currentPayload(context)
      if (payload == null) {
        MihrabLiveActivityModule.takeDown(context)
        return
      }
      val instance = running?.takeIf { it.inForeground }
      if (instance != null) {
        instance.onAlarm(payload)
        return
      }
      if (MihrabLiveActivityModule.windowHides(JSONObject(payload), System.currentTimeMillis())) {
        hideUntilWindow(context, payload)
        return
      }
      try {
        start(context, payload)
      } catch (e: IllegalStateException) {
        // Without exact alarms Android lets no service start from here. The
        // card alone, then, and the alarm that moves it on or takes it down.
        Log.w(TAG, "alarm: the service was refused; the card alone", e)
        runCatching {
          val p = JSONObject(payload)
          NotificationManagerCompat.from(context)
            .notify(MihrabLiveActivityModule.NOTIF_ID, MihrabLiveActivityModule.buildNotificationFromPayload(context, p))
          val now = System.currentTimeMillis()
          val arrived = p.optLong("prevEpochMs", 0L) + ARRIVED_MS + 500L
          val next = p.optLong("nextEpochMs", 0L) + 1000L
          val at = if (arrived > now) minOf(arrived, next) else next
          if (at > now) armAt(context.getSystemService(Context.ALARM_SERVICE) as AlarmManager, at, wakeAlarmPendingIntent(context))
        }.onFailure { Log.w(TAG, "alarm: the card alone failed", it) }
      }
    }

    /** To the millisecond and through Doze; as near as it is let without the exact-alarm permission. */
    private fun armAt(am: AlarmManager, at: Long, pi: PendingIntent) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !am.canScheduleExactAlarms()) {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
      } else {
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi)
      }
    }

    /** What the deep-sleep alarm sends: `LiveActivityAlarmReceiver`, and so `alarm`. */
    fun wakeAlarmPendingIntent(context: Context): PendingIntent = alarmIntent(context, ALARM_REQUEST_CODE)

    /** The same under its own request code, so the two never replace each other. */
    fun minuteAlarmPendingIntent(context: Context): PendingIntent = alarmIntent(context, MINUTE_ALARM_REQUEST_CODE)

    private fun alarmIntent(context: Context, code: Int): PendingIntent = PendingIntent.getBroadcast(
      context, code,
      Intent(context, LiveActivityAlarmReceiver::class.java),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    /**
     * Cancel the deep-sleep wake alarm. A companion function so turning the
     * feature off can cancel it without a live service: `stopService` on a
     * service that is not running reaches no `onDestroy`, and an alarm left
     * armed would later start one with nothing to draw.
     */
    fun cancelWakeAlarm(context: Context) {
      runCatching {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        am.cancel(wakeAlarmPendingIntent(context))
        // The screen-off minute re-post too, or it starts a service with
        // nothing to draw a minute after the feature was turned off.
        am.cancel(minuteAlarmPendingIntent(context))
      }.onFailure { Log.w(TAG, "cancel wake alarm failed", it) }
    }
  }
}
