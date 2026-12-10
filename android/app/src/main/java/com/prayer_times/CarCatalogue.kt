package com.prayer_times

import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.support.v4.media.MediaBrowserCompat.MediaItem
import android.support.v4.media.MediaDescriptionCompat
import android.util.Log
import org.json.JSONObject

/**
 * What Android Auto lists under Mihrab: the tree of rows, and their ids.
 *
 * The WORDS come from JavaScript, in the app's language, written whenever it
 * is alive (`src/car/carCatalogue.ts`, through PrayerWidgetModule) and kept
 * here so the car can be answered with the app closed. Which rows there are
 * and what each is called for playing is decided here; the ids are the ones
 * `src/car/carIds.ts` reads back when a row is tapped:
 *
 *   resume · s:<surah> · j:<juz>
 *
 * Before JavaScript has ever written (the first connection after an
 * install) the rows are drawn with the plain fallbacks below; connecting
 * starts the task that writes the real ones, and the car is told the rows
 * changed.
 *
 * docs/android-auto-plan.md has the design.
 */
object CarCatalogue {
  private const val TAG = "MihrabCar"
  private const val PREFS = "mihrab_car"
  private const val KEY_JSON = "catalogue"

  const val ROOT = "root"
  /** What a caller that is not the car is given: a tree with nothing in it. */
  const val EMPTY_ROOT = "empty"
  const val TAB_LISTEN = "tab:listen"
  const val TAB_QURAN = "tab:quran"
  const val DIR_SURAHS = "dir:surahs"
  const val DIR_JUZ = "dir:juz"
  const val ID_RESUME = "resume"

  fun surahId(surah: Int) = "s:$surah"
  fun juzId(juz: Int) = "j:$juz"

  /** Keep what JavaScript wrote, or forget it (null), and tell a connected car. */
  fun write(context: Context, json: String?) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (json.isNullOrBlank()) prefs.edit().remove(KEY_JSON).apply()
    else prefs.edit().putString(KEY_JSON, json).apply()
    MihrabMediaBrowserService.catalogueChanged()
  }

  private fun read(context: Context): JSONObject? = try {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_JSON, null)
      ?.let { JSONObject(it) }?.takeIf { it.optInt("v") == 1 }
  } catch (t: Throwable) {
    Log.w(TAG, "the catalogue could not be read", t)
    null
  }

  private fun icon(context: Context, name: String): Uri =
    Uri.parse("android.resource://${context.packageName}/drawable/$name")

  private fun item(
    id: String,
    title: String,
    subtitle: String?,
    flags: Int,
    icon: Uri? = null,
    extras: Bundle? = null,
  ): MediaItem =
    MediaItem(
      MediaDescriptionCompat.Builder()
        .setMediaId(id)
        .setTitle(title)
        .setSubtitle(subtitle?.takeIf { it.isNotBlank() })
        .setIconUri(icon)
        .setExtras(extras)
        .build(),
      flags,
    )

  /** The rows under [parentId]. An id this build does not list has none. */
  fun children(context: Context, parentId: String): MutableList<MediaItem> {
    val c = read(context)
    val out = ArrayList<MediaItem>()
    when (parentId) {
      ROOT -> {
        val tabs = c?.optJSONObject("tabs")
        out += item(TAB_LISTEN, tabs?.optString("listen").orEmpty().ifEmpty { "Tilawah" }, null,
          MediaItem.FLAG_BROWSABLE, icon(context, "ic_car_listen"))
        out += item(TAB_QURAN, tabs?.optString("quran").orEmpty().ifEmpty { "Quran" }, null,
          MediaItem.FLAG_BROWSABLE, icon(context, "ic_car_quran"))
      }
      TAB_LISTEN -> {
        // Carry on; before any listen, the same row starts Al-Fātiḥah and says so.
        val row = c?.optJSONObject("resume") ?: c?.optJSONObject("start")
        out += item(ID_RESUME, row?.optString("title").orEmpty().ifEmpty { "Al-Fatihah" },
          row?.optString("subtitle"), MediaItem.FLAG_PLAYABLE)
      }
      TAB_QURAN -> {
        val folders = c?.optJSONObject("folders")
        out += item(DIR_SURAHS, folders?.optString("surahs").orEmpty().ifEmpty { "Surah" }, null,
          MediaItem.FLAG_BROWSABLE)
        out += item(DIR_JUZ, folders?.optString("juz").orEmpty().ifEmpty { "Juz" }, null,
          MediaItem.FLAG_BROWSABLE)
      }
      DIR_SURAHS -> {
        val rows = c?.optJSONArray("surahs")
        for (n in 1..114) {
          val row = rows?.optJSONObject(n - 1)
          out += item(surahId(n), row?.optString("t").orEmpty().ifEmpty { "Surah $n" },
            row?.optString("s"), MediaItem.FLAG_PLAYABLE)
        }
      }
      DIR_JUZ -> {
        val rows = c?.optJSONArray("juz")
        for (n in 1..30) {
          val row = rows?.optJSONObject(n - 1)
          out += item(juzId(n), row?.optString("t").orEmpty().ifEmpty { "Juz $n" },
            row?.optString("s"), MediaItem.FLAG_PLAYABLE)
        }
      }
    }
    return out
  }

  /** Every folder there is: what a connected car is told to read again when the words change. */
  val FOLDERS = listOf(ROOT, TAB_LISTEN, TAB_QURAN, DIR_SURAHS, DIR_JUZ)
}
