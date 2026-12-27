/// The prayer widget's days after the app's last (ios/Methods/WidgetDays/FurtherDays.swift): what the
/// app itself writes when it is opened then (`__tests__/furtherDays.test.ts`), for a place of each kind in its own zone.
import Foundation

typealias Object = [String: Any]
let cases = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))) as! [String: [Object]]
let every = Set(REVISIONS.keys)
var wrong = 0
func check(_ ok: Bool, _ what: String) { if !ok { wrong += 1; print("✗ \(what)") } }

func days(_ c: Object) -> [WidgetContract.Day] {
  let data = try! JSONSerialization.data(withJSONObject: ["schemaVersion": 2, "days": c["days"]!])
  return try! JSONDecoder().decode(WidgetContract.Payload.self, from: data).days
}
func calendar(_ zone: String) -> Calendar {
  var c = Calendar(identifier: .gregorian)
  c.timeZone = TimeZone(identifier: zone)!
  return c
}
/// `line` in furtherDays.test.ts.
func line(_ d: WidgetContract.Day) -> String {
  ([d.dateKey, "\(d.utcOffsetMinutes!)"] + (d.prayers + [d.sunrise].compactMap { $0 } + d.extras).map { "\($0.key)=\($0.minutes!)" }).joined(separator: " ")
}
func made(_ c: Object, _ today: String, _ zone: String, _ allowed: Set<String> = every) -> [WidgetContract.Day]? {
  FurtherDays.days(days(c), c["further"] as? Object, today: today, label: { $0 }, allowed: allowed, calendar: calendar(zone))
}

var count = 0
for (zone, all) in cases {
  for c in all {
    let after = c["after"] as! [String]
    var got: [String: String] = [:]
    // The card drawn on each day of three weeks, none of them with the app opened.
    for want in after.dropLast(3) {
      let today = String(want.prefix(10)), now = made(c, today, zone) ?? days(c)
      check(now.filter { $0.dateKey >= today }.count >= 2, "\(zone): today and tomorrow, on \(today)")
      for d in now {
        if let was = got[d.dateKey] { check(was == line(d), "the same day however late it is asked for") }
        got[d.dateKey] = line(d)
      }
    }
    for want in after {
      guard let g = got[String(want.prefix(10))] else { continue }
      count += 1
      check(g == want, "\(zone), \(c["kind"]!)\n   \(g)\n   \(want)")
    }
  }
}
check(cases.count == 8 && count >= 8 * 3 * 18, "a place of each kind, three weeks")

let zone = "Europe/Stockholm", gone = "2027-03-26", c = cases[zone]![1]
func change(_ f: (inout Object) -> Void) -> Object { var x = c; f(&x); return x }
func none(_ why: String, _ x: Object, _ allowed: Set<String> = every, _ z: String = zone) { check(made(x, gone, z, allowed) == nil, why) }
func place(_ key: String, _ v: Any) -> Object {
  change { x in
    var f = x["further"] as! Object, p = f["place"] as! Object
    p[key] = v
    f["place"] = p
    x["further"] = f
  }
}
check(made(c, "2027-03-22", zone) == nil, "nothing is made while the app's days reach")
check(made(c, gone, zone, NativeDays.mayAnswer) != nil, "as the app is")
none("an authority not on the list", c, ["norway"])
none("another revision", place("revision", 99))
none("another place", place("lat", 57.7))
none("another zone than the days were written in", c, every, "Europe/London")
none("no place named", change { $0["further"] = nil })
none("fewer than ten days", change { $0["days"] = Array(($0["days"] as! [Object]).suffix(9)) })
none("the last day it may answer for has gone by", change { x in var f = x["further"] as! Object; f["to"] = gone; x["further"] = f })
for d in 20..<30 {
  none("one minute out on day \(d)", change { x in
    var all = x["days"] as! [Object], rows = all[d]["prayers"] as! [Object]
    rows[3]["minutes"] = (rows[3]["minutes"] as! Int) + 1
    all[d]["prayers"] = rows
    x["days"] = all
  })
}
print(wrong == 0 ? "further days (Swift): \(count) as the app writes them" : "further days (Swift): \(wrong) wrong")
exit(wrong == 0 ? 0 : 1)
