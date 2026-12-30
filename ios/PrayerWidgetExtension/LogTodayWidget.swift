// Log Today — the widget that changes what the app is on a home screen.
//
// Five targets, one per prayer. Tap Dhuhr and it is logged: no launch, no
// navigation. Prayers whose time has not come are not offered, which is the
// same rule the sunnah rows already follow in-app.
//
// ONE TAP MEANS "ON TIME". In the app a prayer can be on time, late, missed
// or made up; a single tap can only mean one of those, and on time is the
// overwhelmingly common case. The widget is a shortcut, not a replacement —
// anything else is a tap into the app.
//
// A TAP MUST BE REVERSIBLE. Tapping a filled cell within a minute clears it.
// Without that the widget is a trap: a mis-tap would put a status on a day
// that the user then has to go and find.
//
// iOS 17 is where Button(intent:) exists. On 16 the buttons are not drawn at
// all — a row of controls that silently do nothing is worse than a card that
// says what it is — and the whole widget deep-links into the Log instead.

import AppIntents
import SwiftUI
import WidgetKit

// MARK: - The intent

/// Writes one tap into the queue and asks WidgetKit to redraw.
///
/// It does NOT write the journal. See WidgetLogQueue.swift: the journal is
/// encrypted and its one writer lives in JS, so this records the intent and
/// the app performs it. The tick appears immediately because the view merges
/// the queue over the payload, not because anything has been persisted yet.
@available(iOS 17.0, *)
struct LogPrayerIntent: AppIntent {
  static var title: LocalizedStringResource = "widget_intent_log_prayer"
  static var isDiscoverable: Bool = false

  @Parameter(title: "Date")
  var dateKey: String

  @Parameter(title: "Prayer")
  var prayer: String

  init() {}

  init(dateKey: String, prayer: String) {
    self.dateKey = dateKey
    self.prayer = prayer
  }

  func perform() async throws -> some IntentResult {
    // Logged on both sides of the write, because "the tap did nothing" has
    // two completely different causes and from outside the process they look
    // identical: the intent never ran, or it ran and the write was dropped.
    // A user reported the first-tap-does-nothing behaviour on 2026-08-29 and
    // there was no way to tell which, because this extension logged nothing
    // at all. See the note at the top of WidgetLogQueue.swift.
    // `notice`, not `info` — see the note in WidgetLogQueue.swift. An
    // `.info` line is memory-only and invisible to a plain `log show`,
    // which is how "the extension logged nothing" was concluded about an
    // intent the system's own log shows running to completion.
    widgetLogLog.notice(
      "LogPrayerIntent \(prayer, privacy: .public) \(dateKey, privacy: .public) performing")
    let stored = WidgetLogQueue.tap(date: dateKey, prayer: prayer)
    WidgetCenter.shared.reloadTimelines(ofKind: "MihrabLogToday")
    if !stored {
      widgetLogLog.error(
        "LogPrayerIntent \(prayer, privacy: .public): tap not stored — the tick will not appear and the app has nothing to drain")
    }
    return .result()
  }
}

// MARK: - Timeline

struct LogTodayEntry: TimelineEntry {
  let date: Date
  let today: WidgetPayload.Today?
  let streak: Int?
  /// Prayers this device has queued but the app has not yet written.
  let queued: Set<String>
  /// Everything the footer's countdown may aim at — the five salāh plus
  /// Sunrise and whichever night marks the user turned on. Separate from
  /// `today.prayers`, which is the LOGGABLE list and always the five: the
  /// chips are what you tap, this is what is next.
  var events: [WidgetPayload.Row] = []
}

// MARK: - Whose clock decides

/// Has this prayer's time arrived, as of `when`?
///
/// NOT `p.due`. That flag is stamped by the app at the moment it writes the
/// payload, so it answers a different question — "was this prayer due when
/// the app was last open" — and the widget was reading it as though it
/// answered this one. An adhan that passed while the phone sat in a pocket
/// left the prayer un-offered until the app was opened, on every platform,
/// because every renderer trusted the same frozen boolean. The widget wakes
/// at the boundary; it has to decide for itself when it gets there.
///
/// Falls back to the flag when the time is unreadable, or when the block
/// describes some other day: dueness derived from today's clock is a claim
/// about today, and asserting it over a stale day would offer prayers for
/// logging against a date the user never touched.
func logIsDue(
  _ p: WidgetPayload.TodayPrayer,
  in today: WidgetPayload.Today,
  at when: Date,
  calendar: Calendar = WallClock.localCalendar
) -> Bool {
  guard today.dateKey == WallClock.dateKey(when, calendar: calendar),
        let at = p.at
  else { return p.due }
  return at <= WallClock.minutes(of: when, calendar: calendar)
}

