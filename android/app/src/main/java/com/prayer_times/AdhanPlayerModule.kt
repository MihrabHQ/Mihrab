package com.prayer_times

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.Looper
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.prayer_times.specs.NativeAdhanPlayerSpec
import java.io.File

/**
 * Plays an adhan in the app, for the picker's ▶ button.
 *
 * WHY NOT THE NOTIFICATION. The preview used to be a notification posted
 * to the adhan's own channel, so that what was heard was exactly what the
 * prayer would play. It is also exactly as silent: a channel's sound is
 * `USAGE_NOTIFICATION`, and a phone on vibrate plays none of it. The card
 * came down, "Adhan preview", and nothing was heard — reported from a
 * Pixel 7 Pro on vibrate (Dec 2026) as a preview that does not work. A
 * person pressing ▶ beside a voice is asking to hear the voice, now,
 * whatever the ringer says; so it is played as media, as iOS has always
 * played it, and takes the audio focus for as long as it lasts so a
 * recitation under it pauses rather than plays through.
 *
 * Only the picker calls this (`AdhanPreview`, `src/native/AdhanPlayer.ts`).
 * The adhan at its time is still the channel's, on Android: the channel
 * plays it whole, with the app closed, which this cannot.
 *
 * `play` and `playPath` answer once it has STARTED — true — or could not
 * be — false. A new one, or `stop`, ends the one playing.
 */
class AdhanPlayerModule(private val reactContext: ReactApplicationContext) :
  NativeAdhanPlayerSpec(reactContext) {

  private val handler = Handler(Looper.getMainLooper())
  private var player: MediaPlayer? = null
  private var focus: AudioFocusRequest? = null

  private val attributes: AudioAttributes =
    AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_MEDIA)
      .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
      .build()

  override fun getName(): String = NAME

  /** A bundled adhan by its `res/raw` name — `adhan_makkah`. */
  override fun play(name: String, promise: Promise) {
    // Letters, digits and underscores only: a resource's name, never a path.
    val id =
      if (RESOURCE_NAME.matches(name)) {
        reactContext.resources.getIdentifier(name, "raw", reactContext.packageName)
      } else {
        0
      }
    if (id == 0) {
      promise.resolve(false)
      return
    }
    start(promise) { mp ->
      reactContext.resources.openRawResourceFd(id).use { fd ->
        mp.setDataSource(fd.fileDescriptor, fd.startOffset, fd.length)
      }
    }
  }

  /** The imported recording, by the path `CustomAdhan` gives for it — and only from the app's own files. */
  override fun playPath(path: String, promise: Promise) {
    val file = File(path)
    val own =
      try {
        val root = reactContext.filesDir.canonicalFile
        val target = file.canonicalFile
        target.isFile && target.path.startsWith(root.path + File.separator)
      } catch (_: Exception) {
        false
      }
    if (!own) {
      promise.resolve(false)
      return
    }
    start(promise) { mp -> mp.setDataSource(file.absolutePath) }
  }

  override fun stop(promise: Promise) {
    handler.post {
      end()
      promise.resolve(null)
    }
  }

  override fun isPlaying(promise: Promise) {
    handler.post {
      promise.resolve(
        try {
          player?.isPlaying == true
        } catch (_: IllegalStateException) {
          false
        }
      )
    }
  }

  override fun invalidate() {
    handler.post { end() }
    super.invalidate()
  }

  private fun start(promise: Promise, source: (MediaPlayer) -> Unit) {
    handler.post {
      end()
      val mp = MediaPlayer()
      player = mp
      var answered = false
      val answer = { started: Boolean ->
        if (!answered) {
          answered = true
          promise.resolve(started)
        }
      }
      try {
        mp.setAudioAttributes(attributes)
        source(mp)
        mp.setOnErrorListener { p, _, _ ->
          if (player === p) end()
          answer(false)
          true
        }
        mp.setOnCompletionListener { p -> if (player === p) end() }
        mp.setOnPreparedListener { p ->
          if (player !== p) {
            answer(false)
            return@setOnPreparedListener
          }
          takeFocus()
          p.start()
          answer(true)
        }
        mp.prepareAsync()
      } catch (_: Exception) {
        if (player === mp) end()
        answer(false)
      }
    }
  }

  /** Main thread only. */
  private fun end() {
    player?.let { p ->
      try {
        if (p.isPlaying) p.stop()
      } catch (_: IllegalStateException) {
      }
      p.release()
    }
    player = null
    dropFocus()
  }

  private fun audio(): AudioManager? =
    reactContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

  private fun takeFocus() {
    val manager = audio() ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val request =
        AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
          .setAudioAttributes(attributes)
          // Another app taking the focus — a call, an alarm — ends the preview.
          .setOnAudioFocusChangeListener({ change ->
            if (change < 0) handler.post { end() }
          }, handler)
          .build()
      focus = request
      manager.requestAudioFocus(request)
    }
  }

  private fun dropFocus() {
    val request = focus ?: return
    focus = null
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      audio()?.abandonAudioFocusRequest(request)
    }
  }

  companion object {
    const val NAME = "AdhanPlayer"
    private val RESOURCE_NAME = Regex("^[a-z0-9_]+$")
  }
}
