// The widget contract fixtures, read by the Swift that the app, its widgets
// and its Live Activity compile (ios/Contract). Every answer must equal the
// one the app's own TypeScript gave (contract-tests/fixtures.json).
//
//   scripts/contract-test-native.sh swift
//
// Plain swiftc and Foundation, no Xcode project and no XCTest, so it runs on
// a Mac and on the Linux CI runner alike.

import Foundation

let path = CommandLine.arguments.dropFirst().first ?? "contract-tests/fixtures.json"
guard let data = FileManager.default.contents(atPath: path),
      let fixtures = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
else {
  FileHandle.standardError.write("cannot read \(path)\n".data(using: .utf8)!)
  exit(2)
}

var failures: [String] = []
var checked = 0

func check(_ ok: Bool, _ what: @autoclosure () -> String) {
  checked += 1
  if !ok { failures.append(what()) }
}

/// Sorted-key JSON text, so two values compare by content, not by layout.
func canonical(_ value: Any?) -> String {
  guard let value, !(value is NSNull) else { return "null" }
  guard let data = try? JSONSerialization.data(
    withJSONObject: value, options: [.sortedKeys, .fragmentsAllowed])
  else { return "<unencodable>" }
  return String(decoding: data, as: UTF8.self)
}

func section(_ name: String) -> [[String: Any]] {
  (fixtures[name] as? [Any] ?? []).compactMap { $0 as? [String: Any] }
}

func optionalInt(_ v: Any?) -> Int? { (v as? NSNumber)?.intValue }

func decode<T: Decodable>(_ type: T.Type, _ object: Any) -> T? {
  guard let data = try? JSONSerialization.data(withJSONObject: object, options: .fragmentsAllowed)
  else { return nil }
  return try? JSONDecoder().decode(type, from: data)
}

func calendar(_ zone: String) -> Calendar {
  var c = Calendar(identifier: .gregorian)
  guard let tz = TimeZone(identifier: zone) else {
    failures.append("unknown zone \(zone)")
    return c
  }
  c.timeZone = tz
  return c
}

// ── Decoding ──────────────────────────────────────────────────────────────

for c in section("decode") {
  let name = c["name"] as? String ?? "?"
  let type = c["type"] as? String ?? "?"
  guard let reader = contractReaders[type] else {
    failures.append("decode: no Swift reader for \(type)")
    continue
  }
  let input = (c["input"] as? String ?? "").data(using: .utf8)!
  let got: Any? = reader(input).flatMap {
    try? JSONSerialization.jsonObject(with: $0, options: .fragmentsAllowed)
  }
  let want = canonical(c["expected"])
  let have = canonical(got)
  check(want == have, "decode \(type) — \(name)\n    want \(want)\n    have \(have)")
}

for c in section("lists") {
  let name = c["name"] as? String ?? "?"
  let type = c["type"] as? String ?? "?"
  guard let reader = contractListReaders[type] else {
    failures.append("lists: no Swift list reader for \(type)")
    continue
  }
  let input = (c["input"] as? String ?? "").data(using: .utf8)!
  let got: Any? = reader(input).flatMap {
    try? JSONSerialization.jsonObject(with: $0, options: .fragmentsAllowed)
  }
  let want = canonical(c["expected"])
  let have = canonical(got)
  check(want == have, "list \(type) — \(name)\n    want \(want)\n    have \(have)")
}

// ── v2 → the v1 the renderers draw ────────────────────────────────────────

for c in section("adapt") {
  let name = c["name"] as? String ?? "?"
  let now = c["now"] as? [String: Any] ?? [:]
  let input = (c["input"] as? String ?? "").data(using: .utf8)!
  let have: Any? = (try? JSONDecoder().decode(WidgetContract.Payload.self, from: input)).flatMap {
    WidgetPayloadV1.object(
      from: $0,
      todayKey: now["todayKey"] as? String ?? "",
      nowMinutes: optionalInt(now["nowMinutes"]) ?? 0)
  }
  let want = canonical(c["expected"])
  let got = canonical(have)
  check(want == got, "adapt — \(name)\n    want \(want)\n    have \(got)")
}

// ── Issue #111: until when a card counts up from a prayer ─────────────────

for c in section("since") {
  let prayerAt = optionalInt(c["prayerAt"]) ?? 0
  let nextAt = optionalInt(c["nextAt"])
  let window = optionalInt(c["window"]) ?? 0
  let want = optionalInt(c["end"])
  let have = WidgetPayloadV1.sinceAdhanEnd(prayerAt: prayerAt, nextAt: nextAt, window: window)
  check(want == have, "since \(prayerAt) → \(String(describing: nextAt)), \(window): want \(String(describing: want)), have \(String(describing: have))")
}

