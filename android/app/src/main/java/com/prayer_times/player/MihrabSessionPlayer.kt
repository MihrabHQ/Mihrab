package com.prayer_times.player

import android.net.Uri
import android.os.Bundle
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.ForwardingSimpleBasePlayer
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

/**
 * The player as the session shows it: to the notification, the lock screen,
 * a headset, the car.
 *
 * Underneath, a track is one ayah. Nobody outside the app should have to
 * know that, so what the session is shown differs in three ways, each the
 * app's meaning rather than the queue's mechanics:
 *
 *  - THE QUEUE IS SURAHS. The run of tracks that belong to one surah is one
 *    item: a car's "up next" lists Al-Kahf, Maryam, Ṭā Hā — not three
 *    hundred rows of ayahs. Choosing one goes to its first ayah.
 *
 *  - THE BAR IS THE SURAH'S, where its length is known. A track may carry
 *    `surahOffset` (seconds to add to its place in its file to say where
 *    the surah is) and `surahSeconds` (how long the surah is):
 *    src/quran/audio/playback.ts gives them when the recitation has been
 *    measured. Then the bar fills once across the surah, and a drag on it
 *    lands in the ayah it points at. A drill's rest holds the bar where
 *    its ayah ended (`surahHold`). Without them the bar is the track's
 *    file, counted from the file's start — which for a whole-surah
 *    recording is the surah as well.
 *
 *  - NEXT AND PREVIOUS MOVE BY SURAH. They go to JavaScript
 *    (PlaybackService.ts), which moves the listen the way the app's own
 *    arrows do; so does stop. Play and pause are the player's own: they
 *    must work when JavaScript is slow or gone. With no JavaScript running
 *    to hear a request, the plain thing is done.
 */
@OptIn(UnstableApi::class)
class SessionPlayer(private val service: MihrabPlaybackService) : ForwardingSimpleBasePlayer(service.exo) {
  private val exo get() = service.exo

  private fun done(): ListenableFuture<*> = Futures.immediateVoidFuture()

  private fun metadataOf(title: String?, artist: String?, album: String?, artwork: Uri?): MediaMetadata =
    MediaMetadata.Builder()
      .setTitle(title)
      .setArtist(artist)
      .setAlbumTitle(album)
      .setArtworkUri(artwork)
      .setIsPlayable(true)
      .setIsBrowsable(false)
      .build()

  override fun getState(): State {
    val base = super.getState()
    val surahs = service.surahs()
    // Mid-change (the queue being cleared): the player's own word for it.
    if (surahs.isEmpty() || exo.mediaItemCount != service.tracks.size) return base

    val index = exo.currentMediaItemIndex
    val at = surahs.indexOfFirst { index >= it.first && index <= it.last }.coerceAtLeast(0)
    val current = service.tracks.getOrNull(index)
    val playing = exo.currentMediaItem

    val playlist = surahs.mapIndexed { i, surah ->
      val here = i == at && current != null
      // The surah being heard carries the ayah's own line ("Al-Kahf · 5 /
      // 110"); the others their name.
      val meta = if (here) {
        metadataOf(current!!.getString("title"), current.getString("artist"), current.getString("album"), playing?.mediaMetadata?.artworkUri)
      } else {
        metadataOf(surah.title, surah.artist, surah.title, surah.artwork)
      }
      val seconds = when {
        here -> service.barSeconds(index)
        else -> surah.seconds
      }
      MediaItemData.Builder(surah.uid)
        .setMediaItem(MediaItem.Builder().setMediaId(surah.uid).setMediaMetadata(meta).build())
        .setMediaMetadata(meta)
        .setDurationUs(if (seconds != null && seconds > 0) (seconds * 1_000_000).toLong() else C.TIME_UNSET)
        .setIsSeekable(true)
        .build()
    }

    val commands = base.availableCommands.buildUpon()
      // Offered at the ends of the queue too: the next surah is not in it
      // until it is asked for.
      .addAll(
        Player.COMMAND_SEEK_TO_NEXT,
        Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM,
        Player.COMMAND_SEEK_TO_PREVIOUS,
        Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM,
      )
      .build()

    val state = base.buildUpon()
      .setAvailableCommands(commands)
      .setPlaylist(playlist)
      .setCurrentMediaItemIndex(at)
      .setContentPositionMs(PositionSupplier { service.barPositionMs(false) })
      .setContentBufferedPositionMs(PositionSupplier { service.barPositionMs(true) })
    // The player's own jumps are between ayahs, in its own time: one ayah
    // running into the next is not a jump of the surah's bar, and any
    // other is one to where the bar now is.
    if (base.hasPositionDiscontinuity) {
      if (base.positionDiscontinuityReason == Player.DISCONTINUITY_REASON_AUTO_TRANSITION) {
        state.clearPositionDiscontinuity()
      } else {
        state.setPositionDiscontinuity(base.positionDiscontinuityReason, service.barPositionMs(false))
      }
    }
    return state.build()
  }

  override fun handleSetPlayWhenReady(playWhenReady: Boolean): ListenableFuture<*> {
    if (playWhenReady) service.play() else exo.pause()
    return done()
  }

  override fun handleStop(): ListenableFuture<*> {
    if (!service.emit("remote-stop")) service.reset()
    return done()
  }

  override fun handleSeek(mediaItemIndex: Int, positionMs: Long, seekCommand: Int): ListenableFuture<*> {
    when (seekCommand) {
      Player.COMMAND_SEEK_TO_NEXT, Player.COMMAND_SEEK_TO_NEXT_MEDIA_ITEM ->
        if (!service.emit("remote-next")) exo.seekToNextMediaItem()
      Player.COMMAND_SEEK_TO_PREVIOUS, Player.COMMAND_SEEK_TO_PREVIOUS_MEDIA_ITEM ->
        if (!service.emit("remote-previous")) exo.seekToPrevious()
      else -> {
        val surahs = service.surahs()
        val index = exo.currentMediaItemIndex
        val at = surahs.indexOfFirst { index >= it.first && index <= it.last }
        val chosen = surahs.getOrNull(mediaItemIndex)
        when {
          // A row of the queue: that surah, from its first ayah.
          chosen != null && mediaItemIndex != at -> service.skip(chosen.first, 0.0)
          positionMs != C.TIME_UNSET -> service.barSeek(positionMs)
          chosen != null -> service.skip(chosen.first, 0.0)
        }
      }
    }
    return done()
  }
}

/** A run of tracks of one surah: one item of the session's queue. */
class SurahRun(
  val uid: String,
  val first: Int,
  var last: Int,
  val title: String?,
  val artist: String?,
  val artwork: Uri?,
  /** The surah's length, where the tracks say it. */
  val seconds: Double?,
)

/** The surah a track's id names: "18:5:3" and a rest's "rest:18:5:4" are both 18. Null for anything else. */
internal fun surahOf(track: Bundle): Int? {
  val id = track.getString("id") ?: return null
  return id.removePrefix("rest:").substringBefore(':').toIntOrNull()
}
