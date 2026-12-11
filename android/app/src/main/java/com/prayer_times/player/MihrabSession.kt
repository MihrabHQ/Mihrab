package com.prayer_times.player

import android.os.Bundle
import android.os.Process
import android.provider.MediaStore
import android.support.v4.media.MediaBrowserCompat
import android.util.Log
import androidx.annotation.OptIn
import androidx.media.utils.MediaConstants
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.LibraryResult
import androidx.media3.session.MediaLibraryService.LibraryParams
import androidx.media3.session.MediaLibraryService.MediaLibrarySession
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSession.ConnectionResult
import androidx.media3.session.MediaSession.ControllerInfo
import androidx.media3.session.MediaSession.MediaItemsWithStartPosition
import androidx.media3.session.CommandButton
import androidx.media3.session.SessionCommand
import androidx.media3.session.SessionCommands
import androidx.media3.session.SessionResult
import androidx.media3.session.SessionError
import com.google.common.collect.ImmutableList
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import com.prayer_times.BuildConfig
import com.prayer_times.CarCatalogue
import com.prayer_times.CarPlayback
import com.prayer_times.TilawahWidgetStore

/**
 * Who may connect to the session, what they may browse, and what happens
 * when one of them says "play this".
 *
 * ── WHO ───────────────────────────────────────────────────────────────
 *
 * The service is exported: the car is another app. The app itself, the
 * system and the car (Android Auto, cars with Google built in, the
 * Assistant) get the session and the rows. Anyone else is connected —
 * refusing outright makes some callers retry for ever — to a session they
 * can do nothing with and a library with nothing in it.
 *
 * ── PLAY THIS ─────────────────────────────────────────────────────────
 *
 * A row tapped in the car, something said to the Assistant, or a bare
 * "play" with nothing loaded arrive here as media items to set. They are
 * never set: an id is not a file, and what it means — which ayahs, in which
 * reciter's voice, from where — only the app knows. The request goes to the
 * "CarPlayback" task (src/car/carPlaybackTask.ts), which starts the listen
 * the way the Listen page does, and the session is told there is nothing
 * to set. Nothing is ever played because a car connected.
 */
@OptIn(UnstableApi::class)
class SessionCallback(private val service: MihrabPlaybackService) : MediaLibrarySession.Callback {

  private fun known(session: MediaSession, controller: ControllerInfo): Boolean =
    controller.uid == Process.myUid() ||
      controller.isTrusted ||
      session.isMediaNotificationController(controller) ||
      session.isAutomotiveController(controller) ||
      session.isAutoCompanionController(controller) ||
      controller.packageName in CARS ||
      (BuildConfig.DEBUG && controller.packageName in TOOLS)

  override fun onConnect(session: MediaSession, controller: ControllerInfo): ConnectionResult {
    if (!known(session, controller)) {
      Log.i(TAG, "a stranger: ${controller.packageName}")
      return ConnectionResult.AcceptedResultBuilder(session)
        .setAvailableSessionCommands(SessionCommands.EMPTY)
        .setAvailablePlayerCommands(Player.Commands.EMPTY)
        .build()
    }
    val commands = ConnectionResult.DEFAULT_SESSION_AND_LIBRARY_COMMANDS.buildUpon()
    for (action in ACTIONS) commands.add(SessionCommand(action, Bundle.EMPTY))
    return ConnectionResult.AcceptedResultBuilder(session)
      .setAvailableSessionCommands(commands.build())
      .setMediaButtonPreferences(buttons(service))
      .build()
  }

  /**
   * One of the session's own buttons. What each does is the Tilawah
   * widget's task (src/widget/tilawahWidgetTask.ts): the same four
   * controls, in the same words, wherever they are pressed.
   */
  override fun onCustomCommand(
    session: MediaSession,
    controller: ControllerInfo,
    customCommand: SessionCommand,
    args: Bundle,
  ): ListenableFuture<SessionResult> {
    val action = customCommand.customAction
    if (action !in ACTIONS || !known(session, controller)) {
      return Futures.immediateFuture(SessionResult(SessionError.ERROR_NOT_SUPPORTED))
    }
    // Shuffle lights at once; the task says how it ended.
    if (action == SHUFFLE) TilawahWidgetStore.guess(service, action)
    service.refreshButtons()
    CarPlayback.runTask(service.applicationContext, "TilawahWidget", Bundle().apply { putString("action", action) })
    return Futures.immediateFuture(SessionResult(SessionResult.RESULT_SUCCESS))
  }

  // ── The rows ────────────────────────────────────────────────────────

