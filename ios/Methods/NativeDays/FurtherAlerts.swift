import Foundation

/**
 The alerts of days the app has not made: the times by the authority's own
 method (../Api.swift), the words by the pattern the app left with its plan
 (src/notifications/furtherAlerts.ts and alertPattern.ts; Android's is
 FurtherAlerts.kt).

 THE METHOD IS PROVED FIRST. It has to give the last days the app made once
 more, every one of their times, each apart from the app's by one number of
 minutes that is the same on all of them (the reader's own adjustment, for the
 most part none). One minute out on one day and it makes none: the last alert
 asks for the app to be opened, as it always did.

 One at a time: the methods keep the years they have worked out in plain
 dictionaries.
 */
enum FurtherAlerts {
  private static let minute = 60_000.0
  private static let day = 86_400_000.0
  /// The most a reader may have moved a prayer, and more.
  private static let apartMost = 120.0
  /// `MAX_LINGER_MS` in alertPlan.ts.
  private static let longest = 12 * 60 * minute
  private static let edges: [(String, Prayer)] = [("Fajr", .fajr), ("Sunrise", .sunrise), ("Dhuhr", .dhuhr), ("Asr", .asr), ("Maghrib", .maghrib), ("Isha", .isha)]

  private struct Made { let date: String; let at: [String: Double] }

  /// The alerts of up to `count` days after `after` (a date; the last one made
  /// where it is nil), as the plan keeps them, and the last of those days.
  /// None where the method is not the app's to the minute, or past the last
  /// day it may answer for.
  static func make(
    _ further: [String: Any], after: String?, count: Int, allowed: Set<String> = NativeDays.mayAnswer, zone: TimeZone = .current
  ) -> (alerts: [[String: Any]], last: String?) {
    let none: ([[String: Any]], String?) = ([], after)
    guard let p = further["place"] as? [String: Any], let authority = p["authority"] as? String, let revision = p["revision"] as? Int,
          NativeDays.mayAnswer(authority, revision: revision, allowed: allowed),
          let method = Method(p), let made = further["days"] as? [[String: Any]], let apart = apart(method, made),
          let pattern = further["pattern"] as? [[String: Any]], let c = further["clock"] as? [String: Any],
          let snoozes = further["snoozes"] as? [String: Any], let lengths = snoozes["lengths"] as? [Double], let keep = snoozes["keep"] as? Double,
          var date = after ?? made.last?["date"] as? String
    else { return none }
    let to = further["to"] as? String
    var days: [Made] = []
    // One more than is made: a night's alert names the morning after it.
    while days.count <= count {
      date = following(date)
      // Dates written this way stand in their order.
      if let to, date > to { break }
      guard let at = method.on(date), beginsInside(at, date, zone) else { break }
      days.append(Made(date: date, at: Dictionary(uniqueKeysWithValues: at.map { ($0, $1 + apart[$0]! * minute) })))
    }
    guard days.count >= 2 else { return none }
    let clock = Clock(c, zone)
    var out: [[String: Any]] = [], last = after
    for i in 0..<(days.count - 1) {
      let fill = Fill(day: days[i], next: days[i + 1], clock: clock, keep: keep)
      // A day whose alerts have another snooze menu than the pattern's: from there on the app makes them.
      if !pattern.allSatisfy({ fill.fits($0, lengths) }) { break }
      for p in pattern {
        guard let edge = p["edge"] as? String, let at = days[i].at[edge], let minutes = (p["minutes"] as? NSNumber)?.doubleValue else { return none }
        out.append(["at": at + minutes * minute, "notification": fill.of(p["notification"] ?? [:]), "trigger": fill.of(p["trigger"] ?? [:])])
      }
      last = days[i].date
    }
    return (out, last)
  }

  // MARK: Days, counted without a clock

  /// By the midnight sun a day's morning can come before its midnight, and the app has rules of its own for that: it makes those.
  static func beginsInside(_ at: [String: Double], _ date: String, _ zone: TimeZone) -> Bool {
    let first = Date(timeIntervalSince1970: min(at["Fajr"]!, at["Sunrise"]!) / 1000)
    return first.timeIntervalSince1970 + Double(zone.secondsFromGMT(for: first)) >= Double(number(date)) * day / 1000
  }

  private static func number(_ date: String) -> Int {
    let p = date.split(separator: "-").map { Int($0) ?? 0 }
    // Howard Hinnant's days_from_civil.
    let y = p[1] <= 2 ? p[0] - 1 : p[0], era = y / 400, yoe = y - era * 400
    let doy = (153 * (p[1] + (p[1] > 2 ? -3 : 9)) + 2) / 5 + p[2] - 1
    return era * 146_097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719_468
  }

