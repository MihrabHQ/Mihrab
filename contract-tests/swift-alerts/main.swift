/// The app's own notifications (contract-tests/alerts/posted-ios.json), made and looked over: each word where it
/// belongs, nothing set that was not asked for, and the moment the phone will ring at.
///
///     sh contract-tests/swift-alerts/run.sh
import Foundation
import UserNotifications

let sample = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))) as! [[String: Any]]
var wrong = 0
func same(_ a: AnyHashable?, _ b: AnyHashable?, _ what: String) {
  if a != b { wrong += 1; print("✗ \(what): \(String(describing: a)), ours \(String(describing: b))") }
}
for row in sample {
  let n = row["notification"] as! [String: Any], t = row["trigger"] as? [String: Any]
  let id = n["id"] as! String
  let ours = OwnAlerts.content(for: n, trigger: t), ios = n["ios"] as? [String: Any]
  // What it should be, by hand, and equal as a whole: nothing else is set.
  let meant = UNMutableNotificationContent()
  if let title = n["title"] as? String { meant.title = title }
  if let subtitle = n["subtitle"] as? String { meant.subtitle = subtitle }
  if let body = n["body"] as? String { meant.body = body }
  if let category = ios?["categoryId"] as? String { meant.categoryIdentifier = category }
  if let sound = ios?["sound"] as? String { meant.sound = sound == "default" ? .default : UNNotificationSound(named: UNNotificationSoundName(sound)) }
  var back = n["data"] as? [AnyHashable: Any] ?? [:]
  back["__notifee_notification"] = n
  back["__notifee_trigger"] = t
  meant.userInfo = back
  same(meant.userInfo as NSDictionary, ours.userInfo as NSDictionary, "\(id) what a tap hands back")
  same(meant, ours, "\(id) as a whole")
  if let t {
    let moment = OwnAlerts.moment(for: t) as? UNCalendarNotificationTrigger
    same(((t["timestamp"] as! NSNumber).doubleValue / 1000).rounded(.towardZero), moment.flatMap { Calendar.current.date(from: $0.dateComponents)?.timeIntervalSince1970 }, "\(id) moment")
    same(false, moment?.repeats, "\(id) once")
  }
}
// The buttons: read back and given again they are what they were, and a plain one never becomes a text field.
let buttons: [[String: Any]] = [
  ["id": "stop", "title": "Stop", "foreground": false, "destructive": true],
  ["id": "log", "title": "Log prayer", "foreground": true, "authenticationRequired": true],
  ["id": "snooze", "title": "Snooze", "foreground": false, "input": ["buttonText": "Snooze", "placeholderText": "Minutes"]],
]
let first = OwnAlertsCenter.category(["id": "adhan", "actions": buttons])!.actions
let again = OwnAlertsCenter.category(OwnAlertsCenter.said(OwnAlertsCenter.category(["id": "adhan", "actions": buttons])!))!.actions
for (name, set) in [("ours", first), ("ours again", again)] {
  for (i, a) in set.enumerated() {
    let field = a as? UNTextInputNotificationAction
    same(field != nil, buttons[i]["input"] != nil, "\(name) \(a.identifier) is a field")
    same(a.title, buttons[i]["title"] as? String, "\(name) \(a.identifier) title")
    same(a.options.rawValue, first[i].options.rawValue, "\(name) \(a.identifier) options")
    if let field { same(field.textInputPlaceholder, "Minutes", "\(name) placeholder"); same(field.textInputButtonTitle, "Snooze", "\(name) button") }
  }
}
if sample.count < 30 { wrong += 1; print("✗ only \(sample.count) alerts") }
if !OwnAlerts.unknown.isEmpty { wrong += 1; print("✗ fields nothing is done with: \(OwnAlerts.unknown.sorted())") }
if OwnAlerts.moment(for: ["type": 1, "interval": 5]) != nil { wrong += 1; print("✗ a trigger it does not know") }
print(wrong == 0 ? "alerts (Swift): \(sample.count) as they should be" : "alerts (Swift): \(wrong) apart")
exit(wrong == 0 ? 0 : 1)
