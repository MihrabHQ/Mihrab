package com.prayer_times

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build
import com.facebook.react.bridge.ReactApplicationContext
import com.prayer_times.specs.NativeMihrabLaunchSnapshotSpec

/** JS's half of [LaunchSnapshot]: when to keep the screen, and when to let it go. */
class LaunchSnapshotModule(reactContext: ReactApplicationContext) :
  NativeMihrabLaunchSnapshotSpec(reactContext) {

  override fun getName(): String = "MihrabLaunchSnapshot"

  override fun setEligible(value: Boolean) = LaunchSnapshot.setEligible(value)

  override fun setLookKey(key: String, nightMatters: Boolean) = LaunchSnapshot.setLookKey(reactApplicationContext, key, nightMatters)

  override fun hide() = LaunchSnapshot.hide()

  /**
   * Keep the screen as it is now (if it is worth keeping), with the posed
   * hero in `heroFile` drawn at (x, y) dp when given: see LaunchSnapshot.ts.
   */
  override fun captureNow(heroFile: String?, x: Double, y: Double) {
    val activity = reactApplicationContext.currentActivity ?: return
    activity.runOnUiThread { LaunchSnapshot.capture(activity, heroFile, x.toFloat(), y.toFloat(), fromJs = true) }
  }

  /** A still of the screen, faded out over the next screen: see LaunchSnapshot.crossfade. */
  override fun crossfade(durationMs: Double) {
    val activity = reactApplicationContext.currentActivity ?: return
    activity.runOnUiThread { LaunchSnapshot.crossfade(activity, durationMs.toLong()) }
  }

  override fun setHeroState(targetAt: Double, fromAt: Double, posed: Boolean) =
    LaunchSnapshot.setHeroState(targetAt.toLong(), fromAt.toLong(), posed)

  /** Read once, at the first render of the hero: see src/boot/launchWarp.ts. */
  override fun getShownState(): String = LaunchSnapshot.shownState

  /**
   * Whether the app's process was ended by the person since [at] (ms):
   * swiped away from the recent apps, or force-stopped — read before the
   * first frame by src/navigation/resumeWhereLeft.ts, which reopens the
   * screen the app was left on only when the SYSTEM closed it (a reclaim
   * for memory). Android 11's exit records say which it was: a swipe is
   * "user requested", described "remove task"; a force stop is "user
   * requested" too (Android 15: "user stopped"). "kill background" is also
   * filed as user requested, but it is the system's background kill (and
   * a task killer's), so it does not count. The description as an app
   * reads it carries a tag first ("[KILL BACKGROUND] kill background"),
   * hence contains, not startsWith. Before Android 11 nothing
   * says, and the answer is no — the app resumes as it always has.
   */
  override fun closedByUserSince(at: Double): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return false
    return try {
      val app = reactApplicationContext
      val manager = app.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return false
      manager.getHistoricalProcessExitReasons(app.packageName, 0, 16).any { exit ->
        exit.timestamp >= at.toLong() &&
          exit.processName == app.packageName &&
          (
            (exit.reason == ApplicationExitInfo.REASON_USER_REQUESTED &&
              exit.description?.contains("kill background", ignoreCase = true) != true) ||
              (Build.VERSION.SDK_INT >= 35 && exit.reason == ApplicationExitInfo.REASON_USER_STOPPED)
            )
      }
    } catch (_: Throwable) {
      false
    }
  }
}
