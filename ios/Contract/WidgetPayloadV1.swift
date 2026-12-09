// Payload v2 as the v1 JSON the widgets' renderers already draw.
//
// A port of `widgetPayloadV1FromV2` in src/widget/widgetPayloadV2.ts, held to
// the same answers by the contract fixtures (contract-tests/, the `adapt`
// cases), as its Kotlin twin is. While the app writes both payloads
// (docs/rewrite-plan.md, step 1.4) the widgets read this: the data arrives
// through the lenient generated reader, the text is written here from minutes
// and the payload's clock, and the existing `WidgetPayload` decoder and every
// view behind it are unchanged.
//
// Wall clock throughout — `todayKey` and `nowMinutes` are the device's local
// date and minutes since its midnight. The rules are the app's own:
//
//   - "today" is the day whose date is the device's; the day shown is today
//     while any of its times is still ahead, else the day after;
//   - "next" is the earliest of today's times still ahead and all of the next
//     day's — or, when the next day is an estimate, its Fajr.

import Foundation

enum WidgetPayloadV1 {
  /// A time on a day, placed `at` minutes from today's midnight.
  struct Event {
    let row: WidgetContract.Row
    let at: Int
  }

  /// Where the days stand at a moment — `widgetMoment` in widgetPayloadV2.ts,
  /// shared by this adapter and the Live Activity's (LiveActivityV1.swift).
  struct Moment {
    let today: WidgetContract.Day
    let tomorrow: WidgetContract.Day?
    let shown: WidgetContract.Day
    /// Minutes since today's midnight; -1 when "today" is a later day.
    let now: Int
    let next: Event?
  }

  /// Which Hijri date a widget draws at `todayKey` + `nowMinutes`
  /// (`widgetHijriAt` in widgetPayloadV2.ts is the reference):
  ///
  ///   - no per-day list (an older app): the single `hijri`;
  ///   - else today's entry; past the list's week none, rather than a wrong
  ///     one;
  ///   - with `hijriFromMaghrib`, when today is in `days` and has a Maghrib:
  ///     from Maghrib on, the entry of the day after today in `days` (none
  ///     when there is no such day or entry). Before Maghrib that entry is
  ///     `night` with `nightAt`, for a timeline drawn ahead of time.
  ///
  /// A day with no Maghrib row never turns: unknown is the civil date.
  static func hijriAt(
    _ p: WidgetContract.Payload, todayKey: String, nowMinutes: Int
  ) -> (shown: WidgetContract.Hijri?, night: WidgetContract.Hijri?, nightAt: Int?) {
    if p.hijriDays.isEmpty { return (p.hijri, nil, nil) }
    let day = p.hijriDays.first { $0.dateKey == todayKey }
    guard p.hijriFromMaghrib,
          let ti = p.days.firstIndex(where: { $0.dateKey == todayKey }),
          let maghrib = p.days[ti].prayers.first(where: { $0.key == "Maghrib" })?.minutes
    else { return (day, nil, nil) }
    let nextKey: String? = ti + 1 < p.days.count ? p.days[ti + 1].dateKey : nil
    let night = nextKey.flatMap { k in p.hijriDays.first { $0.dateKey == k } }
    if nowMinutes >= maghrib { return (night, nil, nil) }
    return (day, night, maghrib)
  }

  private static func hijriJSON(_ h: WidgetContract.Hijri) -> [String: Any] {
    [
      "day": h.day,
      "month": h.month,
      "year": h.year,
      "monthName": h.monthName,
      "label": h.label,
      "nextMonthName": h.nextMonthName,
      "nextMonthInDays": h.nextMonthInDays,
    ]
  }

