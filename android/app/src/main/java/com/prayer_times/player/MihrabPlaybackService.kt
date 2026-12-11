package com.prayer_times.player

import android.app.PendingIntent
import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.Timeline
import androidx.media3.common.util.UnstableApi
import androidx.media3.database.StandaloneDatabaseProvider
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.cache.CacheDataSource
import androidx.media3.datasource.cache.LeastRecentlyUsedCacheEvictor
import androidx.media3.datasource.cache.SimpleCache
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.PlayerMessage
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaLibraryService
import androidx.media3.session.MediaSession
import com.facebook.react.ReactApplication
import com.facebook.react.bridge.Arguments
import com.prayer_times.BuildConfig
import com.prayer_times.CarCatalogue
import com.prayer_times.R
import java.io.File

/**
 * The recitation's player on Android: ExoPlayer (Media3) and the one media
 * session the notification, the lock screen, a headset and the car all use.
 *
 * docs/media3-player-plan.md has the why. This replaces
 * react-native-track-player's service, and keeps what JavaScript knew of
 * that one exactly: a queue of tracks, positions in seconds FROM THE START
 * OF THE TRACK'S FILE, and the same events under the same names
 * ([MihrabPlayerModule] is the calls; src/quran/audio/mihrabPlayer.ts the
 * other end).
 *
 * ── THE JOINS BETWEEN AYAHS ───────────────────────────────────────────
 *
 * A track may carry `trimStart` / `trimEnd` — silence to skip at each end
 * of an ayah's own file — or `trimStart` / `clipEnd`, where an ayah cut
 * from a whole-surah file starts and ends in it.
 *
 *  - The start is the media item's own (a clipping configuration): the
 *    player opens the file there, so nothing before it is ever heard, and
 *    a join that plays through arrives at it already buffered.
 *  - The end is a message the player delivers when playback reaches that
 *    position ([aimSeam]) — its own clock, not a timer of ours, so it is
 *    as exact with the screen off as on, at any speed, across a seek.
 *
 * Because the item starts at `trimStart`, the player's zero is not the
 * file's. [startMs] is added back wherever a position leaves this class
 * and taken off wherever one comes in, so JavaScript and the system's
 * progress bar still count from the start of the file — which for a
 * whole-surah recitation is the surah, and what a drag on that bar means
 * (playback.ts `seekInRecitation`).
 *
 * ── WHO MAY START WHAT ────────────────────────────────────────────────
 *
 * The service is created by being bound (the module's controller, the
 * car), which Android always allows. It goes to the foreground when a
 * listen starts playing — Media3 does that. A refusal of that (a start
 * from the background that no user action allows) is not a reason to
 * stop: whoever asked is bound to the service and holds the process, as
 * a connected car does, and the old player played on in the same case.
 */
@OptIn(UnstableApi::class)
class MihrabPlaybackService : MediaLibraryService() {

  lateinit var exo: ExoPlayer
    private set
  private var cache: SimpleCache? = null
  var session: MediaLibrarySession? = null
    private set
  private val main = Handler(Looper.getMainLooper())

  /** The queue as JavaScript gave it, index for index with the player's items. */
  val tracks = ArrayList<Bundle>()

  /** A stop that was asked for: an idle player then reads "stopped", not "none". */
  private var stopped = false
  private var everReady = false
  private var lastState = ""
  private var lastIndex = -1
  private var lastTrack: Bundle? = null

  private var foregroundRefused = false
  private var seamMessage: PlayerMessage? = null
  private var seamAt: Pair<Int, Long>? = null

  // ── Life ────────────────────────────────────────────────────────────

