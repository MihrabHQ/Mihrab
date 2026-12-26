package com.prayer_times

import android.util.Log
import com.prayer_times.contract.WallClock
import com.prayer_times.contract.WidgetContract.Day
import com.prayer_times.contract.WidgetContract.LiveActivity
import com.prayer_times.contract.WidgetContract.Payload
import com.prayer_times.contract.WidgetContract.Row
import org.json.JSONObject
import java.time.LocalDate
import java.util.Locale
import java.util.TimeZone

/**
 * The widgets' days gone on with, for a phone whose app has not been opened
 * until they ran out: the prayer card, the ongoing notification and the
 * watch. By the authority's own method, at the place the app left in the
 * payload (src/widget/widgetFurther.ts); the iPhone's is FurtherDays.swift.
 *
 * THE METHOD IS PROVED FIRST, as for the alerts (FurtherAlerts.kt): it has to
 * give the last ten days the app wrote once more, every one of their times,
 * each apart from the app's by one number of minutes that is the same on all
 * of them. One minute out on one day, a phone moved to another zone since, or
 * a day past the correction list, and there are none: the card asks for the
 * app, as it always did.
 *
 * Nothing made here is stored. Every answer starts from the days the app
 * wrote, so nothing can drift from them.
 */
object FurtherDays {
  /** Days there must be, today's among them: what the watch is sent. */
  const val AHEAD = 4
  private const val PROOF = 10
  private const val MINUTE = 60_000L
  /** The minutes after sunrise an Ishrāq by count can be; by the sun's height it is never these on every day (ishraqTime.ts). */
  private val ISHRAQ = setOf(15L, 20L)

  fun of(json: String): JSONObject? = JSONObject(json).optJSONObject("further")

  /**
   * The payload to draw a prayer card from on `today`: as it is while its days
   * reach far enough, else with those after them. Once none of the app's own
   * days is left, what else it says (the log, the streak, a date) is of a day
   * long gone and is not said.
   */
  fun payload(p: Payload, further: JSONObject?, today: String, label: (String) -> String = { label(it, p.language) }): Payload {
    val days = days(p.days, further, today, label)
    if (days === p.days) return p
    if (p.days.any { !it.estimated && it.dateKey >= today }) return p.copy(days = days)
    return p.copy(days = days, seasonal = null, today = null, practice = null, reading = null, hijri = null, hijriDays = emptyList(), tasbih = null)
  }

  /**
   * The ongoing notification's payload on `today`. It carries a week, the
   * widgets' beside it thirty days: once its own run low it goes on with
   * those, and with the ones after them. With no day left from today on it has
   * none at all, and is taken down: its last day is not today.
   *
   * [newer]: the widgets' were written after it. A move found with the app
   * closed writes theirs and not its own (backgroundLocation.ts), so where the
   * two then say different times of one day, theirs are the ones.
   */
  fun notification(la: LiveActivity, widgets: String?, today: String, newer: Boolean = false): LiveActivity {
    val own = la.days.filter { !it.estimated }
    val last = own.lastOrNull()?.dateKey ?: return la
    val now = LocalDate.parse(today)
    val moved = newer && differ(own, widgets)
    if (!moved && last >= "${now.plusDays(1)}") return la
    val long = try {
      Payload.parse(widgets)?.let { days(it.days, of(widgets.orEmpty()), today, { "" }) }.orEmpty()
    } catch (e: Exception) {
      Log.w("MihrabLiveActivity", "the days after the notification's could not be made", e)
      emptyList()
    }
    // Its rows say the whole name, which the widgets' need not.
    val names = own.flatMap { it.prayers + listOfNotNull(it.sunrise) + it.extras }.associate { it.key to it.name }
    fun named(r: Row) = r.copy(name = names[r.key] ?: r.name)
    val more = long.filter { !it.estimated && (moved || it.dateKey > last) }
      .map { d -> d.copy(prayers = d.prayers.map(::named), sunrise = d.sunrise?.let(::named), extras = d.extras.map(::named)) }
    val days = (if (moved) more else own + more).filter { it.dateKey >= "${now.minusDays(1)}" }
    return la.copy(days = if (days.any { it.dateKey >= today }) days else emptyList())
  }