  override fun onGetLibraryRoot(
    session: MediaLibrarySession,
    browser: ControllerInfo,
    params: LibraryParams?,
  ): ListenableFuture<LibraryResult<MediaItem>> {
    val id = when {
      !known(session, browser) -> CarCatalogue.EMPTY_ROOT
      // The system's own media controls ask for the one thing to resume.
      params?.isRecent == true -> CarCatalogue.RECENT_ROOT
      else -> CarCatalogue.ROOT
    }
    val extras = Bundle().apply {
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
    val root = MediaItem.Builder()
      .setMediaId(id)
      .setMediaMetadata(
        MediaMetadata.Builder()
          .setIsBrowsable(true)
          .setIsPlayable(false)
          .setMediaType(MediaMetadata.MEDIA_TYPE_FOLDER_MIXED)
          .build(),
      )
      .build()
    return Futures.immediateFuture(
      LibraryResult.ofItem(root, LibraryParams.Builder().setExtras(extras).build()),
    )
  }

  private fun page(all: List<MediaItem>, page: Int, pageSize: Int): ImmutableList<MediaItem> {
    if (pageSize <= 0 || pageSize == Int.MAX_VALUE) return ImmutableList.copyOf(all)
    val from = (page.toLong() * pageSize).coerceAtMost(all.size.toLong()).toInt()
    val to = (from.toLong() + pageSize).coerceAtMost(all.size.toLong()).toInt()
    return ImmutableList.copyOf(all.subList(from, to))
  }

  override fun onGetChildren(
    session: MediaLibrarySession,
    browser: ControllerInfo,
    parentId: String,
    page: Int,
    pageSize: Int,
    params: LibraryParams?,
  ): ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> {
    val rows = if (known(session, browser)) CarCatalogue.children(service, parentId).map { it.toMedia3() } else emptyList()
    return Futures.immediateFuture(LibraryResult.ofItemList(page(rows, page, pageSize), params))
  }

  override fun onSearch(
    session: MediaLibrarySession,
    browser: ControllerInfo,
    query: String,
    params: LibraryParams?,
  ): ListenableFuture<LibraryResult<Void>> {
    val found = if (known(session, browser)) CarCatalogue.search(service, query).size else 0
    session.notifySearchResultChanged(browser, query, found, params)
    return Futures.immediateFuture(LibraryResult.ofVoid())
  }

  override fun onGetSearchResult(
    session: MediaLibrarySession,
    browser: ControllerInfo,
    query: String,
    page: Int,
    pageSize: Int,
    params: LibraryParams?,
  ): ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> {
    val rows = if (known(session, browser)) CarCatalogue.search(service, query).map { it.toMedia3() } else emptyList()
    return Futures.immediateFuture(LibraryResult.ofItemList(page(rows, page, pageSize), params))
  }

  // ── Play this ───────────────────────────────────────────────────────

  private fun <T> nothingToSet(): ListenableFuture<T> =
    Futures.immediateFailedFuture(UnsupportedOperationException("the app starts the listen itself"))

  private fun ask(session: MediaSession, controller: ControllerInfo, items: List<MediaItem>) {
    if (!known(session, controller)) return
    val item = items.firstOrNull() ?: return
    val app = service.applicationContext
    val query = item.requestMetadata.searchQuery
    val extras = item.requestMetadata.extras
    when {
      query != null -> CarPlayback.start(
        app,
        "search",
        query = query,
        title = extras?.getString(MediaStore.EXTRA_MEDIA_TITLE),
        artist = extras?.getString(MediaStore.EXTRA_MEDIA_ARTIST),
      )
      item.mediaId.isNotEmpty() -> CarPlayback.start(app, "playId", mediaId = item.mediaId)
      else -> CarPlayback.start(app, "play")
    }
  }

  override fun onAddMediaItems(
    session: MediaSession,
    controller: ControllerInfo,
    mediaItems: List<MediaItem>,
  ): ListenableFuture<List<MediaItem>> {
    ask(session, controller, mediaItems)
    return nothingToSet()
  }

  override fun onSetMediaItems(
    session: MediaSession,
    controller: ControllerInfo,
    mediaItems: List<MediaItem>,
    startIndex: Int,
    startPositionMs: Long,
  ): ListenableFuture<MediaItemsWithStartPosition> {
    ask(session, controller, mediaItems)
    return nothingToSet()
  }

  /** A bare "play" with nothing loaded: carry on with the listen. */
  override fun onPlaybackResumption(
    session: MediaSession,
    controller: ControllerInfo,
    isForPlayback: Boolean,
  ): ListenableFuture<MediaItemsWithStartPosition> {
    if (isForPlayback && known(session, controller)) CarPlayback.start(service.applicationContext, "play")
    return nothingToSet()
  }

  companion object {
    private const val TAG = "MihrabPlayer"

    private const val PREV_AYAH = "prevAyah"
    private const val NEXT_AYAH = "nextAyah"
    private const val SHUFFLE = "shuffle"
    private const val SPEED = "speed"

    /** The Tilawah widget task's names for them. */
    private val ACTIONS = listOf(PREV_AYAH, NEXT_AYAH, SHUFFLE, SPEED)

    private fun speedIcon(rate: Float): Int = when {
      rate < 0.65f -> CommandButton.ICON_PLAYBACK_SPEED_0_5
      rate < 0.9f -> CommandButton.ICON_PLAYBACK_SPEED_0_8
      rate < 1.1f -> CommandButton.ICON_PLAYBACK_SPEED_1_0
      rate < 1.35f -> CommandButton.ICON_PLAYBACK_SPEED_1_2
      rate < 1.65f -> CommandButton.ICON_PLAYBACK_SPEED_1_5
      rate < 1.9f -> CommandButton.ICON_PLAYBACK_SPEED_1_8
      else -> CommandButton.ICON_PLAYBACK_SPEED_2_0
    }

    /**
     * The buttons beside play and the two surah arrows: an ayah back, an
     * ayah on, shuffle, speed. Labelled in the app's language, from what
     * the Tilawah widget was last told (the same words on the same
     * controls); in English until it has been told anything.
     *
     * All four go where there is room beside the transport, never in
     * the surah arrows' own places: a car and the lock screen list them
     * in this order.
     */
    fun buttons(service: MihrabPlaybackService): List<CommandButton> {
      val told = try {
        TilawahWidgetStore.read(service)
      } catch (t: Throwable) {
        null
      }
      val rate = service.exo.playbackParameters.speed
      fun button(icon: Int, action: String, label: String, slot: Int) =
        CommandButton.Builder(icon)
          .setSessionCommand(SessionCommand(action, Bundle.EMPTY))
          .setDisplayName(label)
          .setSlots(slot)
          .build()
      return listOf(
        button(
          CommandButton.ICON_SKIP_BACK, PREV_AYAH,
          told?.labels?.prevAyah?.takeIf { it.isNotBlank() } ?: "Previous ayah",
          CommandButton.SLOT_OVERFLOW,
        ),
        button(
          CommandButton.ICON_SKIP_FORWARD, NEXT_AYAH,
          told?.labels?.nextAyah?.takeIf { it.isNotBlank() } ?: "Next ayah",
          CommandButton.SLOT_OVERFLOW,
        ),
        button(
          if (told?.shuffle == true) CommandButton.ICON_SHUFFLE_ON else CommandButton.ICON_SHUFFLE_OFF, SHUFFLE,
          told?.labels?.shuffle?.takeIf { it.isNotBlank() } ?: "Shuffle surahs",
          CommandButton.SLOT_OVERFLOW,
        ),
        button(
          speedIcon(rate), SPEED,
          // A number and a sign: the same in every language.
          (if (rate == rate.toInt().toFloat()) "${rate.toInt()}" else "$rate") + "×",
          CommandButton.SLOT_OVERFLOW,
        ),
      )
    }

    /** Android Auto, cars with Google built in, the Assistant and its car twin. */
    private val CARS = setOf(
      "com.google.android.projection.gearhead",
      "com.google.android.carassistant",
      "com.google.android.googlequicksearchbox",
      "com.google.android.apps.automotive.templates.host",
      "com.android.car.media",
      "com.android.systemui",
    )

    /** Debug builds only: Google's head-unit simulator and media controller test app. */
    private val TOOLS = setOf(
      "com.google.android.autosimulator",
      "com.example.android.mediacontroller",
    )

    /**
     * What the session says went wrong — a listen that could not start —
     * for the car to show, in the app's words.
     */
    fun error(message: String?) {
      if (message.isNullOrBlank()) return
      val session = MihrabPlaybackService.instance?.session ?: return
      try {
        session.sendError(SessionError(SessionError.ERROR_UNKNOWN, message))
      } catch (t: Throwable) {
        Log.w(TAG, "the error could not be sent", t)
      }
    }

    /** A row of [CarCatalogue], as Media3 hands rows over. Its extras (content style, progress, group) go with it. */
    private fun MediaBrowserCompat.MediaItem.toMedia3(): MediaItem {
      val d = description
      val meta = MediaMetadata.Builder()
        .setTitle(d.title)
        .setSubtitle(d.subtitle)
        .setArtworkUri(d.iconUri)
        .setIsBrowsable(isBrowsable)
        .setIsPlayable(isPlayable)
        .setExtras(d.extras)
      if (isBrowsable) meta.setMediaType(MediaMetadata.MEDIA_TYPE_FOLDER_MIXED)
      return MediaItem.Builder().setMediaId(mediaId ?: "").setMediaMetadata(meta.build()).build()
    }
  }
}
