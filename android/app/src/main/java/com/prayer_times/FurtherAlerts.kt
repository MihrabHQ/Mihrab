package com.prayer_times

import mihrab.methods.Authority
import mihrab.methods.CorrectionList
import mihrab.methods.Place
import mihrab.methods.Prayer
import mihrab.methods.timesFor
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/**
 * The alerts of days the app has not made: the times by the authority's own
 * method (mihrab.methods), the words by the pattern the app left with its plan
 * (src/notifications/furtherAlerts.ts and alertPattern.ts; the iPhone's is
 * FurtherAlerts.swift).
 *
 * THE METHOD IS PROVED FIRST. It has to give the last days the app made once
 * more, every one of their times, each apart from the app's by one number of
 * minutes that is the same on all of them (the reader's own adjustment, for
 * the most part none). One minute out on one day and it makes none, and the
 * app is started for more, as it always was.
 */
object FurtherAlerts {
  private const val MINUTE = 60_000L
  private const val DAY = 86_400_000L
  /** The most a reader may have moved a prayer, and more. */
  private const val APART = 120
  /** `MAX_LINGER_MS` in alertPlan.ts. */
  private const val LONGEST = 12 * 60 * MINUTE
  private val EDGES = listOf("Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha").zip(Prayer.values())

  private class Day(val date: String, val at: Map<String, Long>)

  /** May this plan's days be gone on with here? Asked before anything is promised. */
  fun possible(further: JSONObject, allowed: Set<String> = NativeDays.MAY_ANSWER): Boolean {
    val place = further.getJSONObject("place")
    return NativeDays.mayAnswer(place.getString("authority"), place.getInt("revision"), allowed)
  }

  /**
   * The alerts of up to `count` days after `after` (a date; the last one made
   * where it is null), as the plan keeps them. None where the method is not
   * the app's to the minute, or past the last day it may answer for.
   */
  fun make(further: JSONObject, after: String?, count: Int, allowed: Set<String> = NativeDays.MAY_ANSWER, zone: ZoneId = ZoneId.systemDefault()): Pair<List<JSONObject>, String?> {
    val none = emptyList<JSONObject>() to after
    if (!possible(further, allowed)) return none
    val method = Method(further.getJSONObject("place"))
    val made = further.getJSONArray("days")
    val apart = apart(method, made) ?: return none
    var date = LocalDate.parse(after ?: made.getJSONObject(made.length() - 1).getString("date")).plusDays(1)
    val to = if (further.isNull("to")) null else LocalDate.parse(further.getString("to"))
    val days = ArrayList<Day>()
    // One more than is made: a night's alert names the morning after it.
    while (days.size <= count && (to == null || date <= to)) {
      val at = method.on(date) ?: break
      if (!beginsInside(at, date, zone)) break
      days += Day("$date", at.mapValues { (k, v) -> v + apart.getValue(k) * MINUTE })
      date = date.plusDays(1)
    }
    if (days.size < 2) return none
    val clock = Clock(further.getJSONObject("clock"), zone)
    val pattern = further.getJSONArray("pattern")
    val snoozes = further.getJSONObject("snoozes")
    val lengths = snoozes.getJSONArray("lengths").let { a -> List(a.length()) { a.getInt(it) } }
    val out = ArrayList<JSONObject>()
    var last = after
    for (i in 0 until days.size - 1) {
      val fill = Fill(days[i], days[i + 1], clock, snoozes.getInt("keep"))
      // A day whose alerts have another snooze menu than the pattern's: from there on the app makes them.
      if ((0 until pattern.length()).any { !fill.fits(pattern.getJSONObject(it), lengths) }) break
      for (k in 0 until pattern.length()) {
        val p = pattern.getJSONObject(k)
        out += JSONObject()
          .put("at", days[i].at.getValue(p.getString("edge")) + p.getLong("minutes") * MINUTE)
          .put("notification", fill.of(p.getJSONObject("notification")))
          .put("trigger", fill.of(p.getJSONObject("trigger")))
      }
      last = days[i].date
    }
    return out to last
  }

  /** By the midnight sun a day's morning can come before its midnight, and the app has rules of its own for that: it makes those. */
  private fun beginsInside(at: Map<String, Long>, date: LocalDate, zone: ZoneId): Boolean =
    minOf(at.getValue("Fajr"), at.getValue("Sunrise")) >= date.atStartOfDay(zone).toInstant().toEpochMilli()

  /** How many minutes the app's times are from the method's, for each prayer; null where that is not one number. */
  private fun apart(method: Method, made: JSONArray): Map<String, Long>? {
    val out = HashMap<String, Long>()
    for (i in 0 until made.length()) {
      val day = made.getJSONObject(i)
      val ours = method.on(LocalDate.parse(day.getString("date"))) ?: return null
      val theirs = day.getJSONObject("at")
      for ((edge, _) in EDGES) {
        val ms = theirs.getLong(edge) - ours.getValue(edge)
        if (ms % MINUTE != 0L || Math.abs(ms / MINUTE) > APART) return null
        if (out.getOrPut(edge) { ms / MINUTE } != ms / MINUTE) return null
      }
    }
    return out
  }