  /** Does the widgets' payload say another time, or another clock, for a day that is in both? */
  fun differ(own: List<Day>, widgets: String?): Boolean {
    val theirs = Payload.parse(widgets)?.days.orEmpty().filter { !it.estimated }.associateBy { it.dateKey }
    return own.any { day ->
      val other = theirs[day.dateKey] ?: return@any false
      val at = other.prayers.associate { it.key to it.minutes }
      other.utcOffsetMinutes != day.utcOffsetMinutes || day.prayers.any { it.key in at && at[it.key] != it.minutes }
    }
  }

  /** From yesterday on, to three days ahead; the very list handed in where there is nothing to add. */
  fun days(
    days: List<Day>, further: JSONObject?, today: String, label: (String) -> String,
    allowed: Set<String> = NativeDays.MAY_ANSWER, zone: TimeZone = TimeZone.getDefault(),
  ): List<Day> {
    val made = days.filter { !it.estimated }
    val last = made.lastOrNull() ?: return days
    if (further == null || made.size < PROOF) return days
    val place = further.getJSONObject("place")
    if (!NativeDays.mayAnswer(place.getString("authority"), place.getInt("revision"), allowed)) return days
    val now = LocalDate.parse(today)
    // The last one made needs the morning after it, for its night.
    val end = listOfNotNull(now.plusDays(AHEAD - 1L), if (further.isNull("to")) null else LocalDate.parse(further.getString("to")).minusDays(1)).min()
    var date = maxOf(LocalDate.parse(last.dateKey).plusDays(1), now.minusDays(1))
    if (date > end) return days
    val method = Proved.of(FurtherAlerts.Method(place), made.takeLast(PROOF), zone) ?: return days
    val out = made.filterTo(ArrayList()) { it.dateKey >= "${now.minusDays(1)}" }
    while (date <= end) {
      out += method.day(date, last, label) ?: break
      date = date.plusDays(1)
    }
    return if (out.lastOrNull().let { it == null || it.dateKey <= last.dateKey }) days else out
  }

  /** "Sat, Dec 26", as the app writes it (`toLocaleDateString` in buildWidgetPayload.ts). */
  private fun label(date: String, language: String): String {
    val locale = if (language.isEmpty()) Locale.getDefault() else Locale.forLanguageTag(language)
    val pattern = android.text.format.DateFormat.getBestDateTimePattern(locale, "EEEMMMd")
    return LocalDate.parse(date).format(java.time.format.DateTimeFormatter.ofPattern(pattern, locale).withDecimalStyle(java.time.format.DecimalStyle.of(locale)))
  }

  /** The method, with the reader's own minutes, once it has given the app's days again. */
  private class Proved(private val method: FurtherAlerts.Method, private val apart: Map<String, Long>, private val zone: TimeZone) {
    /** The night marks and Ishrāq that can be made here to the minute; the others are left out. */
    private var extras: Set<String> = emptySet()
    private var ishraq = 0L

    private fun at(date: LocalDate): Map<String, Long>? = method.on(date)?.let { day -> apart.mapValues { (k, v) -> day.getValue(k) + v } }

    private fun midnight(date: LocalDate) = WallClock.epochMs("$date", 0, zone)!!

    /** Minutes after the midnight `date` starts with, by the clock on the wall. */
    private fun minutes(ms: Long, date: LocalDate): Int =
      (LocalDate.parse(WallClock.dateKey(ms, zone)).toEpochDay() - date.toEpochDay()).toInt() * WallClock.MINUTES_PER_DAY + WallClock.minutesOf(ms, zone)