  override fun onCreate() {
    super.onCreate()
    val http = DefaultHttpDataSource.Factory()
      // Says what is asking and nothing about the device it asks from.
      .setUserAgent("Mihrab/${BuildConfig.VERSION_NAME} (Android)")
      .setAllowCrossProtocolRedirects(true)
    val upstream = DefaultDataSource.Factory(this, http)
    // A whole-surah recitation streamed is one file queued as many items,
    // and each item fetches its bytes afresh: with the cache the next ayah
    // starts from what the last one already pulled.
    val source = try {
      val store = SimpleCache(
        File(cacheDir, "MihrabPlayer"),
        LeastRecentlyUsedCacheEvictor(cacheBytes),
        StandaloneDatabaseProvider(this),
      )
      cache = store
      CacheDataSource.Factory()
        .setCache(store)
        .setUpstreamDataSourceFactory(upstream)
        .setFlags(CacheDataSource.FLAG_IGNORE_CACHE_ON_ERROR)
    } catch (t: Throwable) {
      Log.w(TAG, "no stream cache", t)
      upstream
    }
    exo = ExoPlayer.Builder(this)
      .setMediaSourceFactory(DefaultMediaSourceFactory(this).setDataSourceFactory(source))
      .setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(C.USAGE_MEDIA)
          // Speech: another app's prompt pauses the recitation rather than
          // talking over it turned down, so no word is lost under one.
          .setContentType(C.AUDIO_CONTENT_TYPE_SPEECH)
          .build(),
        /* handleAudioFocus = */ true,
      )
      // Headphones pulled out: pause, do not carry on from the loudspeaker.
      .setHandleAudioBecomingNoisy(true)
      // Streamed with the screen off: the CPU and the network stay awake
      // while it plays, and only then.
      .setWakeMode(C.WAKE_MODE_NETWORK)
      .build()
    exo.addListener(listener)

    setMediaNotificationProvider(
      DefaultMediaNotificationProvider.Builder(this).build().apply { setSmallIcon(R.drawable.ic_stat_prayer) },
    )
    setListener(object : Listener {
      override fun onForegroundServiceStartNotAllowedException() {
        // Asked again at every update of the notification: said once.
        if (!foregroundRefused) Log.w(TAG, "the foreground was refused; the listen plays on bound")
        foregroundRefused = true
      }
    })

