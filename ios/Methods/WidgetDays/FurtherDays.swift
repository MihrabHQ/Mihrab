import Foundation

/**
 The prayer widget's days gone on with, for a phone or a Mac whose app has not
 been opened until they ran out: by the authority's own method, at the place
 the app left in the payload (src/widget/widgetFurther.ts). Android's is
 FurtherDays.kt, which the watch and the ongoing notification ask as well.

 THE METHOD IS PROVED FIRST, as for the alerts (FurtherAlerts.swift): it has to
 give the last ten days the app wrote once more, every one of their times, each
 apart from the app's by one number of minutes that is the same on all of them.
 One minute out on one day, a phone moved to another zone since, or a day past
 the correction list, and there are none: the card asks for the app, as it
 always did.

 Nothing made here is stored. Every answer starts from the days the app wrote,
 so nothing can drift from them.
 */
enum FurtherDays {
  /// Days there must be, today's among them.
  static let ahead = 4
  private static let proof = 10
  private static let minute = 60_000.0
  private static let day = 86_400_000.0
  /// The most a reader may have moved a prayer, and more.
  private static let apartMost = 120.0
  /// The minutes after sunrise an Ishrāq by count can be; by the sun's height it is never these on every day (ishraqTime.ts).
  private static let ishraqs: Set<Int> = [15, 20]

  /// The place the later days are worked out at, and until when. It is NOT in
  /// the payload the app stores: a position is not for the group's defaults,
  /// which the phone's backup carries, so the app keeps it in a file of the
  /// group's container that no backup takes (PrayerWidget.mm, security
  /// review, Dec 2026). A payload that still has it inside (one an older
  /// app stored, or a test's) is read as it is.
  static func of(_ json: String) -> [String: Any]? {
    if let inside = ((try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any])?["further"] as? [String: Any] { return inside }
    guard let file = keptFile, let data = try? Data(contentsOf: file) else { return nil }
    return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
  }

  #if targetEnvironment(macCatalyst)
  private static let group = "GAW23HT439.group.com.prayerapp"
  #else
  private static let group = "group.com.prayerapp"
  #endif
  /// Where the app keeps it: `widget-further.json` in the group's container.
  static var keptFile: URL? = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?.appendingPathComponent("widget-further.json")

  /// The payload to draw a prayer card from on `today`: as it is while its days
  /// reach far enough, else with those after them. Once none of the app's own
  /// days is left, what else it says (the log, the streak, a date) is of a day
  /// long gone and is not said.
  static func payload(_ p: WidgetContract.Payload, _ further: [String: Any]?, today: String) -> WidgetContract.Payload {
    guard let days = days(p.days, further, today: today, label: { label($0, p.language) }) else { return p }
    var out = p
    out.days = days
    if p.days.contains(where: { !$0.estimated && $0.dateKey >= today }) { return out }
    out.seasonal = nil
    out.today = nil
    out.practice = nil
    out.reading = nil
    out.hijri = nil
    out.hijriDays = []
    out.tasbih = nil
    return out
  }

  /// From yesterday on, to three days ahead; nil where there is nothing to add.
  static func days(
    _ days: [WidgetContract.Day], _ further: [String: Any]?, today: String, label: (String) -> String,
    allowed: Set<String> = NativeDays.mayAnswer, calendar: Calendar = WallClock.localCalendar
  ) -> [WidgetContract.Day]? {
    let made = days.filter { !$0.estimated }
    guard let further, let last = made.last, made.count >= proof, let place = further["place"] as? [String: Any],
          let authority = place["authority"] as? String, let revision = (place["revision"] as? NSNumber)?.intValue,
          NativeDays.mayAnswer(authority, revision: revision, allowed: allowed), let now = FurtherAlerts.number(of: today), let lastMade = FurtherAlerts.number(of: last.dateKey)
    else { return nil }
    var end = now + ahead - 1
    // The last one made needs the morning after it, for its night.
    if let to = (further["to"] as? String).flatMap(FurtherAlerts.number(of:)) { end = min(end, to - 1) }
    let from = max(lastMade + 1, now - 1)
    guard from <= end, let method = FurtherAlerts.Method(place), let proved = Proved(method, Array(made.suffix(proof)), calendar) else { return nil }
    let yesterday = FurtherAlerts.date(of: now - 1)
    var out = made.filter { $0.dateKey >= yesterday }
    for n in from...end {
      guard let one = proved.day(n, like: last, label) else { break }
      out.append(one)
    }
    return (out.last?.dateKey ?? "") > last.dateKey ? out : nil
  }

  /// "Sat, Dec 26", as the app writes it (`toLocaleDateString` in buildWidgetPayload.ts).
  private static func label(_ date: String, _ language: String) -> String {
    guard let noon = WallClock.date(dateKey: date, minutes: 720) else { return "" }
    let f = DateFormatter()
    f.calendar = WallClock.localCalendar
    f.locale = language.isEmpty ? .current : Locale(identifier: language)
    f.setLocalizedDateFormatFromTemplate("EEEMMMd")
    return f.string(from: noon)
  }

