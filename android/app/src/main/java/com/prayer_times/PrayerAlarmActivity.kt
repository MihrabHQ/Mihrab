package com.prayer_times

import android.app.Activity
import android.app.AlarmManager
import android.app.KeyguardManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.media.MediaMetadataRetriever
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationManagerCompat
import androidx.core.widget.TextViewCompat
import com.facebook.react.HeadlessJsTaskService

/**
 * The full-screen prayer alert — issue #63.
 *
 * Android raises this over the lock screen when a prayer alert that carries a
 * full-screen intent is posted while the phone is locked or its screen is off
 * (with the phone in hand and unlocked, Android shows the ordinary heads-up
 * instead — that is the platform's rule, not ours). Notifee launches it with
 * the posted notification's bundle under the "notification" extra.
 *
 * NATIVE, NOT A REACT SCREEN, on purpose:
 *
 *  - It must draw the moment the alarm fires, including with the app's process
 *    dead. A React screen would boot the whole JS bundle first.
 *  - It is shown OVER THE KEYGUARD. A React screen would be the app itself,
 *    and one tap from there is the journal of a phone nobody has unlocked.
 *    This activity has its own task, shows four lines and three buttons, and
 *    reaches the app only through its mark, once the phone is unlocked.
 *
 * Everything it prints was translated by JS when the alert was scheduled and
 * travels in the notification's data (`fs*` keys), so it speaks the app's
 * language rather than the system's, with no i18n of its own.
 *
 * The sound is the notification channel's, exactly as without this screen.
 * Stopping is therefore cancelling the notification. Snooze and Log are the
 * same JS code the notification's own buttons run, reached through
 * [PrayerAlarmHeadlessService] so they work with the app closed.
 */
class PrayerAlarmActivity : Activity() {
  private val handler = Handler(Looper.getMainLooper())
  private var notificationId: String? = null

  /**
   * The screen lives as long as its notification does. Stopped from the shade,
   * logged from a watch, timed out at the next prayer: the alert is gone, and a
   * screen still asking about it would be the app contradicting itself.
   */
  private val watchNotification = object : Runnable {
    override fun run() {
      if (!isNotificationPosted()) {
        finish()
        return
      }
      handler.postDelayed(this, WATCH_INTERVAL_MS)
    }
  }

  private val giveUp = Runnable { finish() }

  /**
   * How long the page stays, and how much of that it is lit (AlarmStay.kt).
   * By the clock that runs on while the phone sleeps: a handler's own time
   * stands still then, and most of the wait is spent asleep.
   */
  private var shownAt = 0L
  private var stayUntil = 0L
  private var litUntil = 0L
  private val goDark = Runnable { keepLit(false) }
  /** Takes the page away on a sleeping phone; it wakes nothing up for that. */
  private val timeIsUp = AlarmManager.OnAlarmListener { finish() }

