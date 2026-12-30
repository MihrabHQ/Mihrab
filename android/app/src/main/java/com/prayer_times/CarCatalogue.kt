package com.prayer_times

import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.support.v4.media.MediaBrowserCompat.MediaItem
import android.support.v4.media.MediaDescriptionCompat
import android.util.Log
import androidx.media.utils.MediaConstants
import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer

/**
 * What Android Auto lists under Mihrab: rows, as JavaScript wrote them.
 *
 * The whole tree comes from `src/car/carCatalogue.ts`, in the app's language,
 * written whenever JavaScript is alive (through PrayerWidgetModule) and kept
 * here so the car can be answered with the app closed. Two documents:
 *
 *   tree   {v:2, tabs:[{id,t,icon}], nodes:{<folder id>:[row…]},
 *           search:[[folded name, row id]…], kinds:{<first letter of an id>: heading}}
 *   live   {v:2, resume:{t,s}, at:{id,p}|null} — the Carry on row, and how
 *           far the listen is through its surah
 *
 * A row is {id, k:"play"|"dir"|"info", t, s?, g?, d?}: title, second line,
 * the heading it sits under, and whether its audio is on the phone. This
 * side draws rows and knows nothing of what an id means; `src/car/carIds.ts`
 * does, when one is played.
 *
 * Before JavaScript has ever written (the first connection after an
 * install) the car gets the plain tree at the foot of this file; connecting
 * starts the task that writes the real one, and the car is told to read
 * again.
 *
 * docs/android-auto-plan.md has the design.
 */
object CarCatalogue {
  private const val TAG = "MihrabCar"
  private const val PREFS = "mihrab_car"
  private const val KEY_TREE = "tree"
  private const val KEY_LIVE = "live"
  private const val VERSION = 2

  const val ROOT = "root"
  /** What a caller that is not the car is given: a tree with nothing in it. */
  const val EMPTY_ROOT = "empty"
  /** What the system's own media controls are given: the one thing to resume. */
  const val RECENT_ROOT = "recent"
  const val ID_RESUME = "resume"
  private const val TAB_LISTEN = "tab:listen"

  /** At most this many results for a search: a screen or two in a car. */
  private const val MAX_RESULTS = 24

  @Volatile private var tree: JSONObject? = null
  @Volatile private var live: JSONObject? = null
  @Volatile private var loaded = false

  /**
   * Keep what JavaScript wrote — `{"tree":{…}}` or `{"live":{…}}`, or null
   * to forget both — and tell a connected car which folders to read again.
   */
  /** A connected car reads [folders] again, or with null every folder: from the player's service, which is the browser. */
  private fun changed(folders: List<String>?) {
    com.prayer_times.player.MihrabPlaybackService.catalogueChanged(folders)
  }

