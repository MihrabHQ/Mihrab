import SwiftUI
import WidgetKit
import AppIntents
import os

/// Which App Group to read through. Must stay in lockstep with
/// MihrabAppGroup.m, which is the same rule on the app's side of the group —
/// if these two ever disagree, the widget quietly renders an empty card.
///
/// iOS keeps the plain identifier it has always used. Mac Catalyst takes the
/// Team-ID-prefixed form: with the plain one this extension faulted on every
/// preferences read under chronod, and with the prefixed one it does not.
/// MihrabAppGroup.m carries the evidence, and is honest about the part of it
/// that is still unexplained.
///
/// Worth remembering if this ever regresses: `UserDefaults(suiteName:)`
/// returns a live-looking object for a group the process is not entitled to
/// and silently drops every write, so nil is not the test — round-tripping a
/// value is.
///
/// Module-internal rather than file-private: there is more than one widget
/// kind in this extension now, and every one of them reads the same payload
/// out of the same group. Two copies of an App Group identifier is exactly
/// the bug this file's own comment warns about.
#if targetEnvironment(macCatalyst)
let kSuite = "GAW23HT439.group.com.prayerapp"
#else
let kSuite = "group.com.prayerapp"
#endif
let kKey = "prayer_widget_payload_v1"

/// Payload v2, the widget contract (docs/rewrite-plan.md, Phase 1). Since
/// step 1.7 the app writes it alone and removes v1; see
/// `loadStoredWidgetPayload`.
let kKeyV2 = "prayer_widget_payload_v2"

/// The payload every widget in this extension draws from.
///
/// When the app wrote payload v2 and it reads, it is turned into the v1 JSON
/// `WidgetPayload` has always decoded (`WidgetPayloadV1`), for this moment:
/// the text written here from the payload's clock, "today" and "next"
/// decided now rather than when the app last ran. Otherwise — an older app,
/// or the app's fallback when v2 could not be built, which also removes it —
/// v1 is read exactly as written, as it always was.
///
/// `goneOn`: for the prayer card, with the days after the app's own once those
/// run low (FurtherDays.swift). The other cards say what the app knew, and ask
/// for it once its days have run out (`payloadHasExpired`).
func loadStoredWidgetPayload(now: Date = Date(), goneOn: Bool = false) -> WidgetPayload? {
  let defaults = UserDefaults(suiteName: kSuite)
  if let v2 = defaults?.string(forKey: kKeyV2), !v2.isEmpty,
     let p = adaptedPayloads.payload(
       v2: v2, todayKey: WallClock.dateKey(now), nowMinutes: WallClock.minutes(of: now), goneOn: goneOn) {
    return p
  }
  guard let json = defaults?.string(forKey: kKey),
        let data = json.data(using: .utf8)
  else { return nil }
  return try? JSONDecoder().decode(WidgetPayload.self, from: data)
}

private let widgetPayloadLog = Logger(subsystem: "com.hassan.prayerapp.widget", category: "payload")

/// The v2 payload adapted for one minute, kept for the rest of it.
///
/// Adapting is three passes — decode v2, write the v1 JSON, decode that — and
/// six widget kinds each ask for the payload at every timeline entry they
/// build, in an extension WidgetKit kills for CPU. The answer depends only on
/// the stored payload, the day and the minute, so that is the key.
///
/// A payload that does not adapt is logged once rather than on every read:
/// until this, a v2 that never adapted fell back to v1 in silence.
private final class AdaptedPayloadCache: @unchecked Sendable {
  private let lock = NSLock()
  private var key: (v2: String, todayKey: String, nowMinutes: Int, goneOn: Bool)?
  private var value: WidgetPayload?
  private var reportedV2: String?

  func payload(v2: String, todayKey: String, nowMinutes: Int, goneOn: Bool) -> WidgetPayload? {
    lock.lock()
    defer { lock.unlock() }
    if let k = key, k.nowMinutes == nowMinutes, k.todayKey == todayKey, k.goneOn == goneOn, k.v2 == v2 {
      return value
    }
    let adapted = Self.adapt(v2, todayKey: todayKey, nowMinutes: nowMinutes, goneOn: goneOn)
    key = (v2, todayKey, nowMinutes, goneOn)
    value = adapted
    if adapted == nil, reportedV2 != v2 {
      reportedV2 = v2
      widgetPayloadLog.error("payload v2 (\(v2.count) bytes) could not be adapted; drawing from v1 if there is one")
    }
    return adapted
  }

  private static func adapt(_ v2: String, todayKey: String, nowMinutes: Int, goneOn: Bool) -> WidgetPayload? {
    guard let raw = v2.data(using: .utf8),
          let stored = try? JSONDecoder().decode(WidgetContract.Payload.self, from: raw),
          case let contract = goneOn ? FurtherDays.payload(stored, FurtherDays.of(v2), today: todayKey) : stored,
          let data = WidgetPayloadV1.data(from: contract, todayKey: todayKey, nowMinutes: nowMinutes)
    else { return nil }
    return try? JSONDecoder().decode(WidgetPayload.self, from: data)
  }
}

private let adaptedPayloads = AdaptedPayloadCache()

/// The language Mihrab itself is set to, written beside the payload.
///
/// Not read out of the payload: the JSON runs to a hundred kilobytes and
/// every widget kind would decode all of it to find one string, on every
/// timeline entry. The app writes this key at the same moment it writes the
/// payload, so the two can never disagree.
let kLanguageKey = "prayer_widget_language"

/// Which `.lproj` in this bundle that language wants.
///
/// The app's own tags are the short ISO ones — `sv`, `ar`, `zh` — because
/// that is what i18next hands out. Two need translating: a regional tag like
/// `sv-SE` is trimmed to its language, and `zh` becomes `zh-Hans`, which is
/// what iOS calls the script the app actually ships. Returns nil when nothing
/// has been written yet, which is every widget placed before the app has run
/// once, and means "use the phone's".
private func mihrabLocalizationTag() -> String? {
  guard let raw = UserDefaults(suiteName: kSuite)?.string(forKey: kLanguageKey)?
          .trimmingCharacters(in: .whitespacesAndNewlines),
        !raw.isEmpty
  else { return nil }
  if raw.hasPrefix("zh") { return "zh-Hans" }
  let language = raw.split(separator: "-").first.map(String.init) ?? raw
  return language.isEmpty ? nil : language
}

/// The locale the widget's text should be resolved in.
///
/// This is the app's language, not the phone's, and the difference is the
/// whole point: Mihrab has its own language setting, and the moment someone
/// uses it the payload arrives in one language while every label the widget
/// draws itself would come out in another. One card, two languages. Set it
/// once per widget configuration with `.environment(\.locale, ...)` and every
/// `Text("some_key")` below resolves against it.
func mihrabLocale() -> Locale {
  guard let tag = mihrabLocalizationTag() else { return Locale.current }
  return Locale(identifier: tag)
}

/// The string table for that language.
///
/// Falls back to the main bundle — and so to the phone's language, and then
/// to English — whenever the tag names a localization this build does not
/// carry. A widget in the wrong language is a disappointment; a widget
/// showing `widget_next_label` is a bug report.
private func mihrabStringsBundle() -> Bundle {
  guard let tag = mihrabLocalizationTag(),
        let path = Bundle.main.path(forResource: tag, ofType: "lproj"),
        let bundle = Bundle(path: path)
  else { return .main }
  return bundle
}

// ── WHY EVERY LABEL BELOW IS RESOLVED HERE AND NOT BY SwiftUI ─────────
//
// `Text("widget_next_label")` is the obvious spelling and it was costing
// more than everything else this extension does put together.
//
// Measured 2026-08-30 on the shipped 2.13.6 build, launching the app to
// force one refresh: the extension burned 10.46s of CPU in 13 seconds,
// against 0.00s over 10s idle. WidgetKit kills an extension that holds
// 80% for 20 seconds, so a single ordinary refresh sat at four fifths of
// the way to being killed — and a second render inside that window, which
// is all a button press is, finished the job. That is the blank widget,
// and repeated, the widget that disappears. Five CPU-kill reports on this
// machine, spanning 2.10.1 to 2.13.6, all the same stack.
//
// `sample` on the extension mid-burn: 4004 of 4262 samples in
//
//   renderUntilStable → AccessibilityNodeAttachment.init
//     → AccessibilityText.init → Text.resolveAttributedString
//       → LocalizedStringKey.resolve
//         → -[NSBundle localizedAttributedStringForKey:value:table:localization:]
//           → _copyStringTable → _loadStringsFromData → parse 13 KB of plist
//
// Note the `localization:` on that selector. Every widget here sets
// `.environment(\.locale, mihrabLocale())` so labels follow MIHRAB's
// language rather than the system's — right for someone whose phone is in
// English and app in Arabic, and the reason the setting exists. But a
// locale that differs from the bundle's own pushes SwiftUI off NSBundle's
// cached lookup onto the localization-qualified one, which re-reads and
// re-parses the .strings file. Per label. Per render pass — and
// `renderUntilStable` renders until the output stops changing. Then again
// to build each accessibility label, which is the caller in that stack.
//
// So: resolve once, hand SwiftUI a String, and there is nothing left for
// it to look up. `widgetString` goes through `localizedString(forKey:...)`,
// which IS the cached path, and the memo below means even that happens
// once per key per process. The language behaviour is unchanged — same
// bundle, same tag — only the price is.
//
// The rule this earns: in a widget, `Text("literal")` is a filesystem
// read, not a constant.

/// Resolved strings, keyed by localization tag and key.
///
/// Providers run off the main thread and views run on it, so this really
/// is shared. A lock around a dictionary is the cheap side of the trade by
/// several orders of magnitude — the alternative is the plist parse above.
///
/// Keyed by tag, not just key, because the app's language can change while
/// this process is still alive and a memo that ignored that would keep
/// serving the old language until the extension happened to be relaunched.
private nonisolated(unsafe) var widgetStringMemo: [String: String] = [:]
private let widgetStringMemoLock = NSLock()

/// A localized string for the lines SwiftUI cannot look up on its own.
///
/// `Text("key")` resolves through `LocalizedStringKey` and needs nothing from
/// here. This is for the rest: text that is built before it is displayed, and
/// the plurals, whose `.stringsdict` entries only resolve once a count has
/// been substituted in.
func widgetString(_ key: String, _ args: CVarArg...) -> String {
  guard args.isEmpty else {
    // Formatted strings are not memoised: the arguments are the point, and
    // they differ every time. These are few and none of them are on the
    // render path that the note above is about.
    let format = mihrabStringsBundle().localizedString(forKey: key, value: nil, table: nil)
    return String(format: format, locale: mihrabLocale(), arguments: args)
  }
  let memoKey = "\(mihrabLocalizationTag() ?? "")\u{0}\(key)"
  widgetStringMemoLock.lock()
  defer { widgetStringMemoLock.unlock() }
  if let hit = widgetStringMemo[memoKey] { return hit }
  let resolved = mihrabStringsBundle().localizedString(forKey: key, value: nil, table: nil)
  widgetStringMemo[memoKey] = resolved
  return resolved
}

