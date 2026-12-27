// What the widgets of the iPhone and the Mac will show, and when, worked out by
// the extension's own code from a payload of three days in Stockholm:
// 24 to 26 December 2026, Sunrise and the First Third turned on.
import Foundation

var failed = 0
func check(_ ok: Bool, _ what: String) {
  print(ok ? "  ✓ \(what)" : "  ✗ \(what)")
  if !ok { failed += 1 }
}

let cal = WallClock.localCalendar
func at(_ day: Int, _ hm: String) -> Date {
  let p = hm.split(separator: ":").map { Int($0)! }
  return cal.date(from: DateComponents(year: 2026, month: 12, day: day, hour: p[0], minute: p[1]))!
}
func hm(_ d: Date) -> String {
  let c = cal.dateComponents([.day, .hour, .minute], from: d)
  return String(format: "%d %02d:%02d", c.day!, c.hour!, c.minute!)
}
func row(_ key: String, _ time: String) -> String { "{\"key\":\"\(key)\",\"time\":\"\(time)\",\"abbr\":\"\(key)\"}" }
func day(_ d: Int, _ fajr: String) -> String {
  let rows = [row("Fajr", fajr), row("Dhuhr", "11:53"), row("Asr", "12:48"), row("Maghrib", "14:57"), row("Isha", "17:15")]
  return "{\"dateKey\":\"2026-12-\(d)\",\"dayLabel\":\"Day \(d)\",\"rows\":[\(rows.joined(separator: ","))],"
    + "\"sunriseRow\":\(row("Sunrise", "08:38")),\"extraRows\":[\(row("Firstthird", "19:59"))]}"
}
func today(_ d: Int, _ status: String) -> String {
  let names = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]
  let prayers = names.map { "{\"key\":\"\($0)\",\"name\":\"\($0)\",\"time\":\"00:00\",\"status\":\(status),\"due\":true}" }
  return "{\"dateKey\":\"2026-12-\(d)\",\"logged\":5,\"loggable\":5,\"owed\":0,\"prayers\":[\(prayers.joined(separator: ","))]}"
}
func payload(since: Int = 0) -> WidgetPayload {
  let days = [day(24, "06:03"), day(25, "06:04"), day(26, "06:05")]
  let first = [row("Fajr", "06:03"), row("Dhuhr", "11:53"), row("Asr", "12:48"), row("Maghrib", "14:57"), row("Isha", "17:15")]
  let json = "{\"dayLabel\":\"Day 24\",\"rows\":[\(first.joined(separator: ","))],\"sunriseRow\":\(row("Sunrise", "08:38")),"
    + "\"extraRows\":[\(row("Firstthird", "19:59"))],\"sinceAdhanMinutes\":\(since),"
    + "\"today\":\(today(24, "\"on-time\"")),\"days\":[\(days.joined(separator: ","))]}"
  return try! JSONDecoder().decode(WidgetPayload.self, from: json.data(using: .utf8)!)
}

print("the prayer card")
do {
  let (entries, refresh) = Provider.timeline(payload: payload(), now: at(24, "05:00"))
  check(entries.map { hm($0.date) } == [
    "24 05:00", "24 06:03", "24 08:38", "24 11:53", "24 12:48", "24 14:57", "24 17:15", "24 19:59",
    "25 00:00", "25 06:04", "25 08:38", "25 11:53",
  ], "an entry at every event of the window and at each midnight, in order, and no more than twelve")
  check(entries.map { $0.dynamicNextName ?? "-" } == [
    "Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha", "Firstthird", "Fajr", "Fajr", "Sunrise", "Dhuhr", "Asr",
  ], "each names the next event, past Isha the morning's Fajr")
  check(zip(entries, entries.dropFirst()).allSatisfy { a, b in a.nextDate == b.date || hm(b.date) == "25 00:00" || hm(a.date) == "24 19:59" },
    "and counts down to that very event: at sunrise's card, to sunrise")
  check(hm(entries[1].nextDate!) == "24 08:38" && entries[1].dynamicNextName == "Sunrise", "between Fajr and sunrise the name and the count agree")
  check(entries[7].nextDate == at(25, "06:04"), "after the last event of the day: tomorrow's Fajr, at tomorrow's minute")
  check(entries[7].payload?.dayLabel == "Day 24" && entries[8].payload?.dayLabel == "Day 25", "the day turns at midnight")
  check(entries[7].payload?.today != nil && entries[8].payload?.today == nil, "today's ticks are not drawn under tomorrow")
  check(hm(refresh) == "25 13:53", "asked again two hours after the last")
}
do {
  let (entries, refresh) = Provider.timeline(payload: payload(), now: at(27, "09:00"))
  check(entries.count == 1 && entries[0].payload == nil, "past the last day: an empty card that says to open the app, not an old day")
  check(hm(refresh) == "27 10:00", "and it asks again within the hour")
  let last = Provider.timeline(payload: payload(), now: at(26, "23:00")).entries
  check(last.count == 1 && last[0].payload?.dayLabel == "Day 26" && last[0].dynamicNextName == nil, "the last evening is still the last day's")
  check(Provider.timeline(payload: nil, now: at(24, "05:00")).entries.map { $0.payload == nil } == [true], "nothing stored: one empty entry")
}
do {
  let entries = Provider.timeline(payload: payload(since: 20), now: at(24, "11:00")).entries
  let dhuhr = entries.first { hm($0.date) == "24 11:53" }
  check(dhuhr?.since?.name == "Dhuhr" && hm(dhuhr!.since!.end) == "24 12:13", "since the adhan: counts up from Dhuhr for the minutes asked")
  check(entries.contains { hm($0.date) == "24 12:13" && $0.since == nil && $0.dynamicNextName == "Asr" }, "and turns back to counting down when they are over")
  check(entries.allSatisfy { $0.since?.name != "Sunrise" }, "never from sunrise")
}

