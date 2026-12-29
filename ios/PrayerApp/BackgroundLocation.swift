import CoreLocation
import Foundation
import React
import UIKit

/**
 "My location" kept up while the app is closed — the iPhone half, optional
 and off until asked for (Settings → Location). A PREVIEW: built to the
 same rules as Android's (`BackgroundLocation.kt`) and not yet proven on
 many iPhones.

 WHAT IT COSTS. It uses iOS's two low-power location services and nothing
 else. The significant-change service: iOS itself watches the cell towers
 the phone is already talking to and wakes the app when the phone has moved
 a long way — hundreds of metres at the least, usually kilometres. And the
 visits service: iOS tells the app when the phone has arrived somewhere and
 stayed — which is what reaches an iPad with no cellular radio, and a phone
 whose towers did not change hands on the way. Both are iOS's own
 watching, shared by every app that asks; this app never requests a
 position in the background, and nothing is polled. iOS starts the app again for such a change
 even after it was closed.

 WHAT IT DOES WITH ONE. Nothing, unless the reader turned the setting on
 and iOS allows "Always". Then: a position newer than the app's own place
 and twenty kilometres or more from it is handed to the app's JavaScript
 (`LocationMoved` in `location/backgroundLocation.ts`), which names the new
 town, moves "My location" and writes the alerts and the widgets again —
 the same code as when the app is opened. At most once in half an hour for
 the same destination. A walk across town is not a move.

 ON THE MAC (a preview as well). macOS has neither service for an app,
 and never starts a quit one for a move. But a Mac app keeps running with
 its window closed (the React tree lives on: `SceneDelegate`), so while it
 runs it asks macOS for positions directly — at the accuracy of a few
 kilometres, which a Mac answers from the Wi-Fi networks around it, and
 only when it has moved ten kilometres or more (`distanceFilter`). The same
 `consider` decides what is a move. A new time zone needs nothing here:
 the app delegate starts the JavaScript again, and Today looks for the
 position as at any start.

 The store is separate from the React Native module on purpose: iOS may
 start the app for a change before any JavaScript exists, and the location
 manager must be there, with its delegate, when it does (`resume()` from
 the app delegate). The position waits in `pending` until JavaScript asks.
 */
@objc(MihrabBackgroundLocation)
final class MihrabBackgroundLocation: NSObject, CLLocationManagerDelegate {
  @objc static let shared = MihrabBackgroundLocation()

  static let moveMeters: CLLocationDistance = 20_000
  private static let handoffGap: TimeInterval = 30 * 60
  private let defaults = UserDefaults.standard
  /// The last place and the hand-off: coordinates, so not in UserDefaults,
  /// which goes into every iCloud and computer backup (`PlaceStore`).
  private let saved = PlaceStore(
    movingFrom: UserDefaults.standard,
    keys: [Key.placeLat, Key.placeLng, Key.placeAt, Key.handoffAt, Key.handoffLat, Key.handoffLng]
  )
  private var manager: CLLocationManager?
  private var askDone: ((Bool) -> Void)?
  private var task: UIBackgroundTaskIdentifier = .invalid

  /// A move waiting for JavaScript: latitude, longitude, timestamp (ms).
  private(set) var pending: [String: Double]?
  /// Set while JavaScript is listening.
  var onMove: (([String: Double]) -> Void)?
  /// A move is waiting and no JavaScript is listening: the app delegate
  /// starts the engine (see `startEngineWithoutWindow` there).
  var needsEngine: (() -> Void)?

  private enum Key {
    static let enabled = "mihrab.bgLocation.enabled"
    static let placeLat = "mihrab.bgLocation.placeLat"
    static let placeLng = "mihrab.bgLocation.placeLng"
    static let placeAt = "mihrab.bgLocation.placeAt"
    static let handoffAt = "mihrab.bgLocation.handoffAt"
    static let handoffLat = "mihrab.bgLocation.handoffLat"
    static let handoffLng = "mihrab.bgLocation.handoffLng"
  }

  /// iPhone and iPad: the significant-change service. The Mac: positions
  /// while the app runs (see the top of this file).
  var offered: Bool {
    #if targetEnvironment(macCatalyst)
    return CLLocationManager.locationServicesEnabled()
    #else
    return CLLocationManager.significantLocationChangeMonitoringAvailable()
    #endif
  }