  /** The authority's method at the place the app computed, with its corrections there. */
  internal class Method(p: JSONObject) {
    private val shadow = p.getDouble("asrShadow")
    private val place = Place(
      authority = Authority.valueOf(p.getString("authority")),
      lat = p.getDouble("lat"),
      lon = p.getDouble("lon"),
      tz = p.getString("tz"),
      dipDeg = p.number("dipDeg"),
      dipMaghribDeg = p.number("dipMaghribDeg"),
      fajrMinutes = p.number("fajrMinutes"),
      highland = p.optBoolean("highland"),
      twilightDip = p.optBoolean("twilightDip"),
      afternoon = p.optJSONArray("afternoon")?.let { it.getDouble(0) to it.getDouble(1) },
      prayerMinutes = p.optJSONArray("prayerMinutes")?.let { a -> DoubleArray(a.length()) { a.getDouble(it) } },
      dipDegEarlier = p.number("dipDegEarlier"),
      dipDegUntil = p.number("dipDegUntil")?.toInt(),
      dipDegFrom = p.number("dipDegFrom")?.toInt(),
      ishaDeg = p.number("ishaDeg"),
      clock = p.optJSONArray("clock")?.let { a -> List(a.length()) { i -> a.getJSONArray(i).let { it.getString(0) to it.getInt(1) } } },
      prayerPoints = p.optJSONObject("prayerPoints")?.let { years ->
        years.keys().asSequence().associate { y -> y.toInt() to years.getJSONArray(y).let { a -> List(a.length() / 2) { a.getDouble(2 * it) to a.getDouble(2 * it + 1) } } }
      },
    )
    private val corrections = p.getJSONObject("corrections").let { c ->
      val entries = c.getJSONArray("entries")
      CorrectionList(mapOf(mihrab.methods.pointKey(place.lat, place.lon) to List(entries.length()) { entries.getString(it) }), c.getString("from"), c.getString("to"))
    }

    /** The six instants of a date, or null where the method has none. */
    fun on(date: LocalDate): Map<String, Long>? {
      val minutes = timesFor(place, "$date", corrections, shadow)?.minutes ?: return null
      return EDGES.associate { (edge, prayer) -> edge to date.toEpochDay() * DAY + minutes.getValue(prayer) * MINUTE }
    }

    private fun JSONObject.number(k: String): Double? = if (isNull(k)) null else getDouble(k)
  }

  /** A time as this reader's alerts write it (`writeClock` in alertPattern.ts). */
  private class Clock(private val c: JSONObject, private val zone: ZoneId) {
    fun write(ms: Long): String {
      val t = Instant.ofEpochMilli(ms).atZone(zone)
      val m = "${t.minute}".padStart(2, '0')
      if (!c.getBoolean("h12")) return "${t.hour}".padStart(2, '0') + ":$m"
      val digits = "${if (t.hour % 12 == 0) 12 else t.hour % 12}:$m"
      val half = c.getString(if (t.hour < 12) "am" else "pm")
      val whole = if (c.getBoolean("prefix")) half + c.getString("gap") + digits else "$digits $half"
      return if (c.getBoolean("isolate")) "\u2066$whole\u2069" else whole
    }
  }

  /** `fill` in alertPattern.ts: the pattern with one day's times, and the next's, in the places named. */
  private class Fill(private val day: Day, private val next: Day, private val clock: Clock, private val keep: Int) {
    private fun instant(edge: String, on: Int, minutes: Long) = (if (on == 0) day else next).at.getValue(edge) + minutes * MINUTE

    private fun leaves(minutes: Int, left: Long) = minutes * MINUTE <= left - keep * MINUTE

    /** Is this day's alert like the pattern's, by the snoozes that fit before its prayer ends? */
    fun fits(p: JSONObject, lengths: List<Int>): Boolean {
      val s = p.optJSONObject("snooze") ?: return true
      val to = s.getJSONArray("to")
      val left = instant(to.getString(0), to.getInt(1), 0) - instant(p.getString("edge"), 0, p.getLong("minutes"))
      return lengths.count { leaves(it, left) } in s.getInt("least")..s.getInt("most")
    }

    fun of(v: Any): Any = when (v) {
      is String -> TOKEN.replace(v) { m ->
        val (what, edge, on, minutes, date) = m.destructured
        when (what) {
          "" -> (if (date == "0") day else next).date
          "ms" -> "${instant(edge, on.toInt(), minutes.toLong())}"
          else -> clock.write(instant(edge, on.toInt(), minutes.toLong()))
        }
      }
      is JSONArray -> JSONArray().apply { for (i in 0 until v.length()) put(of(v.get(i))) }
      is JSONObject -> v.optJSONArray("\$ms")?.let { instant(it.getString(0), it.getInt(1), it.getLong(2)) }
        ?: v.optJSONArray("\$until")?.let { (instant(it.getString(2), it.getInt(3), 0) - instant(it.getString(0), 0, it.getLong(1))).coerceIn(MINUTE, LONGEST) }
        ?: v.optJSONArray("\$fits")?.let {
          val left = instant(it.getString(2), it.getInt(3), 0) - instant(it.getString(0), 0, it.getLong(1))
          val all = it.getJSONArray(4)
          JSONArray((0 until all.length()).map(all::getJSONArray).filter { l -> leaves(l.getInt(0), left) }.map { l -> l.getString(1) })
        }
        ?: JSONObject().apply { for (k in v.keys()) put(k, of(v.get(k))) }
      else -> v
    }

    private companion object {
      val TOKEN = Regex("""\{\{(ms|clock):(\w+):(\d):(-?\d+)\}\}|\{\{day:(\d)\}\}""")
    }
  }
}