/// The Log's day (#81): the payload's `today` block while it is today's.
///
/// The block is the journal as the app last saw it, dated the day it was
/// written. The Log's day turns at local midnight, and a phone left alone
/// overnight has not run the app since: the card kept drawing yesterday —
/// its ticks, "5 of 5" — until the app was opened, and a chip tapped the
/// next morning was queued against yesterday. Once the date has moved on,
/// the block is rolled forward from the schedule the payload already
/// carries: today's five at today's times, nothing recorded, which is what
/// the journal holds for a day nobody has logged yet (taps since are in the
/// queue, added on top). Nil when the payload has no entry for today.
func logToday(
  _ p: WidgetPayload,
  at when: Date,
  calendar: Calendar = WallClock.localCalendar
) -> (today: WidgetPayload.Today, day: WidgetPayload.Day?)? {
  guard let block = p.today else { return nil }
  let key = WallClock.dateKey(when, calendar: calendar)
  // Today's, or ahead of the clock (a clock set back): as written.
  if block.dateKey >= key { return (block, nil) }
  guard let day = p.days?.first(where: { $0.dateKey == key }) else { return nil }
  let prayers = block.prayers.map { pr -> WidgetPayload.TodayPrayer in
    let row = day.rows.first { $0.key == pr.key }
    var rolled = WidgetPayload.TodayPrayer(
      key: pr.key, name: pr.name, time: row?.time ?? "", status: nil, due: false)
    rolled.display = row?.display
    rolled.minutes = row?.minutes
    return rolled
  }
  var rolled = WidgetPayload.Today(dateKey: key, logged: 0, loggable: block.loggable, owed: 0, prayers: prayers)
  // A pause still on reaches the new day: the card decides at draw time (T16).
  rolled.pauses = block.pauses
  return (rolled, day)
}

struct LogTodayProvider: TimelineProvider {
  func placeholder(in context: Context) -> LogTodayEntry {
    LogTodayEntry(date: Date(), today: Self.sample, streak: 12, queued: [])
  }

  func getSnapshot(in context: Context, completion: @escaping (LogTodayEntry) -> Void) {
    completion(entry(at: Date(), payload: loadPayload(), fallback: true))
  }

  /// An entry now, and one at each remaining prayer time today.
  ///
  /// `due` is baked into the payload by the app, which computed it at the
  /// moment the payload was written — so without a boundary entry a prayer
  /// whose time arrives while the phone is in a pocket stays un-offered.
  func getTimeline(in context: Context, completion: @escaping (Timeline<LogTodayEntry>) -> Void) {
    let made = timeline(payload: loadPayload(), now: Date())
    completion(Timeline(entries: made.entries, policy: .after(made.refresh)))
  }

  /// From the payload and the moment alone (contract-tests/swift-widgets).
  func timeline(
    payload: WidgetPayload?, now: Date, calendar cal: Calendar = .current
  ) -> (entries: [LogTodayEntry], refresh: Date) {
    let nextMidnight =
      cal.nextDate(after: now, matching: DateComponents(hour: 0, minute: 1), matchingPolicy: .nextTime)
      ?? now.addingTimeInterval(3600)

    var boundaries: [Date] = [now]
    // Read once: every entry below draws from the same payload.
    if let p = payload {
      // The chips advance on the five salāh; the countdown in the footer
      // advances on every event the user has turned on, so both sets are
      // boundaries. Without the second the card sat on "Isha" with the
      // First Third half an hour gone.
      // Minutes, not "HH:mm" (step 1.7).
      // Today's block, rolled onto today's date if the app has not run
      // since midnight (#81) — and that day's own rows.
      let rolled = logToday(p, at: now)
      var times = (rolled?.today.prayers ?? []).map(\.at)
      times += widgetEvents(
        rows: rolled?.day?.rows ?? p.rows,
        sunriseRow: rolled?.day != nil ? rolled?.day?.sunriseRow : p.sunriseRow,
        extraRows: rolled?.day != nil ? rolled?.day?.extraRows : p.extraRows
      ).map(\.at)
      for minutes in times {
        if let d = widgetDate(minutes: minutes, on: now), d > now, d < nextMidnight {
          boundaries.append(d)
        }
      }
    }
    boundaries = Array(Set(boundaries)).sorted()
    return (boundaries.map { entry(at: $0, payload: payload, fallback: false) }, nextMidnight)
  }

