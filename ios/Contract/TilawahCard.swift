//  The Tilawah widget's card and its buttons, for the app and the widget.
//
//  This file is in BOTH targets, and has to be. The card is written by the
//  app and read by the widget. And a button here is an `AudioPlaybackIntent`:
//  iOS runs it in the APP's process — started in the background if it is not
//  running, and allowed to begin playing — but only when the app has the very
//  same type in it. In the widget's process alone it could change a drawing
//  and play nothing.

import AppIntents
import Foundation
import WidgetKit

/// The card as `src/widget/tilawahWidget.ts` writes it (`TilawahWidgetState`).
/// Read leniently, as Android's TilawahWidgetStore reads it: what is missing
/// or of the wrong kind is its default, so a card from a newer app is drawn.
struct TilawahCard {
  static let widgetKind = "MihrabTilawah"
  static let key = "widget_tilawah_card"
  static let writtenKey = "widget_tilawah_card_at"

  #if targetEnvironment(macCatalyst)
  private static let suite = "GAW23HT439.group.com.prayerapp"
  #else
  private static let suite = "group.com.prayerapp"
  #endif

  /// How long "playing" is believed with nothing more heard from the app.
  ///
  /// The place and the reciter outlive the app; whether it plays does not. An
  /// app that is closed says so on its way out, but one the system stops for
  /// memory cannot, and another process cannot ask. A listen writes the card
  /// at every ayah, so silence for longer than the longest ayah takes at the
  /// slowest reciter's pace is an app that is gone.
  static let believedFor: TimeInterval = 20 * 60

  var surah = 1
  var ayah = 1
  var ayahCount = 0
  var title = ""
  var reciter = ""
  var position = ""
  var playing = false
  var shuffle = false
  /// Spoken labels for the controls, in the app's language.
  var labels: [String: String] = [:]
  var writtenAt = Date.distantPast

  /// How far through the surah: the ayahs already heard.
  var fraction: Double {
    ayahCount > 0 ? min(1, max(0, Double(ayah - 1) / Double(ayahCount))) : 0
  }

  static func read(from defaults: UserDefaults? = UserDefaults(suiteName: suite)) -> TilawahCard? {
    guard let defaults, let raw = defaults.string(forKey: key), let o = object(raw) else { return nil }
    var card = TilawahCard()
    card.surah = min(114, max(1, o["surah"] as? Int ?? 1))
    card.ayah = max(1, o["ayah"] as? Int ?? 1)
    card.ayahCount = max(0, o["ayahCount"] as? Int ?? 0)
    card.title = o["title"] as? String ?? ""
    card.reciter = o["reciter"] as? String ?? ""
    card.position = o["position"] as? String ?? ""
    card.playing = o["playing"] as? Bool ?? false
    card.shuffle = o["shuffle"] as? Bool ?? false
    card.labels = (o["labels"] as? [String: Any])?.compactMapValues { $0 as? String } ?? [:]
    card.writtenAt = Date(timeIntervalSince1970: defaults.double(forKey: writtenKey))
    return card
  }

  static func write(
    _ json: String?, at now: Date = Date(), to defaults: UserDefaults? = UserDefaults(suiteName: suite)
  ) {
    guard let defaults else { return }
    if let json, object(json) != nil {
      defaults.set(json, forKey: key)
      defaults.set(now.timeIntervalSince1970, forKey: writtenKey)
    } else {
      defaults.removeObject(forKey: key)
      defaults.removeObject(forKey: writtenKey)
    }
    defaults.synchronize()
  }

  /// What a tap is expected to do, drawn before the app has done it: the disc
  /// turns at once and shuffle lights. The app writes the truth after it, so
  /// a play that found nothing to play turns the disc back.
  static func guess(
    _ control: TilawahControl, at now: Date = Date(),
    in defaults: UserDefaults? = UserDefaults(suiteName: suite)
  ) {
    guard let raw = defaults?.string(forKey: key), var o = object(raw),
          let card = read(from: defaults)
    else { return }
    switch control {
    case .play: o["playing"] = !card.isPlaying(at: now)
    case .shuffle: o["shuffle"] = !card.shuffle
    // An arrow starts a listen when none is playing.
    case .prevSurah, .nextSurah, .prevAyah, .nextAyah: o["playing"] = true
    }
    if let json = text(o) { write(json, at: now, to: defaults) }
  }

  /// The app is closing, and the player with it.
  static func stopped(in defaults: UserDefaults? = UserDefaults(suiteName: suite)) {
    guard let raw = defaults?.string(forKey: key), var o = object(raw), o["playing"] as? Bool == true
    else { return }
    o["playing"] = false
    if let json = text(o) { write(json, to: defaults) }
  }

  func isPlaying(at date: Date) -> Bool {
    playing && date.timeIntervalSince(writtenAt) < TilawahCard.believedFor
  }

  private static func object(_ json: String) -> [String: Any]? {
    (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any]
  }

  private static func text(_ o: [String: Any]) -> String? {
    (try? JSONSerialization.data(withJSONObject: o)).flatMap { String(data: $0, encoding: .utf8) }
  }
}

/// The controls, by the names `src/widget/tilawahWidgetTask.ts` knows them by.
enum TilawahControl: String, CaseIterable {
  case play, prevSurah, nextSurah, prevAyah, nextAyah, shuffle
}

/// Who does what a button asks: set by the app when it starts
/// (TilawahWidgetBridge.swift), and nil in the widget's own process.
enum TilawahPlayer {
  @MainActor static var perform: ((TilawahControl) async -> Void)?
}

@available(iOS 17.0, *)
struct TilawahControlIntent: AudioPlaybackIntent {
  static var title: LocalizedStringResource = "widget_intent_tilawah"
  static var isDiscoverable: Bool = false

  @Parameter(title: "Control")
  var control: String

  init() {}
  init(_ control: TilawahControl) { self.control = control.rawValue }

  /// Returns when the app is done, which is what keeps the app running until
  /// the recitation is heard; iOS then draws the card again by itself.
  func perform() async throws -> some IntentResult {
    guard let control = TilawahControl(rawValue: control) else { return .result() }
    TilawahCard.guess(control)
    WidgetCenter.shared.reloadTimelines(ofKind: TilawahCard.widgetKind)
    await TilawahPlayer.perform?(control)
    return .result()
  }
}