/// A label, resolved here rather than by SwiftUI. See the note above.
///
/// `Text(verbatim:)` is what makes it stick: `Text(someString)` would pick
/// the `StringProtocol` overload and be verbatim anyway, but saying so is
/// the difference between a property of this call and a property of Swift's
/// overload resolution, and the next person to edit this line should not
/// have to know which.
func widgetText(_ key: String) -> Text {
  Text(verbatim: widgetString(key))
}

/// A widget's name for the iOS gallery.
///
/// The shared names read "Mihrab · Prayer times" because Android's picker
/// lists every app's widgets in one flat list and a widget there has to say
/// whose it is. iOS groups them under the app already, so the prefix would be
/// said twice on the same screen. Everything after the separator is the name
/// this platform wants.
func widgetGalleryName(_ key: String) -> String {
  let full = widgetString(key)
  guard let separator = full.range(of: " · ") else { return full }
  return String(full[separator.upperBound...])
}

/// Has this payload's schedule run out?
///
/// The payload is only ever written from the foreground — there is no
/// background refresh on any platform — so it describes a window that
/// eventually ends. On a phone that is invisible; a Mac app installed from
/// Homebrew can sit unopened for weeks, which is where the blank-widget bug
/// was reported (see the long note in the Prayer Times timeline).
///
/// Every widget kind in this extension needs this, and for different reasons:
/// Log Today would otherwise offer a month-old day's prayers as today's and
/// queue a write against that date; Hijri Date would state the wrong date,
/// which is the only way that widget can be wrong; Streak would claim a
/// streak that stopped weeks ago; and Tasbih's "Today" would be some other
/// day's total. A schedule that has run out is worth no more than no
/// schedule, and the empty state names the one thing that fixes it.
///
/// True when there is no `days[]` at all, because a payload from a build
/// older than the multi-day window cannot be checked and is by now certainly
/// older than this problem.
func payloadHasExpired(
  _ p: WidgetPayload, now: Date = Date(), calendar: Calendar = WallClock.localCalendar
) -> Bool {
  guard let days = p.days, !days.isEmpty else { return true }
  let today = WallClock.dateKey(now, calendar: calendar)
  // Lexicographic works on yyyy-MM-dd and avoids parsing 30 dates to answer
  // "is any of them today or later".
  return !days.contains { $0.dateKey >= today }
}
private let kHighlightDynamicKey = "widget_highlight_dynamic"
private let kHighlightIdKey = "widget_highlight_id"
private let kHighlightHexKey = "widget_highlight_hex"
private let kWidgetTintedKey = "widget_tinted_surfaces"

// The extension's palette. Module-internal for the same reason as the App
// Group keys above — every widget kind in here has to look like the same app.
let widgetBg = Color(red: 28 / 255, green: 28 / 255, blue: 30 / 255).opacity(0.88)
let widgetText = Color(red: 232 / 255, green: 234 / 255, blue: 237 / 255)
let widgetMuted = Color(red: 154 / 255, green: 160 / 255, blue: 166 / 255)
let widgetHighlightDefault = Color(red: 107 / 255, green: 201 / 255, blue: 138 / 255)

private extension Color {
  init?(hexRGB: String) {
    var s = hexRGB.trimmingCharacters(in: .whitespaces)
    guard s.hasPrefix("#") else { return nil }
    s.removeFirst()
    guard s.count == 6, let n = UInt32(s, radix: 16) else { return nil }
    let r = Double((n >> 16) & 0xFF) / 255
    let g = Double((n >> 8) & 0xFF) / 255
    let b = Double(n & 0xFF) / 255
    self.init(red: r, green: g, blue: b)
  }
}

private func presetHighlightColor(_ id: String) -> Color {
  switch id.lowercased() {
  case "teal":  return Color(red: 78 / 255, green: 201 / 255, blue: 176 / 255)
  case "blue":  return Color(red: 107 / 255, green: 163 / 255, blue: 245 / 255)
  case "amber": return Color(red: 229 / 255, green: 192 / 255, blue: 123 / 255)
  default:      return widgetHighlightDefault
  }
}

private let kSkyScheduleKey = "widget_sky_schedule"

/// The app's Sky theme on the widgets, when it is on.
///
/// JS writes the whole day ahead (`widgetSkySchedule`,
/// src/widget/widgetSkySchedule.ts): `[[minuteOfDay, "#RRGGBB" card,
/// "#RRGGBB" accent], …]`, in order from the day's first minute. A
/// timeline entry takes the segment in force at its own minute — the
/// night's ink at Isha, the dawn's at Fajr — so the card is the hour's
/// whether or not the app has been open since. One day stands for the
/// days after it: the times move a few minutes a day, which the sky
/// cannot show, and the next open of the app writes the day it is on.
enum WidgetSky {
  struct Segment { let minute: Int; let bg: Color; let accent: Color }
  private static var cachedJSON: String?
  private static var cached: [Segment] = []

  private static func parse(_ json: String) -> [Segment] {
    guard let data = json.data(using: .utf8),
          let arr = try? JSONSerialization.jsonObject(with: data) as? [[Any]] else { return [] }
    var out: [Segment] = []
    for seg in arr {
      guard seg.count >= 3,
            let minute = seg[0] as? Int, minute >= 0,
            let bgHex = seg[1] as? String, let bg = Color(hexRGB: bgHex),
            let accentHex = seg[2] as? String, let accent = Color(hexRGB: accentHex) else { continue }
      out.append(Segment(minute: minute, bg: bg, accent: accent))
    }
    return out
  }

  /// The day's segments, or none: the theme is off, or nothing was written.
  static func schedule() -> [Segment] {
    let json = UserDefaults(suiteName: kSuite)?.string(forKey: kSkyScheduleKey) ?? ""
    if json.isEmpty { return [] }
    if json != cachedJSON {
      cached = parse(json)
      cachedJSON = json
    }
    return cached
  }

  /// The card and the accent at `date`'s minute of the local day; before the
  /// first segment's minute the day's last holds, as the night does across
  /// midnight. Nil when the theme is off.
  static func colors(at date: Date) -> (bg: Color, accent: Color)? {
    let s = schedule()
    guard !s.isEmpty else { return nil }
    let cal = WallClock.localCalendar
    let minute = cal.component(.hour, from: date) * 60 + cal.component(.minute, from: date)
    var hit = s[s.count - 1]
    for seg in s {
      if seg.minute <= minute { hit = seg } else { break }
    }
    return (hit.bg, hit.accent)
  }
}

/// The accent, for the moment `at` — a timeline entry's own date, since
/// WidgetKit draws every entry when the timeline is handed over, not when
/// the entry comes up; `Date()` for a view with no entry in reach.
func resolvedWidgetHighlightColor(at date: Date = Date()) -> Color {
  if let sky = WidgetSky.colors(at: date) { return sky.accent }
  let def = UserDefaults(suiteName: kSuite)
  if def?.bool(forKey: kHighlightDynamicKey) == true { return Color.accentColor }
  let id = def?.string(forKey: kHighlightIdKey) ?? "green"
  if id.lowercased() == "custom" {
    let hex = def?.string(forKey: kHighlightHexKey) ?? "#6BC98A"
    return Color(hexRGB: hex) ?? widgetHighlightDefault
  }
  return presetHighlightColor(id)
}

/// The accent as raw sRGB components — the tint needs numbers to mix, which
/// a `Color` does not hand back. Mirrors `resolvedWidgetHighlightColor`.
private func rgbFromHex(_ hex: String) -> (Double, Double, Double)? {
  var s = hex.trimmingCharacters(in: .whitespaces)
  guard s.hasPrefix("#") else { return nil }
  s.removeFirst()
  guard s.count == 6, let n = UInt32(s, radix: 16) else { return nil }
  return (
    Double((n >> 16) & 0xFF) / 255,
    Double((n >> 8) & 0xFF) / 255,
    Double(n & 0xFF) / 255
  )
}

private func resolvedHighlightRGB() -> (Double, Double, Double) {
  let fallback = (107.0 / 255, 201.0 / 255, 138.0 / 255) // widgetHighlightDefault
  let def = UserDefaults(suiteName: kSuite)
  if def?.bool(forKey: kHighlightDynamicKey) == true { return fallback }
  let id = (def?.string(forKey: kHighlightIdKey) ?? "green").lowercased()
  if id == "custom" {
    let hex = def?.string(forKey: kHighlightHexKey) ?? "#6BC98A"
    return rgbFromHex(hex) ?? fallback
  }
  switch id {
  case "teal": return (78.0 / 255, 201.0 / 255, 176.0 / 255)
  case "blue": return (107.0 / 255, 163.0 / 255, 245.0 / 255)
  case "amber": return (229.0 / 255, 192.0 / 255, 123.0 / 255)
  default: return fallback
  }
}

/// The widget card's background — neutral by default, washed toward the
/// accent when "Tinted surfaces" is on, so the widget matches the app's
/// tinted chrome. The card carries light text, so the wash is modest and the
/// card stays dark enough to hold it. Called at render time, so a change to
/// the setting takes effect on the next timeline reload.
func resolvedWidgetBackground(at date: Date = Date()) -> Color {
  // The Sky theme: the hour's own card, at the card's usual opacity.
  if let sky = WidgetSky.colors(at: date) { return sky.bg.opacity(0.88) }
  let def = UserDefaults(suiteName: kSuite)
  guard def?.bool(forKey: kWidgetTintedKey) == true else { return widgetBg }
  let (hr, hg, hb) = resolvedHighlightRGB()
  let t = 0.24
  let br = 28.0 / 255, bg = 28.0 / 255, bb = 30.0 / 255
  return Color(
    red: br + (hr - br) * t,
    green: bg + (hg - bg) * t,
    blue: bb + (hb - bb) * t
  ).opacity(0.88)
}

/// A time on the calendar day of `reference`, from its minutes after that
/// day's midnight — 1440 and past for the night after it.
///
/// Every renderer places a time by this (docs/rewrite-plan.md, step 1.7):
/// the minutes come from payload v2 through the adapter, so nothing here
/// parses the "HH:mm" text back. The local Gregorian calendar, whatever the
/// device's own calendar is set to (`WallClock.localCalendar`).
func widgetDate(minutes: Int?, on reference: Date) -> Date? {
  guard let minutes else { return nil }
  let cal = WallClock.localCalendar
  return WallClock.date(dateKey: WallClock.dateKey(reference, calendar: cal), minutes: minutes, calendar: cal)
}

extension WidgetPayload {
  /// The Hijri date for an entry drawn at `when`, on the day this payload
  /// was adapted for: `hijri`, or the night's once `when` has reached
  /// Maghrib and the reader set the date to change then. With no
  /// `hijriNightAt` — the setting off, Maghrib already past when the
  /// payload was adapted (`hijri` is then the night's already), or a day
  /// with no Maghrib — this is `hijri` at every hour.
  func hijri(at when: Date) -> Hijri? {
    guard let at = hijriNightAt, let turn = widgetDate(minutes: at, on: when), when >= turn
    else { return hijri }
    return hijriNight
  }
}

