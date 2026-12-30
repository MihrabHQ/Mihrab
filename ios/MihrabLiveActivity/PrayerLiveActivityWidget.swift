// Prayer Live Activity widget — task #128 (redesigned).
//
// Lives in the PrayerWidgetExtension target only. Declares the
// ActivityConfiguration<…> the OS reads to render the Live Activity on the
// Lock Screen and the Dynamic Island variants (compact / minimal / expanded).
// The host app starts/updates/ends the activity from PrayerLiveActivity.swift
// (main app target) — this file is purely presentation.
//
// Design goals (mirrors the Android Live Activity feature set):
//   • Live countdown to the next prayer via Text(timerInterval:) — ticks
//     every second on-device with no per-second pushes from the app.
//   • Auto-filling progress bar via ProgressView(timerInterval:) spanning the
//     previous → next prayer, so the bar advances on its own (the iOS analogue
//     of the Android foreground-service progress bar).
//   • A compact strip of the day's prayers with the upcoming one accented.
//
// WHAT THE CARD COUNTS DOWN TO IS DECIDED HERE, AT DRAW TIME — not taken
// from the state as pushed. The system redraws the card when its content is
// pushed and again when it goes stale (just after the next prayer); at that
// second redraw the pushed prayer has passed, and `ContentState.aim(at:)`
// finds the one after it from the rows, so the card moves on by itself
// instead of naming a prayer that has come and gone until the app is opened.
//
// Visual language: dark frosted card, a single accent colour (the user's app
// accent) used sparingly for the next-prayer name, countdown, progress bar and
// the highlighted strip cell. Everything else is white at graded opacity so it
// stays legible on the system's lock-screen material in any appearance.

import Foundation
import SwiftUI
import UIKit
import WidgetKit
// On the Mac this draws from macOS 27.3 on: the compact and minimal pieces in
// the menu bar, the card when it is clicked. An SDK from before that has
// ActivityKit and none of it usable there (`NO_MAC_ACTIVITIES`).
#if canImport(ActivityKit) && !NO_MAC_ACTIVITIES
import ActivityKit

/// Its prayer has come and the card is only up for so long before one: with
/// nothing drawn in it the island is its own bare shape again, until the app
/// next runs and takes the card down. Not on the Lock Screen, where a card with
/// nothing in it is an empty box (that one goes on naming the prayer), nor on
/// the Mac, whose app is told at once (`CardPassed`).
@available(iOS 16.1, macCatalyst 27.3, *)
private func leavesIslandBare(_ state: PrayerLiveActivityAttributes.ContentState) -> Bool {
  #if targetEnvironment(macCatalyst)
  return false
  #else
  return state.isOver(at: Date())
  #endif
}

/// The one configuration, for both widgets below.
@available(iOS 16.1, macCatalyst 27.3, *)
private func prayerActivityConfiguration() -> ActivityConfiguration<PrayerLiveActivityAttributes> {
  ActivityConfiguration(for: PrayerLiveActivityAttributes.self) { context in
    #if targetEnvironment(macCatalyst)
    let _ = CardPassed.tellApp(context.state)
    #endif
    LiveActivityContent(state: context.state)
      .activityBackgroundTint(liveActivityBackgroundTint(state: context.state))
      .activitySystemActionForegroundColor(Color.white)
  } dynamicIsland: { context in
    DynamicIsland {
      DynamicIslandExpandedRegion(.leading) {
        DynamicIslandLeading(state: context.state)
      }
      DynamicIslandExpandedRegion(.trailing) {
        DynamicIslandTrailing(state: context.state)
      }
      DynamicIslandExpandedRegion(.bottom) {
        DynamicIslandBottom(state: context.state)
      }
    } compactLeading: {
      if !leavesIslandBare(context.state) { DynamicIslandCompactLeading(state: context.state) }
    } compactTrailing: {
      if !leavesIslandBare(context.state) { DynamicIslandCompactTrailing(state: context.state) }
    } minimal: {
      // Beside another app's this is a circle of its own, which stays.
      if leavesIslandBare(context.state) {
        MihrabMark(color: liveActivityInk(state: context.state), height: 16)
      } else {
        DynamicIslandMinimal(state: context.state)
      }
    }
    .keylineTint(liveActivityInk(state: context.state))
  }
}

