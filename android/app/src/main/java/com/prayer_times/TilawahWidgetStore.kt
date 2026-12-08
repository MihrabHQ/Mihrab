package com.prayer_times

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Process
import android.util.Log
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.snapshots.Snapshot
import org.json.JSONObject

/**
 * The Tilawah widget's card, as the app last wrote it (widget/tilawahWidget.ts).
 *
 * The JSON is kept whole and read leniently: a field that is missing or of
 * the wrong kind is its default, so a card written by a newer app is still
 * drawn by this one.
 *
 * ── "PLAYING" BELONGS TO THE PROCESS THAT SAID IT ─────────────────────
 *
 * The place and the reciter outlive the app; whether the listen is playing
 * does not. When the process dies mid-listen — swiped away, or killed for
 * memory — the player goes with it, and nobody is left to write "paused".
 * So each write is stamped with the writer's process id, and a card read in
 * any other process is drawn paused. The widget is composed in this app's
 * own process, so the stamp is right exactly while the player is alive.
 */
object TilawahWidgetStore {
  private const val TAG = "MihrabTilawahWidget"
  private const val PREFS = "mihrab_tilawah_widget"
  private const val KEY_JSON = "state"
  private const val KEY_PID = "pid"

  const val ACTION_PLAY = "play"
  const val ACTION_PREV_SURAH = "prevSurah"
  const val ACTION_NEXT_SURAH = "nextSurah"
  const val ACTION_PREV_AYAH = "prevAyah"
  const val ACTION_NEXT_AYAH = "nextAyah"
  const val ACTION_SHUFFLE = "shuffle"

  class Labels(
    val play: String,
    val pause: String,
    val prevSurah: String,
    val nextSurah: String,
    val prevAyah: String,
    val nextAyah: String,
    val shuffle: String,
    val open: String,
  )

  class State(
    val surah: Int,
    val ayah: Int,
    val ayahCount: Int,
    val title: String,
    val reciter: String,
    val position: String,
    val playing: Boolean,
    val shuffle: Boolean,
    val labels: Labels?,
  )

  /**
   * Bumped on every write, and read by the card's composition (`key`), so
   * a card that is already showing is drawn again from disk — the redraw
   * the other widgets get from GlanceRefresh, without redrawing them all at
   * every ayah of a listen.
   */
  // `mutableStateOf`, not `mutableIntStateOf`: Glance's Compose runtime is
  // older than the second (GlanceRefresh).
  private val version = mutableStateOf(0)

  fun observe(): Int = version.value

  fun write(context: Context, json: String?) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
    if (json.isNullOrBlank()) prefs.remove(KEY_JSON) else prefs.putString(KEY_JSON, json)
    prefs.putInt(KEY_PID, Process.myPid()).apply()
    redraw(context)
  }

  fun read(context: Context): State? {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val raw = prefs.getString(KEY_JSON, null) ?: return null
    return try {
      val o = JSONObject(raw)
      val alive = prefs.getInt(KEY_PID, -1) == Process.myPid()
      val l = o.optJSONObject("labels")
      State(
        surah = o.optInt("surah", 1).coerceIn(1, 114),
        ayah = o.optInt("ayah", 1).coerceAtLeast(1),
        ayahCount = o.optInt("ayahCount", 0).coerceAtLeast(0),
        title = o.optString("title", ""),
        reciter = o.optString("reciter", ""),
        position = o.optString("position", ""),
        playing = alive && o.optBoolean("playing", false),
        shuffle = o.optBoolean("shuffle", false),
        labels = l?.let {
          Labels(
            play = it.optString("play", ""),
            pause = it.optString("pause", ""),
            prevSurah = it.optString("prevSurah", ""),
            nextSurah = it.optString("nextSurah", ""),
            prevAyah = it.optString("prevAyah", ""),
            nextAyah = it.optString("nextAyah", ""),
            shuffle = it.optString("shuffle", ""),
            open = it.optString("open", ""),
          )
        },
      )
    } catch (e: Exception) {
      Log.w(TAG, "unreadable card", e)
      null
    }
  }

  /**
   * What a tap is expected to do to the card, drawn before the JavaScript
   * has done it: the play disc turns at once, and shuffle lights. The task
   * writes the truth a moment later (tilawahWidgetTask.ts) — a play that
   * found nothing to play turns the disc back.
   */
  fun guess(context: Context, action: String) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val raw = prefs.getString(KEY_JSON, null) ?: return
    try {
      val o = JSONObject(raw)
      val alive = prefs.getInt(KEY_PID, -1) == Process.myPid()
      when (action) {
        ACTION_PLAY -> o.put("playing", !(alive && o.optBoolean("playing", false)))
        ACTION_SHUFFLE -> o.put("shuffle", !o.optBoolean("shuffle", false))
        // An arrow starts a listen when none is playing.
        ACTION_PREV_SURAH, ACTION_NEXT_SURAH, ACTION_PREV_AYAH, ACTION_NEXT_AYAH ->
          o.put("playing", true)
        else -> return
      }
      write(context, o.toString())
    } catch (e: Exception) {
      Log.w(TAG, "could not guess the card", e)
    }
  }

  /** Draw the Tilawah cards again — only them: a listen writes every few seconds. */
  fun redraw(context: Context) {
    Snapshot.withMutableSnapshot { version.value += 1 }
    try {
      val cls = PrayerWidgetTilawahProvider::class.java
      val ids = AppWidgetManager.getInstance(context).getAppWidgetIds(ComponentName(context, cls))
      if (ids.isEmpty()) return
      context.sendBroadcast(
        Intent(context, cls)
          .setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
          .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids),
      )
    } catch (t: Throwable) {
      Log.w(TAG, "could not redraw", t)
    }
  }
}
