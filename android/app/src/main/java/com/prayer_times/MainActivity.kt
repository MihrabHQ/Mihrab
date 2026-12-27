package com.prayer_times

import android.app.Activity
import android.content.res.Configuration
import android.os.Bundle
import android.view.KeyEvent
import com.facebook.react.ReactApplication
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.facebook.react.modules.appearance.AppearanceModule
import com.google.android.material.color.DynamicColors

/**
 * The app's screen. Declared in the manifest through its subclass
 * [AppActivity]; `.MainActivity` there is the default launcher alias (see the
 * manifest for why).
 */
open class MainActivity : ReactActivity() {
  init {
    made = true
  }

  override fun getMainComponentName(): String = "PrayerApp"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName)

  /**
   * `null`, deliberately. Passing the real bundle crashes the app.
   *
   * Android saves the FragmentManager's state into `savedInstanceState`, and
   * react-native-screens puts a `ScreenStackFragment` per screen into that
   * manager. On restore, Android reinstantiates those fragments by
   * reflection — and `ScreenFragment.<init>` deliberately throws
   * `IllegalStateException: Screen fragments should never be restored`,
   * because a restored fragment has no Screen view to attach to and the
   * navigation state is JS's to rebuild, not Android's. The throw comes out
   * of `performLaunchActivity` as a FATAL EXCEPTION before any of our code
   * runs; there is nothing to catch it.
   *
   * Handing `super` a null bundle drops the fragment state, so Android
   * restores nothing and JS rebuilds the stack from its own persisted
   * navigation state, which is where it lives anyway. This is the library's
   * documented requirement (software-mansion/react-native-screens#17) and
   * is in the React Native template — we lost it somewhere and did not
   * notice, because the crash needs the activity to be RECREATED FROM
   * SAVED STATE, which never happens in a debug session:
   *
   *   - the process is killed in the background and the user returns to it
   *     from Recents or the launcher;
   *   - a configuration change outside the manifest's `configChanges` list
   *     — system language, font size, display size — recreates the activity;
   *   - "Don't keep activities" is on in developer options.
   *
   * Observed on a Pixel 10 Pro running 2.10.1 on 2026-08-26: relaunching a
   * live activity took the app down with exactly this stack.
   */
  override fun onCreate(savedInstanceState: Bundle?) {
    // Before anything reads the link this was opened with (LinkGuard).
    LinkGuard.vet(this, intent)
    super.onCreate(null)
    // In front from here: the Live Update service can be (re)started by
    // the system in the moment between this and onResume — a launch after
    // the process had been killed — and must hold its card back then too.
    resumed = true
    // The last Today screen as this window's first frame — see LaunchSnapshot.
    LaunchSnapshot.show(this)
    BootTimes.activity()
    if (intent?.getBooleanExtra("mihrab.profile", false) == true) profileLaunch()
  }

  /**
   * A PROFILE OF SOMETHING OTHER THAN THE LAUNCH — tools/startup-trace/interaction.sh.
   *
   * The same sampler, started in the running app: `am start` the activity
   * again with `--ez mihrab.profile true --ei mihrab.profileMs 8000` and do
   * the thing to be measured (open the muṣḥaf, tap an ayah) inside the
   * window. Without the extra the intent is handled as it always was.
   */
  override fun onNewIntent(intent: android.content.Intent) {
    LinkGuard.vet(this, intent)
    super.onNewIntent(intent)
    if (intent.getBooleanExtra("mihrab.profile", false)) {
      profileFor(intent.getIntExtra("mihrab.profileMs", 8000).coerceIn(500, 30000).toLong())
    }
  }

  private fun profileFor(ms: Long) {
    com.facebook.hermes.instrumentation.HermesSamplingProfiler.enable()
    android.util.Log.i(
      "MihrabProfile",
      "enabled at uptime=" + android.os.SystemClock.uptimeMillis() + " epoch=" + System.currentTimeMillis(),
    )
    android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ dumpProfile() }, ms)
  }

  private fun dumpProfile() {
    com.facebook.hermes.instrumentation.HermesSamplingProfiler.disable()
    val f = java.io.File(cacheDir, "launch.cpuprofile")
    com.facebook.hermes.instrumentation.HermesSamplingProfiler.dumpSampledTraceToFile(f.absolutePath)
    val bo = java.io.ByteArrayOutputStream()
    java.util.zip.GZIPOutputStream(bo).use { it.write(f.readBytes()) }
    f.delete()
    val b64 = android.util.Base64.encodeToString(bo.toByteArray(), android.util.Base64.NO_WRAP)
    var i = 0
    var n = 0
    while (i < b64.length) {
      val e = minOf(i + 3000, b64.length)
      android.util.Log.i("MihrabProfile", "[$n] " + b64.substring(i, e))
      i = e
      n++
    }
    android.util.Log.i("MihrabProfile", "DONE $n")
  }

  /**
   * A HERMES SAMPLING PROFILE OF THE LAUNCH — tools/startup-trace/profile.sh.
   *
   * Only when the activity is started with `--ez mihrab.profile true`
   * (`adb shell am start`): the sampler (100 Hz, every runtime) is enabled
   * as soon as the JavaScript runtime exists and, two and a half seconds
   * later, its trace is written gzip + base64 to logcat in 3 KB lines,
   * since the release build's files cannot be pulled. The trace holds
   * function addresses and names, nothing of the reader's.
   */
  private fun profileLaunch() {
    (application as ReactApplication).reactHost!!.addReactInstanceEventListener(
      object : com.facebook.react.ReactInstanceEventListener {
        override fun onReactContextInitialized(context: com.facebook.react.bridge.ReactContext) {
          com.facebook.hermes.instrumentation.HermesSamplingProfiler.enable()
          android.util.Log.i(
            "MihrabProfile",
            "enabled at uptime=" + android.os.SystemClock.uptimeMillis() + " epoch=" + System.currentTimeMillis(),
          )
          android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ dumpProfile()
          }, 2500)
        }
      },
    )
  }

  override fun onResume() {
    super.onResume()
    resumed = true
    // The time zone changed while this was not in front: the JavaScript is
    // started again now, with the screen there to take it (see
    // reloadForNewTimeZone in BackgroundLocation.kt).
    if (zoneReloadPending) {
      zoneReloadPending = false
      reloadJavaScript(this, "time zone changed while in the background")
    }
  }

  override fun onDestroy() {
    made = false
    super.onDestroy()
  }

  override fun onPause() {
    resumed = false
    LaunchSnapshot.capture(this)
    // A Live Update held back while this was in front goes up now.
    MihrabLiveActivityService.appPaused()
    super.onPause()
  }

  /**
   * The volume buttons, while the muṣḥaf has asked for them (issue #68).
   * Taken on both the press and the release — a release left to the system
   * after a consumed press is a stray event — and only while
   * [VolumeKeysModule.captured]; otherwise untouched.
   */
  override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
    if (VolumeKeysModule.handle(keyCode, event)) return true
    return super.onKeyDown(keyCode, event)
  }

  override fun onKeyUp(keyCode: Int, event: KeyEvent): Boolean {
    if (VolumeKeysModule.handle(keyCode, event)) return true
    return super.onKeyUp(keyCode, event)
  }

  /**
   * Called when uiMode (dark/light) changes without an Activity restart because we declare
   * android:configChanges="uiMode" in the manifest.
   *
   * Two things must happen for the app to repaint correctly:
   *
   * 1. Material3 DynamicColors overlay must be re-applied so that PlatformColor(?attr/...)
   *    attributes resolve against the new dark/light theme on the next Fabric render pass.
   *
   * 2. React Native's AppearanceModule must emit an "appearanceChanged" event so that
   *    useColorScheme() fires in JS and all components re-render with the correct palette.
   *
   * The standard RN chain (super → ReactDelegate → AppearanceModule.onConfigurationChanged)
   * reads night mode via activity.resources.configuration.uiMode. On some Android versions
   * and OEM ROMs this value lags behind the newConfig parameter at the moment the call
   * arrives, so AppearanceModule sees no change and never emits the JS event.
   *
   * forceAppearanceUpdate() bypasses that by reading directly from newConfig — the value
   * Android guarantees is up-to-date — and force-emitting the correct scheme to JS.
   */
  override fun onConfigurationChanged(newConfig: Configuration) {
    // A turn of the phone with the muṣḥaf open: cover the window in the
    // page colour now, inside this traversal, so the first frame drawn at
    // the new size is the cover and not the old layout stretched into it.
    // See RotationCover.kt.
    RotationCover.onConfigurationChanged(this, newConfig)

    // Record the night bit BEFORE anything else can read a staler copy.
    // `newConfig` is the only value Android guarantees is current here, and
    // `SystemThemeModule.getColorScheme()` hands it to JS so the app's
    // "System" theme cannot be left behind by a scheduled dark-mode flip.
    SystemThemeModule.lastKnownNightMode = newConfig.uiMode

    // Standard RN chain: updates resources, calls AppearanceModule (may use stale config
    // on some devices), and — if DynamicColors are active — invalidates PlatformColor cache.
    super.onConfigurationChanged(newConfig)

    // Re-apply Material3 dynamic color overlay for PlatformColor(?attr/...) resolution.
    //
    // We use an explicit anonymous-class instantiation rather than a Kotlin
    // SAM lambda. The trailing-lambda form `Precondition { _, _ -> true }`
    // breaks under Kotlin 2.2 (the F-Droid CI compiler) because
    // `DynamicColors.Precondition` is a plain Java interface, not a Kotlin
    // `fun interface`, and Kotlin 2.2 no longer auto-converts trailing
    // lambdas in that case — both candidate overloads are then rejected
    // with "None of the following candidates is applicable".
    DynamicColors.applyIfAvailable(this, AlwaysApplyPrecondition)

    // Belt-and-suspenders: emit from the definitively-correct newConfig so useColorScheme()
    // fires in JS even on devices where activity.resources.configuration is stale above.
    forceAppearanceUpdate(newConfig)
  }

  /**
   * Reads the night-mode bit directly from [newConfig] and emits the appearance change
   * to JS via AppearanceModule. Safe to call even when the standard chain already emitted
   * the same scheme — AppearanceModule will simply broadcast the same value again, which
   * React batches away without causing extra renders.
   */
  /**
   * Always-apply Precondition for [DynamicColors.applyIfAvailable].
   *
   * Defined as an `object` (singleton anonymous class) implementing the Java
   * SAM interface explicitly, so we are not relying on the Kotlin
   * trailing-lambda → Java SAM conversion. That conversion was tightened in
   * Kotlin 2.2 — and the F-Droid build VM ships Kotlin 2.2, so a trailing
   * lambda here failed CI overload resolution even though it compiled fine
   * locally on Mac with an older Kotlin. Singleton because we always want
   * the overlay re-applied; no per-activity state.
   */
  private object AlwaysApplyPrecondition : DynamicColors.Precondition {
    override fun shouldApplyDynamicColors(activity: Activity, themeResId: Int): Boolean =
        true
  }

  private fun forceAppearanceUpdate(newConfig: Configuration) {
    val reactContext = (application as? ReactApplication)
        ?.reactHost
        ?.currentReactContext
        ?: return
    val module = reactContext.getNativeModule(AppearanceModule::class.java) ?: return
    val isDark = (newConfig.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
        Configuration.UI_MODE_NIGHT_YES
    module.emitAppearanceChanged(if (isDark) "dark" else "light")
  }

  companion object {
    /**
     * Whether this activity is in front — the Live Update waits for it to
     * leave. True from onCreate, not only onResume: the service is often
     * started by the system or by JS in the moment between the two.
     */
    @Volatile var resumed = false

    /**
     * Whether this process has a window, from the moment Android makes the
     * activity: the JavaScript starts beside it, and asks (SystemClockModule)
     * before `onCreate` is over.
     */
    @Volatile var made = false
      private set

    /** A new time zone arrived while the app was not in front; reload at the next onResume. */
    @Volatile var zoneReloadPending = false
  }
}