  #if targetEnvironment(macCatalyst)
  /// How far the Mac must move before macOS says so. Under `moveMeters`,
  /// so a move of twenty is never missed for being reported short of it.
  static let macDistanceFilter: CLLocationDistance = 10_000
  #endif

  var enabled: Bool { defaults.bool(forKey: Key.enabled) }

  private func locationManager() -> CLLocationManager {
    if let m = manager { return m }
    let m = CLLocationManager()
    m.delegate = self
    manager = m
    return m
  }

  var permitted: Bool {
    guard offered else { return false }
    return locationManager().authorizationStatus == .authorizedAlways
  }

  /// The reader, or a rule on the phone, said no to any position at all: what
  /// Settings › Location says instead of leaving "Automatic" to look on.
  var refused: Bool {
    let status = locationManager().authorizationStatus
    return status == .denied || status == .restricted
  }

  /// Called at every launch — also the launches iOS makes for a change.
  @objc func resume() {
    guard offered, enabled else { return }
    DispatchQueue.main.async { self.apply() }
  }

  private func apply() {
    guard offered else { return }
    let m = locationManager()
    #if targetEnvironment(macCatalyst)
    // macOS has one level of permission: allowed is "Always".
    if enabled && m.authorizationStatus == .authorizedAlways {
      m.desiredAccuracy = kCLLocationAccuracyThreeKilometers
      m.distanceFilter = MihrabBackgroundLocation.macDistanceFilter
      m.startUpdatingLocation()
    } else {
      m.stopUpdatingLocation()
    }
    #else
    if enabled && m.authorizationStatus == .authorizedAlways {
      m.startMonitoringSignificantLocationChanges()
      m.startMonitoringVisits()
    } else {
      m.stopMonitoringSignificantLocationChanges()
      m.stopMonitoringVisits()
    }
    #endif
  }

  func setEnabled(_ on: Bool) {
    defaults.set(on, forKey: Key.enabled)
    // Off: the place goes too. Nothing listens any more, so nothing needs
    // it; the app says the place again when the setting is turned on.
    if !on { saved.clear() }
    DispatchQueue.main.async { self.apply() }
  }

  /// The place the app is on. The app says it at every launch, found or
  /// not, so the place it already has changes nothing — above all not WHEN
  /// it was found (`confirmPlace`). A new place is as of now.
  func setPlace(latitude: Double, longitude: Double) {
    if saved.has(Key.placeLat),
       saved.double(Key.placeLat) == latitude,
       saved.double(Key.placeLng) == longitude {
      return
    }
    saved.set(latitude, Key.placeLat)
    saved.set(longitude, Key.placeLng)
    saved.set(Date().timeIntervalSince1970, Key.placeAt)
  }

  /// A fresh position has just said the place is where the phone is:
  /// positions older than now are not news.
  func confirmPlace() {
    saved.set(Date().timeIntervalSince1970, Key.placeAt)
  }

  /// Ask iOS for "Always". iOS shows its question once; after that only
  /// the Settings app can change the answer, and this reports what it is.
  func requestAlways(_ done: @escaping (Bool) -> Void) {
    DispatchQueue.main.async {
      guard self.offered else { return done(false) }
      let m = self.locationManager()
      switch m.authorizationStatus {
      case .authorizedAlways:
        done(true)
      case .denied, .restricted:
        done(false)
      default:
        self.askDone = done
        m.requestAlwaysAuthorization()
        // No answer comes back when iOS decides not to ask again.
        DispatchQueue.main.asyncAfter(deadline: .now() + 60) {
          self.answerAsk()
        }
      }
    }
  }

  private func answerAsk() {
    guard let done = askDone else { return }
    askDone = nil
    done(locationManager().authorizationStatus == .authorizedAlways)
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    // "When in use" while the question is up is not the answer yet: iOS
    // reports it first when "Always" is asked of a reader who had none.
    if manager.authorizationStatus != .notDetermined,
       !(askDone != nil && manager.authorizationStatus == .authorizedWhenInUse) {
      answerAsk()
    }
    apply()
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let location = locations.last else { return }
    consider(location)
  }

