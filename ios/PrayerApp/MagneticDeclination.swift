import Foundation

/// The angle between magnetic north and true north at a place, in degrees,
/// east positive: add it to a magnetic heading to get a true one.
///
/// The Qibla bearing is measured from TRUE north, and a magnetometer points
/// at MAGNETIC north. Android has `GeomagneticField` for the difference; iOS
/// has no public equivalent. CoreLocation applies its own correction in
/// `CLHeading.trueHeading`, but only while it has a location fix, and reports
/// -1 otherwise, which is every reader who typed their city in rather than
/// granting location. The compass used to fall back to the magnetic heading
/// there, silently: 8° off in Stockholm, 12° in New York or Sydney.
///
/// This is the World Magnetic Model 2025 (NOAA/NCEI and the British
/// Geological Survey; public domain), the model `GeomagneticField` and
/// CoreLocation are built on: a degree-12 spherical-harmonic expansion with
/// a linear yearly drift. Coefficients from WMM.COF (epoch 2025.0), the
/// arithmetic after the model's own technical report. Valid to the end of
/// 2029; past that the drift is held at its 2030 value, never extrapolated,
/// and the table wants replacing with WMM2030.
///
/// No Foundation beyond `Date` and the maths: `ios/CompassTests/run.sh`
/// compiles this file alone and checks it against reference values.
enum MagneticDeclination {
  static let epoch = 2025.0
  static let validYears = 5.0
  private static let nMax = 12

  // Indexed n(n+1)/2 + m. nT, and nT per year.
  private static let g: [Double] = [0, -29351.8, -1410.8, -2556.6, 2951.1, 1649.3, 1361, -2404.1, 1243.8, 453.6, 895, 799.5, 55.7, -281.1, 12.1, -233.2, 368.9, 187.2, -138.7, -142, 20.9, 64.4, 63.8, 76.9, -115.7, -40.9, 14.9, -60.7, 79.5, -77, -8.8, 59.3, 15.8, 2.5, -11.1, 14.2, 23.2, 10.8, -17.5, 2, -21.7, 16.9, 15, -16.8, 0.9, 4.6, 7.8, 3, -0.2, -2.5, -13.1, 2.4, 8.6, -8.7, -12.9, -1.3, -6.4, 0.2, 2, -1, -0.6, -0.9, 1.5, 0.9, -2.7, -3.9, 2.9, -1.5, -2.5, 2.4, -0.6, -0.1, -0.6, -0.1, 1.1, -1, -0.2, 2.6, -2, -0.2, 0.3, 1.2, -1.3, 0.6, 0.6, 0.5, -0.1, -0.4, -0.2, -1.3, -0.7]
  private static let h: [Double] = [0, 0, 4545.4, 0, -3133.6, -815.1, 0, -56.6, 237.5, -549.5, 0, 278.6, -133.9, 212, -375.6, 0, 45.4, 220.2, -122.9, 43, 106.1, 0, -18.4, 16.8, 48.8, -59.8, 10.9, 72.7, 0, -48.9, -14.4, -1, 23.4, -7.4, -25.1, -2.3, 0, 7.1, -12.6, 11.4, -9.7, 12.7, 0.7, -5.2, 3.9, 0, -24.8, 12.2, 8.3, -3.3, -5.2, 7.2, -0.6, 0.8, 10, 0, 3.3, 0, 2.4, 5.3, -9.1, 0.4, -4.2, -3.8, 0.9, -9.1, 0, 0, 2.9, -0.6, 0.2, 0.5, -0.3, -1.2, -1.7, -2.9, -1.8, -2.3, 0, -1.3, 0.7, 1, -1.4, 0, 0.6, -0.1, 0.8, 0.1, -1, 0.1, 0.2]
  private static let dg: [Double] = [0, 12, 9.7, -11.6, -5.2, -8, -1.3, -4.2, 0.4, -15.6, -1.6, -2.4, -6, 5.6, -7, 0.6, 1.4, 0, 0.6, 2.2, 0.9, -0.2, -0.4, 0.9, 1.2, -0.9, 0.3, 0.9, 0, -0.1, -0.1, 0.5, -0.1, -0.8, -0.8, 0.8, -0.1, 0.2, 0, 0.5, -0.1, 0.3, 0.2, 0, 0.2, 0, -0.1, 0.1, 0.3, -0.3, 0, 0.3, -0.1, 0.1, -0.1, 0.1, 0, 0.1, 0.1, 0, -0.3, 0, -0.1, -0.1, 0, 0, 0, 0, 0, 0, 0, -0.1, 0, 0, -0.1, -0.1, -0.1, -0.1, 0, 0, 0, 0, 0, 0, 0.1, 0, 0, 0, -0.1, 0, -0.1]
  private static let dh: [Double] = [0, 0, -21.5, 0, -27.7, -12.1, 0, 4, -0.3, -4.1, 0, -1.1, 4.1, 1.6, -4.4, 0, -0.5, 2.2, 0.4, 1.7, 1.9, 0, 0.3, -1.6, -0.4, 0.9, 0.7, 0.9, 0, 0.6, 0.5, -0.8, 0, -1, 0.6, -0.2, 0, -0.2, 0.5, -0.4, 0.4, -0.5, -0.6, 0.3, 0.2, 0, -0.3, 0.3, -0.3, 0.3, 0.2, -0.1, -0.2, 0.4, 0.1, 0, 0, 0, -0.2, 0.1, -0.1, 0.1, 0, -0.1, 0.2, 0, 0, 0, 0.1, 0, 0.1, 0, 0, 0.1, 0, 0, 0, 0, 0, 0, 0, -0.1, 0.1, 0, 0, 0, 0, 0, 0, 0, -0.1]

