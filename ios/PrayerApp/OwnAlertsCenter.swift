import Foundation
import UIKit
import UserNotifications

/**
 The alerts in Apple's own notification centre, by our own code: asked for,
 listed, taken away, shown with the app open, and the taps on them. What an
 alert says is OwnAlerts.swift; what JavaScript asks is MihrabAlerts.swift.

 It is the centre's delegate only where our own code is on; the library then
 stands down (NotifeeCore.standsDown), so that one of them hears a tap.
 */
final class OwnAlertsCenter: NSObject, UNUserNotificationCenterDelegate {
  static let shared = OwnAlertsCenter()
  private let center = UNUserNotificationCenter.current()

  // EventType in src/native/notifee.
  private enum Event: Int { case dismissed = 0, press, actionPress, delivered }

  // MARK: Waiting and shown

  func add(_ alert: [String: Any], trigger: [String: Any]?, done: @escaping (Error?) -> Void) {
    guard let id = alert["id"] as? String else { return done(Self.wrong("an alert without an id")) }
    var moment: UNNotificationTrigger?
    if let trigger {
      moment = OwnAlerts.moment(for: trigger)
      if moment == nil { return done(Self.wrong("only an alert at one moment: \(id)")) }
    }
    let request = UNNotificationRequest(identifier: id, content: OwnAlerts.content(for: alert, trigger: trigger), trigger: moment)
    center.add(request) { error in
      done(error)
      // Shown at once: said here, since the centre asks its delegate only of one that comes later.
      if error == nil, trigger == nil { self.say(.delivered, ["notification": alert]) }
    }
  }

  private static func wrong(_ what: String) -> Error {
    NSError(domain: "MihrabAlerts", code: 1, userInfo: [NSLocalizedDescriptionKey: what])
  }

  func waitingIds(_ done: @escaping ([String]) -> Void) {
    center.getPendingNotificationRequests { done($0.map(\.identifier)) }
  }

  func waiting(_ done: @escaping ([[String: Any]]) -> Void) {
    center.getPendingNotificationRequests { done($0.map { Self.made(of: $0) }) }
  }

  func shown(_ done: @escaping ([[String: Any]]) -> Void) {
    center.getDeliveredNotifications { all in
      done(all.map { up in
        Self.made(of: up.request).merging(["id": up.request.identifier, "date": up.date.timeIntervalSince1970 * 1000]) { _, own in own }
      })
    }
  }

  /// The alert as it was asked for, by our own code or the library's.
  private static func made(of request: UNNotificationRequest) -> [String: Any] {
    let info = request.content.userInfo
    var out: [String: Any] = ["notification": info["__notifee_notification"] ?? ["id": request.identifier, "title": request.content.title, "body": request.content.body]]
    out["trigger"] = info["__notifee_trigger"]
    return out
  }

  func cancelWaiting(_ ids: [String]?) {
    if let ids { center.removePendingNotificationRequests(withIdentifiers: ids) } else { center.removeAllPendingNotificationRequests() }
  }

  func takeDown(_ ids: [String]) { center.removeDeliveredNotifications(withIdentifiers: ids) }

  // MARK: The buttons

  func setCategories(_ all: [[String: Any]]) {
    center.setNotificationCategories(Set(all.compactMap(Self.category)))
  }

  func categories(_ done: @escaping ([[String: Any]]) -> Void) {
    center.getNotificationCategories { done($0.map(Self.said)) }
  }

  static func category(_ c: [String: Any]) -> UNNotificationCategory? {
    guard let id = c["id"] as? String else { return nil }
    let actions = (c["actions"] as? [[String: Any]] ?? []).compactMap(action)
    // An alert swiped away is heard of too: the adhan in the app stops.
    return UNNotificationCategory(identifier: id, actions: actions, intentIdentifiers: [], options: .customDismissAction)
  }

