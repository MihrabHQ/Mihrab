/// The app's own notifications (contract-tests/alerts/posted-ios.json) made by
/// the library and by our own code, and compared.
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
  let theirs = NotifeeCore.buildNotificationContent(n, withTrigger: t), ours = OwnAlerts.content(for: n, trigger: t)
  same(theirs.title, ours.title, "\(id) title")
  same(theirs.subtitle, ours.subtitle, "\(id) subtitle")
  same(theirs.body, ours.body, "\(id) body")
  same(theirs.badge, ours.badge, "\(id) badge")
  same(theirs.categoryIdentifier, ours.categoryIdentifier, "\(id) category")
  same(theirs.threadIdentifier, ours.threadIdentifier, "\(id) thread")
  same(theirs.sound, ours.sound, "\(id) sound")
  same(theirs.interruptionLevel.rawValue, ours.interruptionLevel.rawValue, "\(id) level")
  same(theirs.userInfo as NSDictionary, ours.userInfo as NSDictionary, "\(id) what a tap hands back")
  // Everything else a content holds, by its own word for being equal.
  same(theirs, ours, "\(id) as a whole")
  if let t {
    same(NotifeeCoreUtil.trigger(from: t), OwnAlerts.moment(for: t), "\(id) moment")
  }
}
if sample.count < 30 { wrong += 1; print("✗ only \(sample.count) alerts") }
if !OwnAlerts.unknown.isEmpty { wrong += 1; print("✗ fields nothing is done with: \(OwnAlerts.unknown.sorted())") }
if OwnAlerts.moment(for: ["type": 1, "interval": 5]) != nil { wrong += 1; print("✗ a trigger it does not know") }
print(wrong == 0 ? "alerts (Swift): \(sample.count) made the same by both" : "alerts (Swift): \(wrong) apart")
exit(wrong == 0 ? 0 : 1)
