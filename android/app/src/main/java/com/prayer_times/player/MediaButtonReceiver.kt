package com.prayer_times.player

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.view.KeyEvent
import com.prayer_times.CarPlayback

/**
 * The play button of a headset (or of a car, a watch) while Mihrab is closed
 * and was the last to play: the listen is taken up where it was.
 *
 * The system sends the press here only then: with the player up, the session
 * hears its own buttons (SessionCallback). Media3 finds this receiver by its
 * intent filter and names it on the session, and the system remembers it
 * after the app is gone.
 *
 * Not Media3's own MediaButtonReceiver: that one starts the player's service
 * and must have it playing within seconds, or the system closes the app. What
 * to play is only known to JavaScript, which has to start first, so the press
 * goes the way the car's bare "play" goes, in a service of its own.
 */
class MediaButtonReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_MEDIA_BUTTON) return
    val key = if (Build.VERSION.SDK_INT >= 33) {
      intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT, KeyEvent::class.java)
    } else {
      @Suppress("DEPRECATION")
      intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT)
    }
    if (key != null && starts(key.action, key.keyCode, key.repeatCount)) {
      CarPlayback.start(context.applicationContext, "play")
    }
  }

  companion object {
    /** One press of a button that means "play": not its release, not a held one, not pause or next. */
    fun starts(action: Int, code: Int, repeat: Int): Boolean =
      action == KeyEvent.ACTION_DOWN && repeat == 0 &&
        (code == KeyEvent.KEYCODE_MEDIA_PLAY || code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE || code == KeyEvent.KEYCODE_HEADSETHOOK)
  }
}
