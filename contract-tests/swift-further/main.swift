/// The alerts of days the app has not made (ios/Methods/NativeDays/FurtherAlerts.swift): what the
/// app itself makes of them (`__tests__/furtherAlerts.test.ts`), for a place of each kind in its own zone.
import Foundation

typealias Object = [String: Any]
let cases = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))) as! [String: [Object]]
let every = Set(REVISIONS.keys)
var wrong = 0
func check(_ ok: Bool, _ what: String) { if !ok { wrong += 1; print("✗ \(what)") } }

/// `line` in furtherAlerts.test.ts.
func line(_ a: Object) -> String {
  let n = a["notification"] as! Object, android = n["android"] as? Object, data = n["data"] as? [String: String] ?? [:]
  func w(_ v: Any?) -> String { v is String ? v as! String : v is NSNumber ? String((v as! NSNumber).int64Value) : "" }
  let own = [a["at"], (a["trigger"] as! Object)["timestamp"], n["id"], n["title"], n["subtitle"], n["body"], android?["timestamp"], android?["timeoutAfter"], (android?["style"] as? Object)?["text"]].map(w)
  let buttons = (android?["actions"] as? [Object])?.map { ([$0["title"] as! String] + (($0["input"] as? Object)?["choices"] as? [String] ?? [])).joined(separator: ",") }.joined(separator: ";") ?? ""
  return (own + [buttons] + data.filter { $0.key != "coveredUntil" }.sorted { $0.key < $1.key }.map { "\($0.key)=\($0.value)" }).joined(separator: "|")
}

var made = 0
for (zone, all) in cases {
  for c in all {
    let got = FurtherAlerts.make(c["further"] as! Object, after: nil, count: c["days"] as! Int, allowed: every, zone: TimeZone(identifier: zone)!).alerts.map(line).sorted()
    let want = (c["alerts"] as! [String]).sorted()
    made += got.count
    if got != want {
      check(false, "\(zone), \(c["kind"]!): \(got.count) of \(want.count)")
      for (g, w) in zip(got, want) where g != w { print("   \(g)\n   \(w)"); break }
    }
  }
}
check(cases.count == 8, "a place of each kind")

let stockholm = cases["Europe/Stockholm"]![0]["further"] as! Object
func count(_ f: Object, _ allowed: Set<String> = every) -> Int { FurtherAlerts.make(f, after: nil, count: 7, allowed: allowed, zone: TimeZone(identifier: "Europe/Stockholm")!).alerts.count }
check(count(stockholm) == 35, "seven days of five")
check(count(stockholm, NativeDays.mayAnswer) == 35, "as the app is")
check(count(stockholm, ["norway"]) == 0, "an authority not on the list")
var other = stockholm, place = stockholm["place"] as! Object
place["revision"] = 99
other["place"] = place
check(count(other) == 0, "another revision")
var past = stockholm
past["to"] = "2027-03-01"
check(count(past) == 0, "the last day it may answer for has gone by")
for d in 0..<10 {
  var f = stockholm, days = f["days"] as! [Object], at = days[d]["at"] as! [String: Double]
  at["Maghrib"]! += 60_000
  days[d]["at"] = at.mapValues { NSNumber(value: $0) }
  f["days"] = days
  check(count(f) == 0, "one minute out on day \(d)")
}
print(wrong == 0 ? "further alerts (Swift): \(made) as the app makes them" : "further alerts (Swift): \(wrong) wrong")
exit(wrong == 0 ? 0 : 1)
