// The recitation model's features on iOS must be the features it was trained
// and measured on (tools/recite-t0/plain_ort.py's `fbank`): the same fixture
// and tolerance as contract-tests/kotlin's ReciteFbankTest.
//
//   scripts/contract-test-native.sh swift
import Foundation

func floats(_ b64: String) -> [Float] {
  let data = Data(base64Encoded: b64)!
  return data.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
}

let path = CommandLine.arguments[1]
let fx = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: path))) as! [String: Any]
let wave = floats(fx["wave"] as! String)
let want = floats(fx["feats"] as! String)
precondition(wave.count == fx["samples"] as! Int, "samples")
let got = ReciteFbank.compute(wave, wave.count)
precondition(got.count == want.count, "feature count \(got.count) for \(want.count)")
precondition(got.count / ReciteFbank.bins == fx["frames"] as! Int, "frames")
var worst: Float = 0
for i in 0..<want.count { worst = max(worst, abs(want[i] - got[i])) }
guard worst < 1e-3 else {
  print("recite fbank (Swift): largest difference \(worst)")
  exit(1)
}
print("recite fbank (Swift): \(got.count / ReciteFbank.bins) frames, largest difference \(worst)")