  /// `nil` for coordinates that are not a place, and within a hair of the
  /// geographic poles, where "east of north" stops meaning anything.
  static func degrees(latitude: Double, longitude: Double, date: Date = Date()) -> Double? {
    degrees(latitude: latitude, longitude: longitude, decimalYear: decimalYear(date))
  }

  static func degrees(latitude: Double, longitude: Double, decimalYear: Double) -> Double? {
    guard latitude.isFinite, longitude.isFinite,
          abs(latitude) <= 90, abs(longitude) <= 180,
          abs(latitude) < 89.999 else { return nil }
    let dYear = min(max(decimalYear - epoch, 0), validYears)
    let rad = Double.pi / 180

    // Geodetic (WGS 84, sea level) to geocentric spherical.
    let a = 6378.137, b = 6356.7523142, re = 6371.2
    let epsSq = 1 - (b * b) / (a * a)
    let sinLat = sin(latitude * rad), cosLat = cos(latitude * rad)
    let rc = a / (1 - epsSq * sinLat * sinLat).squareRoot()
    let xp = rc * cosLat, zp = rc * (1 - epsSq) * sinLat
    let r = (xp * xp + zp * zp).squareRoot()
    let sinPhi = zp / r                       // sine of the geocentric latitude
    let cosPhi = (1 - sinPhi * sinPhi).squareRoot()

    // Schmidt semi-normalised associated Legendre functions and their
    // derivatives with respect to latitude.
    let terms = (nMax + 1) * (nMax + 2) / 2
    var p = [Double](repeating: 0, count: terms)
    var dp = [Double](repeating: 0, count: terms)
    var norm = [Double](repeating: 0, count: terms)
    p[0] = 1
    norm[0] = 1
    let x = sinPhi, z = cosPhi
    for n in 1...nMax {
      for m in 0...n {
        let i = n * (n + 1) / 2 + m
        if n == m {
          let i1 = (n - 1) * n / 2 + m - 1
          p[i] = z * p[i1]
          dp[i] = z * dp[i1] + x * p[i1]
        } else if n == 1 {
          p[i] = x * p[0]
          dp[i] = x * dp[0] - z * p[0]
        } else {
          let i1 = (n - 2) * (n - 1) / 2 + m
          let i2 = (n - 1) * n / 2 + m
          if m > n - 2 {
            p[i] = x * p[i2]
            dp[i] = x * dp[i2] - z * p[i2]
          } else {
            let k = Double((n - 1) * (n - 1) - m * m) / Double((2 * n - 1) * (2 * n - 3))
            p[i] = x * p[i2] - k * p[i1]
            dp[i] = x * dp[i2] - z * p[i2] - k * dp[i1]
          }
        }
      }
    }
    for n in 1...nMax {
      let i0 = n * (n + 1) / 2
      norm[i0] = norm[(n - 1) * n / 2] * Double(2 * n - 1) / Double(n)
      for m in 1...n {
        norm[i0 + m] = norm[i0 + m - 1]
          * (Double((n - m + 1) * (m == 1 ? 2 : 1)) / Double(n + m)).squareRoot()
      }
    }

    // The north (bx) and east (by) parts of the field, in the spherical frame.
    let sinLon = sin(longitude * rad), cosLon = cos(longitude * rad)
    var cosM = [Double](repeating: 1, count: nMax + 1)
    var sinM = [Double](repeating: 0, count: nMax + 1)
    cosM[1] = cosLon
    sinM[1] = sinLon
    for m in 2...nMax {
      cosM[m] = cosM[m - 1] * cosLon - sinM[m - 1] * sinLon
      sinM[m] = cosM[m - 1] * sinLon + sinM[m - 1] * cosLon
    }
    var bx = 0.0, by = 0.0, bz = 0.0
    var radial = (re / r) * (re / r)
    for n in 1...nMax {
      radial *= re / r
      for m in 0...n {
        let i = n * (n + 1) / 2 + m
        let gnm = g[i] + dYear * dg[i]
        let hnm = h[i] + dYear * dh[i]
        let pnm = p[i] * norm[i]
        let dpnm = -dp[i] * norm[i]
        let along = gnm * cosM[m] + hnm * sinM[m]
        bz -= radial * along * Double(n + 1) * pnm
        by += radial * (gnm * sinM[m] - hnm * cosM[m]) * Double(m) * pnm
        bx -= radial * along * dpnm
      }
    }
    by /= cosPhi

    // Back to the geodetic frame: north tips by the difference between the
    // two latitudes; east is the same in both.
    let psi = asin(sinPhi) - latitude * rad
    let north = bx * cos(psi) - bz * sin(psi)
    let value = atan2(by, north) / rad
    return value.isFinite ? value : nil
  }

  /// The year with its fraction, in UTC. A day's error moves the answer by
  /// less than a thousandth of a degree.
  static func decimalYear(_ date: Date) -> Double {
    var utc = Calendar(identifier: .gregorian)
    utc.timeZone = TimeZone(identifier: "UTC")!
    let year = utc.component(.year, from: date)
    guard let start = utc.date(from: DateComponents(year: year, month: 1, day: 1)),
          let end = utc.date(from: DateComponents(year: year + 1, month: 1, day: 1)) else {
      return Double(year)
    }
    return Double(year)
      + date.timeIntervalSince(start) / end.timeIntervalSince(start)
  }
}
