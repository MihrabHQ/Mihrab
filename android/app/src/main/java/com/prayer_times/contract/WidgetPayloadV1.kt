package com.prayer_times.contract

import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject

/**
 * Payload v2 as the v1 JSON the widgets' renderers already draw.
 *
 * A port of `widgetPayloadV1FromV2` in src/widget/widgetPayloadV2.ts, held
 * to the same answers by the contract fixtures (contract-tests/, the `adapt`
 * cases). The app writes v2 alone since step 1.7 (docs/rewrite-plan.md),
 * and the providers read this: the data arrives through the lenient
 * generated reader, the text is written here from minutes and the payload's
 * clock, and every row carries its minutes, which is what the renderers
 * place a time by.
 *
 * Wall clock throughout — `todayKey` and `nowMinutes` are the device's local
 * date and minutes since its midnight — so the answer does not depend on
 * which zone the question is asked in. The rules are the app's own:
 *
 *   - "today" is the day whose date is the device's; the day shown is today
 *     while any of its times is still ahead, else the day after;
 *   - "next" is the earliest of today's times still ahead and all of the
 *     next day's — or, when the next day is an estimate, its Fajr.
 */
object WidgetPayloadV1 {
  /** A time on a day, placed `at` minutes from today's midnight. */
  class Event(val row: WidgetContract.Row, val at: Int)

  /**
   * Where the days stand at a moment — `widgetMoment` in widgetPayloadV2.ts,
   * shared by this adapter and the Live Activity's (LiveActivityV1.kt).
   * `now` is minutes since today's midnight, -1 when "today" is a later day.
   */
  class Moment(
    val today: WidgetContract.Day,
    val tomorrow: WidgetContract.Day?,
    val shown: WidgetContract.Day,
    val now: Int,
    val next: Event?,
  )

  /** Today, the day shown and the next time; null when there are no days. */
  fun moment(days: List<WidgetContract.Day>, todayKey: String, nowMinutes: Int): Moment? {
    if (days.isEmpty()) return null
    var todayIndex = days.indexOfFirst { it.dateKey == todayKey }
    var now = nowMinutes
    if (todayIndex < 0) {
      // Written before today (the app has not run since) or after it (a clock
      // set back): take the first day not yet past, and if it is a later day,
      // everything on it is still ahead.
      todayIndex = days.indexOfFirst { it.dateKey > todayKey }
      if (todayIndex < 0) todayIndex = days.size - 1 else now = -1
    }
    val today = days[todayIndex]
    val tomorrow = days.getOrNull(todayIndex + 1)

    // The day before today, while one of its rows past its midnight (an
    // ʿIshāʾ at 1442) is still ahead: what comes next in the small hours.
    val yesterday = if (today.dateKey == todayKey && todayIndex > 0) days[todayIndex - 1] else null

    val ahead = eventsOf(today, 0).filter { it.at > now }
    val shown = if (ahead.isNotEmpty() || tomorrow == null) today else tomorrow
    val behind =
      if (yesterday == null || yesterday.estimated) emptyList()
      else eventsOf(yesterday, -1440).filter { it.at > now }
    val soon = behind + ahead

    val next: Event? =
      if (tomorrow?.estimated == true) {
        earliest(soon) ?: earliest(eventsOf(tomorrow, 1440).filter { it.row.key == "Fajr" })
      } else {
        earliest(soon + (tomorrow?.let { eventsOf(it, 1440) } ?: emptyList()))
      }
    return Moment(today, tomorrow, shown, now, next)
  }

  /**
   * The time most recently passed — today's, and one still ahead taken as
   * yesterday's (`at` - 1440). `widgetPrevious` in widgetPayloadV2.ts.
   */
  fun previous(m: Moment): Event? {
    var best: Event? = null
    for (e in eventsOf(m.today, 0)) {
      val at = if (e.at > m.now) e.at - WallClock.MINUTES_PER_DAY else e.at
      if (at <= m.now && (best == null || at > best.at)) best = Event(e.row, at)
    }
    return best
  }

  /** The five, the only times a card counts up from (#111). */
  val SINCE_ADHAN_KEYS = setOf("Fajr", "Dhuhr", "Asr", "Maghrib", "Isha")