extension WidgetPayload.Row {
  /// Minutes after the row's day's midnight: the adapter's, from payload v2.
  /// A v1 payload the app wrote before step 1.7 carries none, until the app
  /// next runs and replaces it; its `time` is read once, here — the one
  /// place left that parses a time, and only for that payload.
  var at: Int? { minutes ?? WallClock.minutes(fromHHmm: time) }
}

extension WidgetPayload.TodayPrayer {
  /// As `Row.at`.
  var at: Int? { minutes ?? WallClock.minutes(fromHHmm: time) }
}

/// Everything on one day the countdown may aim at: the five salāh, plus
/// Sunrise and the night marks when the user has turned them on.
///
/// They are in the payload only BECAUSE they are enabled, so their presence
/// is the toggle. A countdown that skipped them was a card disagreeing with
/// a setting the user had just changed — the list showed the Last Third and
/// then counted past it to Fajr.
func widgetEvents(
  rows: [WidgetPayload.Row],
  sunriseRow: WidgetPayload.Row?,
  extraRows: [WidgetPayload.Row]?
) -> [WidgetPayload.Row] {
  var out = rows
  if let sr = sunriseRow { out.append(sr) }
  out.append(contentsOf: extraRows ?? [])
  return out
}

/// The next event after `date` by the CLOCK, not by list order.
///
/// Display order is not chronological: Sunrise and the night marks come after
/// the prayers in the payload, and Islamic Midnight and the Last Third are the
/// date's own small hours, listed under its Isha. Walking the list and
/// taking the first future entry answered "Isha" at nine o'clock with the
/// First Third half an hour away.
private func computeDynamicNext(
  after date: Date,
  rows: [WidgetPayload.Row],
  calendar: Calendar
) -> (key: String, name: String, time: String)? {
  let currentMinutes = calendar.component(.hour, from: date) * 60
    + calendar.component(.minute, from: date)
  let dated = rows.compactMap { row -> (Int, WidgetPayload.Row)? in
    guard let at = row.at else { return nil }
    return (at, row)
  }
  if let next = dated.filter({ $0.0 > currentMinutes }).min(by: { $0.0 < $1.0 }) {
    return (next.1.key, next.1.abbr ?? next.1.key, next.1.text)
  }
  // Everything is in the past for today's wall clock — the JS layer has
  // already rolled the payload over to tomorrow's data (which it does after
  // Isha), so the earliest event of that day is the next one.
  if let first = dated.min(by: { $0.0 < $1.0 }) {
    return (first.1.key, first.1.abbr ?? first.1.key, first.1.text)
  }
  return nil
}

struct WidgetPayload: Codable {
  let dayLabel: String
  let rows: [Row]
  /// Sunrise row sent separately by the JS layer because Sunrise isn't
  /// a salāh. The medium and large widget views splice it in at display
  /// slot 1 (between Fajr and Dhuhr) so the visible order matches
  /// Android's [Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha].
  let sunriseRow: Row?
  /// The night marks — First Third / Islamic Midnight / the Last Third —
  /// for the day being shown. Absent unless the user turned them on, so
  /// their presence IS the toggle, and the countdown aims at them like
  /// anything else: a toggle that means "remind me about the Last Third"
  /// means this card counts down to it too.
  var extraRows: [Row]? = nil
  let nextKey: String?
  let nextPrayerName: String?
  let nextPrayerTime: String?
  /// `nextPrayerTime` written for a human — issue #18. See `Row.display`.
  var nextPrayerDisplay: String? = nil
  let locationName: String?
  /// Seasonal treatment flags — task #67. Optional because older app
  /// versions push payloads without this field; absent treats as
  /// all-false.
  let seasonal: SeasonalFlags?
  /// Multi-day schedule (index 0 = today). When present, the timeline
  /// provider builds entries spanning every supplied day, each rendering
  /// that day's own times — so the widget rolls onto the correct day on its
  /// own and never goes stale ~24h after the app was last opened. Optional:
  /// when absent the provider falls back to the legacy single-day timeline.
  let days: [Day]?
  /// Issue #111: minutes the card counts up from a prayer that has just come
  /// in (nil or 0: off). The contract's `sinceAdhanMinutes`.
  var sinceAdhanMinutes: Int? = nil
  struct Row: Codable {
    let key: String
    /// 24-hour `HH:mm`, read (through `at`) only when `minutes` is absent —
    /// a v1 stored by a build before step 1.7. Draw `text`.
    let time: String
    /// The same instant written the way the user reads a clock (issue #18).
    /// Absent in payloads from app builds that predate the setting, which
    /// is what `text` falls back for.
    var display: String? = nil
    /// Minutes after the row's day's midnight, written by the v2 adapter —
    /// what every renderer places the time by (step 1.7). Read `at`.
    var minutes: Int? = nil
    let abbr: String?
    /// The full localized label ("Islamic Midnight"). Only the night rows
    /// use it — a five-letter abbreviation is right in a six-column strip
    /// and wrong on a full-width row that has the space to say the thing.
    var name: String? = nil

    /// What to put on screen. Never feed this to a parser.
    var text: String { display ?? time }
  }
  struct Day: Codable {
    /// Local calendar date these times apply to (yyyy-MM-dd).
    let dateKey: String
    let dayLabel: String
    let rows: [Row]
    let sunriseRow: Row?
    /// The night marks, when the user has turned them on. Targets of the
    /// countdown like anything else — the JS side stopped stripping them
    /// out of their own answer when `nightCanBeNext` was retired.
    var extraRows: [Row]? = nil
  }
  struct SeasonalFlags: Codable {
    let jumuah: Bool
    let ramadan: Bool
    let eid: String?
  }

  // ── The blocks beyond prayer times ─────────────────────────────────
  //
  // Every one of these is OPTIONAL, and absent has to mean "the app has
  // not told us" — never zero. A `practice` block missing and a practice
  // block full of zeroes look identical on a home screen and mean
  // opposite things: one is "we don't know yet", the other is "you have
  // prayed nothing". Views draw the section only when the block is there.
  //
  // They also arrive absent from any app version older than this one, so
  // the same rule is what makes the payload backward-compatible.

  let practice: Practice?
  let today: Today?
  let reading: Reading?
  let hijri: Hijri?
  let tasbih: Tasbih?
  /// When the reader set the Hijri date to change at Maghrib, and Maghrib
  /// is still ahead today: the date from `hijriNightAt` (minutes after
  /// today's midnight) until midnight. A timeline is drawn ahead of time,
  /// so the evening's entries need the evening's date — `hijri(at:)`.
  /// `hijriNightAt` without `hijriNight`: no date is known for the night.
  /// Written by the v2 adapter only (`WidgetPayloadV1.hijriAt`).
  var hijriNight: Hijri? = nil
  var hijriNightAt: Int? = nil

  struct Practice: Codable {
    let streak: Int
    let bestStreak: Int
    let loggedToday: Int
    let owed: Int
    let sunnahRate: Double?
    let fastsThisMonth: Int
    let days: [PracticeDay]
    /// The first day the journal has a prayer entry for, yyyy-MM-dd.
    ///
    /// The grid needs it and cannot derive it: days with nothing recorded
    /// are omitted from `days`, so an absent square is either "before this
    /// user started logging" or "started, and never filled in" — opposite
    /// meanings, identical payload. Absent on older payloads, which simply
    /// draw no unaccounted marks.
    ///
    /// `var` with a default so the sample payloads the previews build keep
    /// their memberwise initialiser — they have no journal behind them and
    /// nothing to say about when one started.
    var since: String? = nil
  }

  /// Deliberately short keys — this is 98 of them and the whole payload
  /// is read on the main thread of a process with milliseconds to live.
  struct PracticeDay: Codable {
    /// yyyy-MM-dd
    let d: String
    /// Salāh prayed on time or late, 0…5. Superseded by `kw`; still decoded
    /// so a payload written before that field existed still draws.
    let k: Int
    /// The app's weighted score for the day, ×100 — on-time 100, late 70,
    /// qadha 45, missed 0. Optional: absent on older payloads. Scaled to an
    /// integer on purpose, because this field is not optional-typed on
    /// builds already in the field and a fraction would fail to decode.
    let kw: Int?
    /// Entries recorded that day, whatever they say.
    let l: Int?
    /// Something was missed and not made up.
    let m: Bool?
    /// A completed fast.
    let f: Bool?
    /// Sunnah units kept.
    let s: Int?
    /// The five prayers Fajr to Isha, a letter each: o on time, l late,
    /// m missed, q made up, - nothing. Absent on older payloads.
    let p: String?
  }

  struct Today: Codable {
    let dateKey: String
    let logged: Int
    let loggable: Int
    let owed: Int
    let prayers: [TodayPrayer]
    /// When logging is paused (T16), from the v2 adapter; absent when there
    /// are none. Read through `logPaused`, at draw time.
    var pauses: [WidgetContract.LogPause]? = nil
  }

  struct TodayPrayer: Codable {
    let key: String
    let name: String
    /// 24-hour `HH:mm`, read (through `at`) only when `minutes` is absent.
    /// Draw `text`.
    let time: String
    /// The same time, written the way the user reads a clock (issue #18).
    var display: String? = nil
    /// Minutes after midnight, from the v2 adapter. Read `at`.
    var minutes: Int? = nil
    /// on-time / late / missed / qadha, or nil when nothing is recorded.
    let status: String?
    let due: Bool

    /// What to put on screen.
    var text: String { display ?? time }
  }

  struct Reading: Codable {
    let surah: Int
    let surahName: String
    let ayah: Int
    let page: Int
    let juz: Int
    let pagesRead: Int
    let totalPages: Int
    let bookmarks: Int
    let lastReadAt: Double?
    /// "mushaf" or "translation" — which reader a tap opens. Resolved by the
    /// app, which is the only side that knows both what the user last had
    /// open and whether the mushaf is actually on disk. Optional because a
    /// payload written by an older build does not carry it.
    var mode: String? = nil
    /// False when the Quran has never been opened. Optional and defaulting to
    /// true so a payload from an older build still reads as "started" — the
    /// block only ever existed then when something HAD been read.
    var started: Bool? = nil
    /// Whether the mushaf pages are on disk. Only the invitation reads it:
    /// someone with no download is a tap away from the translation, which
    /// needs none, and promising them a page is how a widget sends someone
    /// to a download wall.
    var downloaded: Bool? = nil
    let khatmah: Khatmah?
  }

  struct Khatmah: Codable {
    let day: Int
    let targetDays: Int
    let pagesToday: Int
    let doneToday: Int
    let behindBy: Int
    /// Pages left unread behind the reader; absent in the ordinary case.
    let skipped: Int?
    let daysLeft: Int
  }

  struct Hijri: Codable {
    let day: Int
    let month: Int
    let year: Int
    let monthName: String
    let label: String
    let nextMonthName: String
    let nextMonthInDays: Int
  }

