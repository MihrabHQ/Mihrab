import Foundation
import UserNotifications

/**
 The prayer alerts made ahead, and the registering of more of them while the
 app is closed (src/notifications/alertPlan.ts says why).

 JavaScript makes a month of alerts, registers what iOS has room for and
 leaves the whole list here. When iOS gives the app a moment in the
 background (`LiveActivityRefresher`, the one refresh task an app may have
 waiting), the next ones are registered from the list, exactly as they were
 made: no time is worked out here, and nothing is known here of settings,
 places or the reader's record. Which ones is `AlertPlanChoice`.

 WHEN THE LIST RUNS LOW, the days after it are made here where the authority's
 own method is on this side and gives the app's days again to the minute
 (ios/Methods/NativeDays/FurtherAlerts.swift; no authority yet).

 THE FILE holds what the alerts say (a prayer's name, its time, a sound) and,
 for those further days alone, the place on the authority's list they are
 computed at. It is in no backup, since a phone restored from
 one has its app opened first, and it is readable after the first unlock,
 which is when a refresh can run at all.
 */
@objc(MihrabAlertPlan)
final class AlertPlan: NSObject {
  /// Posts one alert as the app's own engine does. Set by AlertPlan.mm,
  /// which can name that engine; nil only in a build without it.
  @objc static var post: ((NSDictionary, NSDictionary, @escaping (NSError?) -> Void) -> Void)?

  private static let prefix = "pt-"
  private static let noticeId = "alerts-end"
  private static let queue = DispatchQueue(label: "mihrab.alert-plan")

  private static var file: URL? {
    let fm = FileManager.default
    guard let support = try? fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true) else { return nil }
    // Under the bundle's own name: on the Mac outside the sandbox,
    // Application Support is every app's.
    let dir = support
      .appendingPathComponent(Bundle.main.bundleIdentifier ?? "com.hassan.prayerapp", isDirectory: true)
      .appendingPathComponent("Alerts", isDirectory: true)
    try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir.appendingPathComponent("plan.json")
  }

  static var exists: Bool {
    file.map { FileManager.default.fileExists(atPath: $0.path) } ?? false
  }

  /// Keep the list, or forget it (an empty one: alerts off, or not allowed).
  static func save(_ json: String) {
    queue.async {
      guard var url = file else { return }
      if json.isEmpty {
        try? FileManager.default.removeItem(at: url)
        return
      }
      try? Data(json.utf8).write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? url.setResourceValues(values)
    }
  }

  /// Register the next alerts of the list. Safe to call at any time: what is
  /// waiting already is left as it is. `done` is told how many were added.
  static func topUp(now: Date = Date(), done: @escaping (Int) -> Void) {
    queue.async {
      guard let post, let url = file, let data = try? Data(contentsOf: url),
            let held = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
            let plan = goneOn(held, at: url, now: now), let alerts = plan["alerts"] as? [[String: Any]]
      else { return done(0) }
      UNUserNotificationCenter.current().getPendingNotificationRequests { requests in
        let nowMs = now.timeIntervalSince1970 * 1000
        let own = requests.filter { $0.identifier.hasPrefix(prefix) }
        let others = requests.count - own.count - requests.filter { $0.identifier == noticeId }.count
        // The instant is in the id: pt-<ms>-Fajr, pt-pre-<ms>-Fajr.
        let waiting = own.compactMap { instant(of: $0.identifier) }
        let choice = AlertPlanChoice.topUp(
          planned: alerts.compactMap { number($0["at"]) },
          waiting: waiting,
          others: others,
          offered: (plan["noticeTimes"] as? [NSNumber] ?? []).map(\.doubleValue),
          now: nowMs)
        var adding = alerts.filter {
          guard let at = number($0["at"]) else { return false }
          return at > choice.after && at <= choice.until
        }
        let added = adding.count
        if added > 0, let at = choice.notice, var notice = plan["notice"] as? [String: Any],
           var trigger = notice["trigger"] as? [String: Any] {
          trigger["timestamp"] = at
          notice["trigger"] = trigger
          adding.append(notice)
        }
        let group = DispatchGroup()
        for alert in adding {
          guard let notification = alert["notification"] as? NSDictionary, let trigger = alert["trigger"] as? NSDictionary else { continue }
          group.enter()
          post(notification, trigger) { _ in group.leave() }
        }
        group.notify(queue: queue) { done(added) }
      }
    }
  }

  /// The list with the days after it, where it ends in less than two weeks and more can be made; else as it was.
  private static func goneOn(_ plan: [String: Any], at url: URL, now: Date) -> [String: Any]? {
    let nowMs = now.timeIntervalSince1970 * 1000, day = 86_400_000.0
    guard let further = plan["further"] as? [String: Any], let alerts = plan["alerts"] as? [[String: Any]],
          (alerts.compactMap { number($0["at"]) }.max() ?? 0) < nowMs + 14 * day else { return plan }
    let more = FurtherAlerts.make(further, after: plan["madeTo"] as? String, count: 30)
    guard !more.alerts.isEmpty else { return plan }
    var out = plan
    out["alerts"] = alerts.filter { (number($0["at"]) ?? 0) > nowMs } + more.alerts
    out["madeTo"] = more.last
    // 12:30 by the phone's clock on each of the days ahead (`noticeTimes` in alertPlan.ts).
    out["noticeTimes"] = (0..<45).compactMap { i -> Double? in
      let c = Calendar.current
      guard let d = c.date(byAdding: .day, value: i, to: now) else { return nil }
      return c.date(bySettingHour: 12, minute: 30, second: 0, of: d).map { $0.timeIntervalSince1970 * 1000 }
    }
    if let data = try? JSONSerialization.data(withJSONObject: out) {
      try? data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      var kept = url, values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? kept.setResourceValues(values)
    }
    return out
  }

  static func instant(of id: String) -> Double? {
    id.split(separator: "-").lazy.compactMap { $0.count >= 12 ? Double($0) : nil }.first
  }

  private static func number(_ v: Any?) -> Double? { (v as? NSNumber)?.doubleValue }
}
