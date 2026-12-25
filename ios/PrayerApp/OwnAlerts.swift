import Foundation
import UserNotifications

/**
 MIHRAB'S OWN MAKING OF AN ALERT, in place of the library's: what the
 notification says and does, and its moment. Beside it: the centre they wait
 in and the taps (OwnAlertsCenter.swift), and the module JavaScript asks
 (MihrabAlerts.swift). The waiting is iOS's, so nothing is moved over when
 this is switched on; it is read once, as the app starts.

 The library is in the build still, for what an alert it made carries, and
 stands down. A debug build can be run on it, to compare:

     xcrun simctl spawn booted defaults write <bundle id> ownAlerts -bool NO

 It knows the fields the app gives (`contract-tests/alerts/posted-ios.json`,
 which contract-tests/swift-alerts makes through both and compares), and says
 in the log when it is given another.
 */
@objc(MihrabOwnAlerts)
final class OwnAlerts: NSObject {
  @objc static let isOn: Bool = {
    #if DEBUG
    UserDefaults.standard.object(forKey: "ownAlerts") as? Bool ?? true
    #else
    true
    #endif
  }()

  /// Fields of `ios` something is done with, here or as the alert is presented (the library's delegate).
  static let known: Set<String> = ["sound", "categoryId", "foregroundPresentationOptions"]
  private(set) static var unknown = Set<String>()

  static func content(for alert: [String: Any], trigger: [String: Any]?) -> UNMutableNotificationContent {
    let ios = alert["ios"] as? [String: Any] ?? [:]
    for field in ios.keys where !known.contains(field) {
      unknown.insert(field)
      NSLog("MihrabAlerts: a field nothing is done with: ios.%@", field)
    }
    let out = UNMutableNotificationContent()
    if let title = alert["title"] as? String { out.title = title }
    if let subtitle = alert["subtitle"] as? String { out.subtitle = subtitle }
    if let body = alert["body"] as? String { out.body = body }
    // What a tap hands back, and what is asked of the alerts waiting and shown.
    var info = alert["data"] as? [AnyHashable: Any] ?? [:]
    info["__notifee_notification"] = alert
    if let trigger { info["__notifee_trigger"] = trigger }
    out.userInfo = info
    if let category = ios["categoryId"] as? String { out.categoryIdentifier = category }
    if let sound = ios["sound"] as? String {
      out.sound = sound == "default" ? .default : UNNotificationSound(named: UNNotificationSoundName(sound))
    }
    return out
  }

  /// The minute and second by the phone's calendar and clock, once; nil for another kind of trigger.
  static func moment(for trigger: [String: Any]) -> UNNotificationTrigger? {
    guard (trigger["type"] as? NSNumber)?.intValue == 0, (trigger["repeatFrequency"] as? NSNumber)?.intValue ?? -1 == -1,
          let ms = (trigger["timestamp"] as? NSNumber)?.doubleValue else { return nil }
    let at = Date(timeIntervalSince1970: (ms / 1000).rounded(.towardZero))
    let parts = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute, .second], from: at)
    return UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
  }
}