  struct Tasbih: Codable {
    let presetId: String
    let label: String
    let arabic: String
    let count: Int
    let target: Int
    let unbounded: Bool
    let index: Int
    let total: Int
    let counts: [Int]
    /// Every preset's label, target and unbounded flag, in the same order.
    ///
    /// Needed because the widget's own Next moves through the cycle in THIS
    /// process, before the app has run — so after one press the widget is
    /// standing on a preset the singular fields above know nothing about.
    /// Optional: a payload written by an older build does not carry them,
    /// and the views fall back to the singular fields.
    var labels: [String]? = nil
    var targets: [Int]? = nil
    var unboundedFlags: [Bool]? = nil
    let todayTotal: Int
    let todayRounds: Int
  }

  /// Display-ordered rows: [Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha]
  /// when `sunriseRow` is present, otherwise just `rows`. The medium
  /// and large widgets use this; the next-prayer computation still
  /// uses `rows` alone since Sunrise isn't a "next prayer" target.
  /// The next prayer's time as it should be drawn.
  var nextPrayerText: String? { nextPrayerDisplay ?? nextPrayerTime }

  var displayRows: [Row] {
    var out = rows
    // Splice Sunrise at index 1 (after Fajr) — matches the JS spec
    // and the Android layout. If Fajr happens to be missing for any
    // reason, fall back to prepending so Sunrise is at least visible.
    var at = out.isEmpty ? 0 : 1
    if let sr = sunriseRow {
      out.insert(sr, at: at)
      at += 1
    }
    // Ishrāq (issue #157) rides with the night marks in `extraRows` and is
    // drawn where it falls: after Sunrise, or after Fajr without it.
    if let ishraq = ishraqRow { out.insert(ishraq, at: at) }
    return out
  }

  /// Ishrāq, when the user has turned it on — the one extra row that is
  /// not a night mark (EXTRA_ROW_KEYS in buildWidgetPayload.ts).
  var ishraqRow: Row? { (extraRows ?? []).first { $0.key == WidgetPayload.ishraqKey } }

  /// The night marks alone: `extraRows` without Ishrāq, which `displayRows` draws.
  /// In the order the night reaches them, whichever a payload lists first.
  var nightRows: [Row] { WidgetPayload.nightKeys.compactMap { key in (extraRows ?? []).first { $0.key == key } } }

  private static let nightKeys = ["Firstthird", "Midnight", "Lastthird"]

  static let ishraqKey = "Ishraq"
}

// MARK: - Decoding that fails one block at a time

/// One malformed field used to blank every widget at once.
///
/// `WidgetPayload` is a single `Codable`, and the synthesized decoder is
/// all-or-nothing: `decodeIfPresent` THROWS when a key is present but its
/// value will not decode, so a `practice.streak` that arrived as a string —
/// or any future field this build has never seen — took the whole payload
/// down. `loadPayload` returned nil and all six iOS widgets showed "Open
/// Mihrab" together, including the prayer times, which were perfectly fine.
/// Android never had this: its `optJSONObject` reads mean a bad block costs
/// that block.
///
/// So the prayer times stay strict — a payload without them has nothing this
/// app exists to draw, and failing there is exactly what makes the card ask
/// to be opened. Everything else degrades to absent, which every view
/// already handles, because absent has always had to mean "the app has not
/// told us".
extension WidgetPayload {
  enum CodingKeys: String, CodingKey {
    case dayLabel, rows, sunriseRow, extraRows
    case nextKey, nextPrayerName, nextPrayerTime, nextPrayerDisplay, locationName
    case seasonal, days
    case practice, today, reading, hijri, tasbih
    case hijriNight, hijriNightAt
    case sinceAdhanMinutes
  }

  init(from decoder: Decoder) throws {
    let c = try decoder.container(keyedBy: CodingKeys.self)

    // Strict: without these there is no widget.
    dayLabel = try c.decode(String.self, forKey: .dayLabel)
    rows = try c.decode([Row].self, forKey: .rows)

    // Lenient: `try?` collapses both "absent" and "present but unreadable"
    // to nil. The double-optional flattening is deliberate — decodeIfPresent
    // returns T?, and try? wraps it again.
    sunriseRow = (try? c.decodeIfPresent(Row.self, forKey: .sunriseRow)) ?? nil
    extraRows = (try? c.decodeIfPresent([Row].self, forKey: .extraRows)) ?? nil
    nextKey = (try? c.decodeIfPresent(String.self, forKey: .nextKey)) ?? nil
    nextPrayerName = (try? c.decodeIfPresent(String.self, forKey: .nextPrayerName)) ?? nil
    nextPrayerTime = (try? c.decodeIfPresent(String.self, forKey: .nextPrayerTime)) ?? nil
    nextPrayerDisplay = (try? c.decodeIfPresent(String.self, forKey: .nextPrayerDisplay)) ?? nil
    locationName = (try? c.decodeIfPresent(String.self, forKey: .locationName)) ?? nil
    seasonal = (try? c.decodeIfPresent(SeasonalFlags.self, forKey: .seasonal)) ?? nil

    // All or nothing on purpose. Every consumer of `days` indexes it as
    // today + i, so half a schedule is worse than none: dropping one bad
    // entry would silently shift every day after it. Losing the array falls
    // back to the single-day timeline, which is correct, just shorter.
    days = (try? c.decodeIfPresent([Day].self, forKey: .days)) ?? nil

    practice = (try? c.decodeIfPresent(Practice.self, forKey: .practice)) ?? nil
    today = (try? c.decodeIfPresent(Today.self, forKey: .today)) ?? nil
    reading = (try? c.decodeIfPresent(Reading.self, forKey: .reading)) ?? nil
    hijri = (try? c.decodeIfPresent(Hijri.self, forKey: .hijri)) ?? nil
    tasbih = (try? c.decodeIfPresent(Tasbih.self, forKey: .tasbih)) ?? nil
    hijriNight = (try? c.decodeIfPresent(Hijri.self, forKey: .hijriNight)) ?? nil
    hijriNightAt = (try? c.decodeIfPresent(Int.self, forKey: .hijriNightAt)) ?? nil
    sinceAdhanMinutes = (try? c.decodeIfPresent(Int.self, forKey: .sinceAdhanMinutes)) ?? nil
  }
}


struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> Entry {
    Entry(date: Date(), payload: Self.sample, dynamicNextKey: "Dhuhr", dynamicNextName: "Dhuhr", dynamicNextTime: "12:10")
  }

  func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
    let payload = loadPayload()
    var key: String? = nil; var name: String? = nil; var time: String? = nil
    if let p = payload {
      let r = computeDynamicNext(
        after: Date(),
        rows: widgetEvents(rows: p.rows, sunriseRow: p.sunriseRow, extraRows: p.extraRows),
        calendar: WallClock.localCalendar
      )
      key = r?.key; name = r?.name; time = r?.time
    }
    completion(Entry(date: Date(), payload: payload ?? Self.sample, dynamicNextKey: key, dynamicNextName: name, dynamicNextTime: time))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
    let made = Self.timeline(payload: loadPayload(), now: Date())
    completion(Timeline(entries: made.entries, policy: .after(made.refresh)))
  }

  /// The card's entries, and when to ask again: worked out from the payload and
  /// the moment alone, so that a test can ask for any (contract-tests/swift-widgets).
  static func timeline(
    payload stored: WidgetPayload?,
    now: Date,
    // Gregorian: `days[]` is keyed by Gregorian dates.
    calendar cal: Calendar = WallClock.localCalendar
  ) -> (entries: [Entry], refresh: Date) {
    guard let payload = stored else {
      let e = Entry(date: now, payload: nil, dynamicNextKey: nil, dynamicNextName: nil, dynamicNextTime: nil)
      return ([e], cal.date(byAdding: .minute, value: 15, to: now) ?? now.addingTimeInterval(900))
    }

    // ── Multi-day path ───────────────────────────────────────────────
    // When the app pushes a `days[]` schedule, build a timeline spanning
    // every supplied day so the widget rolls onto the correct day's times by
    // itself. This is the fix for the widget going stale ~24h after the app
    // was last opened (it previously only ever held a single day's snapshot).
    if let days = payload.days, !days.isEmpty {
      return multiDayTimeline(payload: payload, days: days, now: now, cal: cal)
    }

    // ── Legacy single-day path (no `days[]` in payload) ──────────────
    var entries: [Entry] = []
    // Sunrise and the night marks are events here too: they are what the
    // card must count down to when the user has turned them on, and a
    // boundary entry at each is what makes the card change over on its own.
    let events = widgetEvents(
      rows: payload.rows,
      sunriseRow: payload.sunriseRow,
      extraRows: payload.extraRows
    )
    let currentNext = computeDynamicNext(after: now, rows: events, calendar: cal)
    entries.append(Entry(date: now, payload: payload, dynamicNextKey: currentNext?.key, dynamicNextName: currentNext?.name, dynamicNextTime: currentNext?.time))

    // Detect whether the payload contains tomorrow's data. This happens when
    // all prayer times in the payload are earlier than the current wall-clock
    // hour:minute (e.g. payload has Fajr 05:02 but it's currently 21:30 after
    // Isha). In that case we must schedule the per-prayer entries against
    // tomorrow's calendar date, otherwise they all resolve to today's past and
    // no future timeline entries are produced.
    let allTimesInPast = payload.rows.allSatisfy { row in
      guard let d = widgetDate(minutes: row.at, on: now) else { return true }
      return d <= now
    }
    let baseDate: Date
    if allTimesInPast {
      // Use the start of tomorrow as the anchor for scheduling entries.
      baseDate = cal.date(byAdding: .day, value: 1, to: cal.startOfDay(for: now)) ?? now
    } else {
      baseDate = now
    }

    var lastDate = now
    for row in events {
      if let prayerDate = widgetDate(minutes: row.at, on: baseDate),
         prayerDate > now {
        let next = computeDynamicNext(after: prayerDate, rows: events, calendar: cal)
        entries.append(Entry(date: prayerDate, payload: payload, dynamicNextKey: next?.key, dynamicNextName: next?.name, dynamicNextTime: next?.time))
        lastDate = prayerDate
      }
    }

    // WidgetKit wants its entries in ascending order, and the event list no
    // longer arrives in one: Sunrise and the night marks are appended after
    // the five salāh, and the night marks are not even in the same part of
    // the day as the row they follow.
    entries.sort { $0.date < $1.date }
    lastDate = entries.last?.date ?? lastDate

    // Ask WidgetKit to refresh 15 min after the last prayer in the timeline.
    // If we are in the overnight window (all-times-in-past), the app will push
    // fresh data on next launch; the 15-min policy is a safety net.
    let refresh = cal.date(byAdding: .minute, value: 15, to: lastDate) ?? lastDate.addingTimeInterval(900)
    return (entries, refresh)
  }

  /// Build a timeline spanning every day in `days[]`. Produces one entry at
  /// each content-change boundary (the start of each day, and each prayer
  /// time), each carrying a per-day payload so the rendered rows, day label
  /// and "next prayer" highlight always match the wall clock. The next-prayer
  /// computation rolls across day boundaries (e.g. after Isha → tomorrow's
  /// Fajr) because it scans the flattened, absolutely-dated prayer list.
  private static func multiDayTimeline(
    payload: WidgetPayload,
    days: [WidgetPayload.Day],
    now: Date,
    cal: Calendar
  ) -> (entries: [Entry], refresh: Date) {
    let fmt = DateFormatter()
    fmt.calendar = cal
    fmt.locale = Locale(identifier: "en_US_POSIX")
    fmt.timeZone = cal.timeZone
    fmt.dateFormat = "yyyy-MM-dd"

    struct DayInfo { let date: Date; let day: WidgetPayload.Day }
    var dayInfos: [DayInfo] = []
    for d in days {
      if let dd = fmt.date(from: d.dateKey) {
        dayInfos.append(DayInfo(date: cal.startOfDay(for: dd), day: d))
      }
    }
    // Couldn't parse any dateKey — degrade to a single immediate entry rather
    // than producing an empty timeline.
    guard !dayInfos.isEmpty else {
      let next = computeDynamicNext(after: now, rows: payload.rows, calendar: cal)
      let e = Entry(date: now, payload: payload, dynamicNextKey: next?.key, dynamicNextName: next?.name, dynamicNextTime: next?.time)
      let refresh = cal.date(byAdding: .minute, value: 30, to: now) ?? now.addingTimeInterval(1800)
      return ([e], refresh)
    }
    dayInfos.sort { $0.date < $1.date }

    // The window has a HORIZON, and past it this data is not merely old, it is
    // wrong. The app writes a handful of days and can only rewrite them when
    // someone opens it — there is no background refresh for this payload on
    // any platform. On a phone that is invisible, because the app is opened
    // constantly. A Mac app installed from Homebrew can sit unopened for
    // weeks, which is exactly where this was reported.
    //
    // What the provider did once the last day had passed was the bug.
    // `activeDay(at:)` pins to the newest day it holds, which by then is in
    // the past; `nextPrayer(after:)` finds nothing after now and returns nil.
    // So the card drew its "NEXT" heading with no prayer name under it, no
    // time, and a days-old date — a blank box, in other words — and it never
    // recovered, because the policy below re-ran it every two hours against
    // the same dead JSON.
    //
    // A schedule that has run out is worth no more than no schedule at all, so
    // it should say the same thing. `payload: nil` is what the views already
    // treat as empty, and their empty state — "Open Prayer Times" — happens to
    // name the only action that fixes it. Retry hourly rather than in two
    // hours: the moment the app is opened it rewrites the payload and reloads
    // the timeline itself, so this is only the floor for the case where the
    // reload notification is missed.
    if let lastDay = dayInfos.last?.date,
       let windowEnd = cal.date(byAdding: .day, value: 1, to: lastDay),
       now >= windowEnd {
      let e = Entry(
        date: now,
        payload: nil,
        dynamicNextKey: nil,
        dynamicNextName: nil,
        dynamicNextTime: nil
      )
      let refresh = cal.date(byAdding: .hour, value: 1, to: now)
        ?? now.addingTimeInterval(3600)
      return ([e], refresh)
    }

    // Flatten every day's events into one chronological, absolutely-dated
    // list: the five salāh, plus Sunrise and the night marks the user has
    // turned on. They used to be left out of the "next" target set on
    // purpose, which made this card the one surface that ignored those
    // toggles — it listed the Last Third and then counted past it to Fajr,
    // while the Lock Screen beside it counted down to the Last Third.
    struct PrayerEvent { let date: Date; let key: String; let name: String; let time: String; let display: String }
    var prayers: [PrayerEvent] = []
    for info in dayInfos {
      let dayEvents = widgetEvents(
        rows: info.day.rows,
        sunriseRow: info.day.sunriseRow,
        extraRows: info.day.extraRows
      )
      for r in dayEvents {
        // On the row's own day, from its minutes: a First Third after
        // midnight (1440 and past) lands on the night it belongs to.
        if let m = r.at,
           let pd = WallClock.date(dateKey: info.day.dateKey, minutes: m, calendar: cal) {
          // Full name first. `abbr` exists so six prayers fit across an
          // Android strip; the headline of a widget has room to say
          // "Maghrib", and "Magh" up there reads as a truncation bug.
          prayers.append(PrayerEvent(date: pd, key: r.key, name: r.name ?? r.key, time: r.time, display: r.text))
        }
      }
    }
    prayers.sort { $0.date < $1.date }

    func nextPrayer(after t: Date) -> PrayerEvent? { prayers.first { $0.date > t } }
    func activeDay(at t: Date) -> DayInfo {
      var chosen = dayInfos[0]
      for info in dayInfos where info.date <= t { chosen = info }
      return chosen
    }
    /// One timeline entry's payload.
    ///
    /// `isToday` decides which of the extra blocks come along. Two of them
    /// are stamped with the day they describe — `today` carries a `dateKey`
    /// and `hijri` is one specific Hijri date — so forwarding them onto a
    /// future entry would draw today's logged ticks and today's Hijri date
    /// underneath tomorrow's prayer times. Absent is the honest answer
    /// there; the app pushes a fresh payload the next time it is opened.
    ///
    /// The rest are not date-stamped in a way that can go wrong: the
    /// practice grid carries an explicit date per day, reading is a
    /// position in the mushaf, and the tasbih count is a count.
    func perDayPayload(_ info: DayInfo, _ np: PrayerEvent?, isToday: Bool, at when: Date) -> WidgetPayload {
      WidgetPayload(
        dayLabel: info.day.dayLabel,
        rows: info.day.rows,
        sunriseRow: info.day.sunriseRow,
        extraRows: info.day.extraRows,
        nextKey: np?.key,
        nextPrayerName: np?.name,
        nextPrayerTime: np?.time,
        nextPrayerDisplay: np?.display,
        locationName: payload.locationName,
        seasonal: payload.seasonal,
        days: nil,
        practice: payload.practice,
        today: isToday ? payload.today : nil,
        reading: payload.reading,
        // The entry's own date: the night's from Maghrib on, when the
        // reader set the Hijri date to change then (`hijri(at:)`).
        hijri: isToday ? payload.hijri(at: when) : nil,
        tasbih: payload.tasbih
      )
    }

    // Issue #111: after each of the five, for `sinceAdhanMinutes` or until
    // halfway to the next time on the card, the card counts up from it. The
    // rule is the app's (`WidgetPayloadV1.sinceAdhanEnd`); each window's end
    // is a boundary below, where the card goes back to counting down.
    var spans: [SinceAdhan] = []
    let window = payload.sinceAdhanMinutes ?? 0
    if window > 0 {
      for (i, p) in prayers.enumerated() where WidgetPayloadV1.sinceAdhanKeys.contains(p.key) {
        guard let n = prayers[(i + 1)...].first(where: { $0.date > p.date }) else { continue }
        let gap = Int((n.date.timeIntervalSince(p.date) / 60).rounded(.down))
        guard let end = WidgetPayloadV1.sinceAdhanEnd(prayerAt: 0, nextAt: gap, window: window) else { continue }
        spans.append(SinceAdhan(name: p.name, start: p.date, end: p.date.addingTimeInterval(Double(end) * 60)))
      }
    }
    func since(at t: Date) -> SinceAdhan? { spans.last { $0.start <= t && t < $0.end } }

    // Entry boundaries: now, the start of each future day (so the rows roll at
    // midnight), and each future prayer time (so the highlight advances).
    var boundarySet: Set<Date> = [now]
    for info in dayInfos where info.date > now { boundarySet.insert(info.date) }
    for p in prayers where p.date > now { boundarySet.insert(p.date) }
    for s in spans where s.end > now { boundarySet.insert(s.end) }
    var boundaries = boundarySet.sorted()

    // ── THE ARCHIVE HAS A SIZE CAP, AND THIS IS WHERE IT WAS BLOWN ─────
    //
    // This said 60, under a comment reading "WidgetKit tolerates large
    // timelines, but keep it bounded." It tolerates many ENTRIES. What it
    // does not tolerate is the archive they add up to, and nothing here
    // was counting bytes.
    //
    // Measured 2026-08-30 on the shipped 2.13.6, from chronod's own log:
    //
    //   PrayerTimesWidget systemLarge
    //     reload: failed with too large timeline archive 11307528
    //     Error Domain=CHSErrorDomain Code=1050 "timelineReloadFailed"
    //
    // 11.3 MB, refused. A refused timeline is a card with nothing to draw
    // — the blank widget, and then the widget that is gone. Every other
    // kind in this extension logged `reload: succeeded` in the same
    // second; only this one is big enough to be thrown out. That is why
    // the bug always looked like it was about the prayer card specifically
    // and never reproduced on the simple widgets.
    //
    // 11307528 / 60 ≈ 188 KB an entry, and each entry is a whole archived
    // view: the rows, the ring, the countdown, and an accessibility
    // attachment carrying every label resolved to an attributed string
    // (see the note by `widgetString` — that resolution is also what made
    // a render cost ten seconds of CPU).
    //
    // Twelve is not a smaller magic number than sixty. It is a day or two
    // of boundaries — five or six prayers and a day start apiece, or nearer
    // ten once Sunrise and all three night marks are turned on and become
    // events in their own right — and it costs nothing in coverage,
    // because the policy below re-runs
    // this provider two hours after the last entry and it rebuilds from
    // the same stored `days[]`. The window the app wrote is still honoured
    // in full; it is delivered a couple of days at a time instead of all
    // at once. At ~188 KB that is ~2.3 MB, and the fix to the labels only
    // moves it further under.
    //
    // The rule: a timeline is not bounded by its entry count. It is
    // bounded by what those entries archive to, and that number is not
    // visible from here — so leave the margin wide.
    let maxEntries = 12
    if boundaries.count > maxEntries { boundaries = Array(boundaries.prefix(maxEntries)) }

    let todayInfo = activeDay(at: now)
    var entries: [Entry] = []
    for b in boundaries {
      let info = activeDay(at: b)
      let np = nextPrayer(after: b)
      entries.append(Entry(
        date: b,
        payload: perDayPayload(info, np, isToday: info.day.dateKey == todayInfo.day.dateKey, at: b),
        dynamicNextKey: np?.key,
        dynamicNextName: np?.name,
        dynamicNextTime: np?.display,
        since: since(at: b),
        nextDate: np?.date
      ))
    }

    // Refresh a couple of hours after the final entry. By then the app has
    // usually been opened and pushed a fresh window; if not, the provider
    // re-runs against the same stored schedule (still correct until the last
    // day in the window elapses).
    let last = boundaries.last ?? now
    let refresh = cal.date(byAdding: .hour, value: 2, to: last) ?? last.addingTimeInterval(7200)
    return (entries, refresh)
  }

  private func loadPayload() -> WidgetPayload? { loadStoredWidgetPayload(goneOn: true) }

  private static let sample = WidgetPayload(
    dayLabel: "Wed, Apr 9",
    rows: [
      .init(key: "Fajr",    time: "05:12", abbr: "Fajr"),
      .init(key: "Dhuhr",   time: "12:10", abbr: "Dhuhr"),
      .init(key: "Asr",     time: "15:20", abbr: "Asr"),
      .init(key: "Maghrib", time: "18:05", abbr: "Magh"),
      .init(key: "Isha",    time: "19:30", abbr: "Isha"),
    ],
    sunriseRow: .init(key: "Sunrise", time: "06:30", abbr: "Sun"),
    extraRows: [
      .init(key: "Midnight",  time: "00:34", abbr: "Mid",   name: "Islamic Midnight"),
      .init(key: "Lastthird", time: "02:22", abbr: "Qiyam", name: "Last Third"),
    ],
    nextKey: "Dhuhr", nextPrayerName: "Dhuhr", nextPrayerTime: "12:10",
    locationName: "London",
    seasonal: nil,
    days: nil,
    // The gallery preview deliberately shows the extra blocks: a widget
    // whose preview is emptier than the real thing is a widget people
    // scroll past.
    practice: .init(
      streak: 12, bestStreak: 31, loggedToday: 2, owed: 1,
      sunnahRate: 0.68, fastsThisMonth: 6,
      days: []
    ),
    today: nil,
    reading: nil,
    hijri: .init(
      day: 25, month: 2, year: 1448, monthName: "Safar",
      label: "25 Safar 1448", nextMonthName: "Rabi I", nextMonthInDays: 5
    ),
    tasbih: nil
  )
}