  func locationManager(_ manager: CLLocationManager, didVisit visit: CLVisit) {
    // An arrival (no departure yet) at a place iOS could put on the map.
    guard visit.departureDate == Date.distantFuture,
          CLLocationCoordinate2DIsValid(visit.coordinate),
          visit.horizontalAccuracy >= 0 else { return }
    // As of now, not of the arrival: iOS tells of a visit some minutes in,
    // and the phone is still there.
    consider(CLLocation(
      coordinate: visit.coordinate,
      altitude: 0,
      horizontalAccuracy: visit.horizontalAccuracy,
      verticalAccuracy: -1,
      timestamp: Date()
    ))
  }

  /// A position iOS has handed over: is it a move the app should update for?
  private func consider(_ location: CLLocation) {
    guard enabled else { return }
    guard saved.has(Key.placeLat) else { return }
    // Older than the app's own place: not news.
    guard location.timestamp.timeIntervalSince1970 > saved.double(Key.placeAt) else { return }
    let place = CLLocation(
      latitude: saved.double(Key.placeLat),
      longitude: saved.double(Key.placeLng)
    )
    guard location.distance(from: place) >= MihrabBackgroundLocation.moveMeters else { return }
    let now = Date().timeIntervalSince1970
    // Only while the place is still the one the app was updated for: moved
    // since (the app opened somewhere else), that destination is news again.
    let handoffAt = saved.double(Key.handoffAt)
    if now - handoffAt < MihrabBackgroundLocation.handoffGap,
       saved.double(Key.placeAt) <= handoffAt {
      let last = CLLocation(
        latitude: saved.double(Key.handoffLat),
        longitude: saved.double(Key.handoffLng)
      )
      if location.distance(from: last) < MihrabBackgroundLocation.moveMeters { return }
    }
    saved.set(now, Key.handoffAt)
    saved.set(location.coordinate.latitude, Key.handoffLat)
    saved.set(location.coordinate.longitude, Key.handoffLng)

    let move: [String: Double] = [
      "latitude": location.coordinate.latitude,
      "longitude": location.coordinate.longitude,
      "timestamp": location.timestamp.timeIntervalSince1970 * 1000,
    ]
    // iOS gives a woken app a few seconds; ask for the half minute the
    // update needs, and give it back when JavaScript says it is done.
    beginTask()
    // Kept until JavaScript says the update is written (`finish`), not
    // only until it is handed over: a reload of the JavaScript in between
    // (a new time zone, on landing) ends the update half done, and the
    // new engine asks for it again (`takePending`).
    pending = move
    if let onMove {
      onMove(move)
    } else {
      // Nobody to hand it to. Either the engine is still starting — it
      // asks for `pending` when it listens — or there is no engine at all:
      // iOS started the app for this move, in the background, and gave it
      // no window. The app delegate knows which.
      needsEngine?()
    }
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    // Nothing to do: the next change is delivered as usual.
  }

  /// The move waiting for JavaScript, if any. Left in place until `finish`.
  func takePending() -> [String: Double]? {
    pending
  }

  private func beginTask() {
    guard task == .invalid else { return }
    task = UIApplication.shared.beginBackgroundTask(withName: "MihrabLocationMoved") { [weak self] in
      self?.endTask()
    }
  }

  func endTask() {
    DispatchQueue.main.async {
      self.pending = nil
      guard self.task != .invalid else { return }
      UIApplication.shared.endBackgroundTask(self.task)
      self.task = .invalid
    }
  }
}

/// The React Native face of `MihrabBackgroundLocation`. The same name and
/// calls as Android's module, so the JavaScript is one piece.
@objc(BackgroundLocation)
final class BackgroundLocation: RCTEventEmitter {
  static let eventName = "BackgroundLocationMoved"
  private let store = MihrabBackgroundLocation.shared

  @objc override static func requiresMainQueueSetup() -> Bool { false }

  override func supportedEvents() -> [String]! { [BackgroundLocation.eventName] }

  override func startObserving() {
    store.onMove = { [weak self] move in
      self?.sendEvent(withName: BackgroundLocation.eventName, body: move)
    }
  }

  override func stopObserving() {
    store.onMove = nil
  }

