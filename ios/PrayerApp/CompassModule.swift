import Foundation
import CoreLocation
import UIKit
import React

/// The Qibla compass's heading, for iOS.
///
/// The contract is the one Android's module keeps (`src/native/CompassModule.ts`):
/// a `CompassHeading` event, `{ heading, accuracy }`, where `heading` is
/// degrees clockwise from TRUE north for the way the screen is turned, and
/// `accuracy` is degrees of doubt, negative for "needs calibrating". And one
/// thing the contract never wrote down because Android does it without
/// being asked: the events KEEP COMING while the compass is on.
///
/// That last part is what this module got wrong for as long as it existed.
/// It forwarded CoreLocation's heading callbacks as they arrived, with a
/// one-degree filter, and CoreLocation only calls back when the heading has
/// CHANGED. Hold the phone still and it says nothing. Two things on the
/// shared side (`useCompassSensor.ts`) are built on a steady stream:
///
///   • The needle moves 15% of the way to each new sample. Fifty samples a
///     second on Android, and it settles in a blink. On iOS a turn of the
///     phone produced a handful of events and then silence, so the needle
///     stopped part of the way there and stayed, pointing wrong, until the
///     hand shook enough to produce more.
///   • A watchdog treats 1.8 s without a sample as a stalled sensor and
///     restarts everything. On iOS that was a phone lying on a table: the
///     compass dropped back to "starting", over and over, for exactly the
///     reader who had put the phone down to read it.
///
/// So the latest reading is re-sent on a timer. CoreLocation is still where
/// the heading comes from (it fuses the magnetometer with the gyroscope and
/// compensates for tilt, which is what Android's rotation vector does), now
/// unfiltered, and the timer turns "when it changes" into "all the time".
///
/// The rest of what was missing:
///
///   • TRUE north with no location fix. `CLHeading.trueHeading` is -1 unless
///     CoreLocation knows where the phone is, which it does not for a reader
///     who chose a city by hand. The module fell back to the magnetic
///     heading without a word. `MagneticDeclination` now corrects it for the
///     coordinates the app passes, which is what Android does everywhere.
///   • The way the screen is turned. The app rotates; CoreLocation measures
///     from the top of the DEVICE unless told otherwise, so the needle was
///     90° out in landscape. `headingOrientation` follows the interface.
///   • The field's strength, as a check on the sensor (`CompassReading`).
///   • A heading failure (strong interference) reported as "needs
///     calibrating" instead of a needle frozen on its last good value.
///
/// Location is neither requested nor started here: a heading needs no
/// permission, and the compass has no business asking for one.
///
/// A simulator has no compass (and neither has a Mac): `headingAvailable()`
/// is false, nothing is sent, and the screen says so after its ten seconds.
/// This can only be tried on a phone.
@objc(CompassModule)
class CompassModule: RCTEventEmitter, CLLocationManagerDelegate {
  /// Events a second. Android's sensor runs at 50; 30 is what the reference
  /// compasses draw at and is as smooth to the eye.
  private static let eventsPerSecond = 30.0

  private var locationManager: CLLocationManager?
  private var hasListeners = false
  private var running = false
  private var timer: Timer?

  /// Degrees to add to a magnetic heading for the place the app was given;
  /// nil when it was given none.
  private var declination: Double?

  /// The last thing CoreLocation said. All of this is touched on the main
  /// queue only.
  private var latestHeading: Double?
  private var latestAccuracy = -1.0

  override init() {
    super.init()
    locationManager = CLLocationManager()
    locationManager?.delegate = self
  }

  override func supportedEvents() -> [String]! {
    return ["CompassHeading"]
  }

  override func startObserving() {
    hasListeners = true
  }

  override func stopObserving() {
    hasListeners = false
  }

  @objc(beginWithLatitude:longitude:)
  func begin(latitude: Double, longitude: Double) {
    DispatchQueue.main.async {
      self.declination = MagneticDeclination.degrees(latitude: latitude, longitude: longitude)
      self.latestHeading = nil
      self.latestAccuracy = -1
      guard CLLocationManager.headingAvailable(), let manager = self.locationManager else { return }
      manager.headingFilter = kCLHeadingFilterNone
      manager.headingOrientation = CompassModule.headingOrientation()
      manager.startUpdatingHeading()
      self.running = true
      self.startTimer()
    }
  }

  @objc
  func stopUpdates() {
    DispatchQueue.main.async {
      self.running = false
      self.timer?.invalidate()
      self.timer = nil
      self.locationManager?.stopUpdatingHeading()
      self.latestHeading = nil
    }
  }

  private func startTimer() {
    timer?.invalidate()
    let timer = Timer(timeInterval: 1 / CompassModule.eventsPerSecond, repeats: true) { [weak self] _ in
      self?.emit()
    }
    // `.common`, so that a finger on the screen does not stop the needle.
    RunLoop.main.add(timer, forMode: .common)
    self.timer = timer
  }

  private func emit() {
    guard running, hasListeners, let heading = latestHeading else { return }
    sendEvent(withName: "CompassHeading", body: [
      "heading": heading,
      "accuracy": latestAccuracy,
    ])
  }

  func locationManager(_ manager: CLLocationManager, didUpdateHeading newHeading: CLHeading) {
    guard running else { return }
    // The screen may have turned since the last reading. The reading in
    // hand was measured for the old orientation; the next is right.
    let orientation = CompassModule.headingOrientation()
    if manager.headingOrientation != orientation {
      manager.headingOrientation = orientation
    }
    latestHeading = CompassReading.heading(
      trueHeading: newHeading.trueHeading,
      magneticHeading: newHeading.magneticHeading,
      declination: declination
    )
    let field = (newHeading.x * newHeading.x + newHeading.y * newHeading.y
      + newHeading.z * newHeading.z).squareRoot()
    latestAccuracy = CompassReading.accuracy(
      reported: newHeading.headingAccuracy,
      fieldMicrotesla: field
    )
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    // "The heading could not be determined", which CoreLocation says of
    // strong magnetic interference. The last heading is all there is to
    // show; what changes is that it is no longer to be trusted.
    if (error as? CLError)?.code == .headingFailure {
      latestAccuracy = -1
    }
  }

  /// Let iOS show its own "move the phone in a figure of eight" when it
  /// wants to. It knows better than the app when the sensor needs it.
  func locationManagerShouldDisplayHeadingCalibration(_ manager: CLLocationManager) -> Bool {
    return true
  }

  /// The way the interface is turned, in CoreLocation's terms, which are
  /// the DEVICE's: the interface's "landscape left" is the device turned to
  /// its "landscape right", and the other way about.
  private static func headingOrientation() -> CLDeviceOrientation {
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    let scene = scenes.first { $0.activationState == .foregroundActive } ?? scenes.first
    switch scene?.interfaceOrientation {
    case .landscapeLeft: return .landscapeRight
    case .landscapeRight: return .landscapeLeft
    case .portraitUpsideDown: return .portraitUpsideDown
    default: return .portrait
    }
  }

  override class func requiresMainQueueSetup() -> Bool {
    return true
  }
}
