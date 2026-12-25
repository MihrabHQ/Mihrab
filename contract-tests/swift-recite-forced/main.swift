// A window scored on the iPhone is scored as forced.ts does it: every hop of
// the recorded recitations, to the last number, as contract-tests/kotlin's
// ReciteForcedTest checks the Kotlin.
//
//   scripts/contract-test-native.sh swift   (the fixtures unpacked: <cases.json> <folder of hops>)
import Foundation

func json(_ path: String) -> Any { try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: path))) }

let cases = json(CommandLine.arguments[1]) as! [[String: Any]]
let dir = CommandLine.arguments[2]
precondition(cases.count > 500, "cases")
var hops: [String: [[String: Any]]] = [:]
for c in cases {
  let file = c["file"] as! String, hop = c["hop"] as! Int
  if hops[file] == nil {
    hops[file] = (json("\(dir)/\(file.replacingOccurrences(of: ".gz", with: ""))") as! [String: Any])["hops"] as? [[String: Any]]
  }
  let h = hops[file]![hop]
  let logp = Data(base64Encoded: h["lp"] as! String)!.map { -Float($0) / 16 }
  let t = h["T"] as! Int
  let got = ReciteForced.force(logp, t, (c["words"] as! String).components(separatedBy: " "), c["startMax"] as! Int)
  guard got.present == c["present"] as! [Int], got.last == c["last"] as! [Int],
        got.elsewhere == (c["elsewhere"] as! NSNumber).doubleValue, ReciteForced.greedy(logp, t) == c["letters"] as! String
  else {
    print("recite scoring (Swift): \(file) hop \(hop) differs: \(got) for \(c)")
    exit(1)
  }
}
print("recite scoring (Swift): \(cases.count) hops as in TypeScript")