  private func entry(at when: Date, payload p: WidgetPayload?, fallback: Bool) -> LogTodayEntry {
    // Rolled onto the entry's own date when the app has not run since
    // midnight (#81), so the chips, a tap and the countdown agree on the day.
    let rolled = p.flatMap { logToday($0, at: when) }
    let today = rolled?.today ?? (fallback ? Self.sample : nil)
    return LogTodayEntry(
      date: when,
      today: today,
      streak: p?.practice?.streak ?? (fallback ? 12 : nil),
      queued: today.map { WidgetLogQueue.pending(for: $0.dateKey) } ?? [],
      events: p.map { p in
        if let day = rolled?.day {
          return widgetEvents(rows: day.rows, sunriseRow: day.sunriseRow, extraRows: day.extraRows)
        }
        return widgetEvents(rows: p.rows, sunriseRow: p.sunriseRow, extraRows: p.extraRows)
      } ?? []
    )
  }

  private func loadPayload() -> WidgetPayload? {
    guard let p = loadStoredWidgetPayload() else { return nil }
    // The most important of the four. A payload whose schedule has run out
    // still carries a `today` block, dated whenever the app was last opened
    // — so a stale one would offer a month-old day's prayers as today's, and
    // a tap would queue a log against THAT date. Not a cosmetic bug: it puts
    // a status on a day the user never touched. See payloadHasExpired.
    guard !payloadHasExpired(p) else { return nil }
    return p
  }

  static let sample = WidgetPayload.Today(
    dateKey: "2026-08-19",
    logged: 2,
    loggable: 5,
    owed: 0,
    prayers: [
      .init(key: "Fajr", name: "Fajr", time: "05:10", status: "on-time", due: true),
      .init(key: "Dhuhr", name: "Dhuhr", time: "13:12", status: "on-time", due: true),
      .init(key: "Asr", name: "Asr", time: "16:57", status: nil, due: true),
      .init(key: "Maghrib", name: "Maghrib", time: "19:56", status: nil, due: false),
      .init(key: "Isha", name: "Isha", time: "21:13", status: nil, due: false),
    ]
  )
}

// MARK: - View

struct LogTodayEntryView: View {
  var entry: LogTodayEntry
  @Environment(\.widgetFamily) var family

  /// What a cell is showing. The four states are the whole design: there is
  /// no fifth, and every prayer is in exactly one of them.
  private enum CellState {
    /// Logged — by the app, or by a tap this widget has queued.
    case done
    /// Its time has come and nothing is recorded. This is the tappable one.
    case due
    /// Recorded as missed. Offered for make-up in the app, not here: a
    /// make-up is a different status and one tap cannot mean two things.
    case missed
    /// Its time has not come. Shown so the day has a shape, never tappable.
    case waiting
  }

