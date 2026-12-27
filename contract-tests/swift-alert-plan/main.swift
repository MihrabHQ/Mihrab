// The iPhone's choice of alerts (ios/Contract/AlertPlanChoice.swift) against
// contract-tests/alert-plan.json, which __tests__/alertPlan.test.ts holds the
// app's TypeScript to. Run by scripts/contract-test-native.sh swift.

import Foundation

let path = CommandLine.arguments.dropFirst().first ?? "contract-tests/alert-plan.json"
let cases = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: path))) as! [String: [[String: Any]]]
var failures = 0
var checked = 0

func number(_ v: Any?) -> Double? { (v as? NSNumber)?.doubleValue }
func numbers(_ v: Any?) -> [Double] { (v as? [NSNumber] ?? []).map(\.doubleValue) }
func check(_ got: Double?, _ want: Double?, _ what: String) {
  checked += 1
  if got != want { failures += 1; print("✗ \(what): \(String(describing: got)), not \(String(describing: want))") }
}

for c in cases["budget"]! {
  check(Double(AlertPlanChoice.budget(others: Int(number(c["others"])!))), number(c["want"]), "budget")
}
for c in cases["registeredUntil"]! {
  check(
    AlertPlanChoice.registeredUntil(numbers(c["times"]), budget: Int(number(c["budget"])!)),
    number(c["want"]) ?? .infinity, "registeredUntil \(c["why"] ?? "")")
}
for c in cases["notice"]! {
  check(
    AlertPlanChoice.noticeTime(lastAlertAt: number(c["last"])!, offered: numbers(c["offered"]), now: number(c["now"])!),
    number(c["want"]), "notice \(c["why"] ?? "")")
}
for c in cases["topUp"]! {
  let r = AlertPlanChoice.topUp(
    planned: numbers(c["planned"]), waiting: numbers(c["waiting"]), others: Int(number(c["others"])!),
    offered: numbers(c["offered"]), now: number(c["now"])!)
  check(r.after, number(c["after"]), "topUp after: \(c["why"]!)")
  check(r.until, number(c["until"]) ?? .infinity, "topUp until: \(c["why"]!)")
}

if failures > 0 { exit(1) }
print("alert plan (Swift): \(checked) checks passed")
