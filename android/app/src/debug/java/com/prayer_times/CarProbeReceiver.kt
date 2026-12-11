package com.prayer_times

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.support.v4.media.MediaBrowserCompat
import android.support.v4.media.session.MediaControllerCompat
import android.util.Log

/**
 * DEBUG BUILDS ONLY — the car's part, played from adb.
 *
 * Android Auto connects a media browser to MihrabMediaBrowserService, reads
 * rows from it, and controls the player through the session it is handed.
 * This does the same and logs what it was given (tag MihrabCarProbe), so the
 * service can be checked on an emulator with no Android Auto on it:
 *
 *   adb shell am broadcast -n com.prayer_times.debug/com.prayer_times.CarProbeReceiver
 *       --es browse root            the rows under an id (root, tab:quran, dir:surahs, …)
 *       --es play s:112             what tapping a row does
 *       --es search "surah yasin"   what saying it does ("" is a bare "play")
 *       --es find "kahf"            what typing it into the car's search box lists
 *       --es transport pause        pause | play | next | previous | stop
 *
 * It is this app talking to itself (same uid), so it says nothing about who
 * else the service answers; `MihrabMediaBrowserService.allowed` has that.
 */
class CarProbeReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val pending = goAsync()
    val app = context.applicationContext
    val main = Handler(Looper.getMainLooper())
    var browser: MediaBrowserCompat? = null
    val done = Runnable {
      try { browser?.disconnect() } catch (_: Throwable) {}
      pending.finish()
    }
    val started = System.currentTimeMillis()
    val callback = object : MediaBrowserCompat.ConnectionCallback() {
      override fun onConnected() {
        val b = browser ?: return
        Log.i(TAG, "connected in ${System.currentTimeMillis() - started} ms, root=${b.root}")
        val controller = MediaControllerCompat(app, b.sessionToken)
        Log.i(TAG, "session: state=${controller.playbackState?.state} actions=${controller.playbackState?.actions} " +
          "now=${controller.metadata?.description?.title} / ${controller.metadata?.description?.subtitle}")
        intent.getStringExtra("browse")?.let { id ->
          b.subscribe(id, object : MediaBrowserCompat.SubscriptionCallback() {
            override fun onChildrenLoaded(parentId: String, children: MutableList<MediaBrowserCompat.MediaItem>) {
              Log.i(TAG, "$parentId: ${children.size} rows")
              for (c in children.take(6) + children.takeLast(if (children.size > 6) 1 else 0)) {
                val x = c.description.extras
                Log.i(TAG, "  ${c.mediaId} | ${c.description.title} | ${c.description.subtitle ?: ""} | " +
                  (if (c.isBrowsable) "folder" else "") + (if (c.isPlayable) "plays" else "") +
                  (x?.getString("android.media.browse.CONTENT_STYLE_GROUP_TITLE_HINT")?.let { " [$it]" } ?: "") +
                  (if (x?.getLong("android.media.extra.DOWNLOAD_STATUS") == 2L) " downloaded" else "") +
                  (if (x?.containsKey("androidx.media.MediaItem.Extras.COMPLETION_PERCENTAGE") == true) " ${x.getDouble("androidx.media.MediaItem.Extras.COMPLETION_PERCENTAGE")}" else ""))
              }
            }
          })
        }
        intent.getStringExtra("find")?.let { q ->
          b.search(q, null, object : MediaBrowserCompat.SearchCallback() {
            override fun onSearchResult(query: String, extras: android.os.Bundle?, items: MutableList<MediaBrowserCompat.MediaItem>) {
              Log.i(TAG, "find '$query': ${items.size} rows")
              for (c in items.take(8)) {
                val group = c.description.extras?.getString("android.media.browse.CONTENT_STYLE_GROUP_TITLE_HINT")
                Log.i(TAG, "  ${c.mediaId} | ${c.description.title} | ${group ?: ""}")
              }
            }
          })
        }
        val t = controller.transportControls
        intent.getStringExtra("play")?.let { Log.i(TAG, "playFromMediaId $it"); t.playFromMediaId(it, null) }
        intent.getStringExtra("search")?.let { Log.i(TAG, "playFromSearch '$it'"); t.playFromSearch(it, null) }
        // A drill with rests over a range ("p:112:1-112:4"): see carPlaybackTask.ts, `probeDrill`.
        intent.getStringExtra("drill")?.let { Log.i(TAG, "drill $it"); CarPlayback.start(app, "probeDrill", mediaId = it) }
        intent.getStringExtra("custom")?.let { Log.i(TAG, "custom action $it"); t.sendCustomAction(it, null) }
        intent.getStringExtra("seek")?.toLongOrNull()?.let { Log.i(TAG, "seek to $it ms"); t.seekTo(it) }
        when (intent.getStringExtra("transport")) {
          "play" -> t.play()
          "pause" -> t.pause()
          "next" -> t.skipToNext()
          "previous" -> t.skipToPrevious()
          "stop" -> t.stop()
        }
        // What the session says once the request has had time to land.
        main.postDelayed({
          Log.i(TAG, "after: state=${controller.playbackState?.state} " +
            "now=${controller.metadata?.description?.title} / ${controller.metadata?.description?.subtitle}")
        }, 6000)
      }

      override fun onConnectionFailed() {
        Log.w(TAG, "connection failed")
      }
    }
    // Whichever service is this build's media browser (res/values/player.xml).
    val service = if (com.prayer_times.player.MihrabPlaybackService.enabled(app)) {
      com.prayer_times.player.MihrabPlaybackService::class.java
    } else {
      MihrabMediaBrowserService::class.java
    }
    browser = MediaBrowserCompat(app, ComponentName(app, service), callback, null)
    browser.connect()
    // A receiver has about ten seconds; the connection and one request fit.
    main.postDelayed(done, 8500)
  }

  private companion object {
    const val TAG = "MihrabCarProbe"
  }
}
