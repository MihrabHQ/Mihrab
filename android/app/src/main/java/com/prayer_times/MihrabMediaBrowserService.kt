package com.prayer_times

import android.content.Context
import android.os.Bundle
import android.os.Process
import android.provider.MediaStore
import android.support.v4.media.MediaBrowserCompat.MediaItem
import android.support.v4.media.session.MediaSessionCompat
import android.util.Log
import androidx.media.MediaBrowserServiceCompat
import androidx.media.utils.MediaConstants
import com.doublesymmetry.trackplayer.module.MusicModule
import com.doublesymmetry.trackplayer.service.MusicService
import com.facebook.react.ReactApplication
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext

/**
 * Mihrab in the car: what Android Auto connects to.
 *
 * The car draws its media screens itself, from two things an app gives it: a
 * tree of rows to browse, and a media session to show and control what is
 * playing. This service is the first (rows from [CarCatalogue]) and hands
 * over the second — which is NOT a session of its own. It is the player's:
 * the one the notification and the lock screen already use, reached through
 * `MusicService.carToken` (the react-native-track-player patch). Two
 * sessions would be two players on the driver's screen.
 *
 * ── THE SESSION MAY NOT EXIST YET ─────────────────────────────────────
 *
 * The player is set up by JavaScript the first time something is played,
 * and the car can connect with the app closed. Then there is no session to
 * hand over, so connecting starts the "CarPlayback" task with `prepare`,
 * which sets the player up and plays nothing; the token arrives through
 * `MusicService.onCarSession` and the car's connection completes then.
 *
 * ── WHAT THE CAR ASKS THAT THE PLAYER CANNOT ANSWER ───────────────────
 *
 * Pause, next and previous go to the player as they do from a lock screen.
 * "Play this row", "play what I said" and a bare play with nothing loaded
 * are handed to the same task (`MusicService.carRequests`), which starts
 * the listen the way the Listen page does. Nothing is played from here, and
 * nothing is ever played because the car connected.
 *
 * docs/android-auto-plan.md has the design.
 */
class MihrabMediaBrowserService : MediaBrowserServiceCompat() {

  override fun onCreate() {
    super.onCreate()
    instance = this
    val app = applicationContext
    // Kept for as long as the process lives, on the application's context:
    // the session can be asked to play after this service has been unbound.
    MusicService.carRequests = object : MusicService.CarRequests {
      override fun play() = CarPlayback.start(app, "play")

      override fun playFromMediaId(mediaId: String, extras: Bundle?) =
        CarPlayback.start(app, "playId", mediaId = mediaId)

      override fun playFromSearch(query: String, extras: Bundle?) =
        CarPlayback.start(
          app,
          "search",
          query = query,
          title = extras?.getString(MediaStore.EXTRA_MEDIA_TITLE),
          artist = extras?.getString(MediaStore.EXTRA_MEDIA_ARTIST),
        )
    }
    // For as long as a car is connected the player may be set up with no
    // activity in front, however long JavaScript takes to start: the
    // widget's ten seconds are the time Android gives a foreground service
    // to start, and this setup needs none (the player's service is bound
    // when its start is refused; see the react-native-track-player patch).
    // Found on the Automotive emulator, where a cold start outran them and
    // the car was left waiting for a session that never came.
    MusicModule.allowBackgroundSetupUntil = Long.MAX_VALUE
    val token = MusicService.carToken
    if (token != null) {
      adopt(token)
    } else {
      MusicService.onCarSession = { adopt(it) }
      CarPlayback.start(app, "prepare")
    }
  }

  /** A service takes one token for its life: the first there is. */
  private fun adopt(token: MediaSessionCompat.Token) {
    if (sessionToken != null) return
    try {
      sessionToken = token
    } catch (t: IllegalStateException) {
      Log.w(TAG, "the session token was already set", t)
    }
  }

  override fun onDestroy() {
    if (instance === this) instance = null
    MusicService.onCarSession = null
    MusicModule.allowBackgroundSetupUntil = 0L
    super.onDestroy()
  }

  /**
   * Who may read the tree. The car, the Assistant and the system; this app
   * itself. Anyone else is answered — refusing outright makes some callers
   * retry forever — with a root that has nothing under it.
   */
  override fun onGetRoot(clientPackageName: String, clientUid: Int, rootHints: Bundle?): BrowserRoot {
    // The system's own media controls (the player kept in the shade after
    // the app has gone) ask for the one thing to resume, and get it: a
    // press there carries on the listen. They get nothing else.
    if (clientPackageName == SYSTEM_UI && owns(this, clientPackageName, clientUid)) {
      val recent = rootHints?.getBoolean(BrowserRoot.EXTRA_RECENT) == true
      return BrowserRoot(if (recent) CarCatalogue.RECENT_ROOT else CarCatalogue.EMPTY_ROOT, null)
    }
    if (!allowed(this, clientPackageName, clientUid)) {
      Log.i(TAG, "not the car: $clientPackageName")
      return BrowserRoot(CarCatalogue.EMPTY_ROOT, null)
    }
    val extras = Bundle().apply {
      // The car's own search box, answered from the catalogue (onSearch).
      putBoolean(MediaConstants.BROWSER_SERVICE_EXTRAS_KEY_SEARCH_SUPPORTED, true)
      // Lists throughout: there is no artwork to tell 114 tiles apart.
      // Folders as a category list: their icons are drawn as icons, tinted
      // by the car, and not as artwork.
      putInt(
        MediaConstants.DESCRIPTION_EXTRAS_KEY_CONTENT_STYLE_BROWSABLE,
        MediaConstants.DESCRIPTION_EXTRAS_VALUE_CONTENT_STYLE_CATEGORY_LIST_ITEM,
      )
      putInt(
        MediaConstants.DESCRIPTION_EXTRAS_KEY_CONTENT_STYLE_PLAYABLE,
        MediaConstants.DESCRIPTION_EXTRAS_VALUE_CONTENT_STYLE_LIST_ITEM,
      )
    }
    return BrowserRoot(CarCatalogue.ROOT, extras)
  }