print("the prayer card of an app not opened for thirty-five days")
do {
  let cases = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))) as! [String: [[String: Any]]]
  let c = cases["Europe/Stockholm"]![0]
  func stored(_ further: Any?) -> String {
    var o: [String: Any] = ["schemaVersion": 2, "language": "sv", "locationName": "Here", "days": c["days"]!, "practice": ["streak": 40, "days": []]]
    o["further"] = further
    return String(data: try! JSONSerialization.data(withJSONObject: o), encoding: .utf8)!
  }
  let now = cal.date(from: DateComponents(year: 2027, month: 3, day: 30, hour: 12))!
  // The place is not in the stored payload but in a file beside it (security
  // review, Dec 2026). None here until the last checks, and never this Mac's own.
  FurtherDays.keptFile = nil
  func card(_ json: String) -> WidgetPayload? {
    let p = try! JSONDecoder().decode(WidgetContract.Payload.self, from: Data(json.utf8))
    let on = FurtherDays.payload(p, FurtherDays.of(json), today: "2027-03-30")
    return WidgetPayloadV1.data(from: on, todayKey: "2027-03-30", nowMinutes: 720).flatMap { try? JSONDecoder().decode(WidgetPayload.self, from: $0) }
  }
  let want = (c["after"] as! [String]).first { $0.hasPrefix("2027-03-30") }!
  let asr = Int(want.components(separatedBy: "Asr=")[1].split(separator: " ")[0])!
  let entries = Provider.timeline(payload: card(stored(c["further"])), now: now).entries
  check(entries.count == 12 && entries.allSatisfy { $0.payload != nil }, "its times are drawn, two days of them at once")
  check(entries[0].payload?.rows[2].at == asr, "and they are the app's own for that day")
  check(entries[0].payload?.dayLabel == "tis 30 mars", "under its date, in the app's language")
  check(entries[0].payload?.practice == nil, "with no streak of a month ago")
  check(Provider.timeline(payload: card(stored(nil)), now: now).entries.map { $0.payload == nil } == [true], "without a method on this side: it asks for the app, as before")
  let kept = FileManager.default.temporaryDirectory.appendingPathComponent("widget-further-\(ProcessInfo.processInfo.processIdentifier).json")
  try! JSONSerialization.data(withJSONObject: c["further"]!).write(to: kept)
  FurtherDays.keptFile = kept
  check(!stored(nil).contains("\"lat\"") && !stored(nil).contains("further"), "the payload as the app stores it has no place in it")
  check(Provider.timeline(payload: card(stored(nil)), now: now).entries.first?.payload?.rows[2].at == asr, "the place kept in its own file: the same times")
  try? FileManager.default.removeItem(at: kept)
  check(Provider.timeline(payload: card(stored(nil)), now: now).entries.map { $0.payload == nil } == [true], "the file gone, as after a restore: it asks for the app")
  FurtherDays.keptFile = nil
}

print("the Log's card")
do {
  let p = payload()
  let same = logToday(p, at: at(24, "20:00"))
  check(same?.today.logged == 5 && same?.day == nil, "on the block's own day: as the app wrote it")
  let next = logToday(p, at: at(25, "07:00"))
  check(next?.today.dateKey == "2026-12-25" && next?.today.logged == 0, "the day after, without the app: the new day, nothing logged")
  check(next?.today.prayers.map(\.time) == ["06:04", "11:53", "12:48", "14:57", "17:15"], "with that day's own times")
  check(next?.today.prayers.allSatisfy { $0.status == nil && $0.due == false } == true, "and none of them marked or offered yet")
  check(logToday(p, at: at(28, "07:00")) == nil, "a day the payload has not: nothing, rather than an old day to tap on")
  let block = next!.today
  let dhuhr = block.prayers[1]
  check(!logIsDue(dhuhr, in: block, at: at(25, "11:52")) && logIsDue(dhuhr, in: block, at: at(25, "11:53")), "a prayer is offered from its own minute, whatever the payload said")
  let entries = LogTodayProvider().timeline(payload: p, now: at(25, "07:00"), calendar: cal)
  check(entries.entries.map { hm($0.date) } == ["25 07:00", "25 08:38", "25 11:53", "25 12:48", "25 14:57", "25 17:15", "25 19:59"], "an entry at each event left of the day")
  check(entries.entries.allSatisfy { $0.today?.dateKey == "2026-12-25" }, "every one of the new day")
  check(hm(entries.refresh) == "26 00:01", "and again just after midnight")
}

print(failed == 0 ? "widgets (Swift): all right" : "widgets (Swift): \(failed) wrong")
exit(failed == 0 ? 0 : 1)