  var body: some View {
    if let t = entry.today {
      VStack(alignment: .leading, spacing: 0) {
        header(t)
        Spacer(minLength: 6)
        HStack(spacing: 6) {
          ForEach(Array(t.prayers.enumerated()), id: \.offset) { _, p in
            cell(p, dateKey: t.dateKey)
          }
        }
        Spacer(minLength: 6)
        footer(t)
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .padding(12)
      // On 16 the buttons are absent, so the whole card has to lead
      // somewhere. On 17 a widgetURL still covers the gaps between cells,
      // which is the right place for "open the full row".
      .widgetURL(URL(string: "mihrab://log"))
    } else {
      widgetText("widget_placeholder_open_app")
        .font(.caption)
        .foregroundStyle(widgetMuted)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  @ViewBuilder
  private func header(_ t: WidgetPayload.Today) -> some View {
    HStack(alignment: .firstTextBaseline) {
      // The shared string is "Today"; this heading has always been an
      // all-caps eyebrow. Uppercasing here rather than in the table keeps one
      // entry for one word — and does it per-locale, which matters for the
      // languages that have no upper case at all and for Turkish, whose
      // capital i is not the one a naive uppercase would produce.
      widgetText("widget_log_today")
        .textCase(.uppercase)
        .kerning(1.0)
        .font(.system(size: 9, weight: .semibold))
        .foregroundStyle(widgetMuted)
      Spacer(minLength: 6)
      Text(verbatim: widgetString("widget_log_count", loggedCount(t), loggableCount(t)))
        .font(.system(size: 11, weight: .semibold))
        .foregroundStyle(widgetMuted)
    }
    // Reserve the refresh button's corner, as the large prayer card does.
    .padding(.trailing, 2)
  }

  @ViewBuilder
  private func footer(_ t: WidgetPayload.Today) -> some View {
    HStack(spacing: 6) {
      if let next = nextEvent() {
        Text(verbatim: "\(next.name ?? next.abbr ?? next.key) \(next.text)")
          .font(.system(size: 11))
          .foregroundStyle(widgetMuted)
          .lineLimit(1)
      } else if t.owed > 0 {
        Text(verbatim: widgetString("widget_log_owed", t.owed))
          .font(.system(size: 11))
          .foregroundStyle(dangerColor)
          .lineLimit(1)
      }
      Spacer(minLength: 4)
      if let streak = entry.streak, streak > 0 {
        Text(verbatim: widgetString("widget_streak_inline", streak))
          .font(.system(size: 11, weight: .medium))
          .foregroundStyle(widgetMuted)
          .lineLimit(1)
      }
    }
  }

  /// One prayer. A Button on 17, a plain card on 16.
  ///
  /// Tappable when it is due — that is the log — or when THIS widget queued
  /// it and the app has not written it yet, which is the undo. A prayer the
  /// app has already recorded is not tappable: the undo window has long
  /// passed, and a widget is not where someone changes a status they have
  /// deliberately set. Tapping it would also queue a write that
  /// `logPrayerOnTime` correctly refuses, which is a round trip to nothing.
  @ViewBuilder
  private func cell(_ p: WidgetPayload.TodayPrayer, dateKey: String) -> some View {
    let state = stateOf(p)
    let tappable = state == .due || (state == .done && entry.queued.contains(p.key))
    if #available(iOSApplicationExtension 17.0, *), tappable {
      Button(intent: LogPrayerIntent(dateKey: dateKey, prayer: p.key)) {
        cellBody(p, state)
      }
      .buttonStyle(.plain)
    } else {
      cellBody(p, state)
    }
  }

  @ViewBuilder
  private func cellBody(_ p: WidgetPayload.TodayPrayer, _ state: CellState) -> some View {
    VStack(spacing: 1) {
      Text(glyph(state))
        .font(.system(size: 15, weight: .semibold))
        .foregroundStyle(glyphColor(state))
      Text(p.name)
        .font(.system(size: 9, weight: .medium))
        .foregroundStyle(state == .waiting ? widgetMuted.opacity(0.6) : widgetMuted)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
      Text(p.text)
        .font(.system(size: 9))
        .monospacedDigit()
        .foregroundStyle(widgetMuted.opacity(state == .waiting ? 0.5 : 0.85))
        .lineLimit(1)
    }
    .frame(maxWidth: .infinity)
    .padding(.vertical, 7)
    .background(
      RoundedRectangle(cornerRadius: 10, style: .continuous)
        .fill(background(state))
    )
    .overlay(
      RoundedRectangle(cornerRadius: 10, style: .continuous)
        .strokeBorder(border(state), lineWidth: 1)
    )
  }

  // MARK: - The four states

  private func stateOf(_ p: WidgetPayload.TodayPrayer) -> CellState {
    if entry.queued.contains(p.key) { return .done }
    switch p.status {
    case "on-time", "late", "qadha": return .done
    case "missed": return .missed
    // A paused prayer is drawn as one not yet come: waiting, no tap (T16).
    default: return isDue(p) && !isPaused(p) ? .due : .waiting
    }
  }

  /// Is logging paused for this prayer (T16)? Only while nothing is logged
  /// or queued for it — the journal wins. `WidgetPayloadV1.logPaused`, the
  /// rule the app and the Android card share (the `pause` contract
  /// fixtures), against the block's own date, so a block rolled onto today
  /// keeps a pause that is still on.
  private func isPaused(_ p: WidgetPayload.TodayPrayer) -> Bool {
    guard p.status == nil, !entry.queued.contains(p.key), let t = entry.today else { return false }
    return WidgetPayloadV1.logPaused(date: t.dateKey, prayer: p.key, pauses: t.pauses)
  }

  /// "N of the five that can be logged": worked out again rather than read
  /// when there are pauses, because a rolled block copies yesterday's.
  private func loggableCount(_ t: WidgetPayload.Today) -> Int {
    guard let pauses = t.pauses, !pauses.isEmpty else { return t.loggable }
    return t.prayers.filter { !isPaused($0) }.count
  }

  /// Due as of the moment THIS entry is for, not as of the last payload
  /// write. WidgetKit renders one entry per prayer boundary, so asking the
  /// entry's own date is what turns those wake-ups into a card that
  /// changes.
  private func isDue(_ p: WidgetPayload.TodayPrayer, _ today: WidgetPayload.Today? = nil) -> Bool {
    guard let t = today ?? entry.today else { return p.due }
    return logIsDue(p, in: t, at: entry.date)
  }

  /// What this card counts down to: the earliest event still ahead by the
  /// clock, across the five salāh and whatever else the user has turned on.
  ///
  /// It used to walk the LOGGABLE chips in list order and take the first not
  /// yet due — two mistakes at once. It could not see Sunrise or the night
  /// marks at all, so a phone with the Last Third on read "Fajr" here while
  /// the Lock Screen beside it counted the forty minutes to the Last Third;
  /// and list order is not the clock, so with the First Third on it answered
  /// "Isha" at nine with the First Third half an hour away.
  private func nextEvent() -> WidgetPayload.Row? {
    let nowMinutes = WallClock.minutes(of: entry.date)
    let dated = entry.events.compactMap { row -> (Int, WidgetPayload.Row)? in
      guard let at = row.at else { return nil }
      return (at, row)
    }
    return dated.filter { $0.0 > nowMinutes }.min(by: { $0.0 < $1.0 })?.1
  }

  /// A tick, a plus, an exclamation, or a dot for "not yet". The plus is the
  /// only one that looks like an invitation, which is the point: it is the
  /// only cell a tap does anything to.
  private func glyph(_ state: CellState) -> String {
    switch state {
    case .done: return "✓"
    case .due: return "+"
    case .missed: return "!"
    case .waiting: return "·"
    }
  }

  private func glyphColor(_ state: CellState) -> Color {
    switch state {
    case .done: return resolvedWidgetHighlightColor(at: entry.date)
    case .due: return widgetText
    case .missed: return dangerColor
    case .waiting: return widgetMuted.opacity(0.6)
    }
  }

  private func background(_ state: CellState) -> Color {
    switch state {
    case .done: return resolvedWidgetHighlightColor(at: entry.date).opacity(0.18)
    case .due: return widgetMuted.opacity(0.16)
    case .missed: return dangerColor.opacity(0.14)
    case .waiting: return .clear
    }
  }

  private func border(_ state: CellState) -> Color {
    switch state {
    case .done: return resolvedWidgetHighlightColor(at: entry.date).opacity(0.45)
    case .due: return widgetMuted.opacity(0.35)
    case .missed: return dangerColor.opacity(0.4)
    case .waiting: return widgetMuted.opacity(0.18)
    }
  }

  /// The payload's count plus anything queued since it was written.
  ///
  /// Counting the queue matters more than it looks: without it the tick
  /// appears on the cell and the header still says "2 of 5", and the widget
  /// contradicts itself on the same frame.
  private func loggedCount(_ t: WidgetPayload.Today) -> Int {
    let alreadyLogged = Set(
      t.prayers.filter { ["on-time", "late", "qadha"].contains($0.status ?? "") }.map { $0.key }
    )
    return alreadyLogged.union(entry.queued).count
  }

  private var dangerColor: Color {
    Color(red: 248 / 255, green: 113 / 255, blue: 113 / 255)
  }
}

struct LogTodayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "MihrabLogToday", provider: LogTodayProvider()) { entry in
      LogTodayEntryView(entry: entry)
        .modifier(WidgetBackgroundCompatModifier(date: entry.date))
        // The app has its own language setting; this is what makes the
        // labels below follow it rather than the phone. See mihrabLocale().
        .environment(\.locale, mihrabLocale())
    }
    .configurationDisplayName(widgetGalleryName("widget_name_log"))
    .description(widgetString("widget_ios_description_log"))
    .supportedFamilies([.systemMedium])
    // The card pads itself. With the system\'s margins as well it had both, and the
    // small one had no room for the time of the next prayer ("06:…").
    .contentMarginsDisabled()
  }
}