// ── T16: whether logging is paused for a prayer ──────────────────────────

for c in section("pause") {
  let date = c["date"] as? String ?? ""
  let prayer = c["prayer"] as? String ?? ""
  let want = c["paused"] as? Bool ?? false
  let raw = (try? JSONSerialization.data(withJSONObject: c["pauses"] ?? [], options: .fragmentsAllowed)) ?? Data()
  let pauses = WidgetContract.readList(WidgetContract.LogPause.self, from: raw)
  let have = WidgetPayloadV1.logPaused(date: date, prayer: prayer, pauses: pauses)
  check(want == have, "pause \(date) \(prayer) \(canonical(c["pauses"])): want \(want), have \(have)")
}

// ── The shared Live Activity payload → the ActivityKit content ───────────

for c in section("liveActivity") {
  let name = c["name"] as? String ?? "?"
  let now = c["now"] as? [String: Any] ?? [:]
  let zone = c["zone"] as? String ?? "UTC"
  let input = (c["input"] as? String ?? "").data(using: .utf8)!
  let have: Any? = (try? JSONDecoder().decode(WidgetContract.LiveActivity.self, from: input)).flatMap {
    LiveActivityV1.iosContent(
      $0,
      todayKey: now["todayKey"] as? String ?? "",
      nowMinutes: optionalInt(now["nowMinutes"]) ?? 0,
      calendar: calendar(zone))
  }
  let want = canonical(c["ios"])
  let got = canonical(have)
  check(want == got, "live activity — \(name)\n    want \(want)\n    have \(got)")
}

// ── Time ──────────────────────────────────────────────────────────────────

for c in section("hhmm") {
  let text = c["text"] as? String ?? ""
  let want = optionalInt(c["minutes"])
  let have = WallClock.minutes(fromHHmm: text)
  check(want == have, "hhmm \"\(text)\": want \(String(describing: want)), have \(String(describing: have))")
}

for c in section("text") {
  let minutes = optionalInt(c["minutes"])
  guard let clock = decode(WidgetContract.Clock.self, c["clock"] ?? [:]) else {
    failures.append("text: unreadable clock \(canonical(c["clock"]))")
    continue
  }
  let want = c["text"] as? String ?? ""
  let have = WallClock.text(minutes, clock: clock)
  check(want == have, "text \(String(describing: minutes)) \(canonical(c["clock"])): want \"\(want)\", have \"\(have)\"")
}

for c in section("instants") {
  let zone = c["zone"] as? String ?? "UTC"
  let dateKey = c["dateKey"] as? String ?? ""
  let minutes = optionalInt(c["minutes"]) ?? 0
  let want = (c["epochMs"] as? NSNumber)?.int64Value
  let date = WallClock.date(dateKey: dateKey, minutes: minutes, calendar: calendar(zone))
  let have = date.map { Int64(($0.timeIntervalSince1970 * 1000).rounded()) }
  check(want == have, "instant \(zone) \(dateKey) +\(minutes): want \(String(describing: want)), have \(String(describing: have))")
}

for c in section("offsets") {
  let zone = c["zone"] as? String ?? "UTC"
  let dateKey = c["dateKey"] as? String ?? ""
  let want = optionalInt(c["utcOffsetMinutes"])
  let have = WallClock.utcOffsetMinutes(dateKey: dateKey, calendar: calendar(zone))
  check(want == have, "offset \(zone) \(dateKey): want \(String(describing: want)), have \(String(describing: have))")
}

for c in section("local") {
  let zone = c["zone"] as? String ?? "UTC"
  let epoch = (c["epochMs"] as? NSNumber)?.doubleValue ?? 0
  let at = Date(timeIntervalSince1970: epoch / 1000)
  let cal = calendar(zone)
  let wantKey = c["dateKey"] as? String
  let wantMinutes = optionalInt(c["minutes"])
  let haveKey = WallClock.dateKey(at, calendar: cal)
  let haveMinutes = WallClock.minutes(of: at, calendar: cal)
  check(wantKey == haveKey && wantMinutes == haveMinutes,
        "local \(zone) \(Int64(epoch)): want \(wantKey ?? "?") +\(String(describing: wantMinutes)), have \(haveKey) +\(haveMinutes)")
}

