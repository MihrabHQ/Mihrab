package com.prayer_times.glance

import android.content.Context
import android.util.Log
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.glance.ColorFilter
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.Image
import androidx.glance.ImageProvider
import androidx.glance.action.ActionParameters
import androidx.glance.action.actionParametersOf
import androidx.glance.action.clickable
import androidx.glance.appwidget.action.ActionCallback
import androidx.glance.appwidget.action.actionRunCallback
import androidx.glance.background
import androidx.glance.layout.Alignment
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.ContentScale
import androidx.glance.layout.Row
import androidx.glance.layout.RowScope
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import androidx.glance.layout.padding
import androidx.glance.layout.size
import com.prayer_times.R
import com.prayer_times.TilawahWidgetHeadlessService
import com.prayer_times.TilawahWidgetStore

/**
 * Tilawah on Glance — PrayerWidgetTilawahProvider's card.
 *
 * Laid out the way a music player's widget is (Tempus's was the model):
 * what is playing at the top — the surah, then "Ayah 5 of 286 · reciter" —
 * with shuffle at its end; the surah's progress under it; the transport
 * across the bottom. The transport is the Tilawah page's, button for
 * button: an ayah back (‹), a surah back, play, a surah on, an ayah on (›).
 *
 * Low (a 4×1), the card keeps one row: the name, and a surah back, play
 * and a surah on — the three a thumb wants without opening anything.
 *
 * The transport reads left to right in every language, as the page's does
 * (TilawahScreen `styles.transport`: previous on the left, the arrows
 * pointing the way the recitation runs). The words follow Mihrab's.
 *
 * Tapping anywhere else opens the Tilawah page.
 */
internal class TilawahGlanceWidget : MihrabGlanceWidget("tilawah") {

  @Composable
  override fun Content() {
    // Its own redraw counter: written at every ayah of a listen, and only
    // this card needs drawing again for it (TilawahWidgetStore.observe).
    key(TilawahWidgetStore.observe()) {
      val context = localizedContext()
      val size = cardSize()
      val result = guarded("tilawah") { TilawahWidgetStore.read(context) }
      val colors = Colors.of(context)
      MihrabCard(colors.background, openRoute(context, "mihrab://tilawah")) {
        result.fold(
          onSuccess = { s -> Player(context, s, colors.accent, size) },
          onFailure = { ErrorContent(context, it) },
        )
      }
    }
  }

  @Composable
  private fun Player(context: Context, s: TilawahWidgetStore.State?, accent: Int, size: CardSize) {
    val title = s?.title?.ifBlank { null } ?: context.getString(R.string.widget_tilawah_title)
    val sub = listOfNotNull(
      s?.position?.ifBlank { null },
      s?.reciter?.ifBlank { null },
    ).joinToString(" · ").ifBlank { context.getString(R.string.widget_tilawah_empty) }
    val playing = s?.playing == true
    val shuffle = s?.shuffle == true
    val l = s?.labels
    fun said(v: String?, fallback: Int) = v?.ifBlank { null } ?: context.getString(fallback)
    val labels = Spoken(
      play = said(if (playing) l?.pause else l?.play, if (playing) R.string.widget_tilawah_pause else R.string.widget_tilawah_play),
      prevSurah = said(l?.prevSurah, R.string.widget_tilawah_prev_surah),
      nextSurah = said(l?.nextSurah, R.string.widget_tilawah_next_surah),
      prevAyah = said(l?.prevAyah, R.string.widget_tilawah_prev_ayah),
      nextAyah = said(l?.nextAyah, R.string.widget_tilawah_next_ayah),
      shuffle = said(l?.shuffle, R.string.widget_tilawah_shuffle),
    )

    // A 4×1: one row. 0 is unmeasured: the full card.
    if (size.heightDp in 1 until COMPACT_HEIGHT_DP) {
      DirRow(modifier = GlanceModifier.fillMaxSize(), verticalAlignment = Alignment.CenterVertically) {
        cell {
          DirColumn(modifier = GlanceModifier.defaultWeight()) {
            Label(title, 14f, Palette.TEXT, medium = true)
            Label(sub, 11f, Palette.MUTED)
          }
        }
        cell {
          Transport {
            cell { Step(R.drawable.ic_widget_skip_prev, labels.prevSurah, TilawahWidgetStore.ACTION_PREV_SURAH, 34.dp, 22.dp, Palette.TEXT) }
            cell { PlayDisc(playing, labels.play, accent, 40.dp) }
            cell { Step(R.drawable.ic_widget_skip_next, labels.nextSurah, TilawahWidgetStore.ACTION_NEXT_SURAH, 34.dp, 22.dp, Palette.TEXT) }
          }
        }
      }
      return
    }

    Column(modifier = GlanceModifier.fillMaxSize()) {
      DirRow(modifier = GlanceModifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        cell {
          DirColumn(modifier = GlanceModifier.defaultWeight()) {
            Label(title, 16f, Palette.TEXT, medium = true)
            Label(sub, 11f, Palette.MUTED, modifier = GlanceModifier.padding(top = 2.dp))
          }
        }
        cell {
          Step(
            R.drawable.ic_widget_shuffle,
            labels.shuffle,
            TilawahWidgetStore.ACTION_SHUFFLE,
            32.dp,
            20.dp,
            if (shuffle) accent else Palette.MUTED,
          )
        }
      }
      val fraction = if (s != null && s.ayahCount > 0) (s.ayah - 1).toFloat() / s.ayahCount else 0f
      Box(modifier = GlanceModifier.fillMaxWidth().padding(top = 8.dp, bottom = 4.dp)) {
        ProgressBar(fraction, accent, LocalDirection.current.rtl)
      }
      Box(
        modifier = GlanceModifier.fillMaxWidth().defaultWeight(),
        contentAlignment = Alignment.Center,
      ) {
        Transport {
          cell { Step(R.drawable.ic_widget_ayah_prev, labels.prevAyah, TilawahWidgetStore.ACTION_PREV_AYAH, 36.dp, 18.dp, Palette.MUTED) }
          cell { Gap() }
          cell { Step(R.drawable.ic_widget_skip_prev, labels.prevSurah, TilawahWidgetStore.ACTION_PREV_SURAH, 40.dp, 26.dp, Palette.TEXT) }
          cell { Gap() }
          cell { PlayDisc(playing, labels.play, accent, 48.dp) }
          cell { Gap() }
          cell { Step(R.drawable.ic_widget_skip_next, labels.nextSurah, TilawahWidgetStore.ACTION_NEXT_SURAH, 40.dp, 26.dp, Palette.TEXT) }
          cell { Gap() }
          cell { Step(R.drawable.ic_widget_ayah_next, labels.nextAyah, TilawahWidgetStore.ACTION_NEXT_AYAH, 36.dp, 18.dp, Palette.MUTED) }
        }
      }
    }
  }