/**
 The Lock Screen card and the Dynamic Island — and, from iOS 18, the SMALL
 family too.

 The small family is what CarPlay's Dashboard draws (iOS 26) and what the
 Apple Watch's Smart Stack does (watchOS 11): a tile, with no room for the
 day's strip. Without it both fall back to the Dynamic Island's two compact
 halves — a mark and a countdown, and no word of WHICH prayer the countdown
 is to. With it the tile says the prayer, its time and how long is left
 (`SmallLiveActivityView`).

 No CarPlay entitlement is involved: a Live Activity reaches the car's
 Dashboard by itself (docs/carplay-plan.md).

 One widget and not two chosen in the bundle: a widget bundle's builder
 takes an `if #available` and no `else`, and two widgets for one activity
 would both be asked to draw it. A function's opaque result may differ by
 availability (SE-0360), which is what `body` does.
 */
@available(iOS 16.1, macCatalyst 27.3, *)
struct PrayerLiveActivityWidget: Widget {
  var body: some WidgetConfiguration {
    if #available(iOS 18.0, macCatalyst 27.3, *) {
      return prayerActivityConfiguration().supplementalActivityFamilies([.small])
    } else {
      return prayerActivityConfiguration()
    }
  }
}

#if targetEnvironment(macCatalyst)
/**
 A card whose prayer has come is taken down ("Show from"), or given the next
 one to count to, and only the app can do either: an extension is shown no
 activities, and a card that draws nothing is still an empty pill in the menu
 bar. On a Mac the app is often not running then — closing its window quits it
 — and macOS never runs its background refresh. This redraw does come, just
 after the prayer (`staleAfter`), and from it the app may be opened: hidden,
 by a link that starts nothing but this, after which it quits again
 (`MacCard`, AppDelegate.swift). One that is running is only told. By name,
 because AppKit is not there to a Catalyst build.
 */
@available(macCatalyst 27.3, *)
private enum CardPassed {
  /// The prayer already told of: one redraw draws the card several times.
  private static var told: Double = 0
  private static let lock = NSLock()

  static func tellApp(_ state: PrayerLiveActivityAttributes.ContentState) {
    guard state.nextEpochSeconds <= Date().timeIntervalSince1970 else { return }
    lock.lock()
    defer { lock.unlock() }
    guard told != state.nextEpochSeconds else { return }
    told = state.nextEpochSeconds

    // Mihrab.app/Contents/PlugIns/MihrabLiveActivity.appex
    let app = Bundle.main.bundleURL
      .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    let appId = (Bundle.main.bundleIdentifier ?? "").split(separator: ".").dropLast().joined(separator: ".")
    let open = NSSelectorFromString("openURLs:withApplicationAtURL:configuration:completionHandler:")
    let find = NSSelectorFromString("runningApplicationsWithBundleIdentifier:")
    guard let workspace = (NSClassFromString("NSWorkspace") as? NSObject.Type)?
            .value(forKey: "sharedWorkspace") as? NSObject,
          let how = (NSClassFromString("NSWorkspaceOpenConfiguration") as? NSObject.Type)?.init(),
          let running = NSClassFromString("NSRunningApplication") as? NSObject.Type,
          workspace.responds(to: open), running.responds(to: find)
    else { return }
    let isRunning = (running.perform(find, with: appId)?.takeUnretainedValue() as? [Any])?.isEmpty == false
    how.setValue(false, forKey: "activates")
    how.setValue(false, forKey: "addsToRecentItems")
    // Not the window of one in use.
    how.setValue(!isRunning, forKey: "hides")
    typealias Open = @convention(c) (NSObject, Selector, NSArray, NSURL, NSObject, AnyObject?) -> Void
    unsafeBitCast(workspace.method(for: open), to: Open.self)(
      workspace, open, [URL(string: "mihrab://card-passed")!] as NSArray, app as NSURL, how, nil)
  }
}
#endif

/// The card for wherever it is being drawn: the Lock Screen's, or the tile.
@available(iOS 16.1, macCatalyst 27.3, *)
private struct LiveActivityContent: View {
  let state: PrayerLiveActivityAttributes.ContentState
  var body: some View {
    if #available(iOS 18.0, macCatalyst 27.3, *) {
      FamilyContent(state: state)
    } else {
      LockScreenLiveActivityView(state: state)
    }
  }
}