struct Entry: TimelineEntry {
  let date: Date
  let payload: WidgetPayload?
  let dynamicNextKey: String?
  let dynamicNextName: String?
  let dynamicNextTime: String?
  /// Inside a count-up from a prayer that has just come in (#111).
  var since: SinceAdhan? = nil
  /// The instant of the event `dynamicNextName` names — what the countdown
  /// counts to. The name is the next EVENT (Sunrise and the night marks
  /// included, when they are on); the countdown used to be worked out apart
  /// from it, from the five prayers alone, and between Fajr and sunrise the
  /// card read "Next: Sunrise 06:21" over the hours left until Dhuhr
  /// (iPhone 13, Nov 2026). One event, one name, one instant.
  var nextDate: Date? = nil
}

/// A prayer that has just come in, and until when the card counts up from it.
struct SinceAdhan {
  let name: String
  let start: Date
  let end: Date
}

// There is no refresh button on iOS or the Mac, and that is deliberate: a
// widget extension cannot fetch or sync anything (the record's key and the
// JS live in the app), so a button could only redraw from the payload already
// on disk, which the timeline does by itself on schedule. Android keeps its
// glyph because there a press really starts a sync round.

/// The stretch of time the user is currently inside: the prayer just past,
/// and the one coming up.
///
/// Built from the rows' minutes (`Row.at`) against a REFERENCE DATE rather
/// than against `Date()`. The difference matters: WidgetKit renders an entry
/// at a moment of its choosing, sometimes hours after the provider built it
/// and sometimes on the other side of midnight, and an interval anchored to
/// "now" would then measure from the wrong day and draw a ring that is
/// complete, empty, or negative.
struct PrayerInterval {
  let start: Date
  let end: Date

  /// Fraction elapsed at `date`, clamped. A zero-length or inverted
  /// interval reports 0 rather than dividing by it.
  func fraction(at date: Date) -> Double {
    let total = end.timeIntervalSince(start)
    guard total > 0 else { return 0 }
    return min(1, max(0, date.timeIntervalSince(start) / total))
  }

  /// The interval surrounding `reference`.
  ///
  /// Before the day's first prayer the interval runs from yesterday's LAST
  /// prayer; after the day's last it runs to tomorrow's first. Both wrap
  /// cases matter — without them the ring sits empty all night, which is
  /// exactly when someone is most likely to be waiting for Fajr.
  static func around(_ reference: Date, rows: [WidgetPayload.Row], calendar cal: Calendar) -> PrayerInterval? {
    let times = rows.compactMap { widgetDate(minutes: $0.at, on: reference) }.sorted()
    guard let first = times.first, let last = times.last else { return nil }

    if reference < first {
      guard let prevDay = cal.date(byAdding: .day, value: -1, to: last) else { return nil }
      return PrayerInterval(start: prevDay, end: first)
    }
    if reference >= last {
      guard let nextDay = cal.date(byAdding: .day, value: 1, to: first) else { return nil }
      return PrayerInterval(start: last, end: nextDay)
    }
    var start = first
    for t in times {
      if t <= reference { start = t } else { return PrayerInterval(start: start, end: t) }
    }
    return nil
  }
}

/// Live countdown to the next prayer.
///
/// The system ticks this on-device, so the number keeps moving without the
/// extension being woken — which is the only way a widget can show a
/// countdown at all, since WidgetKit will not re-render one per minute.
///
/// `.relative` rather than `Text(timerInterval:)`, and that is not a style
/// preference. `timerInterval` renders a bare `20:54`, which sits directly
/// under the prayer's clock time `12:51` in the same column — two
/// colon-separated numbers stacked, one a time of day and one a duration,
/// with nothing to tell them apart. Seen on a simulator it reads as a
/// second clock time. `.relative` says "20 min", which cannot be misread.
///
/// Past the target the label would start counting up ("2 min ago"), so it
/// falls back to the clock time until the next timeline entry takes over.
struct CountdownLabel: View {
  let target: Date?
  let fallback: String?
  var size: CGFloat = 17
  var weight: Font.Weight = .semibold
  /// Lock Screen accessory views are rendered monochrome by the system and
  /// must inherit its foreground style. Forcing `widgetText` there paints a
  /// colour chosen for a home-screen card onto a vibrancy-tinted overlay.
  var inheritsForeground: Bool = false
  /// Right-align the glyphs inside the frame.
  ///
  /// `Text(_, style: .relative)` reserves a frame wide enough for the longest
  /// string it might ever render, which is far wider than "37 min" draws. So
  /// placing it at a trailing edge trails the RESERVED BOX, and the digits
  /// float somewhere in the middle of it — which is how the word "in" ended
  /// up orphaned in a corner with its number nowhere near it. Aligning the
  /// text inside its own box is what actually moves the glyphs.
  var trailing: Bool = false
  /// Counting up from a prayer that has just come in (#111): "12 min since
  /// Dhuhr", ticked by the system like the countdown. The entry at the end
  /// of its window draws the countdown again.
  var since: SinceAdhan? = nil

  var body: some View {
    Group {
      if let since {
        sinceText(since)
      } else if let target, target > Date() {
        Text(target, style: .relative)
      } else if let fallback, !fallback.isEmpty {
        Text(fallback)
      }
    }
    .font(.system(size: size, weight: weight))
    .monospacedDigit()
    .foregroundStyle(inheritsForeground ? AnyShapeStyle(.foreground) : AnyShapeStyle(widgetText))
    .lineLimit(1)
    .minimumScaleFactor(0.5)
    .multilineTextAlignment(trailing ? .trailing : .leading)
    .frame(alignment: trailing ? .trailing : .leading)
  }

  /// The localized line around a ticking time: `%1$@` is the time, `%2$@`
  /// the prayer, in whichever order the language puts them.
  private func sinceText(_ since: SinceAdhan) -> Text {
    let format = widgetString("widget_since_adhan_format")
      .replacingOccurrences(of: "%2$@", with: since.name)
    let parts = format.components(separatedBy: "%1$@")
    let before = parts.first ?? ""
    let after = parts.count > 1 ? parts[1...].joined() : ""
    return Text(verbatim: before) + Text(since.start, style: .relative) + Text(verbatim: after)
  }
}

/// How far through the current interval we are, as a ring.
///
/// Evaluated once per entry rather than animated: WidgetKit does not run a
/// render loop, so a ring that claimed to sweep would simply be wrong
/// between entries. It is redrawn at every prayer boundary, which is when
/// the number it shows actually jumps.
private struct IntervalRing: View {
  let interval: PrayerInterval
  let tint: Color

  var body: some View {
    let f = interval.fraction(at: Date())
    ZStack {
      Circle()
        .stroke(widgetMuted.opacity(0.25), lineWidth: 4)
      Circle()
        .trim(from: 0, to: max(0.01, f))
        .stroke(tint, style: StrokeStyle(lineWidth: 4, lineCap: .round))
        .rotationEffect(.degrees(-90))
      Text(verbatim: "\(Int((f * 100).rounded()))%")
        .font(.system(size: 10, weight: .semibold))
        .foregroundStyle(widgetText)
        .minimumScaleFactor(0.7)
    }
  }
}

struct PrayerWidgetEntryView: View {
  var entry: Entry
  @Environment(\.widgetFamily) var widgetFamily

  /// `secondary` is the treatment for a row that belongs on the card but is
  /// not a salāh — Sunrise, Islamic Midnight, the Last Third.
  private func rowColor(highlight: Bool, secondary: Bool) -> Color {
    if highlight { return resolvedWidgetHighlightColor(at: entry.date) }
    return secondary ? widgetMuted : widgetText
  }

  // MARK: - Small widget — Next Prayer