  /**
   * Until when a prayer card counts up from a prayer that came in at
   * [prayerAt] — issue #111. Minutes on one scale (the drawn day's).
   *
   * [window] minutes after it, or halfway to [nextAt] (the next time on the
   * card) if that is sooner, so the countdown to a prayer that is close is
   * never hidden. Null when off, or when nothing follows. `sinceAdhanEnd` in
   * widgetPayloadV2.ts, held to the same answers by the `since` fixtures.
   */
  fun sinceAdhanEnd(prayerAt: Int, nextAt: Int?, window: Int): Int? {
    if (window <= 0 || nextAt == null || nextAt <= prayerAt) return null
    return prayerAt + minOf(window, Math.floorDiv(nextAt - prayerAt, 2))
  }

  /** The five in their order: what a `LogSlot` is ordered by after its date. */
  private val LOG_SLOT_ORDER = listOf("Fajr", "Dhuhr", "Asr", "Maghrib", "Isha")

  /**
   * Whether logging is paused for [prayer] on [date] (T16): a pause covers
   * it when `from ≤ (date, prayer) < to`, by the date and then the prayer's
   * place among the five. A null `to` is still on; a slot naming no prayer
   * of the five pauses nothing. `logPaused` in widgetPayloadV2.ts, held to
   * the same answers by the `pause` fixtures.
   */
  fun logPaused(date: String, prayer: String, pauses: List<WidgetContract.LogPause>?): Boolean {
    val at = LOG_SLOT_ORDER.indexOf(prayer)
    if (at < 0) return false
    for (p in pauses.orEmpty()) {
      val from = LOG_SLOT_ORDER.indexOf(p.from.prayer)
      if (from < 0) continue
      if (date < p.from.date || (date == p.from.date && at < from)) continue
      val end = p.to ?: return true
      val to = LOG_SLOT_ORDER.indexOf(end.prayer)
      if (to < 0) continue
      if (date < end.date || (date == end.date && at < to)) return true
    }
    return false
  }

  /**
   * A drawn row's minutes after its day's midnight — what every renderer
   * places a time by (docs/rewrite-plan.md, step 1.7). The adapter writes
   * them; a v1 payload the app wrote before that step carries none, until
   * the app next runs and replaces it, and its `time` is read once, here —
   * the one place left that parses a time, and only for that payload.
   */
  fun minutesOf(row: JSONObject?): Int? {
    if (row == null) return null
    if (row.has("minutes") && !row.isNull("minutes")) {
      val m = row.opt("minutes")
      if (m is Number) return m.toInt()
    }
    return WallClock.minutesFromHHmm(row.optString("time", ""))
  }

  /** What [hijriAt] answers: the date to draw now, and the night's with when it begins. */
  class HijriAt(
    val shown: WidgetContract.Hijri?,
    val night: WidgetContract.Hijri? = null,
    val nightAt: Int? = null,
  )

  /**
   * Which Hijri date a widget draws at [todayKey] + [nowMinutes]
   * (`widgetHijriAt` in widgetPayloadV2.ts is the reference):
   *
   *  - no per-day list (an older app): the single `hijri`;
   *  - else today's entry; past the list's week none, rather than a wrong one;
   *  - with `hijriFromMaghrib`, when today is in `days` and has a Maghrib:
   *    from Maghrib on, the entry of the day after today in `days` (none when
   *    there is no such day or entry). Before Maghrib that entry is `night`
   *    with `nightAt`, for a reader that draws its evening ahead of time.
   *
   * A day with no Maghrib row never turns: unknown is the civil date.
   */
  fun hijriAt(p: WidgetContract.Payload, todayKey: String, nowMinutes: Int): HijriAt {
    if (p.hijriDays.isEmpty()) return HijriAt(p.hijri)
    val day = p.hijriDays.firstOrNull { it.dateKey == todayKey }
    if (!p.hijriFromMaghrib) return HijriAt(day)
    val ti = p.days.indexOfFirst { it.dateKey == todayKey }
    val maghrib =
      (if (ti < 0) null else p.days[ti].prayers.firstOrNull { it.key == "Maghrib" }?.minutes)
        ?: return HijriAt(day)
    val nextKey = p.days.getOrNull(ti + 1)?.dateKey
    val night = nextKey?.let { k -> p.hijriDays.firstOrNull { it.dateKey == k } }
    return if (nowMinutes >= maghrib) HijriAt(night) else HijriAt(day, night, maghrib)
  }