  /**
   * Re-decides which snoozes are still offered, set by `buildView` when the
   * alert knows when its prayer ends. The screen can sit there for minutes,
   * and an option that fitted when it rang may not now.
   */
  private var refreshSnooze: (() -> Unit)? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    shownAt = savedInstanceState?.getLong(SHOWN_AT) ?: 0L
    showOverLockScreen()
    bind(intent)
  }

  override fun onSaveInstanceState(outState: Bundle) {
    super.onSaveInstanceState(outState)
    outState.putLong(SHOWN_AT, shownAt)
  }

  /** Shown again, the phone woken: is the alert still there, and still wanted? */
  override fun onStart() {
    super.onStart()
    if (stayUntil != 0L) watch()
  }

  /** The phone went dark: nothing is looked at every few seconds until it is woken. */
  override fun onStop() {
    handler.removeCallbacksAndMessages(null)
    super.onStop()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    shownAt = 0L
    showOverLockScreen()
    bind(intent)
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    alarms().cancel(timeIsUp)
    super.onDestroy()
  }

  /** Back is "stop", as on an alarm clock: the screen going away means quiet. */
  @Deprecated("Activity#onBackPressed is deprecated on newer APIs")
  override fun onBackPressed() {
    stop()
  }

  private fun showOverLockScreen() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
          WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON,
      )
    }
  }

  private fun alarms() = getSystemService(Context.ALARM_SERVICE) as AlarmManager

  /** Lit, or left to go dark as the phone does by itself. */
  private fun keepLit(on: Boolean) {
    if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    // Not lit again by coming back to the front.
    if (!on && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) setTurnScreenOn(false)
  }

  /** How long the adhan of this alert is: its channel's sound. Null where it plays none. */
  private fun adhanMs(notification: Bundle, data: Bundle): Long? {
    if (data.getString("usesAdhan") != "1") return null
    return runCatching {
      val channel = notification.getBundle("android")?.getString("channelId")
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val sound = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) nm.getNotificationChannel(channel)?.sound else null
      val reader = MediaMetadataRetriever()
      try {
        reader.setDataSource(this, sound)
        reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLong()
      } finally {
        reader.release()
      }
    }.getOrNull() ?: ADHAN_UNKNOWN_MS
  }

  private fun bind(intent: Intent?) {
    val notification = intent?.getBundleExtra("notification")
    val id = notification?.getString("id")
    if (notification == null || id.isNullOrEmpty()) {
      finish()
      return
    }
    notificationId = id
    val data = notification.getBundle("data") ?: Bundle()
    setContentView(buildView(notification, data))

    if (shownAt == 0L) shownAt = SystemClock.elapsedRealtime()
    val end = data.getString("fsDeadline")?.toLongOrNull()?.let { it - System.currentTimeMillis() + SystemClock.elapsedRealtime() }
    val stay = data.getString("fsStay")
    stayUntil = AlarmStay.until(stay, shownAt, end, if (stay == "adhan") adhanMs(notification, data) else null)
    litUntil = AlarmStay.litUntil(shownAt, stayUntil)
    alarms().cancel(timeIsUp)
    if (stayUntil > litUntil) {
      runCatching { alarms().setWindow(AlarmManager.ELAPSED_REALTIME, stayUntil, 60_000L, "MihrabAlertStay", timeIsUp, handler) }
    }
    watch()
  }

  /** What is looked at while the page is seen: its time, its notification, its snoozes. */
  private fun watch() {
    handler.removeCallbacksAndMessages(null)
    val now = SystemClock.elapsedRealtime()
    if (now >= stayUntil) {
      finish()
      return
    }
    // A grace before the first look: the full-screen intent is sent as the
    // notification is posted, and the two can land in either order.
    handler.postDelayed(watchNotification, if (now - shownAt < FIRST_WATCH_MS) FIRST_WATCH_MS else 0L)
    handler.postDelayed(giveUp, stayUntil - now)
    keepLit(now < litUntil)
    if (now < litUntil) handler.postDelayed(goDark, litUntil - now)
    refreshSnooze?.let { refresh ->
      handler.post(object : Runnable {
        override fun run() {
          refresh()
          handler.postDelayed(this, SNOOZE_REFRESH_MS)
        }
      })
    }
  }

  private fun isNotificationPosted(): Boolean {
    val id = notificationId ?: return false
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    return runCatching {
      // Notifee posts with no tag and the id string's hashCode.
      nm.activeNotifications.any { it.id == id.hashCode() && it.tag == null }
    }.getOrDefault(true) // can't tell: keep the screen rather than drop it
  }

  private fun cancelNotification() {
    val id = notificationId ?: return
    // Cancelling the notification is what stops the channel's sound.
    // Or, where the app plays the adhan itself, this.
    com.prayer_times.alerts.AdhanAlarmService.stop(id.hashCode())
    runCatching { NotificationManagerCompat.from(this).cancel(null, id.hashCode()) }
    // …and with it the group's summary, if that was the last one under it (#164).
    runCatching { com.prayer_times.alerts.MihrabGroup.tidy(applicationContext, setOf(":${id.hashCode()}")) }
  }

  private fun stop() {
    cancelNotification()
    finish()
  }

  /**
   * The app, from its mark at the top. This screen stands over the keyguard
   * and the app must not: a locked phone asks to be unlocked first, and one
   * that is not stays on the alert, still ringing.
   */
  private fun openApp(data: Bundle) {
    val keyguard = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && keyguard.isKeyguardLocked) {
      keyguard.requestDismissKeyguard(
        this,
        object : KeyguardManager.KeyguardDismissCallback() {
          override fun onDismissSucceeded() = showApp(data)
        },
      )
      return
    }
    // Before Android 8 the system asks for the unlocking itself: the app is
    // not shown over the keyguard.
    showApp(data)
  }

  private fun showApp(data: Bundle) {
    packageManager.getLaunchIntentForPackage(packageName)?.let { runCatching { startActivity(it) } }
    // Opening the alert stops its adhan, unless it is to be kept (`fsKeep`).
    if (data.getString("fsKeep") == "1") finish() else stop()
  }

  /** Hand a press to the JS that owns it, then go quiet straight away. */
  private fun dispatch(action: String, notification: Bundle, data: Bundle, minutes: Int = 0) {
    // Only the plain fields JS reads. Notifee's own bundle carries arrays and
    // nested models that Arguments.fromBundle cannot always convert, and the
    // headless task needs none of them.
    val plainData = Bundle()
    for (key in data.keySet()) {
      data.getString(key)?.let { plainData.putString(key, it) }
    }
    val svc = Intent(this, PrayerAlarmHeadlessService::class.java).apply {
      putExtra("action", action)
      putExtra("minutes", minutes)
      putExtra("id", notification.getString("id"))
      putExtra("title", notification.getString("title"))
      putExtra("body", notification.getString("body"))
      putExtra("subtitle", notification.getString("subtitle"))
      putExtra(
        "channelId",
        notification.getBundle("android")?.getString("channelId"),
      )
      putExtra("data", plainData)
    }
    runCatching {
      startService(svc)
      HeadlessJsTaskService.acquireWakeLockNow(this)
    }
    // "Keep the adhan playing" (`fsKeep`, keepAdhan.ts): Log and Snooze close
    // the screen and leave the notification as it is — its sound is the
    // adhan. Otherwise they stop it, as Stop does.
    if (data.getString("fsKeep") == "1") finish() else stop()
  }

  // ── The screen ─────────────────────────────────────────────────────────

  private fun buildView(notification: Bundle, data: Bundle): View {
    val prayer = notification.getString("title").orEmpty()
    val time = notification.getString("subtitle").orEmpty()
    val body = notification.getString("body").orEmpty()
    val stopLabel = data.getString("fsStop") ?: "Stop"
    val snoozeLabel = data.getString("fsSnooze")
    val logLabel = data.getString("fsLog")
    val snoozeMinutes = data.getString("fsSnoozeMinutes")?.toIntOrNull() ?: 10
    val rtl = data.getString("fsRtl") == "1"

    // The Today hero's sky for this prayer, sent by JS; the night sky is the
    // fallback for an alert scheduled by an older build.
    val skyTop = parseColor(data.getString("fsSkyTop"), NIGHT_TOP)
    val skyBottom = parseColor(data.getString("fsSkyBottom"), NIGHT_BOTTOM)
    // Under the Sky theme the alert is the hour's mood (theme/skyMoods.ts):
    // a third stop carries the horizon's glow, the ink is the mood's own
    // text colour and the Stop button is filled in its accent. Absent, the
    // screen is the real sky in cream or black, as it always was.
    val skyMid = data.getString("fsSkyMid")?.let { parseColor(it, 0) }?.takeIf { it != 0 }
    val moodText = data.getString("fsText")?.let { parseColor(it, 0) }?.takeIf { it != 0 }
    val moodAccent = data.getString("fsAccent")?.let { parseColor(it, 0) }?.takeIf { it != 0 }
    val moodOnAccent = data.getString("fsOnAccent")?.let { parseColor(it, 0) }?.takeIf { it != 0 }
    // Reset every time: a second alert can arrive on this same screen
    // (onNewIntent) with a different sky, and the ink must follow it.
    val darkInk = data.getString("fsInk") == "dark"
    ink = moodText ?: if (darkInk) Color.BLACK else CREAM
    inkSoft = moodText?.let { withAlpha(it, 235) } ?: if (darkInk) Color.argb(168, 0, 0, 0) else CREAM_SOFT
    inkLine = moodText?.let { withAlpha(it, 150) } ?: if (darkInk) Color.argb(140, 0, 0, 0) else CREAM_LINE
    buttonFill = moodAccent ?: ink
    buttonText = if (moodAccent != null) (moodOnAccent ?: skyTop) else skyTop
    // Dark ink means a pale sky, so the clock and battery up top must be dark
    // too or they vanish into it.
    @Suppress("DEPRECATION")
    window.decorView.systemUiVisibility =
      if (darkInk) {
        window.decorView.systemUiVisibility or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
      } else {
        window.decorView.systemUiVisibility and View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR.inv()
      }

    // Before Android 15 the system bars are drawn in the window's own colours,
    // and the Material theme's are black — the status bar stayed a black strip
    // above the sky on an Android 12 phone (issue #63). Paint them as the
    // sky, so the screen reaches the top and bottom edge there too.
    //
    // ONLY before Android 15. From API 35 the window is edge to edge whether
    // it asks or not: the bars are transparent, the sky below is already
    // behind them, and these two setters do nothing — except put this
    // activity on Play Console's list of "deprecated APIs for edge-to-edge"
    // (2.41.0, December 2026). The same guard `SystemThemeModule` has.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
      @Suppress("DEPRECATION")
      run {
        window.statusBarColor = skyTop
        window.navigationBarColor = skyBottom
      }
    }

    val root = FrameLayout(this).apply {
      background = GradientDrawable(
        GradientDrawable.Orientation.TOP_BOTTOM,
        if (skyMid != null) intArrayOf(skyTop, skyMid, skyBottom) else intArrayOf(skyTop, skyBottom),
      )
      fitsSystemWindows = true
      layoutDirection = if (rtl) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
    }

    val column = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setPadding(dp(28), dp(48), dp(28), dp(40))
    }
    root.addView(
      column,
      FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT),
    )

    // Upper half: what is happening.
    val head = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
    }
    column.addView(head, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

    head.addView(
      ImageView(this).apply {
        setImageResource(R.drawable.ic_stat_prayer)
        setColorFilter(ink)
        alpha = 0.9f
        // The way into the app, as the notification's own tap is.
        contentDescription = getString(R.string.app_name)
        accessibilityDelegate = AS_BUTTON
        isClickable = true
        isFocusable = true
        background = RippleDrawable(ColorStateList.valueOf(withAlpha(ink, 60)), null, null)
        setOnClickListener { openApp(data) }
      },
      LinearLayout.LayoutParams(dp(56), dp(56)).apply { bottomMargin = dp(24) },
    )
    if (time.isNotEmpty()) {
      head.addView(text(time, 22f, inkSoft, bold = false))
    }
    head.addView(
      text(prayer, 56f, ink, bold = true).apply {
        setPadding(0, dp(4), 0, dp(8))
      },
    )
    if (body.isNotEmpty()) {
      head.addView(text(body.lineSequence().first(), 19f, inkSoft, bold = false))
    }
    // "Next: Isha at 20:18" — what the notification's expanded card also says.
    val nextLine = data.getString("fsNext").orEmpty()
    if (nextLine.isNotEmpty()) {
      head.addView(
        text(nextLine, 17f, inkSoft, bold = false).apply {
          setPadding(0, dp(12), 0, 0)
        },
      )
    }

    // Lower part: what to do about it. Stop is the big one — it is the button
    // a hand finds in the dark.
    column.addView(
      button(stopLabel, filled = true) { stop() },
      LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(64)),
    )
    refreshSnooze = null
    val deadline = data.getString("fsDeadline")?.toLongOrNull()
    if (deadline != null) {
      buildDynamicSnooze(column, notification, data, deadline, logLabel)
      return root
    }
    val secondary = listOfNotNull(
      snoozeLabel?.let { label -> label to { dispatch("snooze", notification, data, snoozeMinutes) } },
      logLabel?.let { label -> label to { dispatch("log", notification, data) } },
    )
    if (secondary.isNotEmpty()) {
      val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
      secondary.forEachIndexed { i, (label, onClick) ->
        row.addView(
          button(label, filled = false, onClick = onClick),
          LinearLayout.LayoutParams(0, dp(56), 1f).apply {
            if (i > 0) marginStart = dp(12)
          },
        )
      }
      column.addView(
        row,
        LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
          .apply { topMargin = dp(12) },
      )
    }

    // Smaller chips for another wait than the default.
    val altsRaw = data.getString("fsSnoozeAlt")
    val alts = if (altsRaw != null) {
      // Present means decided: an EMPTY list is how the scheduler says that
      // no other length fits before the prayer ends, and must stay empty.
      runCatching {
        val arr = org.json.JSONArray(altsRaw)
        (0 until arr.length()).map { arr.getJSONObject(it).let { o -> o.getInt("m") to o.getString("l") } }
      }.getOrDefault(emptyList())
    } else {
      // An alert scheduled by an older build carries no chips: derive them
      // from its own "Snooze 10 min" label so it still shows them.
      if (snoozeLabel == null) emptyList()
      else listOf(5, 15, 30, 60).map { m ->
        m to snoozeLabel.replace(snoozeMinutes.toString(), m.toString())
      }
    }
    if (alts.isNotEmpty() && snoozeLabel != null) {
      val chips = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
      alts.forEachIndexed { i, (minutes, label) ->
        chips.addView(
          button(label, filled = false, small = true) { dispatch("snooze", notification, data, minutes) },
          LinearLayout.LayoutParams(0, dp(40), 1f).apply {
            if (i > 0) marginStart = dp(8)
          },
        )
      }
      column.addView(
        chips,
        LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
          .apply { topMargin = dp(10) },
      )
    }
    return root
  }

  private fun parseOpts(raw: String?): List<Pair<Int, String>> =
    runCatching {
      val arr = org.json.JSONArray(raw.orEmpty())
      (0 until arr.length()).map { arr.getJSONObject(it).let { o -> o.getInt("m") to o.getString("l") } }
    }.getOrDefault(emptyList())

  /**
   * The snooze controls of an alert that knows when its prayer ends.
   *
   * Mirrors `snoozeWindow.ts`: a length is offered only if it leaves at least
   * 15 minutes before the end; when not even 5 does, the big button becomes
   * "Last chance to pray …"; inside the last minutes there is none. Unlike the
   * static layout it keeps deciding — `refreshSnooze` runs every few seconds —
   * so a screen left lying there loses its options as the clock moves.
   */
  private fun buildDynamicSnooze(
    column: LinearLayout,
    notification: Bundle,
    data: Bundle,
    deadline: Long,
    logLabel: String?,
  ) {
    val mainOpts = parseOpts(data.getString("fsMainOpts"))
    val chipOpts = parseOpts(data.getString("fsChipOpts"))
    val lastLabel = data.getString("fsLastChance").orEmpty()
    // What the big button sends if pressed now; read at the press, not captured.
    var currentMinutes = mainOpts.firstOrNull()?.first ?: 10

    val snoozeBtn = button(mainOpts.firstOrNull()?.second.orEmpty(), filled = false) {
      dispatch("snooze", notification, data, currentMinutes)
    }
    val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
    row.addView(snoozeBtn, LinearLayout.LayoutParams(0, dp(56), 1f))
    logLabel?.let { label ->
      row.addView(
        button(label, filled = false) { dispatch("log", notification, data) },
        LinearLayout.LayoutParams(0, dp(56), 1f).apply { marginStart = dp(12) },
      )
    }
    column.addView(
      row,
      LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        .apply { topMargin = dp(12) },
    )

    val chipsRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
    val chipViews = chipOpts.map { (minutes, label) ->
      minutes to button(label, filled = false, small = true) {
        dispatch("snooze", notification, data, minutes)
      }.also { chipsRow.addView(it, LinearLayout.LayoutParams(0, dp(40), 1f)) }
    }
    column.addView(
      chipsRow,
      LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        .apply { topMargin = dp(10) },
    )

    refreshSnooze = {
      val now = System.currentTimeMillis()
      fun fits(m: Int) = now + m * 60_000L <= deadline - SNOOZE_KEEP_MS
      val main = mainOpts.firstOrNull { fits(it.first) }
      // The same fallbacks as the scheduler: 15 minutes before the end, else 5,
      // and only if that is still at least a minute away.
      val lastChanceOk = listOf(15, 5).any { deadline - it * 60_000L >= now + 60_000L }
      when {
        main != null -> {
          currentMinutes = main.first
          snoozeBtn.text = main.second
          snoozeBtn.contentDescription = main.second
          snoozeBtn.visibility = View.VISIBLE
        }
        lastChanceOk && lastLabel.isNotEmpty() -> {
          currentMinutes = LAST_CHANCE_MINUTES
          val lead = listOf(15, 5).first { deadline - it * 60_000L >= now + 60_000L }
          val mins = Math.max(1L, Math.round((deadline - lead * 60_000L - now) / 60_000.0))
          val label = lastLabel.replace("{minutes}", mins.toString())
          snoozeBtn.text = label
          snoozeBtn.contentDescription = label
          snoozeBtn.visibility = View.VISIBLE
        }
        else -> snoozeBtn.visibility = View.GONE
      }
      var first = true
      for ((minutes, view) in chipViews) {
        val show = main != null && minutes != main.first && fits(minutes)
        view.visibility = if (show) View.VISIBLE else View.GONE
        if (show) {
          (view.layoutParams as LinearLayout.LayoutParams).marginStart = if (first) 0 else dp(8)
          first = false
        }
      }
      chipsRow.visibility = if (first) View.GONE else View.VISIBLE
    }
    refreshSnooze?.invoke()
  }

  private fun text(value: String, sp: Float, color: Int, bold: Boolean) = TextView(this).apply {
    text = value
    setTextColor(color)
    // The horizon's glow lies behind the small lines at dawn and dusk, and light
    // ink on it was hard to read: a soft shade under the letters, unseen elsewhere.
    if (Color.luminance(color) > 0.5f) setShadowLayer(10f, 0f, 1f, Color.argb(110, 0, 0, 0))
    setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
    gravity = Gravity.CENTER
    if (bold) typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
  }

  private fun button(label: String, filled: Boolean, small: Boolean = false, onClick: () -> Unit) = TextView(this).apply {
    text = label
    gravity = Gravity.CENTER
    setTextSize(TypedValue.COMPLEX_UNIT_SP, if (filled) 20f else if (small) 13f else 16f)
    typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    setTextColor(if (filled) buttonText else ink)
    maxLines = 1
    // A long translation shrinks to fit rather than being cut off.
    TextViewCompat.setAutoSizeTextTypeUniformWithConfiguration(
      this, if (small) 9 else 11, if (filled) 20 else if (small) 13 else 16, 1, TypedValue.COMPLEX_UNIT_SP,
    )
    background = GradientDrawable().apply {
      cornerRadius = dp(if (small) 20 else 32).toFloat()
      if (filled) setColor(buttonFill) else setStroke(dp(if (small) 1 else 2), inkLine)
    }
    isClickable = true
    isFocusable = true
    contentDescription = label
    setOnClickListener { onClick() }
  }

  // The ink on the sky: cream on a dark sky, black on a pale one — the same
  // switch the hero makes. `buttonText` is the sky showing through the Stop
  // button's fill.
  private var ink = CREAM
  private var inkSoft = CREAM_SOFT
  private var inkLine = CREAM_LINE
  private var buttonText = NIGHT_TOP
  private var buttonFill = CREAM

  private fun withAlpha(color: Int, alpha: Int): Int =
    Color.argb(alpha, Color.red(color), Color.green(color), Color.blue(color))

  private fun parseColor(value: String?, fallback: Int): Int =
    try {
      if (value.isNullOrEmpty()) fallback else Color.parseColor(value)
    } catch (_: IllegalArgumentException) {
      fallback
    }

  private fun dp(v: Int): Int = (v * resources.displayMetrics.density + 0.5f).toInt()

  companion object {
    /** A picture that is pressed, said as a button. */
    private val AS_BUTTON = object : View.AccessibilityDelegate() {
      override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfo) {
        super.onInitializeAccessibilityNodeInfo(host, info)
        info.className = android.widget.Button::class.java.name
      }
    }

    // The Today screen's night sky, so the alarm looks like the app at night.
    private val NIGHT_TOP = Color.rgb(16, 27, 68)
    private val NIGHT_BOTTOM = Color.rgb(34, 51, 107)
    private val CREAM = Color.rgb(246, 239, 226)
    private val CREAM_SOFT = Color.argb(200, 246, 239, 226)
    private val CREAM_LINE = Color.argb(140, 246, 239, 226)

    private const val FIRST_WATCH_MS = 3_000L
    private const val WATCH_INTERVAL_MS = 2_000L
    private const val SNOOZE_REFRESH_MS = 15_000L
    /** What a snooze must leave before the prayer ends (see snoozeWindow.ts). */
    private const val SNOOZE_KEEP_MS = 15 * 60_000L
    private const val LAST_CHANCE_MINUTES = -1
    /** An adhan whose file does not say how long it is. */
    private const val ADHAN_UNKNOWN_MS = 5 * 60_000L
    private const val SHOWN_AT = "shownAt"
  }
}
