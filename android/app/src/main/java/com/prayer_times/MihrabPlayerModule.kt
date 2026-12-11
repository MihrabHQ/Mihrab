package com.prayer_times

import android.content.ComponentName
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.annotation.OptIn
import androidx.core.content.ContextCompat
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.google.common.util.concurrent.ListenableFuture
import com.prayer_times.player.MihrabPlaybackService
import com.prayer_times.specs.NativeMihrabPlayerSpec

/**
 * The recitation's player, as JavaScript calls it (the contract is
 * src/native/specs/NativeMihrabPlayer.ts; src/quran/audio/mihrabPlayer.ts
 * gives it the shape the app's listen logic was written against).
 *
 * The player lives in [MihrabPlaybackService]. This holds a media
 * controller to it for one reason: a connected controller is what creates
 * the service and keeps it for as long as the app's process lives, by
 * binding — which Android allows from anywhere, where starting a service
 * from the background is refused. The calls themselves go to the service
 * directly, in this process, on the main thread: they need the queue as
 * JavaScript knows it (a track's own start in its file), which a
 * controller does not carry.
 *
 * Every call but `enabled` and `setup` rejects with
 * `player_not_initialized` until `setup` has resolved, as the old
 * library's did.
 */
@OptIn(UnstableApi::class)
class MihrabPlayerModule(private val reactContext: ReactApplicationContext) :
  NativeMihrabPlayerSpec(reactContext) {

  private val main = Handler(Looper.getMainLooper())
  private var controller: ListenableFuture<MediaController>? = null

  override fun getName(): String = "MihrabPlayer"

  override fun enabled(): Boolean = MihrabPlaybackService.enabled(reactContext)

  private fun <T> on(promise: Promise, block: (MihrabPlaybackService) -> T) {
    main.post {
      val service = MihrabPlaybackService.instance
      if (service == null) {
        promise.reject("player_not_initialized", "The player is not initialized. Call setup first.")
        return@post
      }
      try {
        val result = block(service)
        promise.resolve(if (result is Unit) null else result)
      } catch (t: Throwable) {
        promise.reject("player_error", t.message ?: t.javaClass.simpleName, t)
      }
    }
  }

  override fun setup(options: ReadableMap, promise: Promise) {
    main.post {
      if (MihrabPlaybackService.instance != null) {
        promise.resolve(null)
        return@post
      }
      if (options.hasKey("maxCacheSize")) {
        val bytes = options.getDouble("maxCacheSize").toLong()
        if (bytes > 0) MihrabPlaybackService.cacheBytes = bytes
      }
      try {
        val pending = controller ?: MediaController.Builder(
          reactContext,
          SessionToken(reactContext, ComponentName(reactContext, MihrabPlaybackService::class.java)),
        ).buildAsync().also { controller = it }
        pending.addListener(
          {
            try {
              pending.get()
              if (MihrabPlaybackService.instance != null) promise.resolve(null)
              else promise.reject("player_error", "The player's service did not start.")
            } catch (t: Throwable) {
              controller = null
              Log.w(MihrabPlaybackService.TAG, "the player's service could not be reached", t)
              promise.reject("player_error", t.message ?: "The player's service could not be reached.", t)
            }
          },
          ContextCompat.getMainExecutor(reactContext),
        )
      } catch (t: Throwable) {
        controller = null
        promise.reject("player_error", t.message ?: t.javaClass.simpleName, t)
      }
    }
  }

  private fun bundles(list: ReadableArray): List<Bundle> {
    val out = ArrayList<Bundle>(list.size())
    for (i in 0 until list.size()) {
      val map = list.getMap(i) ?: continue
      out.add(Arguments.toBundle(map) ?: continue)
    }
    return out
  }

  override fun add(tracks: ReadableArray, insertBeforeIndex: Double, promise: Promise) {
    val added = try {
      bundles(tracks)
    } catch (t: Throwable) {
      promise.reject("invalid_track_object", t.message, t)
      return
    }
    on(promise) { it.add(added, insertBeforeIndex.toInt()) }
  }

  override fun remove(indexes: ReadableArray, promise: Promise) {
    val list = (0 until indexes.size()).map { indexes.getDouble(it).toInt() }
    on(promise) { it.remove(list) }
  }

  override fun reset(promise: Promise) = on(promise) { it.reset() }

  override fun play(promise: Promise) = on(promise) { it.play() }

  override fun pause(promise: Promise) = on(promise) { it.pause() }

  override fun stop(promise: Promise) = on(promise) { it.stop() }

  override fun seekTo(seconds: Double, promise: Promise) = on(promise) { it.seekTo(seconds) }

  override fun skip(index: Double, initialPosition: Double, promise: Promise) = on(promise) {
    if (!it.skip(index.toInt(), initialPosition)) throw IndexOutOfBoundsException("The track index is out of bounds")
  }

  override fun skipToNext(promise: Promise) = on(promise) { it.skipToNext() }

  override fun setRate(rate: Double, promise: Promise) = on(promise) { it.exo.setPlaybackSpeed(rate.toFloat()) }

  override fun getRate(promise: Promise) = on(promise) { it.exo.playbackParameters.speed.toDouble() }

  /** 0 off, 1 the track, 2 the queue: the player's own numbers. */
  override fun setRepeatMode(mode: Double, promise: Promise) = on(promise) { it.exo.repeatMode = mode.toInt().coerceIn(0, 2) }

  override fun getRepeatMode(promise: Promise) = on(promise) { it.exo.repeatMode.toDouble() }

  override fun getQueue(promise: Promise) = on(promise) { service ->
    Arguments.createArray().apply { service.tracks.forEach { pushMap(Arguments.fromBundle(it)) } }
  }

  override fun getTrack(index: Double, promise: Promise) = on(promise) { service ->
    service.tracks.getOrNull(index.toInt())?.let { Arguments.fromBundle(it) }
  }

  override fun getActiveTrack(promise: Promise) = on(promise) { service ->
    service.tracks.getOrNull(service.activeIndex)?.let { Arguments.fromBundle(it) }
  }

  /** -1 with an empty queue. */
  override fun getActiveTrackIndex(promise: Promise) = on(promise) { it.activeIndex.toDouble() }

  override fun getProgress(promise: Promise) = on(promise) { Arguments.fromBundle(it.progress()) }

  override fun getPlaybackState(promise: Promise) = on(promise) { Arguments.fromBundle(it.stateBundle()) }

  // Events go out through the device event emitter (MihrabPlaybackService.emit).
  override fun addListener(eventName: String) = Unit

  override fun removeListeners(count: Double) = Unit
}
