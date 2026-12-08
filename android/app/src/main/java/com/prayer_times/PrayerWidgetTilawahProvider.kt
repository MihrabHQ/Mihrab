package com.prayer_times

import android.content.Context
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import com.prayer_times.glance.TilawahGlanceWidget

/**
 * Tilawah — a player for the listening page, on the home screen.
 *
 * The card is what Tilawah would start or is playing (TilawahWidgetStore),
 * and its controls are the page's transport: an ayah back, a surah back,
 * play, a surah on, an ayah on, and shuffle. A control does not play
 * anything itself: it starts the 'TilawahWidget' HeadlessJS task
 * (TilawahWidgetHeadlessService), which runs the same functions the page
 * does — with the app in front, behind, or closed.
 *
 * Nothing on this card turns over with the clock. It is redrawn when the
 * app writes it (TilawahWidgetStore, this card alone), and through the
 * fan-out every kind shares for the colour and language changes.
 */
class PrayerWidgetTilawahProvider : GlanceAppWidgetReceiver() {
  override val glanceAppWidget: GlanceAppWidget = TilawahGlanceWidget()

  companion object {
    /** Redraw every Glance card — the one fan-out every kind goes through. */
    fun requestUpdate(context: Context) = GlanceWidgetHook.requestUpdate(context)
  }
}