  /// Today, the day shown and the next time, at `todayKey` + `nowMinutes`.
  /// Nil when there are no days.
  static func moment(_ days: [WidgetContract.Day], todayKey: String, nowMinutes: Int) -> Moment? {
    guard !days.isEmpty else { return nil }
    var todayIndex = days.firstIndex { $0.dateKey == todayKey }
    var now = nowMinutes
    if todayIndex == nil {
      // Written before today (the app has not run since) or after it (a clock
      // set back): take the first day not yet past, and if it is a later day,
      // everything on it is still ahead.
      if let later = days.firstIndex(where: { $0.dateKey > todayKey }) {
        todayIndex = later
        now = -1
      } else {
        todayIndex = days.count - 1
      }
    }
    let ti = todayIndex ?? 0
    let today = days[ti]
    let tomorrow: WidgetContract.Day? = ti + 1 < days.count ? days[ti + 1] : nil

    // The day before today, while one of its rows past its midnight (an
    // ʿIshāʾ at 1442) is still ahead: what comes next in the small hours.
    let yesterday: WidgetContract.Day? =
      today.dateKey == todayKey && ti > 0 ? days[ti - 1] : nil

    let ahead = events(of: today, offset: 0).filter { $0.at > now }
    let shown = (!ahead.isEmpty || tomorrow == nil) ? today : tomorrow!
    let behind: [Event] = yesterday.map { y -> [Event] in
      y.estimated ? [] : events(of: y, offset: -1440).filter { $0.at > now }
    } ?? []
    let soon = behind + ahead

    let next: Event?
    if let tomorrow, tomorrow.estimated {
      next = earliest(soon) ?? earliest(events(of: tomorrow, offset: 1440).filter { $0.row.key == "Fajr" })
    } else {
      next = earliest(soon + (tomorrow.map { events(of: $0, offset: 1440) } ?? []))
    }
    return Moment(today: today, tomorrow: tomorrow, shown: shown, now: now, next: next)
  }

  /// The time most recently passed — today's, and one still ahead taken as
  /// yesterday's (`at` - 1440). `widgetPrevious` in widgetPayloadV2.ts.
  static func previous(_ m: Moment) -> Event? {
    var best: Event?
    for e in events(of: m.today, offset: 0) {
      let at = e.at > m.now ? e.at - WallClock.minutesPerDay : e.at
      if at <= m.now && (best == nil || at > best!.at) { best = Event(row: e.row, at: at) }
    }
    return best
  }