  static func action(_ a: [String: Any]) -> UNNotificationAction? {
    guard let id = a["id"] as? String, let title = a["title"] as? String else { return nil }
    var options: UNNotificationActionOptions = []
    if a["destructive"] as? Bool == true { options.insert(.destructive) }
    if a["foreground"] as? Bool == true { options.insert(.foreground) }
    if a["authenticationRequired"] as? Bool == true { options.insert(.authenticationRequired) }
    // `input: false` is a button like any other, not a field.
    guard let input = a["input"] as? [String: Any] else { return UNNotificationAction(identifier: id, title: title, options: options) }
    return UNTextInputNotificationAction(
      identifier: id, title: title, options: options,
      textInputButtonTitle: input["buttonText"] as? String ?? title, textInputPlaceholder: input["placeholderText"] as? String ?? ""
    )
  }

  /// As it would be given again: one feature adds its own buttons to those that are there.
  static func said(_ c: UNNotificationCategory) -> [String: Any] {
    ["id": c.identifier, "actions": c.actions.map { a -> [String: Any] in
      var out: [String: Any] = [
        "id": a.identifier, "title": a.title,
        "destructive": a.options.contains(.destructive), "foreground": a.options.contains(.foreground),
        "authenticationRequired": a.options.contains(.authenticationRequired),
      ]
      if let field = a as? UNTextInputNotificationAction { out["input"] = ["buttonText": field.textInputButtonTitle, "placeholderText": field.textInputPlaceholder] }
      return out
    }]
  }

  // MARK: What is allowed

  func ask(_ options: [String: Any], _ done: @escaping ([String: Any]) -> Void) {
    let known: [(String, UNAuthorizationOptions)] = [
      ("alert", .alert), ("badge", .badge), ("sound", .sound), ("carPlay", .carPlay), ("provisional", .provisional),
      ("criticalAlert", .criticalAlert), ("inAppNotificationSettings", .providesAppNotificationSettings),
    ]
    let asked = known.filter { options[$0.0] as? Bool == true }.reduce(into: UNAuthorizationOptions()) { $0.insert($1.1) }
    center.requestAuthorization(options: asked) { _, _ in self.allowed(done) }
  }

  func allowed(_ done: @escaping ([String: Any]) -> Void) {
    center.getNotificationSettings { s in
      func number(_ v: UNNotificationSetting) -> Int { v == .enabled ? 1 : v == .disabled ? 0 : -1 }
      let status: Int
      switch s.authorizationStatus {
      case .denied: status = 0
      case .authorized: status = 1
      case .provisional: status = 2
      default: status = -1
      }
      let previews = s.showPreviewsSetting == .always ? 1 : s.showPreviewsSetting == .never ? 0 : 2
      done(["authorizationStatus": status, "ios": [
        "authorizationStatus": status, "showPreviews": previews,
        "alert": number(s.alertSetting), "badge": number(s.badgeSetting), "sound": number(s.soundSetting), "carPlay": number(s.carPlaySetting),
        "lockScreen": number(s.lockScreenSetting), "notificationCenter": number(s.notificationCenterSetting),
        "criticalAlert": number(s.criticalAlertSetting), "announcement": number(s.announcementSetting),
        "inAppNotificationSettings": s.providesAppNotificationSettings ? 1 : 0,
      ] as [String: Any]])
    }
  }

  // MARK: The taps

  /// Whoever was the centre's delegate, for a notification that is not ours.
  private weak var before: UNUserNotificationCenterDelegate?
  /// The alert the app was started by, by its id, and the tap on it until JavaScript has asked.
  private var startedBy: String?
  private var opened: [String: Any]?

  /// Before the first tap can come: a tap that starts the app is handed over right after its launch.
  func begin(_ launch: Notification) {
    let info = (launch.userInfo?[UIApplication.LaunchOptionsKey.localNotification] as AnyObject?)?.value(forKey: "userInfo") as? [AnyHashable: Any]
    startedBy = (info?["__notifee_notification"] as? [String: Any])?["id"] as? String
    if center.delegate !== self { before = center.delegate }
    center.delegate = self
  }

