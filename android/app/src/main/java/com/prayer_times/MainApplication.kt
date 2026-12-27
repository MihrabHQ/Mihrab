package com.prayer_times

import android.app.ActivityManager
import android.app.Application
import android.os.SystemClock
import android.graphics.Typeface
import android.util.Log
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.facebook.react.common.assets.ReactFontManager
import com.facebook.react.modules.network.OkHttpClientProvider
import com.google.android.material.color.DynamicColors
import java.util.concurrent.TimeUnit
import okhttp3.OkHttpClient

/**
 * `Configuration.Provider`: WorkManager starts when first asked for, not
 * at process start. Glance (its widget updates) brings WorkManager, whose androidx.startup initializer ran in
 * every process of this app before `Application.onCreate` — a widget
 * refresh's, an alarm's, a launch's — some tens of milliseconds of
 * database and scheduler setup ahead of anything the person was waiting
 * for. The initializer is removed in the manifest; the first
 * `WorkManager.getInstance` builds it from this configuration instead,
 * which is the default one (2.35).
 */
class MainApplication : Application(), ReactApplication, androidx.work.Configuration.Provider {
  override fun getWorkManagerConfiguration(): androidx.work.Configuration =
    androidx.work.Configuration.Builder().build()


  private val reactHostHolder = lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Our own modules, each built when JavaScript first asks for it.
          add(MihrabPackage())
          add(MushafLinePackage())
          add(com.prayer_times.geolocation.GeolocationPackage())
        },
    )
  }

  override val reactHost: ReactHost
    get() = reactHostHolder.value

  /**
   * Whether React Native is up in this process — asked without bringing
   * it up: reading `reactHost` builds the host and its packages
   * (AlertEventGate.kt).
   */
  fun reactIsRunning(): Boolean =
    reactHostHolder.isInitialized() && reactHostHolder.value.currentReactContext != null

  // The first line after `super`: the PDF library opens a book's file in an isolated process of its own
  // (androidx.pdf's PdfDocumentServiceImpl), and Android builds this class in that process too. Nothing
  // here belongs there, and an isolated process may not do most of it: reading a preference threw and took
  // the process down, so no page was ever drawn (seen on an API 31 emulator, 2026-11-27).
  override fun onCreate() {
    // The widgets' size lists are cut for the placed cards' width, and are asked for with no context.
    com.prayer_times.glance.CardLadder.app = this
    super.onCreate()
    if (android.os.Process.isIsolated()) return
    val appStart = SystemClock.uptimeMillis()
    // In a process started to show a window, the store the first screen reads
    // its place from is opened at once: some fifty milliseconds in the Keystore,
    // which began only once React Native's libraries were loaded, and the
    // JavaScript stood waiting for it.
    val importance = ActivityManager.RunningAppProcessInfo().also { ActivityManager.getMyMemoryState(it) }.importance
    val forWindow = importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
    if (forWindow) SecureStoreModule.warm(this)
    // Before anything else of ours that can fail: an uncaught exception from here on
    // is written down on the phone (CrashRecorder.kt). Nothing is sent.
    CrashRecorder.install(this)
    // React Native's own libraries, some twenty milliseconds of linking that need
    // nothing below and that nothing below needs; joined before the first thing
    // that does. What goes wrong there is thrown here, as it was.
    val libraries = java.util.concurrent.FutureTask { loadReactNative(this) }
    Thread(libraries, "mihrab-libraries").start()
    // The kept screen decodes while everything below runs.
    LaunchSnapshot.preload(this)
    // Before any receiver of this process can post a notification's event.
    AlertEventGate.install(this)
    // The waiting alerts; after an update from 2.47 or before, those it left are taken over (alerts/OwnAlerts.kt).
    try {
      com.prayer_times.alerts.OwnAlerts.of(this).begin()
    } catch (t: Throwable) {
      Log.e("MihrabAlerts", "not begun: the next start tries again", t)
    }
    // A blank group summary left over nothing by 2.45.0–2.45.1 goes (#164).
    runCatching { com.prayer_times.alerts.MihrabGroup.tidy(this) }
    // The widgets follow the phone into and out of dark mode (WidgetNightWatch).
    WidgetNightWatch.install(this)
    // ── NO WEBVIEW IN THIS PROCESS ─────────────────────────────────────
    // React Native's HTTP client keeps cookies through android.webkit's
    // CookieManager, and the first fetch of the day (the times, an update
    // file, the town lookup) loaded the whole Chromium WebView into the
    // app's process to hold them — some twenty megabytes of library and
    // relro for cookies nothing here sends. NoCookieJar keeps none and
    // ignores the WebView-backed jar the networking module hands it, so
    // the WebView is never asked for — and it is still the container
    // Fresco insists on (a plain NO_COOKIES jar crashed the launch).
    OkHttpClientProvider.setOkHttpClientFactory {
      OkHttpClient.Builder()
        .connectTimeout(0, TimeUnit.MILLISECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .writeTimeout(0, TimeUnit.MILLISECONDS)
        .cookieJar(NoCookieJar())
        .build()
    }
    DynamicColors.applyToActivitiesIfAvailable(this)
    // LEFT IS LEFT, ON EVERY PHONE. On a phone that is itself right-to-left
    // (the system, or this app's language in Android's settings, set to
    // Arabic or Urdu) React Native by default turns every `left`/`right` in
    // a style into `start`/`end`. This app does not want that done for it:
    // it mirrors itself, by a Yoga `direction` on its root that follows the
    // language chosen IN the app, writes `start`/`end` where a side should
    // follow the reader, and `left`/`right` only where a side is physical —
    // a knob under a finger, a sun that rises in the east. With the swap on,
    // those were mirrored a second time on exactly the phones of the people
    // the Arabic and Urdu layouts are for, and on no phone the app is
    // developed on (Today's sky and the muṣḥaf's rail, 2026-11-30). Off,
    // every phone lays the app out the way an English phone with the app in
    // Arabic always has. Before React Native starts, so it holds from this
    // launch on; the same line is in AppDelegate.swift.
    com.facebook.react.modules.i18nmanager.I18nUtil.instance.swapLeftAndRightInRTL(this, false)
    // Beside React Native's own libraries, which take longer and need none of
    // them; joined below, before anything can lay out a text.
    val faces = Thread({ registerBundledFonts() }, "mihrab-fonts").apply { start() }
    try {
      libraries.get()
    } catch (e: java.util.concurrent.ExecutionException) {
      throw e.cause ?: e
    }
    // The JavaScript runtime and the bundle, started here rather than when
    // the activity asks for them: the two run on their own thread while the
    // activity is created and the kept screen is put up, so the live screen
    // arrives that much sooner. Only when this process is being started to
    // show a window — a process the system started for a widget's refresh
    // or an alarm would be running a whole app for nothing.
    Log.i("MihrabBoot", "process importance at start: $importance")
    if (forWindow) {
      try {
        reactHost.start()
      } catch (t: Throwable) {
        Log.w("MihrabBoot", "could not start React Native early", t)
      }
    }
    warmIntl()
    faces.join()
    BootTimes.app(appStart, SystemClock.uptimeMillis())
  }

  /**
   * ICU, WARMED OFF THE JAVASCRIPT THREAD.
   *
   * Hermes answers `toLocaleDateString` through Android's ICU
   * (`com.facebook.hermes.intl` over `android.icu`), and the first
   * formatter of the process — the day bar's weekday — cost 12 ms on the
   * JS thread of a Pixel 10 Pro while every later one cost two: the first
   * loads ICU's classes, its pattern generator and the locale's data. Done
   * here on a thread of its own, from the process's first moment, so the
   * JS thread finds them loaded. Best effort: nothing waits for it.
   */
  private fun warmIntl() {
    Thread(
      {
        try {
          val locale = android.icu.util.ULocale.forLocale(java.util.Locale.getDefault())
          val generator = android.icu.text.DateTimePatternGenerator.getInstance(locale)
          val skeletons = arrayOf("EEEE", "dMMM", "jm", "yMMMd")
          for (skeleton in skeletons) {
            android.icu.text.SimpleDateFormat(generator.getBestPattern(skeleton), locale).format(java.util.Date())
          }
          android.icu.text.NumberFormat.getInstance(locale).format(1)
        } catch (_: Throwable) {
          // Then the JS thread loads them, as before.
        }
      },
      "mihrab-intl-warm",
    ).apply { priority = Thread.MIN_PRIORITY + 2 }.start()
  }

  /**
   * THE BUNDLED FACES, AT EVERY WEIGHT.
   *
   * React Native finds a bundled font by file name and STYLE: asked for
   * "Amiri" at weight 600 or 700 it looks for `fonts/Amiri_bold.ttf`, and
   * when there is none — there is not; each face ships one weight — it
   * falls back to `Typeface.create("Amiri", BOLD)`, which is the SYSTEM's
   * Arabic font under our name. Silently: the riwayah chip in the reader
   * header, set in Amiri at 700, was drawn in the system face.
   *
   * Registered here, a family answers every weight from its own file, and
   * a bold request becomes a synthesised bold of the same letters rather
   * than someone else's. Done by the end of `onCreate`, so no text is laid
   * out before the registry is filled.
   */
  private fun registerBundledFonts() {
    val manager = ReactFontManager.getInstance()
    // The UI face: a font XML, so 400/500/700 and italic are real files
    // (res/font/roboto.xml — and why the app carries its own Roboto).
    try {
      manager.addCustomFont(this, UI_FONT, R.font.roboto)
    } catch (e: RuntimeException) {
      Log.w("Mihrab", "could not register the UI font", e)
    }
    for (family in BUNDLED_FONTS) {
      try {
        manager.addCustomFont(family, Typeface.createFromAsset(assets, "fonts/$family.ttf"))
      } catch (e: RuntimeException) {
        // A missing asset leaves React Native's own lookup in place, which
        // is what every build before this one did.
        Log.w("Mihrab", "could not register bundled font $family", e)
      }
    }
  }

  private companion object {
    /** The family every Text asks for on Android — see src/theme/androidUiFont.ts. */
    const val UI_FONT = "Roboto"
    /** File names in android/app/src/main/assets/fonts, without `.ttf`. */
    val BUNDLED_FONTS = listOf("Amiri", "AmiriQuran", "SurahNames", "MihrabMedallion")
  }
}