@available(iOS 18.0, macCatalyst 27.3, *)
private struct FamilyContent: View {
  @Environment(\.activityFamily) private var family
  let state: PrayerLiveActivityAttributes.ContentState
  var body: some View {
    switch family {
    case .small: SmallLiveActivityView(state: state)
    default: LockScreenLiveActivityView(state: state)
    }
  }
}

/**
 The tile: CarPlay's Dashboard and the watch's Smart Stack.

 Read in a glance from a driver's seat, so three things and nothing else:
 the prayer, its time, and the countdown. System fonts and the system's own
 primary and secondary colours, as Apple asks of anything drawn in a car —
 the tile's background is the car's or the watch's, not ours — with the
 countdown alone in the app's accent.
 */
@available(iOS 18.0, macCatalyst 27.3, *)
private struct SmallLiveActivityView: View {
  let state: PrayerLiveActivityAttributes.ContentState
  private let now = Date()
  @Environment(\.colorScheme) private var scheme

  init(state: PrayerLiveActivityAttributes.ContentState) {
    self.state = state
  }

  var body: some View {
    let aim = state.aim(at: now)
    HStack(alignment: .center, spacing: 8) {
      VStack(alignment: .leading, spacing: 2) {
        Text(aim.label)
          .font(.headline)
          .foregroundStyle(.primary)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
        Text(aim.timeText)
          .font(.subheadline)
          .monospacedDigit()
          .foregroundStyle(.secondary)
          .lineLimit(1)
      }
      Spacer(minLength: 4)
      CountdownText(
        aim: aim, now: now,
        font: .system(.title3, design: .rounded).weight(.semibold),
        color: scheme == .dark ? liveActivityInk(state: state) : liveActivityAccent(state: state)
      )
      .multilineTextAlignment(.trailing)
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 8)
    .accessibilityElement(children: .combine)
    .accessibilityLabel(aim.ahead ? "\(aim.label), \(aim.timeText)" : aim.label)
  }
}

// MARK: - Shared date helpers

@available(iOS 16.1, macCatalyst 27.3, *)
private typealias Aim = PrayerLiveActivityAttributes.ContentState.Aim

/// now…next for the live countdown, or nil when nothing is ahead (an
/// invalid range would crash the extension).
@available(iOS 16.1, macCatalyst 27.3, *)
private func countdownRange(_ aim: Aim, now: Date) -> ClosedRange<Date>? {
  guard aim.ahead else { return nil }
  let end = Date(timeIntervalSince1970: aim.epoch)
  guard end > now else { return nil }
  return now...end
}

/// previous…next for the progress bar, or nil when it would be empty.
@available(iOS 16.1, macCatalyst 27.3, *)
private func progressRange(_ aim: Aim) -> ClosedRange<Date>? {
  guard aim.ahead else { return nil }
  var start = aim.prevEpoch
  if start >= aim.epoch { start = aim.epoch - 3600 }
  guard aim.epoch > start else { return nil }
  return Date(timeIntervalSince1970: start)...Date(timeIntervalSince1970: aim.epoch)
}

// MARK: - Reusable pieces

/// Live countdown text. Shows the running timer until the prayer time, then a
/// neutral "now" glyph-time once it has elapsed (until the app pushes the next
/// prayer).
@available(iOS 16.1, macCatalyst 27.3, *)
private struct CountdownText: View {
  let aim: Aim
  let now: Date
  var font: Font
  var color: Color

  var body: some View {
    Group {
      if let range = countdownRange(aim, now: now) {
        Text(timerInterval: range, countsDown: true)
          .font(font)
          .monospacedDigit()
          .foregroundColor(color)
          .lineLimit(1)
          .minimumScaleFactor(0.5)
      } else {
        Text(aim.timeText)
          .font(font)
          .monospacedDigit()
          .foregroundColor(color)
          .lineLimit(1)
          .minimumScaleFactor(0.5)
      }
    }
  }
}

/// Auto-filling linear progress bar from the previous → next prayer.
@available(iOS 16.1, macCatalyst 27.3, *)
private struct PrayerProgressBar: View {
  let state: PrayerLiveActivityAttributes.ContentState
  let aim: Aim
  let now: Date
  var height: CGFloat = 5

