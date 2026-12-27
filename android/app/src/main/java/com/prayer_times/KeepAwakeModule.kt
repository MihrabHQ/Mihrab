package com.prayer_times

import android.view.Window
import android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
import com.facebook.react.bridge.ReactApplicationContext
import com.prayer_times.specs.NativeMihrabKeepAwakeSpec

/**
 * Keeping the screen on while reading or listening: a flag on the window. The
 * counting of who wants it is src/quran/keepAwakeLock.ts; the iPhone's and the
 * Mac's half is MihrabKeepAwake.swift.
 */
class KeepAwakeModule(reactContext: ReactApplicationContext) : NativeMihrabKeepAwakeSpec(reactContext) {
  override fun getName(): String = NAME

  override fun activate() = onWindow { addFlags(FLAG_KEEP_SCREEN_ON) }

  override fun deactivate() = onWindow { clearFlags(FLAG_KEEP_SCREEN_ON) }

  private fun onWindow(change: Window.() -> Unit) {
    val activity = reactApplicationContext.currentActivity ?: return
    activity.runOnUiThread { activity.window.change() }
  }

  companion object {
    const val NAME = "MihrabKeepAwake"
  }
}