  @objc(status:rejecter:)
  func status(_ resolve: @escaping RCTPromiseResolveBlock, rejecter _: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      resolve([
        "offered": self.store.offered,
        "enabled": self.store.enabled,
        "permitted": self.store.permitted,
        "refused": self.store.refused,
      ])
    }
  }

  @objc(setEnabled:resolver:rejecter:)
  func setEnabled(_ on: Bool, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter _: @escaping RCTPromiseRejectBlock) {
    store.setEnabled(on)
    DispatchQueue.main.async {
      resolve(self.store.enabled && self.store.permitted)
    }
  }

  @objc(setPlace:longitude:)
  func setPlace(_ latitude: Double, longitude: Double) {
    store.setPlace(latitude: latitude, longitude: longitude)
  }

  @objc func confirmPlace() {
    store.confirmPlace()
  }

  @objc(requestAlways:rejecter:)
  func requestAlways(_ resolve: @escaping RCTPromiseResolveBlock, rejecter _: @escaping RCTPromiseRejectBlock) {
    store.requestAlways { resolve($0) }
  }

  @objc(takePending:rejecter:)
  func takePending(_ resolve: @escaping RCTPromiseResolveBlock, rejecter _: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async { resolve(self.store.takePending()) }
  }

  @objc func finish() {
    store.endTask()
  }
}

/// Where the background keeps the last place it saw: a file of its own in a
/// folder that is in no backup.
///
/// These values were in `UserDefaults.standard`, and UserDefaults is part of
/// an iCloud backup and of a backup to a computer: the coordinates the app
/// stores encrypted everywhere else went along in the clear (security
/// review, Dec 2026). Not the Keychain: a position arrives while the phone
/// is locked, and an item that can be read then is one more thing to get
/// wrong; a file is readable after the first unlock, which is when a
/// position can arrive at all.
///
/// The folder is marked as not for backup and the mark is READ BACK from
/// it, as for the unencrypted fallback (SyncFolder.swift): if it does not
/// say so itself, nothing is written and the place lives in memory until
/// the app says it again at its next launch. The values an older build
/// left in UserDefaults are moved here once and removed there either way.
final class PlaceStore {
  private let lock = NSLock()
  private var values: [String: Double] = [:]
  private let file: URL?

  init(movingFrom defaults: UserDefaults, keys: [String], folder: URL? = PlaceStore.defaultFolder()) {
    file = PlaceStore.kept(folder)?.appendingPathComponent("place.plist")
    if let file = file, let data = try? Data(contentsOf: file),
       let read = (try? PropertyListSerialization.propertyList(from: data, format: nil)) as? [String: Double] {
      values = read
    }
    var moved = false
    for key in keys where defaults.object(forKey: key) != nil {
      if values[key] == nil {
        values[key] = defaults.double(forKey: key)
        moved = true
      }
      defaults.removeObject(forKey: key)
    }
    if moved { save() }
  }

  func has(_ key: String) -> Bool {
    lock.lock(); defer { lock.unlock() }
    return values[key] != nil
  }

  func double(_ key: String) -> Double {
    lock.lock(); defer { lock.unlock() }
    return values[key] ?? 0
  }

  func set(_ value: Double, _ key: String) {
    lock.lock()
    values[key] = value
    lock.unlock()
    save()
  }

  /// Everything gone, and the file with it.
  func clear() {
    lock.lock()
    values = [:]
    lock.unlock()
    if let file = file { try? FileManager.default.removeItem(at: file) }
  }

  private func save() {
    guard let file = file else { return }
    lock.lock()
    let snapshot = values
    lock.unlock()
    guard let data = try? PropertyListSerialization.data(fromPropertyList: snapshot, format: .binary, options: 0) else { return }
    try? data.write(to: file, options: .atomic)
  }

  static func defaultFolder() -> URL? {
    let fm = FileManager.default
    guard let support = try? fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true) else { return nil }
    // Under the bundle's own name: on the Mac outside the sandbox,
    // Application Support is every app's.
    return support
      .appendingPathComponent(Bundle.main.bundleIdentifier ?? "com.hassan.prayerapp", isDirectory: true)
      .appendingPathComponent("BackgroundLocation", isDirectory: true)
  }

  /// The folder, once it says itself that it is not for backup; nil otherwise.
  static func kept(_ folder: URL?) -> URL? {
    guard var dir = folder else { return nil }
    do {
      try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try dir.setResourceValues(values)
      dir.removeAllCachedResourceValues()
      guard try dir.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup == true else { return nil }
      return dir
    } catch {
      return nil
    }
  }
}