  /// The five, the only times a card counts up from (#111).
  static let sinceAdhanKeys: Set<String> = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]

  /// Until when a prayer card counts up from a prayer that came in at
  /// `prayerAt` — issue #111. Minutes on one scale.
  ///
  /// `window` minutes after it, or halfway to `nextAt` (the next time on the
  /// card) if that is sooner, so the countdown to a prayer that is close is
  /// never hidden. Nil when off, or when nothing follows. `sinceAdhanEnd` in
  /// widgetPayloadV2.ts, held to the same answers by the `since` fixtures.
  static func sinceAdhanEnd(prayerAt: Int, nextAt: Int?, window: Int) -> Int? {
    guard window > 0, let nextAt, nextAt > prayerAt else { return nil }
    let half = Int((Double(nextAt - prayerAt) / 2).rounded(.down))
    return prayerAt + min(window, half)
  }

  /// The five in their order: what a `LogSlot` is ordered by after its date.
  static let logSlotOrder = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]

  /// Whether logging is paused for `prayer` on `date` (T16): a pause covers
  /// it when `from ≤ (date, prayer) < to`, by the date and then the
  /// prayer's place among the five. A nil `to` is still on; a slot naming no
  /// prayer of the five pauses nothing. `logPaused` in widgetPayloadV2.ts,
  /// held to the same answers by the `pause` fixtures.
  static func logPaused(date: String, prayer: String, pauses: [WidgetContract.LogPause]?) -> Bool {
    guard let at = logSlotOrder.firstIndex(of: prayer) else { return false }
    for p in pauses ?? [] {
      guard let from = logSlotOrder.firstIndex(of: p.from.prayer) else { continue }
      if date < p.from.date || (date == p.from.date && at < from) { continue }
      guard let end = p.to else { return true }
      guard let to = logSlotOrder.firstIndex(of: end.prayer) else { continue }
      if date < end.date || (date == end.date && at < to) { return true }
    }
    return false
  }

  /// The v1 payload as a JSON object, or nil when there are no days to draw from.
  static func object(from p: WidgetContract.Payload, todayKey: String, nowMinutes: Int) -> [String: Any]? {
    let days = p.days
    guard let m = moment(days, todayKey: todayKey, nowMinutes: nowMinutes) else { return nil }
    let clock = p.clock
    let shown = m.shown
    let next = m.next

    var out: [String: Any] = ["dayLabel": shown.label]
    putRows(&out, shown, clock)
    out["nextKey"] = next.map { $0.row.key as Any } ?? NSNull()
    if let next {
      out["nextPrayerName"] = next.row.name
      let pair = timePair(next.at, clock)
      out["nextPrayerTime"] = pair.time
      if let display = pair.display { out["nextPrayerDisplay"] = display }
    }
    if !p.locationName.isEmpty { out["locationName"] = p.locationName }
    if !p.language.isEmpty { out["language"] = p.language }
    if p.sinceAdhanMinutes > 0 { out["sinceAdhanMinutes"] = p.sinceAdhanMinutes }
    if let s = p.seasonal {
      out["seasonal"] = [
        "jumuah": s.jumuah,
        "ramadan": s.ramadan,
        "eid": s.eid.map { $0.rawValue as Any } ?? NSNull(),
      ] as [String: Any]
    }
    out["days"] = days.filter { !$0.estimated }.map { d -> [String: Any] in
      var o: [String: Any] = ["dateKey": d.dateKey, "dayLabel": d.label]
      putRows(&o, d, clock)
      return o
    }
    if let t = p.today {
      var today: [String: Any] = [
        "dateKey": t.dateKey,
        "logged": t.logged,
        "loggable": t.loggable,
        "owed": t.owed,
        "prayers": t.prayers.map { pr -> [String: Any] in
          var o: [String: Any] = ["key": pr.key, "name": pr.name]
          putTime(&o, pr.minutes, clock)
          o["status"] = pr.status.map { $0.rawValue as Any } ?? NSNull()
          o["due"] = pr.due
          return o
        },
      ]
      // When logging is paused (T16); left out when there are none.
      if !t.pauses.isEmpty {
        today["pauses"] = t.pauses.map { x -> [String: Any] in
          [
            "from": ["date": x.from.date, "prayer": x.from.prayer],
            "to": x.to.map { ["date": $0.date, "prayer": $0.prayer] as Any } ?? NSNull(),
          ]
        }
      }
      out["today"] = today
    }
    if let pr = p.practice {
      var o: [String: Any] = [
        "streak": pr.streak,
        "bestStreak": pr.bestStreak,
        "loggedToday": pr.loggedToday,
        "owed": pr.owed,
        "sunnahRate": pr.sunnahRate.map { $0 as Any } ?? NSNull(),
        "fastsThisMonth": pr.fastsThisMonth,
        "days": pr.days.map { d -> [String: Any] in
          // `k` only because the decoder requires it; every renderer reads
          // `kw` first, and `kw` is absent only when the score is 0.
          var o: [String: Any] = ["d": d.d, "k": 0]
          if d.kw != 0 { o["kw"] = d.kw }
          if d.l != 0 { o["l"] = d.l }
          if d.m { o["m"] = true }
          if d.f { o["f"] = true }
          if d.s != 0 { o["s"] = d.s }
          if !d.p.isEmpty { o["p"] = d.p }
          return o
        },
      ]
      if let since = pr.since { o["since"] = since }
      out["practice"] = o
    }
    if let r = p.reading {
      var o: [String: Any] = [
        "surah": r.surah,
        "surahName": r.surahName,
        "ayah": r.ayah,
        "page": r.page,
        "juz": r.juz,
        "pagesRead": r.pagesRead,
        "totalPages": r.totalPages,
        "bookmarks": r.bookmarks,
        "lastReadAt": r.lastReadAt.map { $0 as Any } ?? NSNull(),
        "mode": r.mode.rawValue,
        "started": r.started,
        "downloaded": r.downloaded,
      ]
      if let k = r.khatmah {
        var kh: [String: Any] = [
          "day": k.day,
          "targetDays": k.targetDays,
          "pagesToday": k.pagesToday,
          "doneToday": k.doneToday,
          "behindBy": k.behindBy,
          "daysLeft": k.daysLeft,
        ]
        if k.skipped != 0 { kh["skipped"] = k.skipped }
        o["khatmah"] = kh
      }
      out["reading"] = o
    }
    // The day being drawn's own date: the widget may have rolled past
    // midnight since the app built it.
    let hijri = hijriAt(p, todayKey: todayKey, nowMinutes: nowMinutes)
    if let h = hijri.shown { out["hijri"] = hijriJSON(h) }
    if let at = hijri.nightAt {
      out["hijriNightAt"] = at
      if let n = hijri.night { out["hijriNight"] = hijriJSON(n) }
    }
    if let t = p.tasbih {
      out["tasbih"] = [
        "presetId": t.presetId,
        "label": t.label,
        "arabic": t.arabic,
        "count": t.count,
        "target": t.target,
        "unbounded": t.unbounded,
        "index": t.index,
        "total": t.total,
        "counts": t.counts,
        "labels": t.labels,
        "targets": t.targets,
        "unboundedFlags": t.unboundedFlags,
        "todayTotal": t.todayTotal,
        "todayRounds": t.todayRounds,
      ] as [String: Any]
    }
    return out
  }

  /// The same, serialized — what a `WidgetPayload` decoder reads.
  static func data(from p: WidgetContract.Payload, todayKey: String, nowMinutes: Int) -> Data? {
    guard let o = object(from: p, todayKey: todayKey, nowMinutes: nowMinutes) else { return nil }
    return try? JSONSerialization.data(withJSONObject: o)
  }

  // MARK: - Pieces

  /// Every time on a day, placed `offset` minutes from today's midnight.
  private static func events(of day: WidgetContract.Day, offset: Int) -> [Event] {
    let rows = day.prayers + (day.sunrise.map { [$0] } ?? []) + day.extras
    return rows.compactMap { r in r.minutes.map { Event(row: r, at: offset + $0) } }
  }

  private static func earliest(_ events: [Event]) -> Event? {
    var best: Event?
    for e in events where best == nil || e.at < best!.at { best = e }
    return best
  }

  /// Canonical 24-hour "HH:mm", as v1 carried every time.
  static func hhmm(_ minutes: Int) -> String {
    let m = ((minutes % WallClock.minutesPerDay) + WallClock.minutesPerDay) % WallClock.minutesPerDay
    return String(format: "%02d:%02d", m / 60, m % 60)
  }

  /// `time`, and `display` when it reads differently — the v1 pair.
  static func timePair(_ minutes: Int, _ clock: WidgetContract.Clock) -> (time: String, display: String?) {
    let time = hhmm(minutes)
    let display = WallClock.text(minutes, clock: clock)
    return (time, display == time ? nil : display)
  }

  private static func putTime(_ o: inout [String: Any], _ minutes: Int?, _ clock: WidgetContract.Clock) {
    guard let minutes else {
      o["time"] = WallClock.noTime
      return
    }
    let pair = timePair(minutes, clock)
    o["time"] = pair.time
    if let display = pair.display { o["display"] = display }
    // What the renderers place a time by (step 1.7): nothing parses `time`.
    o["minutes"] = minutes
  }

  private static func rowObject(_ r: WidgetContract.Row, _ clock: WidgetContract.Clock) -> [String: Any] {
    var o: [String: Any] = ["key": r.key, "abbr": r.abbr, "name": r.name]
    putTime(&o, r.minutes, clock)
    return o
  }

  private static func putRows(_ o: inout [String: Any], _ day: WidgetContract.Day, _ clock: WidgetContract.Clock) {
    o["rows"] = day.prayers.map { rowObject($0, clock) }
    if let sunrise = day.sunrise { o["sunriseRow"] = rowObject(sunrise, clock) }
    if !day.extras.isEmpty { o["extraRows"] = day.extras.map { rowObject($0, clock) } }
  }
}