  /// The small family answers one question — when is the next prayer — and
  /// it used to answer it with a static clock time, so the widget looked
  /// identical at 05:11 and at 12:09. Two things fix that without asking
  /// WidgetKit to re-render every minute, which it will not do:
  ///
  ///   • `Text(timerInterval:)` ticks on-device for free. The countdown is
  ///     live even though the entry behind it is hours old.
  ///   • A ring showing how much of the CURRENT interval has elapsed, so
  ///     there is something to read at a glance from across a room.
  ///
  /// Both need real `Date`s, and the payload carries clock strings. They
  /// are resolved against the entry's own day rather than "today", so an
  /// entry the system renders after midnight does not measure to yesterday.
  @ViewBuilder
  private var smallWidgetContent: some View {
    if let p = entry.payload {
      let name = entry.dynamicNextName ?? p.nextPrayerName ?? p.nextKey
      let time = entry.dynamicNextTime ?? p.nextPrayerText
      let interval = currentInterval(p)

      VStack(alignment: .leading, spacing: 0) {
        HStack(alignment: .top) {
          widgetText("widget_next_label")
            .kerning(1.0)
            .font(.system(size: 9, weight: .semibold))
            .foregroundStyle(widgetMuted)
          Spacer(minLength: 4)
          if let loc = p.locationName, !loc.isEmpty {
            Text(loc.uppercased())
              .kerning(0.5)
              .font(.system(size: 9, weight: .semibold))
              .foregroundStyle(widgetMuted)
              .lineLimit(1)
              .truncationMode(.tail)
          }
        }

        Spacer(minLength: 6)

        // The ring sits beside the name rather than beside the countdown.
        // Putting it next to the countdown left that label about 70pt of
        // width, and "18 min, 32 sec" truncated to "18 min…" — a countdown
        // with an ellipsis where the seconds should be reads as broken.
        HStack(alignment: .center, spacing: 8) {
          VStack(alignment: .leading, spacing: 0) {
            if let name, !name.isEmpty {
              Text(name)
                .font(.system(size: 28, weight: .semibold))
                .foregroundStyle(widgetText)
                .lineLimit(1)
                .minimumScaleFactor(0.5)
            }
            if let time, !time.isEmpty {
              Text(time)
                .font(.system(size: 22, weight: .regular))
                .foregroundStyle(resolvedWidgetHighlightColor(at: entry.date))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            }
          }
          Spacer(minLength: 0)
          if let interval {
            IntervalRing(interval: interval, tint: resolvedWidgetHighlightColor(at: entry.date))
              .frame(width: 38, height: 38)
          }
        }

        Spacer(minLength: 6)

        // Full width, so the countdown never has to be abbreviated.
        VStack(alignment: .leading, spacing: 0) {
          if entry.since == nil {
            widgetText("widget_in_label")
              .font(.system(size: 11))
              .foregroundStyle(widgetMuted)
          }
          CountdownLabel(target: countdownTarget(p), fallback: time, since: entry.since)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
      .padding(14)
    } else {
      widgetText("widget_placeholder_open_app")
        .font(.caption)
        .foregroundStyle(widgetMuted)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  /// Previous → next prayer around the entry's moment, as real dates.
  private func currentInterval(_ p: WidgetPayload) -> PrayerInterval? {
    PrayerInterval.around(entry.date, rows: p.rows, calendar: .current)
  }

  /// What the countdown counts to: the event the card names as next.
  /// Without its instant (a payload with no `days[]`, a snapshot), the end
  /// of the stretch between the day's events — every event the name may
  /// be, not the five prayers alone.
  private func countdownTarget(_ p: WidgetPayload) -> Date? {
    if let d = entry.nextDate, d > entry.date { return d }
    return PrayerInterval.around(
      entry.date,
      rows: widgetEvents(rows: p.rows, sunriseRow: p.sunriseRow, extraRows: p.extraRows),
      calendar: .current
    )?.end
  }

  // MARK: - Medium / Large widget

  @ViewBuilder
  private var mediumLargeContent: some View {
    if let p = entry.payload {
      HStack(spacing: 0) {

        // ── Left: next prayer ──
        VStack(alignment: .leading, spacing: 0) {
          // Location at top
          if let loc = p.locationName, !loc.isEmpty {
            Text(loc.uppercased())
              .kerning(0.5)
              .font(.system(size: 9, weight: .semibold))
              .foregroundStyle(widgetMuted)
              .lineLimit(1)
          }

          Spacer()

          // "NEXT" micro-label
          widgetText("widget_next_label")
            .kerning(1.0)
            .font(.system(size: 9, weight: .semibold))
            .foregroundStyle(widgetMuted)
            .padding(.bottom, 2)

          // Prayer name — semibold, prominent
          if let name = entry.dynamicNextName ?? p.nextPrayerName ?? p.nextKey, !name.isEmpty {
            Text(name.uppercased())
              .kerning(0.5)
              .font(.system(size: 13, weight: .semibold))
              .foregroundStyle(widgetText)
              .lineLimit(1)
          }

          // Time — large, light weight
          if let time = entry.dynamicNextTime ?? p.nextPrayerText, !time.isEmpty {
            Text(time)
              .font(.system(size: 34, weight: .light))
              .foregroundStyle(resolvedWidgetHighlightColor(at: entry.date))
              .lineLimit(1)
              .minimumScaleFactor(0.7)
          }

          // The countdown the small family already has. Same reasoning:
          // without it this column states a time and nothing about how far
          // away it is, which is the question being asked.
          CountdownLabel(
            target: countdownTarget(p),
            fallback: nil,
            since: entry.since
          )
          .padding(.top, 1)

          Spacer()

          // Day label at the bottom, with the Hijri date under it when the
          // app has sent one. This column used to end at the date and leave
          // a gap below it.
          VStack(alignment: .leading, spacing: 1) {
            Text(p.dayLabel)
              .font(.system(size: 9))
              .foregroundStyle(widgetMuted)
              .lineLimit(1)
            if let h = p.hijri {
              Text(verbatim: "\(h.day) \(h.monthName) \(h.year)")
                .font(.system(size: 9))
                .foregroundStyle(widgetMuted)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            }
          }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)

        // Divider
        Rectangle()
          .fill(Color.white.opacity(0.12))
          .frame(width: 1)
          .padding(.vertical, 6)
          .padding(.horizontal, 8)

        // ── Right: prayer list ──
        // Use `displayRows` so Sunrise gets spliced in at slot 1 between
        // Fajr and Dhuhr. The previous code iterated `p.rows` directly
        // which omitted Sunrise on iOS (Android already merged it in).
        VStack(spacing: 0) {
          ForEach(Array(p.displayRows.enumerated()), id: \.offset) { _, r in
            // Sunrise and Ishrāq: on the card, without competing with the salāh.
            let isSunrise = r.key == "Sunrise" || r.key == WidgetPayload.ishraqKey
            let label = r.abbr ?? r.key
            let currentNextKey = entry.dynamicNextKey ?? p.nextKey
            let highlight = currentNextKey == r.key
            let col = rowColor(highlight: highlight, secondary: isSunrise)

            ZStack(alignment: .leading) {
              // Highlight background
              if highlight {
                RoundedRectangle(cornerRadius: 6, style: .continuous)
                  .fill(resolvedWidgetHighlightColor(at: entry.date).opacity(0.15))
              }
              // Left accent bar for highlighted row
              if highlight {
                Rectangle()
                  .fill(resolvedWidgetHighlightColor(at: entry.date))
                  .frame(width: 3)
                  .cornerRadius(1.5)
              }

              HStack(spacing: 0) {
                Text(label)
                  .font(.system(size: 11, weight: highlight ? .semibold : .regular))
                  .foregroundStyle(col)
                  .frame(maxWidth: .infinity, alignment: .leading)
                  .lineLimit(1)
                  .padding(.leading, highlight ? 7 : 4)

                Text(r.text)
                  .font(.system(size: 11, weight: highlight ? .semibold : .medium))
                  .foregroundStyle(col)
                  .padding(.trailing, 4)
              }
            }
            .frame(maxHeight: .infinity)
          }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
    } else {
      VStack {
        widgetText("widget_placeholder_open_app")
          .font(.caption)
          .foregroundStyle(widgetMuted)
      }
    }
  }

  // MARK: - Body

  // MARK: - Lock Screen (Accessory) families — task #23
  //
  // Three families, each tuned to its real estate:
  //   • accessoryInline      — single line of text (status bar style).
  //   • accessoryCircular    — tiny circular badge (Apple Watch-like).
  //   • accessoryRectangular — wider lock-screen tile, two-line layout.
  //
  // Friday Jumu'ah accent is honored by reading the seasonal-treatment flag
  // already pushed by the JS layer. The flag is optional — fall back to the
  // standard accent when absent.

  @ViewBuilder
  private var inlineWidgetContent: some View {
    if let p = entry.payload,
       let name = entry.dynamicNextName ?? p.nextPrayerName,
       let time = entry.dynamicNextTime ?? p.nextPrayerText {
      // Inline family is rendered by the system inside the lock-screen
      // status row — single line, system styling. Pre-format as
      // "Fajr · 05:12" so the system can lay it out compactly.
      Text(verbatim: "\(name) · \(time)")
    } else {
      widgetText("widget_title_prayer_times")
    }
  }

  @ViewBuilder
  private var circularWidgetContent: some View {
    if let p = entry.payload,
       let time = entry.dynamicNextTime ?? p.nextPrayerText {
      // Circular: just the time with a tiny prayer-name ring above.
      // System tints the whole view in the user's chosen lock-screen color.
      VStack(spacing: 2) {
        if let name = entry.dynamicNextName ?? p.nextPrayerName {
          Text(name.prefix(4).uppercased())
            .font(.system(size: 9, weight: .semibold))
            .lineLimit(1)
            .minimumScaleFactor(0.6)
        }
        Text(time)
          .font(.system(size: 14, weight: .semibold))
          .lineLimit(1)
          .minimumScaleFactor(0.7)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity)
    } else {
      Image(systemName: "moon.stars")
    }
  }

  @ViewBuilder
  private var rectangularWidgetContent: some View {
    if let p = entry.payload {
      VStack(alignment: .leading, spacing: 2) {
        // Seasonal eyebrow — Friday (Jumu'ah), Ramadan, or Eid. The
        // system tints lock-screen widgets a single color, so we use
        // glyphs (◇ for Jumu'ah, ☾ for Ramadan, ✦ for Eid) for visual
        // distinction within the tint.
        if let s = p.seasonal {
          if s.eid != nil {
            Text(verbatim: "✦ " + widgetString("widget_seasonal_eid"))
              .font(.system(size: 9, weight: .semibold))
              .lineLimit(1)
          } else if s.jumuah {
            Text(verbatim: "◇ " + widgetString("widget_seasonal_jumuah"))
              .font(.system(size: 9, weight: .semibold))
              .lineLimit(1)
          } else if s.ramadan {
            Text(verbatim: "☾ " + widgetString("widget_seasonal_ramadan"))
              .font(.system(size: 9, weight: .semibold))
              .lineLimit(1)
          } else if let loc = p.locationName, !loc.isEmpty {
            Text(loc.uppercased())
              .font(.system(size: 9, weight: .semibold))
              .lineLimit(1)
          }
        } else if let loc = p.locationName, !loc.isEmpty {
          Text(loc.uppercased())
            .font(.system(size: 9, weight: .semibold))
            .lineLimit(1)
        }
        if let name = entry.dynamicNextName ?? p.nextPrayerName {
          Text(name)
            .font(.system(size: 13, weight: .semibold))
            .lineLimit(1)
        }
        if let time = entry.dynamicNextTime ?? p.nextPrayerText {
          Text(time)
            .font(.system(size: 18, weight: .regular))
            .lineLimit(1)
            .minimumScaleFactor(0.7)
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    } else {
      widgetText("widget_title_prayer_times")
    }
  }

  // MARK: - Large widget

  /// systemLarge is NOT the medium layout stretched.
  ///
  /// It was, and on a real device the left column had roughly 150pt of
  /// nothing between the countdown and the date — the two-column split has
  /// only ever had one column's worth of content, and at four cells tall the
  /// spacers holding it apart become a void you can see across a room.
  ///
  /// Single column instead: the rows go full width, which makes them bigger
  /// and more legible rather than merely wider, and they fill the height by
  /// construction instead of by padding. The practice strip then has a real
  /// section to sit under rather than being tacked below a gap.
  @ViewBuilder
  private var largeContent: some View {
    if let p = entry.payload {
      let currentNextKey = entry.dynamicNextKey ?? p.nextKey
      let name = entry.dynamicNextName ?? p.nextPrayerName ?? p.nextKey
      let time = entry.dynamicNextTime ?? p.nextPrayerText

      VStack(alignment: .leading, spacing: 0) {
        HStack(alignment: .firstTextBaseline) {
          Text(verbatim: headerLine(p))
            .kerning(0.4)
            .font(.system(size: 10, weight: .semibold))
            .foregroundStyle(widgetMuted)
            .lineLimit(1)
          Spacer(minLength: 6)
          if let h = p.hijri {
            Text(verbatim: "\(h.day) \(h.monthName) \(h.year)")
              .font(.system(size: 10, weight: .semibold))
              .foregroundStyle(widgetMuted)
              .lineLimit(1)
          }
        }
        // The refresh button lives in the enclosing ZStack's top-trailing
        // corner, over this row. Without the reserve the Hijri year runs
        // underneath it and reads as "1448⟳".
        .padding(.trailing, 20)

        // The countdown sits opposite the prayer name, "in" stacked over the
        // number and both right-aligned — the plan's systemLarge mock.
        //
        // It was on its own line below, because a first attempt at this put
        // "in" alone in the top-right corner with the digits nowhere near
        // it. The cause was never the layout: `Text(_, style: .relative)`
        // reserves a frame far wider than it draws, so trailing-aligning the
        // column aligned the reserved box. `CountdownLabel(trailing:)` aligns
        // the glyphs inside that box, which is what actually moves them.
        VStack(alignment: .leading, spacing: 0) {
          widgetText("widget_next_label")
            .kerning(1.0)
            .font(.system(size: 9, weight: .semibold))
            .foregroundStyle(widgetMuted)
          HStack(alignment: .bottom, spacing: 8) {
            if let name, !name.isEmpty {
              Text(name)
                .font(.system(size: 26, weight: .semibold))
                .foregroundStyle(widgetText)
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            }
            if let time, !time.isEmpty {
              Text(time)
                .font(.system(size: 20, weight: .regular))
                .foregroundStyle(resolvedWidgetHighlightColor(at: entry.date))
                .lineLimit(1)
                .padding(.bottom, 2)
            }
            Spacer(minLength: 8)
            VStack(alignment: .trailing, spacing: 0) {
              if entry.since == nil {
                widgetText("widget_in_label")
                  .font(.system(size: 11))
                  .foregroundStyle(widgetMuted)
              }
              CountdownLabel(
                target: countdownTarget(p),
                fallback: nil,
                trailing: true,
                since: entry.since
              )
            }
          }
        }
        .padding(.top, 8)

        VStack(spacing: 0) {
          ForEach(Array(p.displayRows.enumerated()), id: \.offset) { _, r in
            largeRow(r, highlight: currentNextKey == r.key)
          }
          // Islamic Midnight and the Last Third, when the user has asked
          // for them. Never highlighted: they are on this card because the
          // night matters, not because either is what comes next.
          ForEach(Array(p.nightRows.enumerated()), id: \.offset) { _, r in
            largeRow(r, highlight: false, secondary: true)
          }
        }
        .padding(.top, 8)

        practiceStrip
          .padding(.top, 8)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    } else {
      widgetText("widget_placeholder_open_app")
        .font(.caption)
        .foregroundStyle(widgetMuted)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  /// "Thu, Aug 20 · Stockholm" — one line, because two muted lines stacked
  /// at the top of a card read as a paragraph nobody asked for.
  private func headerLine(_ p: WidgetPayload) -> String {
    let loc = (p.locationName ?? "").trimmingCharacters(in: .whitespaces)
    return loc.isEmpty ? p.dayLabel : "\(p.dayLabel) · \(loc)"
  }

  /// One full-width row of the large widget's table.
  ///
  /// `secondary` is what Sunrise has always been — a line that belongs on the
  /// card without competing with the salāh — and it is what the two night
  /// rows are too, so they share the treatment rather than inventing a third.
  @ViewBuilder
  private func largeRow(
    _ r: WidgetPayload.Row,
    highlight: Bool,
    secondary: Bool = false
  ) -> some View {
    let isSunrise = r.key == "Sunrise"
    // Ishrāq sits in the list under Sunrise, muted as Sunrise is, and with
    // its name: there is a line's width for it here.
    let isIshraq = r.key == WidgetPayload.ishraqKey
    let muted = isSunrise || isIshraq || secondary
    let col = rowColor(highlight: highlight, secondary: muted)
    ZStack(alignment: .leading) {
      if highlight {
        RoundedRectangle(cornerRadius: 7, style: .continuous)
          .fill(resolvedWidgetHighlightColor(at: entry.date).opacity(0.15))
        Rectangle()
          .fill(resolvedWidgetHighlightColor(at: entry.date))
          .frame(width: 3)
          .cornerRadius(1.5)
      }
      HStack(spacing: 0) {
        // Sunrise keeps its abbreviation ("Sun") because it sits inside the
        // salāh list and a long word there breaks the rhythm. The night rows
        // sit under it with a full-width line to themselves, so they get the
        // real name — "Qiyam" alone would not tell you what it is the time of.
        Text(isSunrise ? (r.abbr ?? r.key) : (secondary || isIshraq ? (r.name ?? r.key) : r.key))
          .font(.system(size: secondary ? 12 : 14, weight: highlight ? .semibold : .regular))
          .foregroundStyle(col)
          .frame(maxWidth: .infinity, alignment: .leading)
          .lineLimit(1)
          .minimumScaleFactor(0.85)
          .padding(.leading, highlight ? 9 : 6)
        Text(r.text)
          .font(.system(size: secondary ? 12 : 14, weight: highlight ? .semibold : .medium))
          .monospacedDigit()
          .foregroundStyle(col)
          .padding(.trailing, 6)
      }
    }
    .frame(maxHeight: .infinity)
  }

  /// The practice strip, drawn under the prayer table at systemLarge.
  ///
  /// This is the merge: at four cells tall there is room for the whole day
  /// AND the record of it, which is the pair people check together — what is
  /// next, and whether this week has held. It is the same widget kind with
  /// one more section, not a tenth entry in the picker.
  ///
  /// The graph alone, across the card's whole width: as many days as fit,
  /// today at the right. The streak and its best ("12 day streak · Best 31")
  /// stood at its left and took half the width the record could use; the
  /// Streak widget and the Log say those.
  ///
  /// Drawn only when the app has actually sent a `practice` block. An absent
  /// block is not a zero streak: those look identical on a home screen and
  /// mean opposite things.
  @ViewBuilder
  private var practiceStrip: some View {
    if let pr = entry.payload?.practice {
      let cell: CGFloat = 8
      let spacing: CGFloat = 2
      VStack(spacing: 6) {
        Rectangle()
          .fill(Color.white.opacity(0.12))
          .frame(height: 1)

        GeometryReader { g in
          PracticeGrid(
            days: pr.days,
            since: pr.since,
            // A column is a cell and a gap; as many as the width holds.
            dayCount: max(7, Int((g.size.width + spacing) / (cell + spacing))),
            cell: cell,
            spacing: spacing,
            accent: resolvedWidgetHighlightColor(at: entry.date)
          )
          .frame(maxWidth: .infinity, alignment: .trailing)
        }
        // Six rows — the five and the fast — and the gaps between them.
        .frame(height: cell * 6 + spacing * 5)
      }
    }
  }

  var body: some View {
    ZStack(alignment: .topTrailing) {
      if #available(iOSApplicationExtension 16.0, *) {
        switch widgetFamily {
        case .accessoryInline:
          inlineWidgetContent
        case .accessoryCircular:
          circularWidgetContent
        case .accessoryRectangular:
          rectangularWidgetContent
        case .systemSmall:
          smallWidgetContent
        case .systemLarge:
          largeContent
            .padding(EdgeInsets(top: 12, leading: 14, bottom: 12, trailing: 14))
        default:
          mediumLargeContent
            .padding(EdgeInsets(top: 12, leading: 14, bottom: 12, trailing: 12))
        }
      } else if widgetFamily == .systemSmall {
        smallWidgetContent
      } else {
        mediumLargeContent
          .padding(EdgeInsets(top: 12, leading: 14, bottom: 12, trailing: 12))
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .clipped()
  }
}

struct WidgetBackgroundCompatModifier: ViewModifier {
  /// The entry's own date, for the Sky theme's card at that hour.
  var date: Date = Date()
  @ViewBuilder
  func body(content: Content) -> some View {
    if #available(iOSApplicationExtension 17.0, *) {
      content.containerBackground(for: .widget) { resolvedWidgetBackground(at: date) }
    } else {
      content.background(resolvedWidgetBackground(at: date))
    }
  }
}

/// The existing home-screen + lock-screen-accessory widget. Renamed
/// from `PrayerWidgetExtensionBundle` so it can be one of two widgets
/// declared by the @main bundle below — adding the Live Activity widget
/// requires we promote the bundle's protocol from `Widget` to
/// `WidgetBundle`.
struct PrayerTimesHomeWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "PrayerTimesWidget", provider: Provider()) { entry in
      PrayerWidgetEntryView(entry: entry)
        .modifier(WidgetBackgroundCompatModifier(date: entry.date))
        // The app has its own language setting; this is what makes the
        // labels below follow it rather than the phone. See mihrabLocale().
        .environment(\.locale, mihrabLocale())
    }
    .configurationDisplayName(widgetGalleryName("widget_name_medium"))
    .description(widgetString("widget_ios_description_prayer_times"))
    .supportedFamilies(supportedFamilies())
    // The card pads itself. With the system\'s margins as well it had both, and the
    // small one had no room for the time of the next prayer ("06:…").
    .contentMarginsDisabled()
  }

  /// Mac Catalyst: the Lock Screen accessory families (`accessoryInline`,
  /// `accessoryCircular`, `accessoryRectangular`) do not exist on macOS — the
  /// Mac has no Lock Screen. WidgetKit still surfaces the `system*` families in
  /// Notification Center / on the desktop, so we compile only those into the
  /// Catalyst binary. The guard is compile-time, so the iOS/iPadOS build keeps
  /// the full accessory set unchanged.
  ///
  /// The `#available(16.0)` check this used to carry is gone: the target now
  /// deploys to iOS 17, so it was a branch the compiler could prove could not
  /// be taken, which reads as a supported configuration to the next person.
  private func supportedFamilies() -> [WidgetFamily] {
    #if targetEnvironment(macCatalyst)
    return [.systemSmall, .systemMedium, .systemLarge]
    #else
    return [
      .systemSmall, .systemMedium, .systemLarge,
      .accessoryInline, .accessoryCircular, .accessoryRectangular,
    ]
    #endif
  }
}

/// This bundle vends the home-screen and Lock-Screen-accessory widgets, and
/// nothing else.
///
/// The Live Activity used to be here too, behind an `#available(16.1)` check,
/// because one extension had to serve both. It now has its own target —
/// `MihrabLiveActivity` — so that this one can deploy to iOS 17 and use
/// `Button(intent:)` without guarding every interactive control.
///
/// THIS BUNDLE IDENTIFIER MUST NOT CHANGE. WidgetKit ties a widget a user has
/// placed to the extension that vends it, so renaming this target or its
/// bundle id turns every already-placed Mihrab widget into a dead
/// placeholder. That is the reason the Live Activity moved out rather than
/// the widgets: nobody places a Live Activity by hand.
@main
struct PrayerWidgetExtensionBundle: WidgetBundle {
  @WidgetBundleBuilder
  var body: some Widget {
    PrayerTimesHomeWidget()
    HijriDateWidget()
    StreakWidget()
    ReadingWidget()
    LogTodayWidget()
    TasbihWidget()
    // iPhone and iPad. On a Mac the buttons would run in the widget's own
    // process, which has no player.
    #if !targetEnvironment(macCatalyst)
    TilawahWidget()
    #endif
  }
}