  /** The date to draw now — [hijriAt]'s `shown`. */
  fun hijri(p: WidgetContract.Payload, todayKey: String, nowMinutes: Int): WidgetContract.Hijri? =
    hijriAt(p, todayKey, nowMinutes).shown

  /** The v1 payload, or null when there are no days to draw from. */
  fun fromV2(p: WidgetContract.Payload, todayKey: String, nowMinutes: Int): JSONObject? {
    val days = p.days
    val m = moment(days, todayKey, nowMinutes) ?: return null
    val clock = p.clock
    val shown = m.shown
    val next = m.next

    val out = JSONObject()
    out.put("dayLabel", shown.label)
    putRows(out, shown, clock)
    out.put("nextKey", next?.row?.key ?: JSONObject.NULL)
    if (next != null) {
      out.put("nextPrayerName", next.row.name)
      val (time, display) = timePair(next.at, clock)
      out.put("nextPrayerTime", time)
      display?.let { out.put("nextPrayerDisplay", it) }
    }
    if (p.locationName.isNotEmpty()) out.put("locationName", p.locationName)
    if (p.language.isNotEmpty()) out.put("language", p.language)
    if (p.sinceAdhanMinutes > 0) out.put("sinceAdhanMinutes", p.sinceAdhanMinutes)
    p.seasonal?.let { s ->
      out.put(
        "seasonal",
        JSONObject()
          .put("jumuah", s.jumuah)
          .put("ramadan", s.ramadan)
          .put("eid", s.eid?.wire ?: JSONObject.NULL),
      )
    }
    out.put(
      "days",
      JSONArray().apply {
        for (d in days) {
          if (d.estimated) continue
          val o = JSONObject().put("dateKey", d.dateKey).put("dayLabel", d.label)
          putRows(o, d, clock)
          put(o)
        }
      },
    )
    p.today?.let { t ->
      out.put(
        "today",
        JSONObject()
          .put("dateKey", t.dateKey)
          .put("logged", t.logged)
          .put("loggable", t.loggable)
          .put("owed", t.owed)
          .put(
            "prayers",
            JSONArray().apply {
              for (pr in t.prayers) {
                val o = JSONObject().put("key", pr.key).put("name", pr.name)
                putTime(o, pr.minutes, clock)
                o.put("status", pr.status?.wire ?: JSONObject.NULL).put("due", pr.due)
                put(o)
              }
            },
          )
          // When logging is paused (T16); left out when there are none.
          .apply {
            if (t.pauses.isNotEmpty()) {
              put(
                "pauses",
                JSONArray().apply {
                  for (x in t.pauses) {
                    put(
                      JSONObject()
                        .put("from", JSONObject().put("date", x.from.date).put("prayer", x.from.prayer))
                        .put(
                          "to",
                          x.to?.let { JSONObject().put("date", it.date).put("prayer", it.prayer) } ?: JSONObject.NULL,
                        ),
                    )
                  }
                },
              )
            }
          },
      )
    }
    p.practice?.let { pr ->
      out.put(
        "practice",
        JSONObject()
          .put("streak", pr.streak)
          .put("bestStreak", pr.bestStreak)
          .put("loggedToday", pr.loggedToday)
          .put("owed", pr.owed)
          .put("sunnahRate", pr.sunnahRate ?: JSONObject.NULL)
          .put("fastsThisMonth", pr.fastsThisMonth)
          .put(
            "days",
            JSONArray().apply {
              for (d in pr.days) put(practiceDayJson(d))
            },
          )
          .apply { pr.since?.let { put("since", it) } },
      )
    }
    p.reading?.let { r ->
      val o = JSONObject()
        .put("surah", r.surah)
        .put("surahName", r.surahName)
        .put("ayah", r.ayah)
        .put("page", r.page)
        .put("juz", r.juz)
        .put("pagesRead", r.pagesRead)
        .put("totalPages", r.totalPages)
        .put("bookmarks", r.bookmarks)
        .put("lastReadAt", r.lastReadAt ?: JSONObject.NULL)
        .put("mode", r.mode.wire)
        .put("started", r.started)
        .put("downloaded", r.downloaded)
      r.khatmah?.let { k ->
        val kh = JSONObject()
          .put("day", k.day)
          .put("targetDays", k.targetDays)
          .put("pagesToday", k.pagesToday)
          .put("doneToday", k.doneToday)
          .put("behindBy", k.behindBy)
          .put("daysLeft", k.daysLeft)
        if (k.skipped != 0) kh.put("skipped", k.skipped)
        o.put("khatmah", kh)
      }
      out.put("reading", o)
    }
    // The day being drawn's own date: the widget may have rolled past
    // midnight since the app built it.
    // And, when the reader set it so, the next day's from Maghrib on.
    fun hijriJson(h: WidgetContract.Hijri): JSONObject =
      JSONObject()
        .put("day", h.day)
        .put("month", h.month)
        .put("year", h.year)
        .put("monthName", h.monthName)
        .put("label", h.label)
        .put("nextMonthName", h.nextMonthName)
        .put("nextMonthInDays", h.nextMonthInDays)
    val hijri = hijriAt(p, todayKey, nowMinutes)
    hijri.shown?.let { out.put("hijri", hijriJson(it)) }
    hijri.nightAt?.let { at ->
      out.put("hijriNightAt", at)
      hijri.night?.let { out.put("hijriNight", hijriJson(it)) }
    }
    p.tasbih?.let { t -> out.put("tasbih", t.toJson()) }
    return out
  }