  /// The method, with the reader's own minutes, once it has given the app's days again.
  private struct Proved {
    let method: FurtherAlerts.Method
    let calendar: Calendar
    var apart: [String: Double] = [:]
    /// The night marks and Ishrāq that can be made here to the minute; the others are left out.
    var extras: Set<String> = []
    var ishraq = 0

    init?(_ method: FurtherAlerts.Method, _ made: [WidgetContract.Day], _ calendar: Calendar) {
      self.method = method
      self.calendar = calendar
      for day in made {
        // Written on another clock than the phone's now: every instant below would be an hour off, and all alike.
        guard day.utcOffsetMinutes != nil, !WallClock.isStale(day, calendar: calendar), let ours = method.on(day.dateKey) else { return nil }
        for row in day.prayers + [day.sunrise].compactMap({ $0 }) {
          guard let m = row.minutes, let at = WallClock.date(dateKey: day.dateKey, minutes: m, calendar: calendar), let our = ours[row.key] else { return nil }
          let ms = at.timeIntervalSince1970 * 1000 - our, minutes = ms / minute
          if minutes != minutes.rounded() || abs(minutes) > apartMost || (apart[row.key] ?? ms) != ms { return nil }
          apart[row.key] = ms
        }
      }
      guard apart["Fajr"] != nil, apart["Maghrib"] != nil else { return nil }
      func extra(_ d: WidgetContract.Day, _ key: String) -> Int? { d.extras.first { $0.key == key }?.minutes }
      let counts = Set(made.map { d in extra(d, "Ishraq").map { $0 - (d.sunrise?.minutes ?? 0) } })
      if counts.count == 1, let n = counts.first ?? nil, ishraqs.contains(n) { ishraq = n }
      // The first and the last day the app writes have a night it had to guess an end of.
      var inner: [(WidgetContract.Day, [String: Int])] = []
      for d in made.dropFirst().dropLast() {
        guard let n = FurtherAlerts.number(of: d.dateKey), let m = marks(n) else { return nil }
        inner.append((d, m))
      }
      extras = Set(made.last!.extras.map(\.key).filter { key in inner.allSatisfy { d, m in extra(d, key) != nil && extra(d, key) == m[key] } })
    }

    private func at(_ n: Int) -> [String: Double]? {
      guard let day = method.on(FurtherAlerts.date(of: n)) else { return nil }
      return Dictionary(uniqueKeysWithValues: apart.map { ($0, day[$0]! + $1) })
    }

    private func midnight(_ n: Int) -> Double { WallClock.date(dateKey: FurtherAlerts.date(of: n), minutes: 0, calendar: calendar)!.timeIntervalSince1970 * 1000 }

    /// Minutes after the midnight day `n` starts with, by the clock on the wall.
    private func minutes(_ ms: Double, _ n: Int) -> Int {
      let d = Date(timeIntervalSince1970: ms / 1000)
      return (FurtherAlerts.number(of: WallClock.dateKey(d, calendar: calendar))! - n) * WallClock.minutesPerDay + WallClock.minutes(of: d, calendar: calendar)
    }

    /// `instantNightTimes` in nightTimes.ts: Midnight and the Last Third of the night on this date, the First Third of the one that begins.
    private func marks(_ n: Int) -> [String: Int]? {
      guard let before = at(n - 1), let day = at(n), let after = at(n + 1) else { return nil }
      func mark(_ maghrib: Double, _ fajr: Double, _ part: Double) -> Double { ((maghrib + (fajr - maghrib) * part) / minute).rounded() * minute }
      func ending(_ part: Double) -> Int {
        let ms = mark(before["Maghrib"]!, day["Fajr"]!, part)
        let on = ms < midnight(n) ? mark(day["Maghrib"]!, after["Fajr"]!, part) : ms
        return WallClock.minutes(of: Date(timeIntervalSince1970: on / 1000), calendar: calendar)
      }
      return [
        "Midnight": ending(1.0 / 2), "Lastthird": ending(2.0 / 3),
        "Firstthird": minutes(mark(day["Maghrib"]!, after["Fajr"]!, 1.0 / 3), n),
        "Ishraq": minutes(day["Sunrise"].map { $0 + Double(ishraq) * minute } ?? 0, n),
      ]
    }

    func day(_ n: Int, like: WidgetContract.Day, _ label: (String) -> String) -> WidgetContract.Day? {
      // By the midnight sun a day's morning can come before its midnight, and the app has rules of its own for that.
      guard let at = at(n), at["Fajr"]! >= midnight(n), at["Sunrise"] ?? .infinity >= midnight(n), let marks = extras.isEmpty ? [:] : marks(n) else { return nil }
      let date = FurtherAlerts.date(of: n)
      func row(_ r: WidgetContract.Row, _ m: Int?) -> WidgetContract.Row {
        var out = r
        out.minutes = m
        return out
      }
      var out = like
      out.dateKey = date
      out.utcOffsetMinutes = WallClock.utcOffsetMinutes(dateKey: date, calendar: calendar)
      out.label = label(date)
      out.prayers = like.prayers.map { row($0, minutes(at[$0.key]!, n)) }
      out.sunrise = like.sunrise.map { row($0, minutes(at["Sunrise"]!, n)) }
      out.extras = like.extras.filter { extras.contains($0.key) }.map { row($0, marks[$0.key]) }
      return out
    }
  }
}