  fun write(context: Context, json: String?) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (json.isNullOrBlank()) {
      prefs.edit().remove(KEY_TREE).remove(KEY_LIVE).apply()
      tree = null
      live = null
      changed(null)
      return
    }
    val doc = try { JSONObject(json) } catch (t: Throwable) { return }
    doc.optJSONObject(KEY_TREE)?.takeIf { it.optInt("v") == VERSION }?.let {
      prefs.edit().putString(KEY_TREE, it.toString()).apply()
      tree = it
      loaded = true
      // Every folder, and the root: the tabs themselves may have changed.
      changed(null)
    }
    doc.optJSONObject(KEY_LIVE)?.takeIf { it.optInt("v") == VERSION }?.let {
      val before = live?.optJSONObject("at")?.optString("id")
      prefs.edit().putString(KEY_LIVE, it.toString()).apply()
      live = it
      // The Carry on row always; the surahs only when the listen moved to
      // another one — their rows are 114 to send again.
      val moved = before != it.optJSONObject("at")?.optString("id")
      changed(if (moved) listOf(TAB_LISTEN, RECENT_ROOT, "dir:surahs") else listOf(TAB_LISTEN, RECENT_ROOT))
    }
  }

  private fun load(context: Context) {
    if (loaded) return
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    fun read(key: String): JSONObject? = try {
      prefs.getString(key, null)?.let { JSONObject(it) }?.takeIf { it.optInt("v") == VERSION }
    } catch (t: Throwable) {
      Log.w(TAG, "the catalogue's $key could not be read", t)
      null
    }
    tree = read(KEY_TREE)
    live = read(KEY_LIVE)
    loaded = true
  }

  private fun icon(context: Context, name: String): Uri? {
    if (name.isEmpty() || context.resources.getIdentifier(name, "drawable", context.packageName) == 0) return null
    return Uri.parse("android.resource://${context.packageName}/drawable/$name")
  }

  private fun row(context: Context, r: JSONObject, heading: String? = null): MediaItem? {
    val id = r.optString("id")
    val title = r.optString("t")
    if (id.isEmpty() || title.isEmpty()) return null
    var subtitle = r.optString("s")
    var titleShown = title
    val extras = Bundle()
    (heading ?: r.optString("g")).takeIf { it.isNotEmpty() }?.let {
      extras.putString(MediaConstants.DESCRIPTION_EXTRAS_KEY_CONTENT_STYLE_GROUP_TITLE, it)
    }
    if (r.optInt("d") == 1) {
      extras.putLong(MediaDescriptionCompat.EXTRA_DOWNLOAD_STATUS, MediaDescriptionCompat.STATUS_DOWNLOADED)
    }
    val at = live?.optJSONObject("at")
    if (at != null && at.optString("id") == id) {
      val p = at.optDouble("p", 0.0).coerceIn(0.0, 1.0)
      extras.putInt(
        MediaConstants.DESCRIPTION_EXTRAS_KEY_COMPLETION_STATUS,
        if (p <= 0.0) MediaConstants.DESCRIPTION_EXTRAS_VALUE_COMPLETION_STATUS_NOT_PLAYED
        else MediaConstants.DESCRIPTION_EXTRAS_VALUE_COMPLETION_STATUS_PARTIALLY_PLAYED,
      )
      extras.putDouble(MediaConstants.DESCRIPTION_EXTRAS_KEY_COMPLETION_PERCENTAGE, p)
    }
    // The Carry on row's words are the live document's.
    if (id == ID_RESUME) {
      live?.optJSONObject("resume")?.let {
        titleShown = it.optString("t").ifEmpty { title }
        subtitle = it.optString("s").ifEmpty { subtitle }
      }
    }
    val flags = when (r.optString("k")) {
      "dir" -> MediaItem.FLAG_BROWSABLE
      "play" -> MediaItem.FLAG_PLAYABLE
      // A line to read: neither opens nor plays.
      else -> 0
    }
    return MediaItem(
      MediaDescriptionCompat.Builder()
        .setMediaId(id)
        .setTitle(titleShown)
        .setSubtitle(subtitle.takeIf { it.isNotEmpty() })
        // A folder with no icon of its own is drawn with the book: a car
        // otherwise makes up a coloured tile with a music note for it.
        .setIconUri(icon(context, r.optString("icon").ifEmpty { if (flags == MediaItem.FLAG_BROWSABLE) "ic_car_quran" else "" }))
        .setExtras(extras)
        .build(),
      flags,
    )
  }

  private fun rows(context: Context, list: JSONArray?): MutableList<MediaItem> {
    val out = ArrayList<MediaItem>()
    if (list == null) return out
    for (i in 0 until list.length()) list.optJSONObject(i)?.let { r -> row(context, r)?.let { out += it } }
    return out
  }

  /** The rows under [parentId]. A folder this build does not know has none. */
  fun children(context: Context, parentId: String): MutableList<MediaItem> {
    load(context)
    val t = tree ?: return fallback(context, parentId)
    return when (parentId) {
      EMPTY_ROOT -> ArrayList()
      RECENT_ROOT -> rows(context, JSONArray().put(JSONObject().put("id", ID_RESUME).put("k", "play").put("t", "Tilawah")))
      ROOT -> {
        val out = ArrayList<MediaItem>()
        val tabs = t.optJSONArray("tabs") ?: JSONArray()
        // Four at most: what a car shows. The catalogue never writes more.
        for (i in 0 until minOf(4, tabs.length())) {
          val tab = tabs.optJSONObject(i) ?: continue
          row(context, JSONObject(tab.toString()).put("k", "dir"))?.let { out += it }
        }
        out
      }
      else -> rows(context, t.optJSONObject("nodes")?.optJSONArray(parentId))
    }
  }

  /**
   * As `foldForSearch` in src/quran/audio/reciters.ts, so that what is typed
   * meets what was indexed: lower case, accents and harakat off, nothing but
   * letters and digits, the leading article dropped.
   */
  fun fold(value: String): String =
    Normalizer.normalize(value.lowercase(), Normalizer.Form.NFD)
      .replace(Regex("[\\u0300-\\u036f\\u064b-\\u065f\\u0670\\u06d6-\\u06ed\\u0640]"), "")
      .replace(Regex("[^\\p{L}\\p{N}]+"), "")
      .replace(Regex("^(al|el)"), "")

  /**
   * What the car's search box finds: the rows whose names are what was
   * typed, then those that begin with it, then (from three letters) those
   * that contain it — under the headings of their kind.
   */
  fun search(context: Context, query: String): MutableList<MediaItem> {
    load(context)
    val out = ArrayList<MediaItem>()
    val t = tree ?: return out
    val q = fold(query.replace(Regex("(?i)\\b(play|surah|sura|surat|chapter|the|quran)\\b|سورة"), " "))
    if (q.isEmpty()) return out
    val index = t.optJSONArray("search") ?: return out
    val exact = LinkedHashSet<String>()
    val begins = LinkedHashSet<String>()
    val contains = LinkedHashSet<String>()
    // "36", "juz 30": a number is a surah, or a juz when it says so.
    Regex("^(?:juz|para|جزء|الجزء)?(\\d{1,3})$").find(q)?.let { m ->
      val n = m.groupValues[1].toInt()
      if (q[0].isDigit()) { if (n in 1..114) exact += "s:$n" } else if (n in 1..30) exact += "j:$n"
    }
    for (i in 0 until index.length()) {
      val e = index.optJSONArray(i) ?: continue
      val key = e.optString(0)
      val id = e.optString(1)
      when {
        key == q -> exact += id
        key.startsWith(q) -> begins += id
        q.length >= 3 && key.contains(q) -> contains += id
      }
    }
    val byId = HashMap<String, JSONObject>()
    val nodes = t.optJSONObject("nodes")
    nodes?.keys()?.forEach { folder ->
      val list = nodes.optJSONArray(folder) ?: return@forEach
      for (i in 0 until list.length()) list.optJSONObject(i)?.let { r ->
        if (r.optString("k") == "play") byId.putIfAbsent(r.optString("id"), r)
      }
    }
    val kinds = t.optJSONObject("kinds")
    val found = LinkedHashSet<String>().apply { addAll(exact); addAll(begins); addAll(contains) }
    // Under headings a car draws only rows that follow one another, so the
    // results are gathered by kind, in the order the first of each was found.
    val order = found.map { it.substringBefore(':') }.distinct()
    for (kind in order) {
      for (id in found) {
        if (id.substringBefore(':') != kind) continue
        val r = byId[id] ?: continue
        row(context, r, kinds?.optString(kind).orEmpty().ifEmpty { null })?.let { out += it }
        if (out.size >= MAX_RESULTS) return out
      }
    }
    return out
  }

  /** Before JavaScript has written anything: the surahs, and one tab. */
  private fun fallback(context: Context, parentId: String): MutableList<MediaItem> {
    val out = ArrayList<MediaItem>()
    fun make(id: String, title: String, k: String, icon: String = "") =
      row(context, JSONObject().put("id", id).put("t", title).put("k", k).put("icon", icon))?.let { out += it }
    when (parentId) {
      ROOT -> make("tab:quran", "Quran", "dir", "ic_car_quran")
      RECENT_ROOT -> make(ID_RESUME, "Tilawah", "play")
      "tab:quran" -> context.resources.getStringArray(R.array.surah_names)
        .forEachIndexed { i, name -> make("s:${i + 1}", name, "play") }
    }
    return out
  }
}