  override fun onLoadChildren(parentId: String, result: Result<MutableList<MediaItem>>) {
    result.sendResult(CarCatalogue.children(this, parentId))
  }

  /** What was typed into the car's search box, or the "search results" of what was said. */
  override fun onSearch(query: String, extras: Bundle?, result: Result<MutableList<MediaItem>>) {
    result.sendResult(CarCatalogue.search(this, query))
  }

  companion object {
    private const val TAG = "MihrabCar"

    @Volatile
    private var instance: MihrabMediaBrowserService? = null

    /**
     * The rows changed: a connected car reads [folders] again, or with null
     * every folder it may have open.
     */
    fun catalogueChanged(folders: List<String>?) {
      val service = instance ?: return
      for (id in folders ?: EVERY_FOLDER) service.notifyChildrenChanged(id)
    }

    /** As `src/car/carCatalogue.ts` names them. An id that is not open costs nothing to notify. */
    private val EVERY_FOLDER = listOf(
      CarCatalogue.ROOT, CarCatalogue.RECENT_ROOT,
      "tab:listen", "tab:quran", "tab:hifz", "tab:reciters",
      "dir:surahs", "dir:juz", "dir:passages", "dir:prayers",
    )

    private const val SYSTEM_UI = "com.android.systemui"

    /** The name is the caller's claim; the uid is the system's word. */
    private fun owns(context: Context, packageName: String, uid: Int): Boolean = try {
      context.packageManager.getPackagesForUid(uid)?.contains(packageName) == true
    } catch (t: Throwable) {
      false
    }

    /** Android Auto, cars with Google built in, the Assistant and its car twin. */
    private val CARS = setOf(
      "com.google.android.projection.gearhead",
      "com.google.android.carassistant",
      "com.google.android.googlequicksearchbox",
      "com.google.android.apps.automotive.templates.host",
      "com.android.car.media",
    )

    /** Debug builds only: Google's head-unit simulator and media controller test app. */
    private val TOOLS = setOf(
      "com.google.android.autosimulator",
      "com.example.android.mediacontroller",
    )

    fun allowed(context: Context, packageName: String, uid: Int): Boolean {
      if (uid == Process.myUid() || uid == Process.SYSTEM_UID) return true
      // A name that does not belong to the uid is nobody we know.
      if (!owns(context, packageName, uid)) return false
      return packageName in CARS || (BuildConfig.DEBUG && packageName in TOOLS)
    }
  }
}

/**
 * Hands one of the car's requests to the JavaScript "CarPlayback" task
 * (src/car/carPlaybackTask.ts).
 *
 * ── TWO WAYS IN ───────────────────────────────────────────────────────
 *
 * The widget's way first: a headless service (TilawahWidgetHeadlessService),
 * which holds a wake lock and keeps the process for as long as the task
 * runs. Android allows that when the app is in front, already playing, or —
 * the car's case for "play this" — for the seconds after a media session
 * callback.
 *
 * It refuses it otherwise, and `prepare` is otherwise: the car connecting
 * is not something the user did, so no service may be started for it. Then
 * the task is run in this process as it is, with no service around it.
 * That is enough here, and only here: the process is held by the car's
 * binding to the media browser for as long as the car is connected, which
 * is longer than any of these tasks.
 */
object CarPlayback {
  private const val TAG = "MihrabCar"
  const val TASK = "CarPlayback"
  /** As the widget's task: the start of a listen fits well inside it. */
  private const val TIMEOUT_MS = 30_000L

  fun start(
    context: Context,
    action: String,
    mediaId: String? = null,
    query: String? = null,
    title: String? = null,
    artist: String? = null,
  ) {
    val extras = Bundle().apply {
      artist?.let { putString("artist", it) }
      putString("action", action)
      mediaId?.let { putString("mediaId", it) }
      query?.let { putString("query", it) }
      title?.let { putString("title", it) }
    }
    runTask(context, TASK, extras)
  }

  /** The same two ways in for another registered task: the session's own buttons run "TilawahWidget". */
  fun runTask(context: Context, task: String, extras: Bundle) {
    try {
      TilawahWidgetHeadlessService.startTask(context, task, extras)
    } catch (refused: Throwable) {
      // ForegroundServiceStartNotAllowedException, or its older cousins.
      Log.i(TAG, "no service for $task (${refused.javaClass.simpleName}); running the task in place")
      runInPlace(context, task, extras)
    }
  }

  private fun runInPlace(context: Context, task: String, extras: Bundle) {
    val host = (context.applicationContext as? ReactApplication)?.reactHost
    if (host == null) {
      Log.w(TAG, "no React host: the request is dropped")
      return
    }
    val config = HeadlessJsTaskConfig(task, Arguments.fromBundle(extras), TIMEOUT_MS, true)
    UiThreadUtil.runOnUiThread {
      try {
        val running = host.currentReactContext
        if (running != null) {
          HeadlessJsTaskContext.getInstance(running).startTask(config)
        } else {
          // A cold process: JavaScript is started, and the task with it.
          host.addReactInstanceEventListener(object : ReactInstanceEventListener {
            override fun onReactContextInitialized(context: ReactContext) {
              host.removeReactInstanceEventListener(this)
              UiThreadUtil.runOnUiThread { HeadlessJsTaskContext.getInstance(context).startTask(config) }
            }
          })
          host.start()
        }
      } catch (t: Throwable) {
        Log.w(TAG, "the task could not be run in place", t)
      }
    }
  }
}