  var body: some View {
    // The system's timer bar: it fills on its own, every second, with no
    // redraw — a bar drawn from `Date()` at draw time stood still between
    // pushes, for hours. Its labels are left out so only the bar shows.
    if let range = progressRange(aim) {
      ProgressView(
        timerInterval: range, countsDown: false,
        label: { EmptyView() }, currentValueLabel: { EmptyView() }
      )
      .progressViewStyle(.linear)
      .tint(liveActivityInk(state: state))
      .frame(height: height)
    } else {
      Capsule()
        .fill(Color.white.opacity(0.18))
        .frame(height: height)
    }
  }
}

/// Horizontal strip of the day's prayers; the upcoming one is accented.
@available(iOS 16.1, macCatalyst 27.3, *)
private struct PrayerStrip: View {
  let state: PrayerLiveActivityAttributes.ContentState
  let aim: Aim
  var nameSize: CGFloat = 10
  var timeSize: CGFloat = 11

  var body: some View {
    let rows = state.allRows
    // Nothing is lit once the day's last event has passed.
    let lit = aim.ahead ? aim.key : ""
    if !rows.isEmpty {
      HStack(spacing: 0) {
        ForEach(rows, id: \.key) { row in
          VStack(spacing: 2) {
            Text(row.abbr)
              .font(.system(size: nameSize, weight: .medium))
              .foregroundColor(
                row.key == lit
                  ? liveActivityInk(state: state)
                  : Color.white.opacity(0.5)
              )
              .lineLimit(1)
              .minimumScaleFactor(0.7)
            Text(row.text)
              .font(.system(size: timeSize, design: .monospaced))
              .fontWeight(row.key == lit ? .semibold : .regular)
              .foregroundColor(
                row.key == lit
                  ? Color.white
                  : Color.white.opacity(0.6)
              )
              .lineLimit(1)
              .minimumScaleFactor(0.7)
          }
          .frame(maxWidth: .infinity)
        }
      }
    }
  }
}

// MARK: - Lock-screen card

@available(iOS 16.1, macCatalyst 27.3, *)
private struct LockScreenLiveActivityView: View {
  let state: PrayerLiveActivityAttributes.ContentState
  /// Drawn once per redraw, so every piece of the card agrees on `now`.
  private let now = Date()

  init(state: PrayerLiveActivityAttributes.ContentState) {
    self.state = state
  }

  var body: some View {
    let aim = state.aim(at: now)
    VStack(alignment: .leading, spacing: 10) {
      // Headline: accent dot · prayer name · time, with the live countdown
      // pinned to the trailing edge.
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        Circle()
          .fill(liveActivityInk(state: state))
          .frame(width: 8, height: 8)
          .alignmentGuide(.firstTextBaseline) { d in d[.bottom] - 1 }

        Text(aim.label)
          .font(.system(size: 17, weight: .semibold))
          .foregroundColor(.white)
          .lineLimit(1)

        if aim.ahead {
          Text(aim.timeText)
            .font(.system(size: 13, design: .monospaced))
            .foregroundColor(Color.white.opacity(0.6))
        }

        Spacer(minLength: 6)

        CountdownText(
          aim: aim, now: now,
          font: .system(.title3, design: .rounded).weight(.semibold),
          color: liveActivityInk(state: state)
        )
        .multilineTextAlignment(.trailing)
      }

      // Auto-filling progress toward the next prayer.
      PrayerProgressBar(state: state, aim: aim, now: now)

      // The day's prayer strip with the next one accented.
      PrayerStrip(state: state, aim: aim)
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
    .accessibilityElement(children: .combine)
    .accessibilityLabel(aim.ahead ? "\(aim.label), \(aim.timeText)" : aim.label)
  }
}

// MARK: - The app's mark