  private static func following(_ date: String) -> String { Self.date(of: number(date) + 1) }

  /// Days since 1970, of a date written YYYY-MM-DD.
  static func number(of date: String) -> Int? { date.split(separator: "-").compactMap({ Int($0) }).count == 3 ? number(date) : nil }

  static func date(of number: Int) -> String {
    let z = number + 719_468, era = z / 146_097, doe = z - era * 146_097
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365, doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
    let mp = (5 * doy + 2) / 153, d = doy - (153 * mp + 2) / 5 + 1, m = mp < 10 ? mp + 3 : mp - 9
    return String(format: "%04d-%02d-%02d", yoe + era * 400 + (m <= 2 ? 1 : 0), m, d)
  }

  /// How many minutes the app's times are from the method's, for each prayer; nil where that is not one number.
  private static func apart(_ method: Method, _ made: [[String: Any]]) -> [String: Double]? {
    var out: [String: Double] = [:]
    for d in made {
      guard let date = d["date"] as? String, let ours = method.on(date), let theirs = d["at"] as? [String: NSNumber] else { return nil }
      for (edge, _) in edges {
        guard let at = theirs[edge]?.doubleValue else { return nil }
        let minutes = (at - ours[edge]!) / minute
        if minutes != minutes.rounded() || abs(minutes) > apartMost { return nil }
        if let was = out[edge], was != minutes { return nil }
        out[edge] = minutes
      }
    }
    return out.isEmpty ? nil : out
  }

  /// The authority's method at the place the app computed, with its corrections there.
  struct Method {
    let place: Place
    let corrections: CorrectionList
    let shadow: Double

    init?(_ p: [String: Any]) {
      func n(_ k: String) -> Double? { (p[k] as? NSNumber)?.doubleValue }
      guard let name = p["authority"] as? String, let authority = Authority(rawValue: name), let lat = n("lat"), let lon = n("lon"),
            let tz = p["tz"] as? String, let c = p["corrections"] as? [String: Any], let entries = c["entries"] as? [String],
            let from = c["from"] as? String, let to = c["to"] as? String,
            // As its file has it: the copy of the methods reads a list from nothing else.
            let list = try? JSONSerialization.data(withJSONObject: ["from": from, "to": to, "points": [pointKey(lat, lon): entries]] as [String: Any]),
            let corrections = try? CorrectionList(json: list) else { return nil }
      var place = Place(authority: authority, lat: lat, lon: lon, tz: tz)
      place.dipDeg = n("dipDeg")
      place.dipMaghribDeg = n("dipMaghribDeg")
      place.fajrMinutes = n("fajrMinutes")
      place.highland = p["highland"] as? Bool ?? false
      place.twilightDip = p["twilightDip"] as? Bool ?? false
      if let a = p["afternoon"] as? [NSNumber], a.count == 2 { place.afternoon = (a[0].doubleValue, a[1].doubleValue) }
      place.prayerMinutes = (p["prayerMinutes"] as? [NSNumber])?.map(\.doubleValue)
      place.dipDegEarlier = n("dipDegEarlier")
      place.dipDegUntil = n("dipDegUntil").map { Int($0) }
      place.dipDegFrom = n("dipDegFrom").map { Int($0) }
      place.ishaDeg = n("ishaDeg")
      if let clock = p["clock"] as? [[Any]] {
        place.clock = clock.compactMap { row in
          guard row.count == 2, let from = row[0] as? String, let minutes = (row[1] as? NSNumber)?.intValue else { return nil }
          return (from: from, offsetMinutes: minutes)
        }
      }
      if let years = p["prayerPoints"] as? [String: [NSNumber]] {
        place.prayerPoints = Dictionary(uniqueKeysWithValues: years.compactMap { year, row in
          Int(year).map { ($0, stride(from: 0, to: row.count - 1, by: 2).map { (row[$0].doubleValue, row[$0 + 1].doubleValue) }) }
        })
      }
      self.place = place
      self.corrections = corrections
      shadow = n("asrShadow") ?? 1
    }

    /// The six instants of a date, or nil where the method has none.
    func on(_ date: String) -> [String: Double]? {
      guard let minutes = timesFor(place, date, corrections: corrections, asrShadow: shadow)?.minutes else { return nil }
      let start = Double(FurtherAlerts.number(date)) * FurtherAlerts.day
      return Dictionary(uniqueKeysWithValues: FurtherAlerts.edges.map { ($0.0, start + Double(minutes[$0.1]!) * FurtherAlerts.minute) })
    }
  }

