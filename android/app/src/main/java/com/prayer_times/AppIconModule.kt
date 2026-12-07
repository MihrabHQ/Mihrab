package com.prayer_times

import android.content.ComponentName
import android.content.pm.PackageManager
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.prayer_times.specs.NativeMihrabAppIconSpec

/**
 * The app's icon, as a choice (Settings › Appearance › App icon).
 *
 * Every icon is an `<activity-alias>` in the manifest with the launcher
 * filter — `.MainActivity` for the default, `.Icon_<id>` for the others
 * (written by branding/tools/build_app_icons.py) — and exactly one is
 * enabled. Choosing one enables it and disables the rest. The list is read
 * from the package itself, so this file never names an icon.
 *
 * `DONT_KILL_APP`: the app stays open; the launcher redraws its entry in its
 * own time (a few seconds on most, and some take the old shortcut off the
 * home screen — the new one is in the app drawer).
 */
class AppIconModule(private val reactContext: ReactApplicationContext) :
  NativeMihrabAppIconSpec(reactContext) {

  override fun getName(): String = NAME

  private val prefix get() = "${AppActivity::class.java.`package`!!.name}.Icon_"
  private val defaultName get() = "${AppActivity::class.java.`package`!!.name}.MainActivity"

  /** Every launcher alias of this app: the default first. */
  private fun aliases(): List<String> {
    val pm = reactContext.packageManager
    val flags = PackageManager.GET_ACTIVITIES or PackageManager.MATCH_DISABLED_COMPONENTS
    val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      pm.getPackageInfo(reactContext.packageName, PackageManager.PackageInfoFlags.of(flags.toLong()))
    } else {
      @Suppress("DEPRECATION")
      pm.getPackageInfo(reactContext.packageName, flags)
    }
    val others = info.activities.orEmpty().map { it.name }.filter { it.startsWith(prefix) }
    return listOf(defaultName) + others
  }

  private fun enabled(name: String): Boolean {
    val state = reactContext.packageManager.getComponentEnabledSetting(ComponentName(reactContext.packageName, name))
    return when (state) {
      PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
      PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> name == defaultName
      else -> false
    }
  }

  /** The id of the icon in use, or "default". */
  override fun current(promise: Promise) {
    try {
      val on = aliases().firstOrNull { it != defaultName && enabled(it) }
      promise.resolve(on?.removePrefix(prefix) ?: "default")
    } catch (e: Throwable) {
      promise.reject("app-icon", e.javaClass.simpleName)
    }
  }

  /** The ids this build carries. */
  override fun available(promise: Promise) {
    try {
      val out = com.facebook.react.bridge.Arguments.createArray()
      aliases().filter { it != defaultName }.forEach { out.pushString(it.removePrefix(prefix)) }
      promise.resolve(out)
    } catch (e: Throwable) {
      promise.reject("app-icon", e.javaClass.simpleName)
    }
  }

  override fun set(id: String, promise: Promise) {
    try {
      val all = aliases()
      val want = if (id == "default") defaultName else prefix + id
      if (want !in all) return promise.reject("app-icon", "unknown")
      // The Do Not Disturb rule may name the default alias: see PrayerSilence.
      PrayerSilence.pointRuleAtApp(reactContext)
      val pm = reactContext.packageManager
      // The chosen one on first, so there is never a moment with no launcher entry.
      pm.setComponentEnabledSetting(
        ComponentName(reactContext.packageName, want),
        PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
        PackageManager.DONT_KILL_APP,
      )
      for (name in all) {
        if (name == want || !enabled(name)) continue
        pm.setComponentEnabledSetting(
          ComponentName(reactContext.packageName, name),
          PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
          PackageManager.DONT_KILL_APP,
        )
      }
      promise.resolve(null)
    } catch (e: Throwable) {
      promise.reject("app-icon", e.javaClass.simpleName)
    }
  }

  companion object {
    const val NAME = "MihrabAppIcon"
  }
}
