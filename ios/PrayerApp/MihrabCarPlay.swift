import Foundation
import React

/**
 CarPlay, as JavaScript sees it (docs/carplay-plan.md; the contract is
 src/native/specs/NativeMihrabCarPlay.ts).

 The car's screens are drawn natively from templates
 (`CarPlaySceneDelegate`), but what is on them — the tabs, the rows, the
 words — is the app's, written by JavaScript as the same two JSON documents
 Android Auto is given (src/car/carCatalogue.ts): the TREE, which changes
 with the reciter, the language and the hour, and LIVE, which moves with
 every ayah. And what a row DOES is the app's too: a press is sent to
 JavaScript as a request, which starts the listen the way the Listen page
 does.

 ── THE CAR MAY BE THERE BEFORE JAVASCRIPT IS ─────────────────────────

 iOS can start the app for a car with no window. So:

  - the documents are KEPT (`CarPlayStore`), and the car is drawn from the
    last ones written before any JavaScript has run;
  - a request made with nobody listening WAITS, and is taken when the
    app's JavaScript starts (`takePending`); the engine is started for it
    (`AppDelegate.startEngineForCar`).

 Nothing is ever played because a car connected.
 */
@objc(MihrabCarPlay)
class MihrabCarPlay: RCTEventEmitter {
  static let requestEvent = "MihrabCarPlayRequest"

  @objc override static func requiresMainQueueSetup() -> Bool { false }

  override func supportedEvents() -> [String]! { [MihrabCarPlay.requestEvent] }

  override func startObserving() {
    CarPlayStore.shared.listener = { [weak self] request in
      self?.sendEvent(withName: MihrabCarPlay.requestEvent, body: request)
    }
  }

  override func stopObserving() {
    CarPlayStore.shared.listener = nil
  }

  /// `{"tree": …}` or `{"live": …}` or both; nil forgets them.
  @objc(setCatalogue:resolve:reject:)
  func setCatalogue(
    _ json: String?,
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      CarPlayStore.shared.write(json)
      resolve(nil)
    }
  }

  /// Why nothing is playing, in the app's language; nil once something is.
  @objc(setError:resolve:reject:)
  func setError(
    _ message: String?,
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      CarPlayStore.shared.error = (message?.isEmpty ?? true) ? nil : message
      resolve(nil)
    }
  }

  /// Whether surahs are being shuffled: the playing screen's button shows it.
  @objc(setShuffle:resolve:reject:)
  func setShuffle(
    _ on: Bool,
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      CarPlayStore.shared.shuffle = on
      resolve(nil)
    }
  }

  /// A request that was waited for (`CarPlayStore.ask`) is done.
  @objc(finished:resolve:reject:)
  func finished(
    _ id: String,
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      CarPlayStore.shared.finished(id)
      resolve(nil)
    }
  }

  /// What the car asked for before anyone was listening, oldest first.
  @objc(takePending:reject:)
  func takePending(
    _ resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    DispatchQueue.main.async {
      let waiting = CarPlayStore.shared.pending
      CarPlayStore.shared.pending = []
      resolve(waiting)
    }
  }
}

/**
 What the car is drawn from, and what it has asked for. Main thread only.

 Kept in the app's own defaults, not the app group's: nothing but this
 process reads it.
 */
final class CarPlayStore {
  static let shared = CarPlayStore()

  private static let treeKey = "mihrab.carplay.tree"
  private static let liveKey = "mihrab.carplay.live"
  /// As src/car/carCatalogue.ts writes it; another version is not read.
  private static let version = 2

  private(set) var tree: [String: Any]?
  private(set) var live: [String: Any]?

  /// Told when the tree, the live document, the error or shuffle changed.
  var onChange: ((Change) -> Void)?
  enum Change { case tree, live, error, shuffle }

  var error: String? {
    didSet { if error != oldValue { onChange?(.error) } }
  }

  var shuffle = false {
    didSet { if shuffle != oldValue { onChange?(.shuffle) } }
  }

  /// JavaScript, when it is listening.
  var listener: (([String: Any]) -> Void)?
  var pending: [[String: Any]] = []
  /// Starts the app's JavaScript when a request finds none (AppDelegate).
  var needsEngine: (() -> Void)?

  private init() {
    tree = CarPlayStore.read(CarPlayStore.treeKey)
    live = CarPlayStore.read(CarPlayStore.liveKey)
  }

  private static func read(_ key: String) -> [String: Any]? {
    guard let data = UserDefaults.standard.data(forKey: key),
          let doc = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
          doc["v"] as? Int == version
    else { return nil }
    return doc
  }

  func write(_ json: String?) {
    guard let json, !json.isEmpty else {
      UserDefaults.standard.removeObject(forKey: CarPlayStore.treeKey)
      UserDefaults.standard.removeObject(forKey: CarPlayStore.liveKey)
      tree = nil
      live = nil
      onChange?(.tree)
      return
    }
    guard let data = json.data(using: .utf8),
          let doc = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    else { return }
    if let next = doc["tree"] as? [String: Any], next["v"] as? Int == CarPlayStore.version {
      tree = next
      if let kept = try? JSONSerialization.data(withJSONObject: next) {
        UserDefaults.standard.set(kept, forKey: CarPlayStore.treeKey)
      }
      onChange?(.tree)
    }
    if let next = doc["live"] as? [String: Any], next["v"] as? Int == CarPlayStore.version {
      live = next
      if let kept = try? JSONSerialization.data(withJSONObject: next) {
        UserDefaults.standard.set(kept, forKey: CarPlayStore.liveKey)
      }
      onChange?(.live)
    }
  }

  /// Hand a request to JavaScript, now or when it starts.
  func request(_ body: [String: Any]) {
    if let listener {
      listener(body)
    } else {
      pending.append(body)
      needsEngine?()
    }
  }

  /// Under the 30 s iOS gives a widget's button.
  private static let patience: TimeInterval = 25
  private var asked: [String: CheckedContinuation<Void, Never>] = [:]

  /// The same request, waited for until JavaScript says it is done: the
  /// Tilawah widget's buttons, which keep the app running for as long as they
  /// wait (TilawahWidgetBridge.swift).
  @MainActor func ask(_ body: [String: Any]) async {
    let id = UUID().uuidString
    await withCheckedContinuation { done in
      asked[id] = done
      request(body.merging(["id": id]) { _, new in new })
      DispatchQueue.main.asyncAfter(deadline: .now() + CarPlayStore.patience) { [weak self] in
        self?.finished(id)
      }
    }
  }

  func finished(_ id: String) {
    asked.removeValue(forKey: id)?.resume()
  }
}
