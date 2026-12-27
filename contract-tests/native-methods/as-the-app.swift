/// The app's own days (`__tests__/nativeAsTheApp.test.ts` writes them) against the native method given
/// what the app hands it: the first ten say how far the reader's times are from the method's, one number
/// for each prayer, as FurtherAlerts.swift has it, and every day after has to keep it.
import Foundation

let edges = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"]
var wrong = 0
let now = Date()
struct Sum { var kinds: [String: Int] = [:], places = 0, none = [0, 0], unproved = 0, unmade = 0, abroad = 0, days = 0, off = 0, apart = Set<String>(), example = "" }
var sums: [String: Sum] = [:]
for f in try! FileManager.default.contentsOfDirectory(atPath: CommandLine.arguments[1]).filter({ $0.hasSuffix(".jsonl") }).sorted() {
  let a = String(f.split(separator: "-")[0])
  var s = sums[a] ?? Sum()
  for line in String(decoding: FileManager.default.contents(atPath: "\(CommandLine.arguments[1])/\(f)")!, as: UTF8.self).split(separator: "\n") {
    autoreleasepool {
      let row = try! JSONSerialization.jsonObject(with: Data(line.utf8)) as! [String: Any]
      let school = row["school"] as! Int
      s.places += 1
      guard let place = row["place"] as? [String: Any] else { s.none[school] += 1; return }
      if place["authority"] as? String != a { s.none[school] += 1; return }
      // A phone hours away from the place has the place's evening on its next day, and its days are not proved.
      let phone = TimeZone(identifier: row["zone"] as! String)!, there = TimeZone(identifier: place["tz"] as! String)
      guard let there else { s.abroad += 1; return }
      if abs(phone.secondsFromGMT(for: now) - there.secondsFromGMT(for: now)) > 2 * 3600 { s.abroad += 1; return }
      let method = FurtherAlerts.Method(place)!
      let to = (place["corrections"] as! [String: Any])["to"] as! String
      var apart: [String: Double]?
      for (i, d) in (row["days"] as! [[String: Any]]).enumerated() {
        let date = d["date"] as! String, theirs = d["at"] as! [String: NSNumber]
        guard let ours = method.on(date) else { s.unmade += 1; continue }
        if !FurtherAlerts.beginsInside(ours, date, TimeZone(identifier: row["zone"] as! String)!) { s.unmade += 1; continue }
        let these = Dictionary(uniqueKeysWithValues: edges.map { ($0, (theirs[$0]!.doubleValue - ours[$0]!) / 60_000) })
        if apart == nil { apart = these }
        if these == apart! { s.days += 1; continue }
        // Not proved on the device, and so not used: no harm, but said.
        if i < 10 { s.unproved += 1; s.example = "\(row["id"]!) school \(school) \(date) unproved: \(these)"; return }
        if date > to && !["bulgaria", "maldives", "srilanka"].contains(a) { continue }
        s.off += 1
        for (k, v) in these where v != apart![k]! { s.kinds["\(k) \(Int(v - apart![k]!))", default: 0] += 1 }
        s.example = "\(row["id"]!) school \(school) \(date): \(these), first \(apart!)"
      }
      for (k, v) in apart ?? [:] where v != 0 { s.apart.insert("\(k) \(Int(v)) (school \(school))") }
    }
  }
  sums[a] = s
}
for (a, s) in sums.sorted(by: { $0.key < $1.key }) {
  print("\(a): \(s.places) places and schools, \(s.days) days alike, \(s.off) off, \(s.unproved) unproved, \(s.unmade) not made, \(s.abroad) from afar, not handed over \(s.none[0]) + \(s.none[1]) Hanafi \(s.apart.sorted().prefix(4)) \(s.example) \(s.kinds)")
  wrong += s.off
}
exit(wrong == 0 ? 0 : 1)