    val open = packageManager.getLaunchIntentForPackage(packageName)
    val builder = MediaLibrarySession.Builder(this, SessionPlayer(this), SessionCallback(this))
    if (open != null) {
      builder.setSessionActivity(
        PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT),
      )
    }
    builder.setMediaButtonPreferences(SessionCallback.buttons(this))
    session = builder.build()
    instance = this
    onReady?.invoke(this)
  }

  override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaLibrarySession? = session

  override fun onDestroy() {
    if (instance === this) instance = null
    main.removeCallbacksAndMessages(null)
    seamMessage?.cancel()
    session?.release()
    session = null
    exo.removeListener(listener)
    exo.release()
    try {
      cache?.release()
    } catch (t: Throwable) {
      Log.w(TAG, "the stream cache did not close", t)
    }
    cache = null
    super.onDestroy()
  }

  /** The session's own buttons, drawn again: shuffle turned, the speed changed, the language did. */
  fun refreshButtons() {
    main.post {
      try {
        session?.setMediaButtonPreferences(SessionCallback.buttons(this))
      } catch (t: Throwable) {
        Log.w(TAG, "the session's buttons were not updated", t)
      }
    }
  }

  // ── The queue ───────────────────────────────────────────────────────

  private fun Bundle?.seconds(key: String): Double? =
    if (this != null && containsKey(key)) getDouble(key).takeIf { it > 0.0 } else null

  /** Where item [index] starts in its file, in milliseconds: the player's zero for it. */
  fun startMs(index: Int): Long = startMs(tracks.getOrNull(index))

  private fun startMs(track: Bundle?): Long = ((track.seconds("trimStart") ?: 0.0) * 1000).toLong()

  /**
   * A track's file, or its artwork. A string with a scheme or a path is
   * that; a bare name is a file bundled with the app (a drill's rest, the
   * artwork), which a release build keeps as a resource under that name —
   * a debug build serves it from Metro at a URL, the first case again.
   */
  private fun uriOf(value: String, kind: String): Uri {
    if (value.startsWith("/")) return Uri.fromFile(File(value))
    if (value.contains("://")) return Uri.parse(value)
    val id = resources.getIdentifier(value.lowercase().replace("-", "_"), kind, packageName)
    if (id == 0) return Uri.parse(value)
    return Uri.Builder()
      .scheme(ContentResolver.SCHEME_ANDROID_RESOURCE)
      .authority(resources.getResourcePackageName(id))
      .appendPath(resources.getResourceTypeName(id))
      .appendPath(resources.getResourceEntryName(id))
      .build()
  }

  private fun itemOf(track: Bundle): MediaItem {
    val url = track.getString("url") ?: throw IllegalArgumentException("a track has no url")
    val meta = MediaMetadata.Builder()
      .setTitle(track.getString("title"))
      .setArtist(track.getString("artist"))
      .setAlbumTitle(track.getString("album"))
      .setIsPlayable(true)
      .setIsBrowsable(false)
    track.getString("artwork")?.takeIf { it.isNotBlank() }?.let { meta.setArtworkUri(uriOf(it, "drawable")) }
    val item = MediaItem.Builder()
      .setUri(uriOf(url, "raw"))
      .setMediaId(track.getString("id") ?: url)
      .setMediaMetadata(meta.build())
    val start = startMs(track)
    if (start > 0) {
      item.setClippingConfiguration(
        MediaItem.ClippingConfiguration.Builder().setStartPositionMs(start).build(),
      )
    }
    return item.build()
  }

  fun add(added: List<Bundle>, before: Int) {
    val at = if (before < 0 || before > tracks.size) tracks.size else before
    val items = added.map { itemOf(it) }
    tracks.addAll(at, added)
    runs = null
    exo.addMediaItems(at, items)
    stopped = false
    if (exo.playbackState == Player.STATE_IDLE) exo.prepare()
    aimSeam()
  }

  fun remove(indexes: List<Int>) {
    for (i in indexes.distinct().sortedDescending()) {
      if (i < 0 || i >= tracks.size) continue
      tracks.removeAt(i)
      runs = null
      exo.removeMediaItem(i)
    }
    aimSeam()
  }

  /** Stop, and forget the queue. */
  fun reset() {
    stopped = true
    exo.playWhenReady = false
    exo.stop()
    exo.clearMediaItems()
    tracks.clear()
    runs = null
    publishState()
  }

  fun play() {
    stopped = false
    if (exo.playbackState == Player.STATE_IDLE && exo.mediaItemCount > 0) exo.prepare()
    // The end of a queue that has stayed loaded: play again is from the top.
    if (exo.playbackState == Player.STATE_ENDED) exo.seekToDefaultPosition(0)
    exo.play()
  }

  fun pause() = exo.pause()

  /** Stop where it is; the queue stays. */
  fun stop() {
    stopped = true
    exo.playWhenReady = false
    exo.stop()
    publishState()
  }

  /** [seconds] from the start of the current track's file. */
  fun seekTo(seconds: Double) {
    if (exo.mediaItemCount == 0) return
    exo.seekTo(((seconds * 1000).toLong() - startMs(exo.currentMediaItemIndex)).coerceAtLeast(0L))
  }

  /** To item [index]: at [seconds] into its file, or with none at its own start. */
  fun skip(index: Int, seconds: Double): Boolean {
    if (index < 0 || index >= tracks.size) return false
    stopped = false
    if (seconds > 0) exo.seekTo(index, ((seconds * 1000).toLong() - startMs(index)).coerceAtLeast(0L))
    else exo.seekToDefaultPosition(index)
    if (exo.playbackState == Player.STATE_IDLE) exo.prepare()
    return true
  }

  fun skipToNext() {
    if (exo.hasNextMediaItem()) exo.seekToNextMediaItem()
  }

  fun progress(): Bundle = Bundle().apply {
    val has = exo.mediaItemCount > 0
    val start = if (has) startMs(exo.currentMediaItemIndex) else 0L
    val duration = exo.duration
    putDouble("position", if (has) (exo.currentPosition + start) / 1000.0 else 0.0)
    putDouble("duration", if (has && duration != C.TIME_UNSET && duration > 0) (duration + start) / 1000.0 else 0.0)
    putDouble("buffered", if (has) (exo.bufferedPosition + start) / 1000.0 else 0.0)
  }

  val activeIndex: Int
    get() = if (tracks.isEmpty()) -1 else exo.currentMediaItemIndex

  // ── What the session is shown (SessionPlayer) ───────────────────────

  private var runs: List<SurahRun>? = null

  /** The queue as surahs: each run of tracks of one surah, in order. Kept until the queue changes. */
  fun surahs(): List<SurahRun> {
    runs?.let { return it }
    val out = ArrayList<SurahRun>()
    var surah: Int? = null
    tracks.forEachIndexed { i, track ->
      val of = surahOf(track)
      val open = out.lastOrNull()
      if (open != null && of != null && of == surah) {
        open.last = i
      } else {
        surah = of
        // Told apart by where it stands among the runs, so the same surah
        // queued twice is two items and a longer queue keeps the old ones.
        out.add(
          SurahRun(
            uid = "${of ?: "x"}#${out.size}",
            first = i,
            last = i,
            title = track.getString("album") ?: track.getString("title"),
            artist = track.getString("artist"),
            artwork = track.getString("artwork")?.takeIf { it.isNotBlank() }?.let { uriOf(it, "drawable") },
            seconds = track.seconds("surahSeconds"),
          ),
        )
      }
    }
    runs = out
    return out
  }

  /** Whether track [index] says where it stands in its surah. */
  private fun inSurah(track: Bundle?): Boolean =
    track != null && track.containsKey("surahOffset") && track.seconds("surahSeconds") != null

  /** The length of the bar while track [index] plays: its surah's, or its file's once that is known. */
  fun barSeconds(index: Int): Double? {
    val track = tracks.getOrNull(index)
    if (inSurah(track)) return track.seconds("surahSeconds")
    val duration = exo.duration
    return if (duration == C.TIME_UNSET || duration <= 0) null else (duration + startMs(track)) / 1000.0
  }

  /** Where the bar is: in the surah where the track says, else in its file. */
  fun barPositionMs(buffered: Boolean): Long {
    if (exo.mediaItemCount == 0) return 0L
    val track = tracks.getOrNull(exo.currentMediaItemIndex)
    val inFile = (if (buffered) exo.bufferedPosition else exo.currentPosition) + startMs(track)
    if (!inSurah(track)) return inFile
    val offset = (track!!.getDouble("surahOffset") * 1000).toLong()
    // A rest is silence after its ayah: the bar waits where the ayah ended.
    val at = if (track.getBoolean("surahHold", false)) offset else offset + inFile
    return at.coerceIn(0L, (track.getDouble("surahSeconds") * 1000).toLong())
  }

  /**
   * A drag on the bar, to [ms] of it.
   *
   * In a whole-surah file the bar is the file, and JavaScript turns the
   * place into the ayah that holds it (playback.ts `seekInRecitation`). In
   * a surah of ayah files it is found here: the ayah of this surah's run
   * that the place falls in — the nearest such, a drill holds one many
   * times — at that place in its file.
   */
  fun barSeek(ms: Long) {
    val index = exo.currentMediaItemIndex
    val track = tracks.getOrNull(index) ?: return
    if (!inSurah(track) || track.seconds("clipEnd") != null) {
      val told = emit("remote-seek", Bundle().apply { putDouble("position", ms / 1000.0) })
      if (!told) seekTo(ms / 1000.0)
      return
    }
    val run = surahs().firstOrNull { index >= it.first && index <= it.last } ?: return
    // Where each ayah of the run begins on the bar, rests left out.
    val starts = (run.first..run.last).mapNotNull { i ->
      val t = tracks[i]
      if (!inSurah(t) || t.getBoolean("surahHold", false)) null
      else Pair(i, (t.getDouble("surahOffset") * 1000).toLong() + startMs(t))
    }
    if (starts.isEmpty()) return
    val holding = starts.filterIndexed { n, (_, start) ->
      val next = starts.drop(n + 1).firstOrNull { it.second > start }?.second ?: Long.MAX_VALUE
      ms >= start && ms < next
    }
    val (to, _) = holding.minByOrNull { kotlin.math.abs(it.first - index) } ?: starts.first()
    val inFile = (ms - (tracks[to].getDouble("surahOffset") * 1000).toLong()).coerceAtLeast(startMs(to))
    skip(to, inFile / 1000.0)
  }

  // ── The joins ───────────────────────────────────────────────────────

  /**
   * Aim at the current track's last sound.
   *
   * `clipEnd` is known at once. `trimEnd` counts back from the end of the
   * file, whose length the player learns as it loads: this is called
   * again then (a timeline change), and does nothing until it can.
   */
  private fun aimSeam() {
    val index = exo.currentMediaItemIndex
    val track = if (exo.mediaItemCount == 0) null else tracks.getOrNull(index)
    val clipEnd = track.seconds("clipEnd")
    val trimEnd = track.seconds("trimEnd")
    val end: Long? = when {
      track == null -> null
      clipEnd != null -> (clipEnd * 1000).toLong() - startMs(track)
      trimEnd != null -> {
        val duration = exo.duration
        if (duration == C.TIME_UNSET || duration <= 0) null
        else (duration - (trimEnd * 1000).toLong()).takeIf { it > 0 }
      }
      else -> null
    }
    val aim = if (end == null || end <= 0) null else Pair(index, end)
    if (aim == seamAt && (aim == null || seamMessage != null)) return
    seamMessage?.cancel()
    seamMessage = null
    seamAt = aim
    if (aim == null) return
    val clip = clipEnd != null
    seamMessage = exo.createMessage { _, _ -> onSeam(index, clip) }
      .setLooper(Looper.getMainLooper())
      .setPosition(index, aim.second)
      .setDeleteAfterDelivery(true)
      .send()
  }

  private fun onSeam(index: Int, clip: Boolean) {
    seamMessage = null
    seamAt = null
    if (exo.currentMediaItemIndex != index) return
    when {
      // On to the next, at its own start. With the queue on repeat the
      // last one's next is the first.
      exo.hasNextMediaItem() -> exo.seekToNextMediaItem()
      // The last ayah of a queue of files ends as it was recorded.
      !clip -> Unit
      // The last clip does not run on into the rest of its surah.
      else -> stop()
    }
  }

  // ── What JavaScript hears ───────────────────────────────────────────

  private fun state(): String = when {
    exo.playerError != null -> "error"
    exo.playbackState == Player.STATE_IDLE -> if (stopped) "stopped" else "none"
    exo.playbackState == Player.STATE_ENDED -> "ended"
    exo.playbackState == Player.STATE_BUFFERING -> if (everReady) "buffering" else "loading"
    exo.isPlaying -> "playing"
    else -> "paused"
  }

  fun stateBundle(): Bundle = Bundle().apply { putString("state", state()) }

  private fun publishState() {
    val now = state()
    if (now == lastState) return
    lastState = now
    emit("playback-state", stateBundle())
    main.removeCallbacks(tick)
    if (now == "playing") main.postDelayed(tick, PROGRESS_MS)
  }

  /** Once a second while it plays, as the old player's `progressUpdateEventInterval: 1`. */
  private val tick = object : Runnable {
    override fun run() {
      if (!exo.isPlaying) return
      emit("playback-progress-updated", progress().apply { putInt("track", exo.currentMediaItemIndex) })
      main.postDelayed(this, PROGRESS_MS)
    }
  }

  private val listener = object : Player.Listener {
    override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
      everReady = false
      val index = if (exo.mediaItemCount == 0) -1 else exo.currentMediaItemIndex
      val track = tracks.getOrNull(index)
      emit(
        "playback-active-track-changed",
        Bundle().apply {
          putDouble("lastPosition", 0.0)
          if (lastIndex >= 0) putInt("lastIndex", lastIndex)
          lastTrack?.let { putBundle("lastTrack", it) }
          if (track != null) {
            putInt("index", index)
            putBundle("track", track)
          }
        },
      )
      lastIndex = index
      lastTrack = track
      aimSeam()
    }

    override fun onTimelineChanged(timeline: Timeline, reason: Int) = aimSeam()

    override fun onPlaybackStateChanged(playbackState: Int) {
      if (playbackState == Player.STATE_READY) {
        everReady = true
        aimSeam()
      }
      publishState()
      if (playbackState == Player.STATE_ENDED) {
        emit(
          "playback-queue-ended",
          Bundle().apply {
            putInt("track", exo.currentMediaItemIndex)
            putDouble("position", (exo.currentPosition + startMs(exo.currentMediaItemIndex)) / 1000.0)
          },
        )
      }
    }

    override fun onIsPlayingChanged(isPlaying: Boolean) = publishState()

    override fun onPlayWhenReadyChanged(playWhenReady: Boolean, reason: Int) = publishState()

    override fun onPlayerError(error: PlaybackException) {
      publishState()
      emit(
        "playback-error",
        Bundle().apply {
          putString("code", error.errorCodeName)
          putString("message", error.message ?: error.errorCodeName)
        },
      )
    }

    override fun onPlayerErrorChanged(error: PlaybackException?) = publishState()

    override fun onPlaybackParametersChanged(playbackParameters: androidx.media3.common.PlaybackParameters) = refreshButtons()
  }

  /**
   * Send [name] to JavaScript; false when there is none running to hear it
   * (the car's first seconds with the app closed), so the caller can do the
   * plain thing instead.
   */
  fun emit(name: String, data: Bundle? = null): Boolean {
    val context = (applicationContext as? ReactApplication)?.reactHost?.currentReactContext ?: return false
    return try {
      context.emitDeviceEvent(name, data?.let { Arguments.fromBundle(it) })
      true
    } catch (t: Throwable) {
      Log.w(TAG, "$name did not reach JavaScript", t)
      false
    }
  }

  companion object {
    const val TAG = "MihrabPlayer"
    private const val PROGRESS_MS = 1000L

    /** The stream cache's size in bytes; set before the service is first bound. */
    @JvmStatic
    @Volatile
    var cacheBytes: Long = 256L * 1024 * 1024

    /** The running service; null before it is bound and after it is destroyed. Main thread. */
    @JvmStatic
    @Volatile
    var instance: MihrabPlaybackService? = null
      private set

    /** Told when the service has a player. Main thread. */
    @JvmStatic
    @Volatile
    var onReady: ((MihrabPlaybackService) -> Unit)? = null

    /** As `src/car/carCatalogue.ts` names them. A folder nobody has open costs nothing to announce. */
    private val EVERY_FOLDER = listOf(
      CarCatalogue.ROOT, CarCatalogue.RECENT_ROOT,
      "tab:listen", "tab:quran", "tab:hifz", "tab:reciters",
      "dir:surahs", "dir:juz", "dir:passages", "dir:prayers",
    )

    /** The car's rows changed: whoever has [folders] open (null: any folder) reads them again. */
    @JvmStatic
    fun catalogueChanged(folders: List<String>?) {
      val service = instance ?: return
      Handler(Looper.getMainLooper()).post {
        val session = service.session ?: return@post
        for (id in folders ?: EVERY_FOLDER) {
          try {
            session.notifyChildrenChanged(id, CarCatalogue.children(service, id).size, null)
          } catch (t: Throwable) {
            Log.w(TAG, "the car was not told $id changed", t)
          }
        }
      }
    }

    /** Whether this build plays through this service (res/values/player.xml), or the old library's. */
    @JvmStatic
    fun enabled(context: Context): Boolean = context.resources.getBoolean(R.bool.mihrab_own_player)
  }
}