  /// A time as this reader's alerts write it (`writeClock` in alertPattern.ts).
  private struct Clock {
    let h12, prefix, isolate: Bool
    let am, pm, gap: String
    let calendar: Calendar

    init(_ c: [String: Any], _ zone: TimeZone) {
      h12 = c["h12"] as? Bool ?? false
      prefix = c["prefix"] as? Bool ?? false
      isolate = c["isolate"] as? Bool ?? false
      am = c["am"] as? String ?? "AM"
      pm = c["pm"] as? String ?? "PM"
      gap = c["gap"] as? String ?? ""
      var calendar = Calendar(identifier: .gregorian)
      calendar.timeZone = zone
      self.calendar = calendar
    }

    func write(_ ms: Double) -> String {
      let t = calendar.dateComponents([.hour, .minute], from: Date(timeIntervalSince1970: ms / 1000)), h = t.hour!
      let m = String(format: "%02d", t.minute!)
      if !h12 { return String(format: "%02d", h) + ":" + m }
      let digits = "\(h % 12 == 0 ? 12 : h % 12):\(m)", half = h < 12 ? am : pm
      let whole = prefix ? half + gap + digits : "\(digits) \(half)"
      return isolate ? "\u{2066}\(whole)\u{2069}" : whole
    }
  }

  /// `fill` in alertPattern.ts: the pattern with one day's times, and the next's, in the places named.
  private struct Fill {
    let day: Made, next: Made, clock: Clock, keep: Double
    private static let token = try! NSRegularExpression(pattern: #"\{\{(ms|clock):(\w+):(\d):(-?\d+)\}\}|\{\{day:(\d)\}\}"#)

    private func instant(_ edge: String, _ on: Int, _ minutes: Double) -> Double { (on == 0 ? day : next).at[edge]! + minutes * FurtherAlerts.minute }

    private func leaves(_ minutes: Double, _ left: Double) -> Bool { minutes * FurtherAlerts.minute <= left - keep * FurtherAlerts.minute }
    private func n(_ x: Any?) -> Double { (x as? NSNumber)?.doubleValue ?? 0 }

    /// Is this day's alert like the pattern's, by the snoozes that fit before its prayer ends?
    func fits(_ p: [String: Any], _ lengths: [Double]) -> Bool {
      guard let s = p["snooze"] as? [String: Any], let to = s["to"] as? [Any] else { return true }
      let left = instant(to[0] as! String, Int(n(to[1])), 0) - instant(p["edge"] as! String, 0, n(p["minutes"]))
      return (n(s["least"])...n(s["most"])).contains(Double(lengths.filter { leaves($0, left) }.count))
    }

    func of(_ v: Any) -> Any {
      if let s = v as? String { return text(s) }
      if let a = v as? [Any] { return a.map(of) }
      guard let o = v as? [String: Any] else { return v }
      if let a = o["$ms"] as? [Any] { return instant(a[0] as! String, Int(n(a[1])), n(a[2])) }
      if let a = o["$until"] as? [Any] {
        return min(max(instant(a[2] as! String, Int(n(a[3])), 0) - instant(a[0] as! String, 0, n(a[1])), FurtherAlerts.minute), FurtherAlerts.longest)
      }
      if let a = o["$fits"] as? [Any] {
        let left = instant(a[2] as! String, Int(n(a[3])), 0) - instant(a[0] as! String, 0, n(a[1]))
        return (a[4] as! [[Any]]).filter { leaves(n($0[0]), left) }.map { $0[1] }
      }
      return o.mapValues(of)
    }

    private func text(_ s: String) -> String {
      let whole = s as NSString
      var out = "", from = 0
      for m in Self.token.matches(in: s, range: NSRange(location: 0, length: whole.length)) {
        func g(_ i: Int) -> String { m.range(at: i).location == NSNotFound ? "" : whole.substring(with: m.range(at: i)) }
        out += whole.substring(with: NSRange(location: from, length: m.range.location - from))
        if g(1).isEmpty {
          out += (g(5) == "0" ? day : next).date
        } else {
          let ms = instant(g(2), Int(g(3))!, Double(g(4))!)
          out += g(1) == "ms" ? String(Int64(ms)) : clock.write(ms)
        }
        from = m.range.location + m.range.length
      }
      return out + whole.substring(from: from)
    }
  }
}