for c in section("stale") {
  let zone = c["zone"] as? String ?? "UTC"
  guard let day = decode(WidgetContract.Day.self, c["day"] ?? [:]) else {
    failures.append("stale: unreadable day \(canonical(c["day"]))")
    continue
  }
  let want = (c["stale"] as? NSNumber)?.boolValue
  let have = WallClock.isStale(day, calendar: calendar(zone))
  check(want == have, "stale \(zone) \(canonical(c["day"])): want \(String(describing: want)), have \(have)")
}

// ── "Show from": when the card is up ──────────────────────────────────────

do {
  var utc = Calendar(identifier: .gregorian)
  utc.timeZone = TimeZone(identifier: "UTC")!
  let five = [("Fajr", 360), ("Dhuhr", 720), ("Asr", 840), ("Maghrib", 960), ("Isha", 1080)]
  func windows(_ minutes: Int, _ clock: Int) -> LiveActivityV1.Windows? {
    let days = ["2026-12-29", "2026-12-30"].map { key in
      ["dateKey": key, "prayers": five.map { ["key": $0.0, "minutes": $0.1] as [String: Any] },
       "sunrise": ["key": "Sunrise", "minutes": 480] as [String: Any],
       "extras": [["key": "Midnight", "minutes": 1380] as [String: Any]]] as [String: Any]
    }
    let json: [String: Any] = ["schemaVersion": 2, "days": days, "android": ["showBeforeMinutes": minutes]]
    guard let data = try? JSONSerialization.data(withJSONObject: json),
          let la = try? JSONDecoder().decode(WidgetContract.LiveActivity.self, from: data),
          let now = WallClock.date(dateKey: "2026-12-29", minutes: clock, calendar: utc) else { return nil }
    return LiveActivityV1.windows(la, now: now, calendar: utc)
  }
  func at(_ minutes: Int) -> Date { WallClock.date(dateKey: "2026-12-29", minutes: minutes, calendar: utc)! }

  // Half an hour before each of the five; the sunrise and the night mark bring nothing up.
  let half = windows(30, 400)
  check(half?.open == false && half?.next == at(720), "show from 30: want it down until Dhuhr's, have \(String(describing: half))")
  check(
    half?.starts == [690, 810, 930, 1050, 1440 + 330, 1440 + 690, 1440 + 810, 1440 + 930, 1440 + 1050].map(at),
    "show from 30: starts, have \(String(describing: half?.starts))")
  check(windows(30, 690)?.open == true, "show from 30: up at the minute it begins")
  check(windows(30, 720)?.open == false, "show from 30: down once the prayer has come")
  // From the prayers' two hours apart: one card from Dhuhr's time on, through ʿIshāʾ.
  let two = windows(120, 610)
  check(
    two?.open == true && two?.starts.first == at(1440 + 240),
    "show from 120: one card to ʿIshāʾ, then Fajr's, have \(String(describing: two))")
  // All day is all day.
  let all = windows(0, 400)
  check(all?.open == true && all?.starts == [], "show from 0: up, and nothing to wait for")
}

// ── The device's calendar ─────────────────────────────────────────────────
//
// Every case above passes a Gregorian calendar. The widgets use the default,
// which must be Gregorian too whatever calendar the user has chosen: date
// keys are Gregorian, and `Calendar.current` on a Buddhist, Japanese or
// Islamic setting made today's key "2569-…", matching no payload day.

check(
  WallClock.localCalendar.identifier == .gregorian,
  "localCalendar: want gregorian, have \(WallClock.localCalendar.identifier)")
check(
  WallClock.localCalendar.timeZone == TimeZone.current,
  "localCalendar: want the device's zone, have \(WallClock.localCalendar.timeZone)")
do {
  // 2026-09-28 12:00 UTC is 2026-09-28 in any zone within ±11 hours.
  let noon = Date(timeIntervalSince1970: 1_790_596_800)
  let key = WallClock.dateKey(noon)
  check(
    key.hasPrefix("2026-09-2"),
    "dateKey with the default calendar: want a Gregorian 2026 key, have \(key)")
  var buddhist = Calendar(identifier: .buddhist)
  buddhist.timeZone = TimeZone(identifier: "UTC")!
  // The failure this guards against, shown to exist: a non-Gregorian
  // calendar does write a different year.
  check(
    WallClock.dateKey(noon, calendar: buddhist).hasPrefix("2569-"),
    "dateKey on a Buddhist calendar: want 2569-…, have \(WallClock.dateKey(noon, calendar: buddhist))")
}

// ── Verdict ───────────────────────────────────────────────────────────────

if failures.isEmpty {
  print("widget contract (Swift): \(checked) checks passed")
  exit(0)
}
print("widget contract (Swift): \(failures.count) of \(checked) checks FAILED")
for f in failures { print("  ✗ \(f)") }
exit(1)
