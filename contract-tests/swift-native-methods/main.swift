/// The methods' Swift copies (ios/Methods) with the lists the app bundles,
/// against mihrab-methods' sample; and, with a third argument
/// (contract-tests/native-methods/README.md), against every listed place on
/// every certified day.
import Foundation

let root = CommandLine.arguments[1]
func json(_ path: String) -> Any { try! JSONSerialization.jsonObject(with: FileManager.default.contents(atPath: path)!) }
func list(_ a: String) -> CorrectionList? {
  FileManager.default.contents(atPath: "\(root)/src/providers/data/\(a)Corrections.json").flatMap { try? CorrectionList(json: $0) }
}
func pair(_ v: Any) -> (Double, Double) {
  let a = v as! [NSNumber]
  return (a[0].doubleValue, a[1].doubleValue)
}
func place(_ p: [String: Any]) -> Place {
  func num(_ k: String) -> Double? { (p[k] as? NSNumber)?.doubleValue }
  let id = p["id"] as! String
  var out = Place(authority: Authority(rawValue: String(id.split(separator: ":")[0]))!, lat: num("lat")!, lon: num("lon")!, tz: p["tz"] as! String)
  out.ishaDeg = num("ishaDeg")
  out.temkin = num("temkin")
  out.dipDegEarlier = num("dipDegEarlier")
  out.dipDegUntil = num("dipDegUntil").map { Int($0) }
  out.dipDegFrom = num("dipDegFrom").map { Int($0) }
  out.dipDeg = num("dipDeg")
  out.dipMaghribDeg = num("dipMaghribDeg")
  out.fajrMinutes = num("fajrMinutes")
  out.prayerMinutes = (p["prayerMinutes"] as? [NSNumber])?.map(\.doubleValue)
  out.highland = p["highland"] as? Bool ?? false
  out.twilightDip = p["twilightDip"] as? Bool ?? false
  if let a = p["afternoon"], !(a is NSNull) { out.afternoon = pair(a) }
  if let clock = p["clock"] as? [[Any]] { out.clock = clock.map { (from: $0[0] as! String, offsetMinutes: ($0[1] as! NSNumber).intValue) } }
  if let points = p["prayerPoints"] as? [String: [Any]] {
    out.prayerPoints = Dictionary(uniqueKeysWithValues: points.map { (Int($0.key)!, $0.value.map(pair)) })
  }
  return out
}

let sample = json("\(root)/contract-tests/native-methods/vectors.json") as! [String: Any]
var off = 0, checked = 0
if sample["revisions"] as! [String: Int] != REVISIONS { print("✗ the sample is of other revisions"); off += 1 }
let lists = Dictionary(uniqueKeysWithValues: REVISIONS.keys.compactMap { a in list(a).map { (a, $0) } })
for c in sample["cases"] as! [[String: Any]] {
  let at = c["place"] as! [String: Any]
  guard let corrections = lists[String((at["id"] as! String).split(separator: ":")[0])] else { continue }
  let got = timesFor(place(at), c["date"] as! String, corrections: corrections)
  let want = c["printed"] as? [String: String]
  checked += 1
  for k in Prayer.allCases where got?.printed(k) != want?[k.rawValue] {
    off += 1
    print("✗ \(at["id"]!) \(c["date"]!) \(k.rawValue): \(got?.printed(k) ?? "none"), not \(want?[k.rawValue] ?? "none")")
  }
}
if checked <= 350 { print("✗ only \(checked) cases"); off += 1 }
// The rule for who may answer.
if NativeDays.mayAnswer("sweden", revision: 1, allowed: ["norway"]) || !NativeDays.mayAnswer("sweden", revision: REVISIONS["sweden"]!, allowed: ["sweden"])
  || NativeDays.mayAnswer("sweden", revision: 99, allowed: ["sweden"]) { print("✗ who may answer"); off += 1 }
print("methods in Swift: \(checked) days of the sample, \(off) off")

if CommandLine.arguments.count > 2 {
  let dir = CommandLine.arguments[2]
  for f in try! FileManager.default.contentsOfDirectory(atPath: dir).filter({ $0.hasSuffix(".json") }).sorted() {
    let a = String(f.dropLast(5))
    let meta = json("\(dir)/\(f)") as! [String: Any]
    let days = meta["days"] as! Int, places = meta["places"] as! [[String: Any]], corrections = list(a)!
    let first = meta["from"] as! String
    let start = dayKey(Int(first.prefix(4))!, Int(first.dropFirst(5).prefix(2))! - 1, Int(first.suffix(2))!)
    let format = DateFormatter()
    format.calendar = Calendar(identifier: .gregorian); format.locale = Locale(identifier: "en_US_POSIX")
    format.timeZone = TimeZone(identifier: "UTC"); format.dateFormat = "yyyy-MM-dd"
    let dates = (0..<days).map { format.string(from: Date(timeIntervalSince1970: Double(start + $0) * 86400)) }
    let want = FileManager.default.contents(atPath: "\(dir)/\(a).bin")!.withUnsafeBytes { Array($0.bindMemory(to: Int16.self)) }
    var differ = 0
    // One after the other: the methods keep the last years they worked out in plain dictionaries.
    for i in places.indices {
      let at = place(places[i])
      for d in 0..<days {
        let got = timesFor(at, dates[d], corrections: corrections)
        let ours = [got?.clock] + Prayer.allCases.map { got?.minutes[$0] }
        let j = (i * days + d) * 7
        if !ours.enumerated().allSatisfy({ want[j + $0.offset] == Int16($0.element ?? Int(Int16.min)) }) { differ += 1 }
      }
    }
    print("\(a): \(places.count) places, \(days) days, \(differ) differ")
    off += differ
  }
}
exit(off == 0 ? 0 : 1)