/// The niche with its eight-pointed star: Android's status-bar icon
/// (res/drawable/ic_stat_prayer.xml), in the same coordinates.
private struct MihrabNiche: Shape {
  func path(in rect: CGRect) -> Path {
    // The drawing's own box: x 5.3–18.7, y 2–22.
    let k = min(rect.width / 13.4, rect.height / 20)
    func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
      CGPoint(x: rect.midX + (x - 12) * k, y: rect.midY + (y - 12) * k)
    }
    var path = Path()
    func arch(_ side: CGFloat, foot: CGFloat, spring: CGFloat, bend: CGFloat, shoulder: (CGFloat, CGFloat), top: CGFloat) {
      path.move(to: p(12 - side, foot))
      path.addLine(to: p(12 - side, spring))
      path.addQuadCurve(to: p(12 - shoulder.0, shoulder.1), control: p(12 - side, bend))
      path.addLine(to: p(12, top))
      path.addLine(to: p(12 + shoulder.0, shoulder.1))
      path.addQuadCurve(to: p(12 + side, spring), control: p(12 + side, bend))
      path.addLine(to: p(12 + side, foot))
      path.closeSubpath()
    }
    arch(6.7, foot: 22, spring: 10.3, bend: 6.8, shoulder: (3.5, 4.7), top: 2)
    arch(5.1, foot: 20.9, spring: 10.5, bend: 7.6, shoulder: (2.3, 5.9), top: 4.1)
    return path
  }
}

private struct MihrabStar: Shape {
  func path(in rect: CGRect) -> Path {
    let k = min(rect.width / 13.4, rect.height / 20)
    func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
      CGPoint(x: rect.midX + (x - 12) * k, y: rect.midY + (y - 12) * k)
    }
    var path = Path()
    path.addLines([p(9.6, 11.2), p(14.4, 11.2), p(14.4, 16), p(9.6, 16)])
    path.closeSubpath()
    path.addLines([p(12, 10.2), p(15.4, 13.6), p(12, 17), p(8.6, 13.6)])
    path.closeSubpath()
    return path
  }
}

private struct MihrabMark: View {
  let color: Color
  let height: CGFloat
  var body: some View {
    ZStack {
      MihrabNiche().fill(color, style: FillStyle(eoFill: true))
      MihrabStar().fill(color)
    }
    .frame(width: height * 0.67, height: height)
    .accessibilityHidden(true)
  }
}

// MARK: - Dynamic Island regions

@available(iOS 16.1, macCatalyst 27.3, *)
private struct DynamicIslandCompactLeading: View {
  let state: PrayerLiveActivityAttributes.ContentState
  var body: some View {
    MihrabMark(color: liveActivityInk(state: state), height: 18)
      .padding(.leading, 2)
  }
}

@available(iOS 16.1, macCatalyst 27.3, *)
private struct DynamicIslandCompactTrailing: View {
  let state: PrayerLiveActivityAttributes.ContentState
  var body: some View {
    let now = Date()
    let aim = state.aim(at: now)
    let font = Font.system(.body, design: .rounded).weight(.semibold)
    let countdown = CountdownText(aim: aim, now: now, font: font, color: liveActivityInk(state: state))
    // A running timer takes all the width it is offered: the Dynamic Island
    // was as wide as it can be, and the Mac's menu bar offers more still. It
    // is given the room its digits need.
    Text(verbatim: widest(aim, now: now))
      .font(font)
      .monospacedDigit()
      .hidden()
      .overlay(countdown.multilineTextAlignment(.trailing))
      .padding(.trailing, 2)
  }

  /// The longest thing the countdown says until the next redraw.
  private func widest(_ aim: Aim, now: Date) -> String {
    guard let range = countdownRange(aim, now: now) else { return aim.timeText }
    let left = range.upperBound.timeIntervalSince(range.lowerBound)
    return left >= 36_000 ? "00:00:00" : left >= 3_600 ? "0:00:00" : "00:00"
  }
}

@available(iOS 16.1, macCatalyst 27.3, *)
private struct DynamicIslandMinimal: View {
  let state: PrayerLiveActivityAttributes.ContentState
  var body: some View {
    let now = Date()
    CountdownText(
      aim: state.aim(at: now), now: now,
      font: .system(.caption, design: .rounded).weight(.semibold),
      color: liveActivityInk(state: state)
    )
  }
}

