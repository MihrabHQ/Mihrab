package com.prayer_times.player

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.annotation.OptIn
import androidx.core.app.NotificationCompat
import androidx.core.graphics.drawable.IconCompat
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.session.CommandButton
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaNotification
import androidx.media3.session.MediaSession
import com.google.common.collect.ImmutableList
import com.prayer_times.CarPlayback

/**
 * The notification's Play, on a listen that is paused.
 *
 * MEDIA3'S OWN HAS THE SYSTEM START THE PLAYER'S SERVICE, which must then be
 * playing within 30 seconds or the system closes the app. After ten minutes'
 * pause the service has left the foreground, and the phone may have ended the
 * app or frozen it: what to play is then known only to JavaScript, which has
 * to start first (MediaButtonReceiver has the same reason), or no line of ours
 * runs at all. So the press comes here, a broadcast, which promises nothing.
 */
class PlayButtonReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val player = MihrabPlaybackService.instance
    if (player != null && player.tracks.isNotEmpty()) player.play()
    else CarPlayback.start(context.applicationContext, "play")
  }
}

/** Media3's notification, its Play sent to [PlayButtonReceiver]. */
@OptIn(UnstableApi::class)
class ListenNotice(private val context: Context) : DefaultMediaNotificationProvider(context) {
  override fun addNotificationActions(
    mediaSession: MediaSession,
    mediaButtons: ImmutableList<CommandButton>,
    builder: NotificationCompat.Builder,
    actionFactory: MediaNotification.ActionFactory,
  ): IntArray = super.addNotificationActions(mediaSession, mediaButtons, builder, Actions(actionFactory))

  private inner class Actions(private val theirs: MediaNotification.ActionFactory) : MediaNotification.ActionFactory by theirs {
    override fun createMediaAction(session: MediaSession, icon: IconCompat, title: CharSequence, command: Int): NotificationCompat.Action {
      if (command != Player.COMMAND_PLAY_PAUSE || session.player.playWhenReady) return theirs.createMediaAction(session, icon, title, command)
      return NotificationCompat.Action(
        icon, title,
        PendingIntent.getBroadcast(
          context, 0,
          Intent(context, PlayButtonReceiver::class.java),
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        ),
      )
    }
  }
}
