import Foundation

// The compass's arithmetic, without a phone: `ios/CompassTests/run.sh`.

var failures = 0
func check(_ ok: Bool, _ what: String) {
  if !ok {
    failures += 1
    print("FAIL  \(what)")
  }
}

// Declination against the World Magnetic Model 2025 as computed by an
// independent implementation (the `geomagnetism` npm package, 0.2.0).
// latitude, longitude, decimal year, degrees east.
let reference: [(Double, Double, Double, Double)] = [
  (59.3251, 18.0711, 2027, 7.791),     // Stockholm
  (21.4225, 39.8262, 2027, 3.500),     // Makkah
  (33.5731, -7.5898, 2027, -0.436),    // Casablanca
  (-6.2, 106.8166, 2027, 0.653),       // Jakarta
  (40.7128, -74.006, 2027, -12.455),   // New York
  (64.1466, -21.9426, 2027, -10.986),  // Reykjavik
  (-33.8688, 151.2093, 2027, 12.831),  // Sydney
  (69.6492, 18.9553, 2027, 11.325),    // Tromsø
  (35.6762, 139.6503, 2027, -7.950),   // Tokyo
  (-54.8, -68.3, 2027, 11.612),        // Ushuaia
  (59.3251, 18.0711, 2025.5, 7.539),
  (59.3251, 18.0711, 2029.5, 8.210),
  (1.3521, 103.8198, 2026.9, 0.239),   // Singapore
  (51.5074, -0.1278, 2026.9, 1.230),   // London
]
for (lat, lon, year, want) in reference {
  let got = MagneticDeclination.degrees(latitude: lat, longitude: lon, decimalYear: year)
  check(got != nil && abs(got! - want) < 0.01,
        "declination at \(lat), \(lon) in \(year): \(String(describing: got)), want \(want)")
}

// Outside the model's years the drift is held, not extrapolated.
let at2030 = MagneticDeclination.degrees(latitude: 59.3251, longitude: 18.0711, decimalYear: 2030)
let at2040 = MagneticDeclination.degrees(latitude: 59.3251, longitude: 18.0711, decimalYear: 2040)
check(at2030 == at2040, "the drift is held after 2030")
let at2025 = MagneticDeclination.degrees(latitude: 59.3251, longitude: 18.0711, decimalYear: 2025)
let at2000 = MagneticDeclination.degrees(latitude: 59.3251, longitude: 18.0711, decimalYear: 2000)
check(at2025 == at2000, "and before 2025")

// Not a place: no answer, rather than a number.
check(MagneticDeclination.degrees(latitude: .nan, longitude: 18, decimalYear: 2027) == nil, "NaN latitude")
check(MagneticDeclination.degrees(latitude: 91, longitude: 18, decimalYear: 2027) == nil, "latitude 91")
check(MagneticDeclination.degrees(latitude: 59, longitude: 181, decimalYear: 2027) == nil, "longitude 181")
check(MagneticDeclination.degrees(latitude: 90, longitude: 0, decimalYear: 2027) == nil, "the pole itself")

// The decimal year.
var utc = Calendar(identifier: .gregorian)
utc.timeZone = TimeZone(identifier: "UTC")!
let midYear = utc.date(from: DateComponents(year: 2027, month: 7, day: 2, hour: 12))!
check(abs(MagneticDeclination.decimalYear(midYear) - 2027.5) < 0.001, "2 July noon is half way")

// Heading: CoreLocation's true heading when it has one …
check(CompassReading.heading(trueHeading: 120, magneticHeading: 112, declination: 3) == 120, "true heading wins")
check(CompassReading.heading(trueHeading: 0, magneticHeading: 350, declination: 3) == 0, "a true heading of 0 is a heading")
// … and magnetic plus declination when it has none.
check(abs(CompassReading.heading(trueHeading: -1, magneticHeading: 112, declination: 7.8) - 119.8) < 1e-9, "declination added")
check(abs(CompassReading.heading(trueHeading: -1, magneticHeading: 355, declination: 7.8) - 2.8) < 1e-9, "wraps past north")
check(abs(CompassReading.heading(trueHeading: -1, magneticHeading: 3, declination: -12.5) - 350.5) < 1e-9, "wraps below north")
check(CompassReading.heading(trueHeading: -1, magneticHeading: 112, declination: nil) == 112, "no declination: magnetic")
check(CompassReading.heading(trueHeading: 360, magneticHeading: 0, declination: nil) == 0, "360 is 0")

// Accuracy.
check(CompassReading.accuracy(reported: 12, fieldMicrotesla: 48) == 12, "a normal field changes nothing")
check(CompassReading.accuracy(reported: -1, fieldMicrotesla: 48) == -1, "negative stays negative")
check(CompassReading.accuracy(reported: -2, fieldMicrotesla: 400) == -1, "and is always -1")
check(CompassReading.accuracy(reported: 5, fieldMicrotesla: 400) == 45, "a magnet nearby")
check(CompassReading.accuracy(reported: 5, fieldMicrotesla: 4) == 45, "a shielded sensor")
check(CompassReading.accuracy(reported: 60, fieldMicrotesla: 400) == 60, "never better than reported")
check(CompassReading.accuracy(reported: 5, fieldMicrotesla: nil) == 5, "no field figure")
check(CompassReading.accuracy(reported: 5, fieldMicrotesla: 0) == 5, "a zero field is no figure")

if failures == 0 {
  print("compass: all checks passed")
} else {
  print("compass: \(failures) failed")
  exit(1)
}
