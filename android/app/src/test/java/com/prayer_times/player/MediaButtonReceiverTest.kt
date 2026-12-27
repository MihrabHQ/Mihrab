package com.prayer_times.player

import android.app.Application
import android.content.Context
import android.content.Intent
import android.view.KeyEvent
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** A headset's button with the app closed: which presses take the listen up again. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [24, 36], application = Application::class)
class MediaButtonReceiverTest {
  private val down = KeyEvent.ACTION_DOWN

  @Test fun `a press that means play, once`() {
    for (code in listOf(KeyEvent.KEYCODE_MEDIA_PLAY, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, KeyEvent.KEYCODE_HEADSETHOOK)) {
      assertTrue(MediaButtonReceiver.starts(down, code, 0))
      assertFalse(MediaButtonReceiver.starts(KeyEvent.ACTION_UP, code, 0))
      assertFalse(MediaButtonReceiver.starts(down, code, 1))
    }
  }

  @Test fun `pause, stop and next start nothing`() {
    for (code in listOf(KeyEvent.KEYCODE_MEDIA_PAUSE, KeyEvent.KEYCODE_MEDIA_STOP, KeyEvent.KEYCODE_MEDIA_NEXT, KeyEvent.KEYCODE_MEDIA_PREVIOUS)) {
      assertFalse(MediaButtonReceiver.starts(down, code, 0))
    }
  }

  /** Media3 names a receiver on the session only when it finds exactly one. */
  @Test fun `it is the app's one receiver of the button`() {
    val ctx: Context = ApplicationProvider.getApplicationContext()
    val found = ctx.packageManager.queryBroadcastReceivers(Intent(Intent.ACTION_MEDIA_BUTTON).setPackage(ctx.packageName), 0)
    assertEquals(listOf(MediaButtonReceiver::class.java.name), found.map { it.activityInfo.name })
  }
}
