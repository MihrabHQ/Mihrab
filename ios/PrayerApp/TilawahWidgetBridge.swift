import Foundation
import UIKit
import WidgetKit

/**
 The app's end of the Tilawah widget (the widget's is TilawahWidget.swift in
 the extension; what both share, Contract/TilawahCard.swift).

 OUT goes the card: JavaScript writes it whenever the listen's place, the
 player's state, shuffle or the language changes (src/widget/tilawahWidget.ts).

 IN come the buttons. iOS runs them in this process, starting it in the
 background when it is not running, and what they ask goes to JavaScript the
 way the car's buttons go: `CarPlayStore.request`, answered by
 src/car/carPlay.ts with `tilawahWidgetTask`, the Tilawah page's own
 functions. With no JavaScript yet, the request waits and the engine is
 started with no window, as for a car.
 */
@objc final class TilawahWidgetBridge: NSObject {
  /// Before launch is over: a button may be what the app was started for.
  @MainActor static func start() {
    #if !targetEnvironment(macCatalyst)
    TilawahPlayer.perform = { control in
      // Kept running a little past the answer: the place a listen stopped at
      // and the shuffle choice are saved a moment after they change.
      var task = UIBackgroundTaskIdentifier.invalid
      let end = {
        guard task != .invalid else { return }
        UIApplication.shared.endBackgroundTask(task)
        task = .invalid
      }
      // Out of time with no answer: ended here, or iOS ends the app.
      task = UIApplication.shared.beginBackgroundTask(withName: "Tilawah widget", expirationHandler: end)
      await CarPlayStore.shared.ask(["action": "control", "control": control.rawValue])
      DispatchQueue.main.asyncAfter(deadline: .now() + 3, execute: end)
    }
    NotificationCenter.default.addObserver(
      forName: UIApplication.willTerminateNotification, object: nil, queue: .main
    ) { _ in
      TilawahCard.stopped()
      WidgetCenter.shared.reloadTimelines(ofKind: TilawahCard.widgetKind)
    }
    #endif
  }

  /// The card, from JavaScript; nil forgets it.
  @objc static func store(_ json: String?) {
    #if !targetEnvironment(macCatalyst)
    DispatchQueue.main.async {
      TilawahCard.write(json)
      redraw()
    }
    #endif
  }

  // ── Not oftener than WidgetKit listens ──────────────────────────────
  // As WidgetTimelineReloader, and for this one kind: a listen that starts
  // changes state several times in a second, and a reload asked for too soon
  // after another is put off on WidgetKit's schedule. The first goes at once,
  // the rest of a burst become one after it. (While the app plays audio its
  // reloads are not counted against the widget's budget.)
  private static let window: TimeInterval = 1
  private static var last = Date.distantPast
  private static var waiting = false

  private static func redraw() {
    let wait = window - Date().timeIntervalSince(last)
    if wait <= 0 {
      last = Date()
      WidgetCenter.shared.reloadTimelines(ofKind: TilawahCard.widgetKind)
    } else if !waiting {
      waiting = true
      DispatchQueue.main.asyncAfter(deadline: .now() + wait) {
        waiting = false
        last = Date()
        WidgetCenter.shared.reloadTimelines(ofKind: TilawahCard.widgetKind)
      }
    }
  }
}