@available(iOS 16.1, macCatalyst 27.3, *)
private struct DynamicIslandLeading: View {
  let state: PrayerLiveActivityAttributes.ContentState
  var body: some View {
    let aim = state.aim(at: Date())
    HStack(spacing: 8) {
      MihrabMark(color: liveActivityInk(state: state), height: 26)
      VStack(alignment: .leading, spacing: 1) {
        Text(aim.label)
          .font(.system(size: 16, weight: .semibold))
          .lineLimit(1)
        // Once it has come its time stands where the countdown was.
        if aim.ahead {
          Text(aim.timeText)
            .font(.system(size: 12, design: .monospaced))
            .foregroundColor(.secondary)
        }
      }
    }
    .padding(.leading, 6)
  }
}

@available(iOS 16.1, macCatalyst 27.3, *)
private struct DynamicIslandTrailing: View {
  let state: PrayerLiveActivityAttributes.ContentState
  var body: some View {
    let now = Date()
    CountdownText(
      aim: state.aim(at: now), now: now,
      font: .system(.title2, design: .rounded).weight(.semibold),
      color: liveActivityInk(state: state)
    )
    .multilineTextAlignment(.trailing)
    .padding(.trailing, 6)
  }
}

@available(iOS 16.1, macCatalyst 27.3, *)
private struct DynamicIslandBottom: View {
  let state: PrayerLiveActivityAttributes.ContentState
  var body: some View {
    let now = Date()
    let aim = state.aim(at: now)
    VStack(spacing: 8) {
      PrayerProgressBar(state: state, aim: aim, now: now, height: 6)
      PrayerStrip(state: state, aim: aim, nameSize: 11, timeSize: 12)
    }
    .padding(.horizontal, 4)
    .padding(.top, 6)
  }
}

// MARK: - Helpers

@available(iOS 16.1, macCatalyst 27.3, *)
private func liveActivityAccent(
  state: PrayerLiveActivityAttributes.ContentState
) -> Color {
  // Liquid Glass / system colours active in-app: use the dynamic iOS system
  // tint (the same systemBlue the app's system theme uses), which adapts to
  // light/dark on its own — so the Live Activity matches the selected theme.
  if state.systemTinted {
    return Color(uiColor: .systemBlue)
  }
  return Color(hex: state.accentHex) ?? Color(red: 0.13, green: 0.77, blue: 0.37) // green-500
}

/// The accent for what is drawn in it — the mark, the countdown, the bar —
/// on a card that is dark in every theme (`CardInk`).
@available(iOS 16.1, macCatalyst 27.3, *)
private func liveActivityInk(state: PrayerLiveActivityAttributes.ContentState) -> Color {
  let accent = UIColor(liveActivityAccent(state: state))
    .resolvedColor(with: UITraitCollection(userInterfaceStyle: .dark))
  var (r, g, b, a): (CGFloat, CGFloat, CGFloat, CGFloat) = (0, 0, 0, 0)
  guard accent.getRed(&r, green: &g, blue: &b, alpha: &a) else { return .white }
  let ink = CardInk.readable((Double(r), Double(g), Double(b)))
  return Color(red: ink.r, green: ink.g, blue: ink.b)
}

/// The Lock Screen card's background tint.
///
/// Neutral (a dark scrim) by default. When "Tinted surfaces" is on, the scrim
/// is washed toward the accent so the card matches the app's tinted chrome —
/// modest, because the card draws light text on it, and darkened so it stays a
/// backdrop rather than a fill. `tinted` is Optional (see the attributes
/// file); a running activity from before the upgrade reads as `false`.
@available(iOS 16.1, macCatalyst 27.3, *)
private func liveActivityBackgroundTint(
  state: PrayerLiveActivityAttributes.ContentState
) -> Color {
  guard state.tinted == true else { return Color.black.opacity(0.45) }
  let accent = liveActivityAccent(state: state)
  // Accent at low opacity over the same dark scrim: a coloured backdrop that
  // still holds white text.
  return accent.opacity(0.38)
}

extension Color {
  init?(hex: String) {
    let trimmed = hex.trimmingCharacters(in: .whitespaces)
    let body = trimmed.hasPrefix("#") ? String(trimmed.dropFirst()) : trimmed
    guard body.count == 6, let v = UInt32(body, radix: 16) else { return nil }
    self = Color(
      red: Double((v >> 16) & 0xff) / 255.0,
      green: Double((v >> 8) & 0xff) / 255.0,
      blue: Double(v & 0xff) / 255.0
    )
  }
}
#endif