    /** `instantNightTimes` in nightTimes.ts: Midnight and the Last Third of the night on this date, the First Third of the one that begins. */
    private fun marks(date: LocalDate): Map<String, Int>? {
      val before = at(date.minusDays(1)) ?: return null
      val day = at(date) ?: return null
      val after = at(date.plusDays(1)) ?: return null
      fun mark(maghrib: Long, fajr: Long, part: Double) = Math.round((maghrib + (fajr - maghrib) * part) / MINUTE) * MINUTE
      fun ending(part: Double): Int {
        val ms = mark(before.getValue("Maghrib"), day.getValue("Fajr"), part)
        val on = if (ms < midnight(date)) mark(day.getValue("Maghrib"), after.getValue("Fajr"), part) else ms
        return WallClock.minutesOf(on, zone)
      }
      return mapOf(
        "Midnight" to ending(1.0 / 2), "Lastthird" to ending(2.0 / 3),
        "Firstthird" to minutes(mark(day.getValue("Maghrib"), after.getValue("Fajr"), 1.0 / 3), date),
        "Ishraq" to minutes(day["Sunrise"]?.plus(ishraq * MINUTE) ?: 0, date),
      )
    }

    fun day(date: LocalDate, like: Day, label: (String) -> String): Day? {
      val at = at(date) ?: return null
      // By the midnight sun a day's morning can come before its midnight, and the app has rules of its own for that.
      if (at.getValue("Fajr") < midnight(date) || (at["Sunrise"] ?: Long.MAX_VALUE) < midnight(date)) return null
      val marks = if (extras.isEmpty()) emptyMap() else marks(date) ?: return null
      return Day(
        dateKey = "$date",
        utcOffsetMinutes = WallClock.utcOffsetMinutes("$date", zone),
        label = label("$date"),
        prayers = like.prayers.map { it.copy(minutes = minutes(at.getValue(it.key), date)) },
        sunrise = like.sunrise?.let { it.copy(minutes = minutes(at.getValue("Sunrise"), date)) },
        extras = like.extras.filter { it.key in extras }.map { it.copy(minutes = marks.getValue(it.key)) },
      )
    }

    companion object {
      /** The most a reader may have moved a prayer, and more. */
      private const val APART = 120

      fun of(method: FurtherAlerts.Method, made: List<Day>, zone: TimeZone): Proved? {
        val apart = HashMap<String, Long>()
        for (day in made) {
          // Written on another clock than the phone's now: every instant below would be an hour off, and all alike.
          if (day.utcOffsetMinutes == null || WallClock.isStale(day, zone)) return null
          val ours = method.on(LocalDate.parse(day.dateKey)) ?: return null
          for (row in timed(day)) {
            val ms = (WallClock.epochMs(day.dateKey, row.minutes ?: return null, zone) ?: return null) - (ours[row.key] ?: return null)
            if (ms % MINUTE != 0L || Math.abs(ms / MINUTE) > APART) return null
            if (apart.getOrPut(row.key) { ms } != ms) return null
          }
        }
        if (listOf("Fajr", "Maghrib").any { it !in apart }) return null
        val out = Proved(method, apart, zone)
        val counts = made.map { d -> d.extras.firstOrNull { it.key == "Ishraq" }?.minutes?.minus(d.sunrise?.minutes ?: 0)?.toLong() }.toSet()
        counts.singleOrNull()?.takeIf { it in ISHRAQ }?.let { out.ishraq = it }
        // The first and the last day the app writes have a night it had to guess an end of.
        val inner = made.drop(1).dropLast(1).map { it to (out.marks(LocalDate.parse(it.dateKey)) ?: return null) }
        out.extras = made.last().extras.map { it.key }.filterTo(HashSet()) { key -> inner.all { (d, m) -> d.extras.firstOrNull { it.key == key }.let { it?.minutes != null && it.minutes == m[key] } } }
        return out
      }

      private fun timed(day: Day): List<Row> = day.prayers + listOfNotNull(day.sunrise)
    }
  }
}