  /**
   * One day of the practice grid in the v1 shape PracticeGridBitmap reads.
   * Zero fields are left out, because the renderer tells "no `l`" from "`l`
   * is 0": a day marked missed with no count still reads as one entry. `k`
   * only because the iOS decoder requires it; every renderer reads `kw`
   * first, and `kw` is absent only when the score is 0.
   */
  fun practiceDayJson(d: WidgetContract.PracticeDay): JSONObject {
    val o = JSONObject().put("d", d.d).put("k", 0)
    if (d.kw != 0) o.put("kw", d.kw)
    if (d.l != 0) o.put("l", d.l)
    if (d.m) o.put("m", true)
    if (d.f) o.put("f", true)
    if (d.s != 0) o.put("s", d.s)
    if (d.p.isNotEmpty()) o.put("p", d.p)
    return o
  }

  /** Every time on a day, placed `offset` minutes from today's midnight. */
  private fun eventsOf(day: WidgetContract.Day, offset: Int): List<Event> {
    val rows = day.prayers + listOfNotNull(day.sunrise) + day.extras
    return rows.mapNotNull { r -> r.minutes?.let { Event(r, offset + it) } }
  }

  private fun earliest(events: List<Event>): Event? {
    var best: Event? = null
    for (e in events) if (best == null || e.at < best.at) best = e
    return best
  }

  /** Canonical 24-hour 'HH:mm', as v1 carried every time. */
  fun hhmm(minutes: Int): String {
    val m = Math.floorMod(minutes, WallClock.MINUTES_PER_DAY)
    return String.format(Locale.ROOT, "%02d:%02d", m / 60, m % 60)
  }

  /** `time`, and `display` when it reads differently — the v1 pair. */
  fun timePair(minutes: Int, clock: WidgetContract.Clock): Pair<String, String?> {
    val time = hhmm(minutes)
    val display = WallClock.text(minutes, clock)
    return time to display.takeIf { it != time }
  }

  private fun putTime(o: JSONObject, minutes: Int?, clock: WidgetContract.Clock) {
    if (minutes == null) {
      o.put("time", WallClock.NO_TIME)
      return
    }
    val (time, display) = timePair(minutes, clock)
    o.put("time", time)
    display?.let { o.put("display", it) }
    // What the renderers place a time by (step 1.7): nothing parses `time`.
    o.put("minutes", minutes)
  }

  private fun rowJson(r: WidgetContract.Row, clock: WidgetContract.Clock): JSONObject {
    val o = JSONObject().put("key", r.key)
    putTime(o, r.minutes, clock)
    return o.put("abbr", r.abbr).put("name", r.name)
  }

  private fun putRows(o: JSONObject, day: WidgetContract.Day, clock: WidgetContract.Clock) {
    o.put("rows", JSONArray().apply { day.prayers.forEach { put(rowJson(it, clock)) } })
    day.sunrise?.let { o.put("sunriseRow", rowJson(it, clock)) }
    if (day.extras.isNotEmpty()) {
      o.put("extraRows", JSONArray().apply { day.extras.forEach { put(rowJson(it, clock)) } })
    }
  }
}