  private class Spoken(
    val play: String,
    val prevSurah: String,
    val nextSurah: String,
    val prevAyah: String,
    val nextAyah: String,
    val shuffle: String,
  )

  /**
   * A row that reads left to right whatever the launcher's direction: a
   * Glance Row follows the launcher, so its cells are reversed where the
   * launcher reads right to left (WidgetDirection: the app's direction,
   * and whether the launcher reads the other way).
   */
  @Composable
  private fun Transport(build: RowCells.() -> Unit) {
    val cells = RowCells().apply(build).cells
    val d = LocalDirection.current
    val launcherRtl = d.rtl != d.mirrored
    Row(verticalAlignment = Alignment.CenterVertically) {
      for (c in if (launcherRtl) cells.asReversed() else cells) c()
    }
  }

  @Composable
  private fun RowScope.Gap() {
    Spacer(GlanceModifier.size(GAP_DP.dp))
  }

  @Composable
  private fun Step(icon: Int, label: String, action: String, box: Dp, glyph: Dp, color: Int) {
    Box(
      modifier = GlanceModifier.size(box).clickable(tap(action)),
      contentAlignment = Alignment.Center,
    ) {
      Image(
        provider = ImageProvider(icon),
        contentDescription = label,
        modifier = GlanceModifier.size(glyph),
        colorFilter = ColorFilter.tint(provider(color)),
      )
    }
  }

  /** Play, in the card's accent on the tinted disc the reading widget uses. */
  @Composable
  private fun PlayDisc(playing: Boolean, label: String, accent: Int, box: Dp) {
    Box(
      modifier = GlanceModifier
        .size(box)
        .background(ImageProvider(R.drawable.widget_play_button))
        .clickable(tap(TilawahWidgetStore.ACTION_PLAY)),
      contentAlignment = Alignment.Center,
    ) {
      Image(
        provider = ImageProvider(if (playing) R.drawable.ic_widget_pause else R.drawable.ic_widget_play),
        contentDescription = label,
        modifier = GlanceModifier.size(box * 0.55f),
        colorFilter = ColorFilter.tint(provider(accent)),
      )
    }
  }

  /** The surah heard so far, filling from where a line starts (ReadingGlanceWidget.ProgressBar). */
  @Composable
  private fun ProgressBar(fraction: Float, accent: Int, rtl: Boolean) {
    val bitmap = android.graphics.Bitmap.createBitmap(PROGRESS_BITMAP_W, 1, android.graphics.Bitmap.Config.ARGB_8888)
    val track = (Palette.INK and 0x00FFFFFF) or PROGRESS_TRACK_ALPHA
    val filled = Math.round(fraction.coerceIn(0f, 1f) * PROGRESS_BITMAP_W)
    for (x in 0 until PROGRESS_BITMAP_W) {
      val inFill = if (rtl) x >= PROGRESS_BITMAP_W - filled else x < filled
      bitmap.setPixel(x, 0, if (inFill) accent else track)
    }
    Image(
      provider = ImageProvider(bitmap),
      contentDescription = null,
      modifier = GlanceModifier.fillMaxWidth().height(3.dp),
      contentScale = ContentScale.FillBounds,
    )
  }

  /** One control's tap; Glance keys each action by its parameters. */
  private fun tap(action: String) =
    actionRunCallback<TilawahTap>(actionParametersOf(TilawahTap.ACTION to action))

  companion object {
    /** Under this the card is one row (a 4×1). */
    const val COMPACT_HEIGHT_DP = 100
    private const val GAP_DP = 6
    private const val PROGRESS_TRACK_ALPHA = 0x33000000
    private const val PROGRESS_BITMAP_W = 400
  }
}

/**
 * A tap on a Tilawah control: draw what it is expected to do at once, then
 * hand it to the JavaScript — the 'TilawahWidget' task runs the page's own
 * function and writes the card as it really is.
 *
 * Should the system refuse the service even so (TilawahWidgetHeadlessService
 * .start), the card turns back the next time the app writes it, and nothing
 * has crashed.
 */
class TilawahTap : ActionCallback {
  override suspend fun onAction(context: Context, glanceId: GlanceId, parameters: ActionParameters) {
    val action = parameters[ACTION] ?: return
    TilawahWidgetStore.guess(context, action)
    try {
      TilawahWidgetHeadlessService.start(context, action)
    } catch (t: Throwable) {
      Log.w("MihrabTilawahWidget", "could not start the Tilawah task", t)
    }
  }

  companion object {
    val ACTION = ActionParameters.Key<String>("tilawah_action")
  }
}