  func openedBy() -> [String: Any]? {
    defer { opened = nil }
    return opened
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent up: UNNotification, withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
    guard let alert = up.request.content.userInfo["__notifee_notification"] as? [String: Any] else {
      if before?.userNotificationCenter?(center, willPresent: up, withCompletionHandler: done) == nil { done([]) }
      return
    }
    let wants = (alert["ios"] as? [String: Any])?["foregroundPresentationOptions"] as? [String: Any] ?? [:]
    func on(_ k: String) -> Bool { wants[k] as? Bool == true }
    var options: UNNotificationPresentationOptions = []
    if on("badge") { options.insert(.badge) }
    if on("sound") { options.insert(.sound) }
    if on("banner") || on("list") {
      if on("banner") { options.insert(.banner) }
      if on("list") { options.insert(.list) }
    } else if on("alert") {
      options.formUnion([.banner, .list])
    }
    if up.request.content.userInfo["__notifee_trigger"] != nil { say(.delivered, ["notification": alert]) }
    done(options)
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler done: @escaping () -> Void) {
    guard let alert = response.notification.request.content.userInfo["__notifee_notification"] as? [String: Any] else {
      if before?.userNotificationCenter?(center, didReceive: response, withCompletionHandler: done) == nil { done() }
      return
    }
    // The app has these seconds to write down what was pressed, with its page closed.
    DispatchQueue.main.asyncAfter(deadline: .now() + 15, execute: done)
    if response.actionIdentifier == UNNotificationDismissActionIdentifier { return say(.dismissed, ["notification": alert]) }
    let itself = response.actionIdentifier == UNNotificationDefaultActionIdentifier
    var detail: [String: Any] = ["notification": alert, "pressAction": ["id": itself ? "default" : response.actionIdentifier]]
    if let field = response as? UNTextInputNotificationResponse { detail["input"] = field.userText }
    if let startedBy, startedBy == alert["id"] as? String {
      opened = detail
      detail["initialNotification"] = 1
    }
    say(itself ? .press : .actionPress, detail)
  }

  // MARK: Telling JavaScript

  /// Set by the module once JavaScript listens; until then what happens is kept.
  private var tell: ((String, [String: Any]) -> Void)?
  private var kept: [(Event, [String: Any])] = []
  private var listenedSince = Date.distantPast
  /// The app's code listens at once, its pages some moments later: an event sent before them is heard by nobody.
  private static let settling = 3.0

  func listen(_ how: ((String, [String: Any]) -> Void)?) {
    DispatchQueue.main.async { [self] in
      tell = how
      guard how != nil else { return }
      listenedSince = Date()
      let all = kept
      kept = []
      all.forEach { say($0.0, $0.1) }
    }
  }

  private func say(_ event: Event, _ detail: [String: Any]) {
    DispatchQueue.main.async { [self] in
      guard tell != nil else { return kept.append((event, detail)) }
      let wait = Date().timeIntervalSince(listenedSince) < Self.settling ? 1.0 : 0
      DispatchQueue.main.asyncAfter(deadline: .now() + wait) { [self] in
        let behind = UIApplication.shared.applicationState == .background
        tell?(behind ? "app.notifee.notification-event-background" : "app.notifee.notification-event", ["type": event.rawValue, "detail": detail])
      }
    }
  }
}

extension OwnAlerts {
  /// From OwnAlerts.mm, before the app has started.
  @objc static func beginAtLaunch() {
    NotificationCenter.default.addObserver(forName: UIApplication.didFinishLaunchingNotification, object: nil, queue: nil) { OwnAlertsCenter.shared.begin($0) }
  }

  /// One of the alerts made ahead (AlertPlan.mm).
  @objc(add:trigger:done:)
  static func add(_ alert: [String: Any], trigger: [String: Any], done: @escaping (NSError?) -> Void) {
    OwnAlertsCenter.shared.add(alert, trigger: trigger) { done($0 as NSError?) }
  }
}
