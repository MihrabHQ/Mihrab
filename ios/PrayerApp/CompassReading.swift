import Foundation

/// What the compass says, worked out from what CoreLocation says. Kept apart
/// from `CompassModule` so it can be compiled and tested without a phone
/// (`ios/CompassTests/run.sh`): the module owns the sensors, this owns the
/// decisions.
enum CompassReading {
  /// Earth's field is 22 to 67 µT at the surface. Well outside that, the
  /// magnetometer is reading something else: a magnet in a case, a speaker,
  /// a car's dashboard. The bounds are generous on purpose, so that only a
  /// field that cannot be the Earth's is called out.
  static let plausibleField = 15.0...100.0

  /// The accuracy reported, in degrees, while the field is implausible:
  /// poor, but not the negative "do not trust this at all".
  static let interferenceAccuracy = 45.0

  /// Degrees clockwise from TRUE north, in [0, 360).
  ///
  /// CoreLocation's own true heading when it has one (it knows where the
  /// phone actually is). Without a location fix it reports a negative
  /// number, and the answer is the magnetic heading corrected by the
  /// declination for the place the app was given. With neither, magnetic
  /// north, which is all there is.
  static func heading(trueHeading: Double, magneticHeading: Double, declination: Double?) -> Double {
    if trueHeading >= 0 { return normalize(trueHeading) }
    return normalize(magneticHeading + (declination ?? 0))
  }

  /// The event's `accuracy`: degrees of doubt, negative for "needs
  /// calibrating". CoreLocation's figure, made no better than
  /// `interferenceAccuracy` while the field strength says the sensor is
  /// reading something other than the Earth.
  static func accuracy(reported: Double, fieldMicrotesla: Double?) -> Double {
    guard reported >= 0 else { return -1 }
    if let field = fieldMicrotesla, field > 0, !plausibleField.contains(field) {
      return max(reported, interferenceAccuracy)
    }
    return reported
  }

  static func normalize(_ degrees: Double) -> Double {
    let turned = degrees.truncatingRemainder(dividingBy: 360)
    return turned < 0 ? turned + 360 : turned
  }
}
