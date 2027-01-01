// A copy of mihrab-methods' ports/swift/Sources/MihrabMethods/Methods.swift, made by scripts/sync-methods.ts. Never edit it here.
// The methods: Sweden and Diyanet (the Congress method), Morocco, Algeria,
// Indonesia, Türkiye Takvimi, Kazakhstan, Egypt, Brunei, Qatar, Kuwait, Jordan, Tatarstan, Russia's Central Muftiate, Albania, Bulgaria, Pakistan's Jamia Banuri Town, the United Arab Emirates, Iran's Institute of Geophysics, the United Kingdom's Wifaqul Ulama and Tunisia's Institut National de la Météorologie. A port of src/methods/*.ts — the TypeScript is the reference,
// docs/methods.md says what each does, and the vector check holds this to it.
//
// Every function takes a civil date with the month 0-based, as the TypeScript
// does, and gives minutes past 00:00 UT of that date.
import Foundation

/// Whole days since 1970-01-01 of a civil date; a day past the month's end rolls over, as Date.UTC does.
public func dayKey(_ year: Int, _ month0: Int, _ day: Int) -> Int {
    // days from civil (Howard Hinnant), for the first of the month
    let m = month0 + 1
    let y = m <= 2 ? year - 1 : year
    let era = (y >= 0 ? y : y - 399) / 400
    let yoe = y - era * 400
    let doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
    return era * 146097 + doe - 719468 + day - 1
}

func yearOf(_ key: Int) -> Int {
    // civil from days
    let z = key + 719468
    let era = (z >= 0 ? z : z - 146096) / 146097
    let doe = z - era * 146097
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
    let mp = (5 * doy + 2) / 153
    let m = mp < 10 ? mp + 3 : mp - 9
    return yoe + era * 400 + (m <= 2 ? 1 : 0)
}

private let J2000_DAYS = 10957

/// Days from J2000.0 (noon) of the date's 00:00 UT.
private func d0Of(_ year: Int, _ month0: Int, _ day: Int) -> Double {
    return Double(dayKey(year, month0, day) - J2000_DAYS) - 0.5
}

public struct DayMinutes {
    public var fajr: Double
    public var sunrise: Double
    public var dhuhr: Double
    public var asr: Double
    public var maghrib: Double
    public var isha: Double

    var all: [Double] { return [fajr, sunrise, dhuhr, asr, maghrib, isha] }
    func mapped(_ f: (Double) -> Double) -> DayMinutes {
        return DayMinutes(fajr: f(fajr), sunrise: f(sunrise), dhuhr: f(dhuhr), asr: f(asr), maghrib: f(maghrib), isha: f(isha))
    }
}

// ---------------------------------------------------------------- Morocco

let MOROCCO_SUNRISE_MARGIN = -1.0
let MOROCCO_MAGHRIB_MARGIN = 1.8

func moroccoDipEast(_ heightM: Double) -> Double { return 0.32 + 0.025 * max(heightM, 0).squareRoot() }
func moroccoDipWest(_ heightM: Double) -> Double { return 0.37 + 0.021 * max(heightM, 0).squareRoot() }

private func refractionFromTrue(_ h: Double) -> Double { return (1.02 / tan((h + 10.3 / (h + 5.11)) * RAD)) / 60 }
private func refractionFromApparent(_ h: Double) -> Double { return (1 / tan((h + 7.31 / (h + 4.4)) * RAD)) / 60 }

func moroccoRawMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int,
                       dipDeg: Double? = nil, asrShadow: Double = 1, dipMaghribDeg: Double? = nil) -> DayMinutes {
    let dip = dipDeg ?? moroccoDipEast(0)
    let dipMaghrib = dipMaghribDeg ?? (dip + (moroccoDipWest(0) - moroccoDipEast(0)))
    let d0 = d0Of(year, month0, day)
    func at(_ t: Double) -> SunPosition { return meeusApparentSun(d0 + t / 1440) }
    var noon = 720 - 4 * lon
    for _ in 0..<3 { noon = 720 - 4 * lon - at(noon).eot }
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    let T = (d0 + noon / 1440) / 36525
    let Ma = (357.52911 + 35999.05029 * T) * RAD
    let horizon = -(34.0 / 60 + 0.26667 / (1.00014 - 0.016708 * cos(Ma) - 0.00014 * cos(2 * Ma)))
    func event(_ alt: Double, _ sign: Double, _ start: Double) -> Double {
        var t = start
        for _ in 0..<3 {
            let s = at(t)
            let c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if !(abs(c) <= 1) { return Double.nan }
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    let noonDec = at(noon).dec
    let noonTrue = 90 - abs(lat - noonDec / RAD)
    let noonApparent = noonTrue + refractionFromTrue(noonTrue)
    let asrApparent = atan(1 / (asrShadow + 1 / tan(noonApparent * RAD))) / RAD
    let asrTrue = asrApparent - refractionFromApparent(asrApparent)
    return DayMinutes(
        fajr: event(-19, -1, noon - 420) - 0.5,
        sunrise: event(horizon - dip, -1, noon - 360) + MOROCCO_SUNRISE_MARGIN,
        dhuhr: noon + 5,
        asr: event(asrTrue, 1, noon + 200),
        maghrib: event(horizon - dipMaghrib, 1, noon + 360) + MOROCCO_MAGHRIB_MARGIN,
        isha: event(-17, 1, noon + 420))
}

/// On the minute; nil where a time does not form.
func moroccoMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int,
                    dipDeg: Double? = nil, asrShadow: Double = 1, dipMaghribDeg: Double? = nil) -> DayMinutes? {
    let r = moroccoRawMinutes(lat, lon, year, month0, day, dipDeg: dipDeg, asrShadow: asrShadow, dipMaghribDeg: dipMaghribDeg)
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    return r.mapped { floor($0 + 0.5) }
}

// ---------------------------------------------------------------- Algeria

/// The six events before rounding; `maghrib` here is the sunset.
func algeriaRawMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes {
    let d0 = d0Of(year, month0, day)
    func at(_ t: Double) -> SunPosition { return noaaSun(d0 + t / 1440) }
    var noon = 720 - 4 * lon
    for _ in 0..<3 { noon = 720 - 4 * lon - at(noon).eot }
    let transit = 720 - 4 * lon - at(noon).eot
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    func event(_ altitudeOf: (Double) -> Double, _ sign: Double, _ start: Double) -> Double {
        var t = start
        for _ in 0..<3 {
            let dec = at(t).dec
            let c = (sin(altitudeOf(dec) * RAD) - sp * sin(dec)) / (cp * cos(dec))
            if !(abs(c) <= 1) { return Double.nan }
            t = transit + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    // the signed noon shadow is a northern one: south of the equator, its length
    func asrAltitude(_ dec: Double) -> Double {
        let noonShadow = tan((lat - dec / RAD) * RAD)
        return atan(1 / (asrShadow + (lat >= 0 ? noonShadow : abs(noonShadow)))) / RAD
    }
    return DayMinutes(
        fajr: event({ _ in -18 }, -1, noon - 420),
        sunrise: event({ _ in -0.833 }, -1, noon - 360),
        dhuhr: noon,
        asr: event(asrAltitude, 1, noon + 200),
        maghrib: event({ _ in -0.833 }, 1, noon + 360),
        isha: event({ _ in -17 }, 1, noon + 420))
}

/// Rounded up to the minute, Maghrib three minutes after sunset; nil where a time does not form.
func algeriaMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes? {
    var r = algeriaRawMinutes(lat, lon, year, month0, day, asrShadow: asrShadow)
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    r.maghrib += 3
    return r.mapped { ceil($0 - 1e-9) }
}

// ---------------------------------------------------------------- Indonesia

func kemenagRawMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int,
                       highland: Bool = false, twilightDip: Bool = false, asrShadow: Double = 1) -> DayMinutes {
    let d0 = d0Of(year, month0, day)
    // the ministry's program takes Universal Time for the ephemeris' time: no ΔT
    func at(_ t: Double) -> SunPosition { return preciseApparentSun(d0 + t / 1440, deltaTSeconds: 0) }
    var noon = 720 - 4 * lon
    for _ in 0..<3 { noon = 720 - 4 * lon - at(noon).eot }
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    func hourAngle(_ alt: Double, _ dec: Double) -> Double {
        let c = (sin(alt * RAD) - sp * sin(dec)) / (cp * cos(dec))
        return abs(c) <= 1 ? (4 * acos(c)) / RAD : Double.nan
    }
    func event(_ alt: Double, _ sign: Double, _ start: Double) -> Double {
        var t = start
        for _ in 0..<3 {
            let s = at(t)
            t = 720 - 4 * lon - s.eot + sign * hourAngle(alt, s.dec)
            if !t.isFinite { return Double.nan }
        }
        return t
    }
    let twilight: Double = twilightDip ? 1 : 0
    let horizon: Double = highland ? -2 : -1
    let shadowDec = at(0).dec
    let asrAlt = atan(1 / (asrShadow + tan(abs(lat * RAD - shadowDec)))) / RAD
    var asr = noon + 200
    for _ in 0..<4 {
        let s = at(asr)
        asr = 720 - 4 * lon - s.eot + hourAngle(asrAlt, s.dec)
    }
    return DayMinutes(
        fajr: event(-20 - twilight, -1, noon - 420) + 2,
        sunrise: event(horizon, -1, noon - 360) + -3,
        dhuhr: noon + 3,
        asr: asr + 2,
        maghrib: event(horizon, 1, noon + 360) + 2,
        isha: event(-18 - twilight, 1, noon + 420) + 2)
}

func kemenagMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int,
                    highland: Bool = false, twilightDip: Bool = false, asrShadow: Double = 1,
                    afternoon: (Double, Double)? = nil) -> DayMinutes? {
    var r = kemenagRawMinutes(lat, lon, year, month0, day, highland: highland, twilightDip: twilightDip, asrShadow: asrShadow)
    if let pmPoint = afternoon {
        let pm = kemenagRawMinutes(pmPoint.0, pmPoint.1, year, month0, day, highland: highland, twilightDip: twilightDip, asrShadow: asrShadow)
        r.asr = pm.asr
        r.maghrib = pm.maghrib
        r.isha = pm.isha
    }
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    return r.mapped { ceil($0 - 1e-9) }
}

// ---------------------------------------------------------------- Türkiye Takvimi

private let TAKVIM_SOLSTICE_DECLINATION = 23.38
private let TAKVIM_HORIZON_MARGIN = 2.0
private let TAKVIM_HOLD_SEARCH_DAYS = 200

/// The calendar's temkin by its formula, minutes; a listed place carries its own.
public func takvimTemkin(_ lat: Double, heightM: Double = 250) -> Double {
    let phi = min(abs(lat), 62) * RAD
    let dec = TAKVIM_SOLSTICE_DECLINATION * RAD
    let depth = 0.8416 + 0.03924 * max(0, heightM).squareRoot()
    func hourAngle(_ alt: Double) -> Double {
        return acos(max(-1, min(1, (sin(alt * RAD) - sin(phi) * sin(dec)) / (cos(phi) * cos(dec)))))
    }
    return ((hourAngle(-depth) - hourAngle(0)) / RAD) * 4
}

/// The sun's events of a day at a point, minutes past the day's 00:00 UT; NaN where one does not happen.
private struct TakvimEvents {
    let lat: Double, lon: Double, d0: Double
    let noon: Double, noonDec: Double, sp: Double, cp: Double

    init(_ lat: Double, _ lon: Double, _ key: Int) {
        self.lat = lat
        self.lon = lon
        let d0 = Double(key - J2000_DAYS) - 0.5
        self.d0 = d0
        var n = 720 - 4 * lon
        for _ in 0..<3 { n = 720 - 4 * lon - preciseApparentSun(d0 + n / 1440).eot }
        noon = n
        noonDec = preciseApparentSun(d0 + n / 1440).dec
        sp = sin(lat * RAD)
        cp = cos(lat * RAD)
    }

    func event(_ alt: Double, _ sign: Double, _ start: Double) -> Double {
        var t = start
        for _ in 0..<3 {
            let s = preciseApparentSun(d0 + t / 1440)
            let c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if !(abs(c) <= 1) { return Double.nan }
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }

    func asr(_ shadow: Double) -> Double {
        return event(atan(1 / (shadow + tan(abs(lat * RAD - noonDec)))) / RAD, 1, noon + 200)
    }
}

private func takvimReaches19(_ lat: Double, _ lon: Double, _ key: Int) -> Bool {
    let d0 = Double(key - J2000_DAYS) - 0.5
    func lowest(_ d: Double) -> Double { return abs(lat + preciseApparentSun(d).dec / RAD) - 90 }
    return min(lowest(d0 - lon / 360), lowest(d0 + 0.5)) <= -19
}

/// The day whose night times stand for this one: itself, or the last before it whose night reached 19°.
func takvimHeldNight(_ lat: Double, _ lon: Double, _ key: Int) -> Int {
    for i in 0...TAKVIM_HOLD_SEARCH_DAYS where takvimReaches19(lat, lon, key - i) { return key - i }
    return key
}

/// The calendar's times before rounding: the six the library gives, and İmsâk.
/// How many years back each published year of the calendar takes its sun from
/// (src/methods/turkiyeTakvimi.ts, WHICH YEAR'S SUN): 2027's is 2026's sun on
/// 2027's dates. A year not yet read follows the latest one read.
public let TAKVIM_SUN_YEARS_BACK: [Int: Int] = [2026: 0, 2027: 1]
private let TAKVIM_LATEST_READ = TAKVIM_SUN_YEARS_BACK.keys.max()!

/// The calendar's year a date is printed in (31 December is the next year's, once it is out).
func takvimYearOf(_ year: Int, _ month0: Int, _ day: Int) -> Int {
    let unpublished = TAKVIM_LATEST_READ + 1
    if month0 == 11 && day == 31 { return year + 1 == unpublished ? year : year + 1 }
    if month0 == 0 && day <= 2 && year == unpublished { return year - 1 }
    return year
}

/// The day whose sun the calendar computes the date with.
func takvimSunDay(_ year: Int, _ month0: Int, _ day: Int) -> Int {
    let cal = takvimYearOf(year, month0, day)
    let back = TAKVIM_SUN_YEARS_BACK[cal] ?? (cal > TAKVIM_LATEST_READ ? TAKVIM_SUN_YEARS_BACK[TAKVIM_LATEST_READ]! : 0)
    return dayKey(year - back, month0, day)
}

func takvimRawMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int,
                      temkin: Double? = nil, asrShadow: Double = 1) -> (imsak: Double, times: DayMinutes) {
    let T = temkin ?? takvimTemkin(lat)
    let key = takvimSunDay(year, month0, day)
    let today = TakvimEvents(lat, lon, key)
    let night = takvimHeldNight(lat, lon, key)
    let nightSun = night == key ? today : TakvimEvents(lat, lon, night)
    let ishaNight = takvimHeldNight(lat, lon, key + 1)
    let ishaDay = ishaNight == key + 1 ? key : ishaNight - 1
    let ishaSun = ishaDay == key ? today : TakvimEvents(lat, lon, ishaDay)
    let times = DayMinutes(
        fajr: nightSun.event(-18, -1, nightSun.noon - 420),
        sunrise: today.event(0, -1, today.noon - 360) - T - TAKVIM_HORIZON_MARGIN,
        dhuhr: today.noon + T,
        asr: today.asr(asrShadow) + T,
        maghrib: today.event(0, 1, today.noon + 360) + T + TAKVIM_HORIZON_MARGIN,
        isha: ishaSun.event(-17, 1, ishaSun.noon + 420) + T)
    return (nightSun.event(-19, -1, nightSun.noon - 420) - T, times)
}

/// Rounded up to the minute; Fajr is the calendar's Sabâh. Nil where a time does not form.
func takvimMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int,
                   temkin: Double? = nil, asrShadow: Double = 1) -> DayMinutes? {
    let r = takvimRawMinutes(lat, lon, year, month0, day, temkin: temkin, asrShadow: asrShadow).times
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    return r.mapped { ceil($0 - 1e-9) }
}

// ---------------------------------------------------------------- Kazakhstan

private func kzFix(_ a: Double, _ b: Double) -> Double { return a - b * floor(a / b) }

private func kzJulian(_ year: Int, _ month: Int, _ day: Int) -> Double {
    var y = Double(year), m = Double(month)
    if month <= 2 {
        y -= 1
        m += 12
    }
    let a = floor(y / 100)
    let b = 2 - a + floor(a / 4)
    return floor(365.25 * (y + 4716)) + floor(30.6001 * (m + 1)) + Double(day) + b - 1524.5
}

/// The method's sun: declination (degrees), equation of time (hours).
private func kzSun(_ jd: Double) -> (decl: Double, eqt: Double) {
    let D = jd - 2451545.0
    let g = kzFix(357.529 + 0.98560028 * D, 360)
    let q = kzFix(280.459 + 0.98564736 * D, 360)
    let L = kzFix(q + 1.915 * sin(g * RAD) + 0.02 * sin(2 * g * RAD), 360)
    let e = 23.439 - 0.00000036 * D
    let ra = atan2(cos(e * RAD) * sin(L * RAD), cos(L * RAD)) / RAD / 15
    return (asin(sin(e * RAD) * sin(L * RAD)) / RAD, q / 15 - kzFix(ra, 24))
}

/// The margin the Administration prints a place's day with: Alatau has the north's five minutes from 4 August to 31 December 2027.
public func kazakhstanMarginOn(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int) -> Double {
    let d = (year * 100 + month0) * 100 + day
    if abs(lat - 43.681261) < 1e-4 && abs(lon - 77.116046) < 1e-4 && d >= 20270704 && d <= 20271131 { return 5 }
    return kazakhstanMargin(lat)
}

public func kazakhstanMargin(_ lat: Double) -> Double { return lat >= 48 ? 5 : 3 }

/// Before rounding: the six times, and the sunset the method prints beside Maghrib.
func kazakhstanRawMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int) -> (times: DayMinutes, sunset: Double) {
    let jd = kzJulian(year, month0 + 1, day) - lon / 360
    func midday(_ t: Double) -> Double { return kzFix(12 - kzSun(jd + t).eqt, 24) }
    func at(_ angle: Double, _ t: Double, _ before: Bool) -> Double {
        let decl = kzSun(jd + t).decl
        let x = (-sin(angle * RAD) - sin(decl * RAD) * sin(lat * RAD)) / (cos(decl * RAD) * cos(lat * RAD))
        if !(abs(x) <= 1) { return Double.nan }
        let h = acos(x) / RAD / 15
        return midday(t) + (before ? -h : h)
    }
    func asrAngle(_ t: Double) -> Double { return -atan(1 / (2 + tan(abs(lat - kzSun(jd + t).decl) * RAD))) / RAD }
    var fajr = at(15, 5.0 / 24, true)
    let sunrise = at(0.833, 6.0 / 24, true)
    let dhuhr = midday(12.0 / 24)
    let asr = at(asrAngle(13.0 / 24), 13.0 / 24, false)
    let sunset = at(0.833, 18.0 / 24, false)
    var isha = at(15, 18.0 / 24, false)
    let portion = (15.0 / 60) * kzFix(sunrise - sunset, 24)
    if !fajr.isFinite || kzFix(sunrise - fajr, 24) > portion { fajr = sunrise - portion }
    if !isha.isFinite || kzFix(isha - sunset, 24) > portion { isha = sunset + portion }
    let margin = kazakhstanMarginOn(lat, lon, year, month0, day)
    func ut(_ h: Double) -> Double { return (h - lon / 15) * 60 }
    return (DayMinutes(fajr: ut(fajr), sunrise: ut(sunrise) - margin, dhuhr: ut(dhuhr) + margin, asr: ut(asr) + margin,
                       maghrib: ut(sunset) + margin, isha: ut(isha)), ut(sunset))
}

/// Rounded to the nearest minute; Asr is the Hanafi one the table carries. Nil where a time does not form.
func kazakhstanMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int) -> DayMinutes? {
    let r = kazakhstanRawMinutes(lat, lon, year, month0, day).times
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    return r.mapped { floor($0 + 0.5) }
}

// ---------------------------------------------------------------- Egypt

/// Before rounding: Meeus's sun at each time's own moment; Asr's noon shadow from the declination of local noon.
func egyptRawMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes {
    let d0 = d0Of(year, month0, day)
    func at(_ t: Double) -> SunPosition { return meeusApparentSun(d0 + t / 1440) }
    var noon = 720 - 4 * lon
    for _ in 0..<3 { noon = 720 - 4 * lon - at(noon).eot }
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    let asrAltitude = atan(1 / (asrShadow + tan(abs(lat * RAD - at(noon).dec)))) / RAD
    func event(_ altitude: Double, _ sign: Double, _ start: Double) -> Double {
        var t = noon + start
        for _ in 0..<4 {
            let s = at(t)
            let c = (sin(altitude * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if !(abs(c) <= 1) { return Double.nan }
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    return DayMinutes(
        fajr: event(-19.5, -1, -420),
        sunrise: event(-0.845, -1, -360),
        dhuhr: noon,
        asr: event(asrAltitude, 1, 200),
        maghrib: event(-0.845, 1, 360),
        isha: event(-17.5, 1, 420))
}

/// Rounded to the nearest minute. Nil where a time does not form.
func egyptMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes? {
    let r = egyptRawMinutes(lat, lon, year, month0, day, asrShadow: asrShadow)
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    return r.mapped { floor($0 + 0.5) }
}

// ---------------------------------------------------------------- Brunei

let BRUNEI_LAT = 4.892
let BRUNEI_LON = 114.9355

/// The whole minutes a district adds to the capital's table: those its longitude lies west of the capital's.
func bruneiDistrictMinutes(_ lon: Double) -> Double {
    return max(0, floor((BRUNEI_LON - lon) * 4 + 0.5))
}

/// Before rounding: the capital's table from Meeus's sun at 0h UT of the date, plus the district's minutes.
func bruneiRawMinutes(_ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes {
    let s = meeusApparentSun(d0Of(year, month0, day))
    let add = bruneiDistrictMinutes(lon)
    let transit = 720 - 4 * BRUNEI_LON - s.eot
    let sp = sin(BRUNEI_LAT * RAD), cp = cos(BRUNEI_LAT * RAD)
    func event(_ altitude: Double, _ sign: Double) -> Double {
        let c = (sin(altitude * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
        return transit + (sign * 4 * acos(c)) / RAD
    }
    let asrAltitude = atan(1 / (asrShadow + tan(abs(BRUNEI_LAT * RAD - s.dec)))) / RAD
    return DayMinutes(
        fajr: event(-20, -1) + add,
        sunrise: event(-0.833, -1) + add,
        dhuhr: transit + 1.06 + add,
        asr: event(asrAltitude, 1) + add,
        maghrib: event(-0.833, 1) + add,
        isha: event(-18, 1) + add)
}

/// Rounded to the nearest minute.
func bruneiMinutes(_ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes? {
    return bruneiRawMinutes(lon, year, month0, day, asrShadow: asrShadow).mapped { floor($0 + 0.5) }
}

// ---------------------------------------------------------------- Qatar

/// The year whose sun the kept table is computed with, and how far into its date (days).
let QATAR_SUN_YEAR = 2009
let QATAR_SUN_AT = -0.28
/// 1 Muharram 1448: Dhuhr and Asr carry their minute from here (month 0-based).
let QATAR_NEW_TIMES_FROM = (2026, 5, 16)
/// Ramadan as the House's calendar dates it (month 0-based), first and last day: Maghrib a minute later.
/// Maghrib a minute later on these days every year (month 0-based, day; first and last): the kept table's own.
let QATAR_KEPT_MAGHRIB = [((8, 13), (8, 16)), ((8, 25), (8, 27))]
let QATAR_RAMADAN = [((2025, 2, 1), (2025, 2, 29)), ((2026, 1, 18), (2026, 2, 19)), ((2027, 1, 8), (2027, 2, 8)), ((2028, 0, 28), (2028, 1, 25))]

/// Before rounding: the kept table: Meeus's sun of the same month and day of 2009, 6.7 hours before the date begins, at each time's own moment; Asr from noon's declination; margins -1, 0, +1, +1, +2 (Dhuhr and Asr from 16 June 2026; Maghrib a minute more in the House's Ramadan and on the September days the table carries by hand); Isha ninety minutes on the rounded Maghrib.
func qatarRawMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes {
    let d0 = d0Of(QATAR_SUN_YEAR, month0, day) + QATAR_SUN_AT
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    var noonDec = 0.0
    do {
        var t = 720 - 4 * lon
        for _ in 0..<4 {
            let s = meeusApparentSun(d0 + t / 1440)
            t = 720 - 4 * lon - s.eot
            noonDec = s.dec
        }
    }
    func event(_ altitude: Double, _ sign: Double, asr: Bool = false) -> Double {
        var t = 720 - 4 * lon
        for _ in 0..<4 {
            let s = meeusApparentSun(d0 + t / 1440)
            let transit = 720 - 4 * lon - s.eot
            if sign == 0 { t = transit; continue }
            let a = asr ? atan(1 / (asrShadow + tan(abs(lat * RAD - noonDec)))) / RAD : altitude
            let c = (sin(a * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if !(abs(c) <= 1) { return Double.nan }
            t = transit + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    let key = dayKey(year, month0, day)
    let late: Double = key >= dayKey(QATAR_NEW_TIMES_FROM.0, QATAR_NEW_TIMES_FROM.1, QATAR_NEW_TIMES_FROM.2) ? 1 : 0
    let ramadan: Double = QATAR_RAMADAN.contains(where: { dayKey($0.0.0, $0.0.1, $0.0.2) <= key && key <= dayKey($0.1.0, $0.1.1, $0.1.2) }) ? 1 : 0
    let md = month0 * 100 + day
    let kept: Double = QATAR_KEPT_MAGHRIB.contains(where: { $0.0.0 * 100 + $0.0.1 <= md && md <= $0.1.0 * 100 + $0.1.1 }) ? 1 : 0
    let maghrib = event(-0.8333, 1) + 2 + ramadan + kept
    return DayMinutes(
        fajr: event(-18, -1) - 1,
        sunrise: event(-0.8333, -1),
        dhuhr: event(0, 0) + late,
        asr: event(0, 1, asr: true) + late,
        maghrib: maghrib,
        isha: floor(maghrib + 0.5) + 90)
}

/// Rounded to the nearest minute. Nil where a time does not form.
func qatarMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes? {
    let r = qatarRawMinutes(lat, lon, year, month0, day, asrShadow: asrShadow)
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    return r.mapped { floor($0 + 0.5) }
}

// ---------------------------------------------------------------- Kuwait

let KUWAIT_LAT = 29.33
let KUWAIT_LON = 48.005
let KUWAIT_TABLE_YEAR = 1978

/// The whole minutes an area adds to the city's table (west later, east earlier).
func kuwaitAreaMinutes(_ lon: Double) -> Double {
    return floor((KUWAIT_LON - lon) * 4 + 0.5)
}

/// Before rounding: Kuwait City's table — the day of 1978, whatever the year — plus the area's minutes.
func kuwaitRawMinutes(_ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes {
    let d0 = d0Of(KUWAIT_TABLE_YEAR, month0, (month0 == 1 && day == 29) ? 28 : day)
    let add = kuwaitAreaMinutes(lon)
    func at(_ t: Double) -> SunPosition { return meeusApparentSun(d0 + t / 1440) }
    var noon = 720 - 4 * KUWAIT_LON
    for _ in 0..<3 { noon = 720 - 4 * KUWAIT_LON - at(noon).eot }
    let sp = sin(KUWAIT_LAT * RAD), cp = cos(KUWAIT_LAT * RAD)
    let asrAltitude = atan(1 / (asrShadow + tan(abs(KUWAIT_LAT * RAD - at(noon).dec)))) / RAD
    func event(_ altitude: Double, _ sign: Double, _ start: Double) -> Double {
        var t = noon + start
        for _ in 0..<4 {
            let s = at(t)
            let c = (sin(altitude * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            t = 720 - 4 * KUWAIT_LON - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    return DayMinutes(
        fajr: event(-18, -1, -420) + add,
        sunrise: event(-0.8333, -1, -360) + add,
        dhuhr: noon + add,
        asr: event(asrAltitude, 1, 200) + 0.15 + add,
        maghrib: event(-0.8333, 1, 360) + add,
        isha: event(-17.5, 1, 420) + add)
}

/// Rounded to the nearest minute.
func kuwaitMinutes(_ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes? {
    return kuwaitRawMinutes(lon, year, month0, day, asrShadow: asrShadow).mapped { floor($0 + 0.5) }
}

// ---------------------------------------------------------------- Jordan

/// Before rounding: Morocco's kind of program with Jordan's figures — 18° and 18°, the zone's horizon allowances, its Fajr margin.
func jordanRawMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int,
                      dipDeg: Double = 0, asrShadow: Double = 1, dipMaghribDeg: Double? = nil, fajrMinutes: Double = 0) -> DayMinutes {
    let dipMaghrib = dipMaghribDeg ?? dipDeg
    let d0 = d0Of(year, month0, day)
    func at(_ t: Double) -> SunPosition { return meeusApparentSun(d0 + t / 1440) }
    var noon = 720 - 4 * lon
    for _ in 0..<3 { noon = 720 - 4 * lon - at(noon).eot }
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    let T = (d0 + noon / 1440) / 36525
    let Ma = (357.52911 + 35999.05029 * T) * RAD
    let horizon = -(34.0 / 60 + 0.26667 / (1.00014 - 0.016708 * cos(Ma) - 0.00014 * cos(2 * Ma)))
    func event(_ alt: Double, _ sign: Double, _ start: Double) -> Double {
        var t = start
        for _ in 0..<3 {
            let s = at(t)
            let c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if !(abs(c) <= 1) { return Double.nan }
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    let noonTrue = 90 - abs(lat - at(noon).dec / RAD)
    let noonApparent = noonTrue + refractionFromTrue(noonTrue)
    let asrApparent = atan(1 / (asrShadow + 1 / tan(noonApparent * RAD))) / RAD
    let asrTrue = asrApparent - refractionFromApparent(asrApparent)
    return DayMinutes(
        fajr: event(-18, -1, noon - 420) + fajrMinutes,
        sunrise: event(horizon - dipDeg, -1, noon - 360),
        dhuhr: noon,
        asr: event(asrTrue, 1, noon + 200),
        maghrib: event(horizon - dipMaghrib, 1, noon + 360),
        isha: event(-18, 1, noon + 420))
}

/// Rounded to the nearest minute. Nil where a time does not form.
func jordanMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int,
                   dipDeg: Double = 0, asrShadow: Double = 1, dipMaghribDeg: Double? = nil, fajrMinutes: Double = 0) -> DayMinutes? {
    let r = jordanRawMinutes(lat, lon, year, month0, day, dipDeg: dipDeg, asrShadow: asrShadow, dipMaghribDeg: dipMaghribDeg, fajrMinutes: fajrMinutes)
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    return r.mapped { floor($0 + 0.5) }
}

// ---------------------------------------------------------------- Tatarstan

/// As printed, whole minutes: the dawn at 18° rounded down, the rest rounded up, Asr at two shadows on the apparent sun, Isha at 15°; where the 18° twilight does not form, the dawn 121 minutes before sunrise and Isha 90 after Maghrib. Nil where a time does not form.
func tatarstanMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, dipDeg: Double = 0) -> DayMinutes? {
    let d0 = d0Of(year, month0, day)
    func at(_ t: Double) -> SunPosition { return meeusApparentSun(d0 + t / 1440) }
    var noon = 720 - 4 * lon
    for _ in 0..<3 { noon = 720 - 4 * lon - at(noon).eot }
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    func event(_ alt: Double, _ sign: Double) -> Double {
        var t = noon + sign * 300
        var forms = true
        for _ in 0..<6 {
            let s = at(t)
            let c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            forms = abs(c) <= 1
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(max(-1, min(1, c)))) / RAD
        }
        return forms ? t : Double.nan
    }
    // The hour angle held at its limit where the sun only grazes the altitude.
    func clamped(_ alt: Double, _ sign: Double) -> Double {
        var t = noon + sign * 300
        for _ in 0..<6 {
            let s = at(t)
            let c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(max(-1, min(1, c)))) / RAD
        }
        return t
    }
    // Revision 2: the 18° twilight forms if the sun gets that low at the lower
    // transit after (Isha) or before (the dawn) this noon, that moment's declination.
    func reaches(_ depression: Double, _ sign: Double) -> Bool {
        let dec = at(noon + sign * 720).dec
        return sp * sin(dec) - cp * cos(dec) <= sin(-depression * RAD)
    }
    let noonTrue = 90 - abs(lat - at(noon).dec / RAD)
    let noonApparent = noonTrue + refractionFromTrue(noonTrue)
    let asrApparent = atan(1 / (2 + 1 / tan(noonApparent * RAD))) / RAD
    let asr = event(asrApparent - refractionFromApparent(asrApparent), 1)
    let rise = event(-(0.8333 + dipDeg), -1), sset = event(-(0.8333 + dipDeg), 1)
    if !(rise.isFinite && sset.isFinite && asr.isFinite) { return nil }
    let sunrise = ceil(rise), maghrib = ceil(sset)
    let dawnForms = reaches(18, -1), duskForms = reaches(18, 1)
    return DayMinutes(
        fajr: dawnForms ? floor(clamped(-18, -1)) : sunrise - 121,
        sunrise: sunrise,
        dhuhr: ceil(noon),
        asr: ceil(asr),
        maghrib: maghrib,
        isha: duskForms ? ceil(event(-15, 1)) : maghrib + 90)
}

// ---------------------------------------------------------------- Russia: the Central Muftiate

/// The six with margin and rounding, whole minutes; NaN where the sun does not reach a time's altitude.
private func cdumPrinted(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int) -> DayMinutes {
    let jd = kzJulian(year, month0 + 1, day) - lon / 360
    func midday(_ t: Double) -> Double { return kzFix(12 - kzSun(jd + t).eqt, 24) }
    func at(_ angle: Double, _ t: Double, _ before: Bool) -> Double {
        let decl = kzSun(jd + t).decl
        let x = (-sin(angle * RAD) - sin(decl * RAD) * sin(lat * RAD)) / (cos(decl * RAD) * cos(lat * RAD))
        if !(abs(x) <= 1) { return Double.nan }
        let h = acos(x) / RAD / 15
        return midday(t) + (before ? -h : h)
    }
    let asrAngle = -atan(1 / (2 + tan(abs(lat - kzSun(jd + 13.0 / 24).decl) * RAD))) / RAD
    func minute(_ h: Double, _ margin: Double) -> Double { return floor((h - lon / 15) * 60 + margin + 0.5) }
    return DayMinutes(
        fajr: minute(at(18, 5.0 / 24, true), -2),
        sunrise: minute(at(0.833, 6.0 / 24, true), -2),
        dhuhr: minute(midday(12.0 / 24), 2),
        asr: minute(at(asrAngle, 13.0 / 24, false), 2),
        maghrib: minute(at(0.833, 18.0 / 24, false), 2),
        isha: minute(at(17, 18.0 / 24, false), 2))
}

/// As printed, whole minutes: Kazakhstan's sun and arithmetic, Fajr at 18° and Isha at 17°, Asr at two shadows, 2 minutes' margin on every time and the nearest minute; where the twilight does not form, the 45th parallel's share of the night, on the printed minutes, cut to the minute. Nil where the sun does not rise or set.
func cdumMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int) -> DayMinutes? {
    let p = cdumPrinted(lat, lon, year, month0, day)
    if !(p.sunrise.isFinite && p.dhuhr.isFinite && p.asr.isFinite && p.maghrib.isFinite) { return nil }
    if p.fajr.isFinite && p.isha.isFinite { return p }
    let r = cdumPrinted(45, lon, year, month0, day)
    let night = 1440 - (p.maghrib - p.sunrise), there = 1440 - (r.maghrib - r.sunrise)
    return DayMinutes(
        fajr: p.fajr.isFinite ? p.fajr : p.sunrise - ceil((r.sunrise - r.fajr) * night / there),
        sunrise: p.sunrise,
        dhuhr: p.dhuhr,
        asr: p.asr,
        maghrib: p.maghrib,
        isha: p.isha.isFinite ? p.isha : p.maghrib + floor((r.isha - r.maghrib) * night / there))
}

// ---------------------------------------------------------------- Albania and Bulgaria: a reference town's table

/// The town a table is computed at, when the day's sun is taken (days after 0h UT of the date), and the margins.
struct TownTable {
    let lat: Double
    let lon: Double
    let sunAt: Double
    let margins: DayMinutes
}

let ALBANIA_TABLE = TownTable(lat: 41.3333, lon: 19.8167, sunAt: 0, margins: DayMinutes(fajr: 0, sunrise: -7, dhuhr: 5, asr: 4, maghrib: 7, isha: 0))
let BULGARIA_TABLE = TownTable(lat: 42.708, lon: 23.3219, sunAt: -13.0 / 24, margins: DayMinutes(fajr: -1, sunrise: -7, dhuhr: 5, asr: 4, maghrib: 7, isha: 0))

/// The whole minutes a town adds to the reference town's table (west later, east earlier).
func townMinutes(_ table: TownTable, _ lon: Double) -> Double {
    return floor((table.lon - lon) * 4 + 0.5)
}

/// Before rounding: the reference town's table — the sun taken once for the whole day — plus the town's minutes.
func townTableRawMinutes(_ table: TownTable, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes {
    let s = meeusApparentSun(d0Of(year, month0, day) + table.sunAt)
    let add = townMinutes(table, lon)
    let noon = 720 - 4 * table.lon - s.eot
    let sp = sin(table.lat * RAD), cp = cos(table.lat * RAD)
    func event(_ altitude: Double, _ sign: Double) -> Double {
        let c = (sin(altitude * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
        return noon + (sign * 4 * acos(c)) / RAD
    }
    let asrAltitude = atan(1 / (asrShadow + tan(abs(table.lat * RAD - s.dec)))) / RAD
    let m = table.margins
    return DayMinutes(
        fajr: event(-18, -1) + m.fajr + add,
        sunrise: event(-0.8333, -1) + m.sunrise + add,
        dhuhr: noon + m.dhuhr + add,
        asr: event(asrAltitude, 1) + m.asr + add,
        maghrib: event(-0.8333, 1) + m.maghrib + add,
        isha: event(-17, 1) + m.isha + add)
}

/// Tirana's table, the sun taken at 0h UT of the date; rounded to the nearest minute.
func albaniaMinutes(_ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes? {
    return townTableRawMinutes(ALBANIA_TABLE, lon, year, month0, day, asrShadow: asrShadow).mapped { floor($0 + 0.5) }
}

/// The table is made once and reprinted every year: the sun is always this year's, on the same day of the year.
let BULGARIA_SUN_YEAR = 2026

/// Sofia's table for a date of this year: the sun of the same day of the year in BULGARIA_SUN_YEAR.
func bulgariaTableFor(_ year: Int) -> TownTable {
    let t = BULGARIA_TABLE
    return TownTable(lat: t.lat, lon: t.lon, sunAt: t.sunAt + Double(dayKey(BULGARIA_SUN_YEAR, 0, 1) - dayKey(year, 0, 1)), margins: t.margins)
}

/// Sofia's reprinted table, the sun taken at 11h UT of the day before (of BULGARIA_SUN_YEAR); rounded to the nearest minute.
func bulgariaMinutes(_ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes? {
    return townTableRawMinutes(bulgariaTableFor(year), lon, year, month0, day, asrShadow: asrShadow).mapped { floor($0 + 0.5) }
}

// ---------------------------------------------------------------- Pakistan: Jamia Banuri Town

/// As printed, whole minutes: Kazakhstan's sun and arithmetic, Fajr and Isha at 18°, the zenith as Dhuhr, Asr at two shadows (one where asked), no margins, the nearest minute. Nil where a time does not form.
func banuriMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Int = 2) -> DayMinutes? {
    let jd = kzJulian(year, month0 + 1, day) - lon / 360
    func midday(_ t: Double) -> Double { return kzFix(12 - kzSun(jd + t).eqt, 24) }
    func at(_ angle: Double, _ t: Double, _ before: Bool) -> Double {
        let decl = kzSun(jd + t).decl
        let x = (-sin(angle * RAD) - sin(decl * RAD) * sin(lat * RAD)) / (cos(decl * RAD) * cos(lat * RAD))
        if !(abs(x) <= 1) { return Double.nan }
        let h = acos(x) / RAD / 15
        return midday(t) + (before ? -h : h)
    }
    let asrAngle = -atan(1 / (Double(asrShadow) + tan(abs(lat - kzSun(jd + 13.0 / 24).decl) * RAD))) / RAD
    func minute(_ h: Double) -> Double { return floor((h - lon / 15) * 60 + 0.5) }
    let p = DayMinutes(
        fajr: minute(at(18, 5.0 / 24, true)),
        sunrise: minute(at(0.833, 6.0 / 24, true)),
        dhuhr: minute(midday(12.0 / 24)),
        asr: minute(at(asrAngle, 13.0 / 24, false)),
        maghrib: minute(at(0.833, 18.0 / 24, false)),
        isha: minute(at(18, 18.0 / 24, false)))
    if !(p.fajr.isFinite && p.sunrise.isFinite && p.dhuhr.isFinite && p.asr.isFinite && p.maghrib.isFinite && p.isha.isFinite) { return nil }
    return p
}

// ---------------------------------------------------------------- United Arab Emirates

/// Before rounding: Jordan's kind of program with the Emirates' figures — 18° and 18°, the zone's horizon allowances, its morning margin on Fajr and sunrise, Dhuhr two minutes after the transit, the noon shadow taken at Dhuhr.
func uaeRawMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int,
                      dipDeg: Double = 0, asrShadow: Double = 1, dipMaghribDeg: Double? = nil, morningMinutes: Double = 0) -> DayMinutes {
    let dipMaghrib = dipMaghribDeg ?? dipDeg
    let d0 = d0Of(year, month0, day)
    func at(_ t: Double) -> SunPosition { return meeusApparentSun(d0 + t / 1440) }
    var noon = 720 - 4 * lon
    for _ in 0..<3 { noon = 720 - 4 * lon - at(noon).eot }
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    let T = (d0 + noon / 1440) / 36525
    let Ma = (357.52911 + 35999.05029 * T) * RAD
    let horizon = -(34.0 / 60 + 0.26667 / (1.00014 - 0.016708 * cos(Ma) - 0.00014 * cos(2 * Ma)))
    func event(_ alt: Double, _ sign: Double, _ start: Double) -> Double {
        var t = start
        for _ in 0..<3 {
            let s = at(t)
            let c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if !(abs(c) <= 1) { return Double.nan }
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    let dhuhr = noon + 2
    let sd = at(dhuhr)
    let noonTrue = asin(sp * sin(sd.dec) + cp * cos(sd.dec) * cos(((dhuhr - (720 - 4 * lon - sd.eot)) / 4) * RAD)) / RAD
    let noonApparent = noonTrue + refractionFromTrue(noonTrue)
    let asrApparent = atan(1 / (asrShadow + 1 / tan(noonApparent * RAD))) / RAD
    let asrTrue = asrApparent - refractionFromApparent(asrApparent)
    return DayMinutes(
        fajr: event(-18, -1, noon - 420) + morningMinutes,
        sunrise: event(horizon - dipDeg, -1, noon - 360) + morningMinutes,
        dhuhr: dhuhr,
        asr: event(asrTrue, 1, noon + 200),
        maghrib: event(horizon - dipMaghrib, 1, noon + 360),
        isha: event(-18, 1, noon + 420))
}

/// Rounded to the nearest minute. Nil where a time does not form.
func uaeMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int,
                   dipDeg: Double = 0, asrShadow: Double = 1, dipMaghribDeg: Double? = nil, morningMinutes: Double = 0) -> DayMinutes? {
    let r = uaeRawMinutes(lat, lon, year, month0, day, dipDeg: dipDeg, asrShadow: asrShadow, dipMaghribDeg: dipMaghribDeg, morningMinutes: morningMinutes)
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    return r.mapped { floor($0 + 0.5) }
}

// ---------------------------------------------------------------- Iran: the Institute of Geophysics, Tehran

/// Before rounding: the Institute of Geophysics' plain program — Meeus's apparent sun iterated, Fajr 17.7°, sunrise −0.8333°, Dhuhr the transit, Asr at the noon shadow plus the lengths asked, Maghrib 4.5°, Isha 14°; no margins.
func tehranRawMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes {
    let d0 = d0Of(year, month0, day)
    func at(_ t: Double) -> SunPosition { return meeusApparentSun(d0 + t / 1440) }
    var noon = 720 - 4 * lon
    for _ in 0..<3 { noon = 720 - 4 * lon - at(noon).eot }
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    func event(_ alt: Double, _ sign: Double, _ start: Double) -> Double {
        var t = start
        for _ in 0..<3 {
            let s = at(t)
            let c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if !(abs(c) <= 1) { return Double.nan }
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    let asrAltitude = atan(1 / (asrShadow + tan(abs(lat * RAD - at(noon).dec)))) / RAD
    return DayMinutes(
        fajr: event(-17.7, -1, noon - 420),
        sunrise: event(-0.8333, -1, noon - 360),
        dhuhr: noon,
        asr: event(asrAltitude, 1, noon + 200),
        maghrib: event(-4.5, 1, noon + 380),
        isha: event(-14, 1, noon + 420))
}

/// Rounded to the nearest minute. Nil where a time does not form.
func tehranMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes? {
    let r = tehranRawMinutes(lat, lon, year, month0, day, asrShadow: asrShadow)
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    return r.mapped { floor($0 + 0.5) }
}

// ---------------------------------------------------------------- Tunisia: the Institut National de la Météorologie

let TUNISIA_EOT_SERIES_SECONDS: [Double] = [0.134, -0.095, -0.059, 0.082, 0.532, 0.661, -0.437, -0.13, 0.468, 0.7, 0.272, -0.01, -0.409]

/// Minutes the Institute's equation of time stands from Meeus's at `d` days from J2000.0: harmonics of the sun's mean longitude, the constant then (cos kL, sin kL) for k = 1…6.
func tunisiaEotRipple(_ d: Double) -> Double {
    let L = (280.46646 + (d / 36525) * 36000.76983) * RAD
    var s = TUNISIA_EOT_SERIES_SECONDS[0]
    for k in 1...6 {
        s += TUNISIA_EOT_SERIES_SECONDS[2 * k - 1] * cos(Double(k) * L) + TUNISIA_EOT_SERIES_SECONDS[2 * k] * sin(Double(k) * L)
    }
    return s / 60
}

let TUNISIA_SUN_FROM = 2027

/// The Institute's sun for a date in `year`: up to 2026 Meeus's with the Institute's equation-of-time ripple; from 2027 Meeus's without the aberration.
func tunisiaSun(_ d: Double, _ year: Int) -> SunPosition {
    if year >= TUNISIA_SUN_FROM { return meeusApparentSun(d, aberration: false) }
    let s = meeusApparentSun(d)
    return SunPosition(dec: s.dec, eot: s.eot + tunisiaEotRipple(d))
}

/// Before rounding. The Institut National de la Météorologie's program — Meeus's apparent sun with the Institute's equation of time (a ripple of the sun's mean longitude, up to three seconds); Dhuhr seven minutes after the transit and Asr (plain geometry) on the sun of 0 h UT; Fajr and Isha at 18° and sunset at 0.8333° with the sun iterated at each time's own moment on the place's mean-time clock read as UT (four minutes later per degree east), the horizon lowered by the place's allowance; Maghrib two minutes after sunset. The sunrise mirrors the sunset and is not checked: the Institute gives none.
func tunisiaRawMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1, dipDeg: Double = 0, dipSunsetDeg: Double? = nil) -> DayMinutes {
    let dipSunset = dipSunsetDeg ?? dipDeg
    let d0 = d0Of(year, month0, day)
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    let sun0 = tunisiaSun(d0, year)
    let noon0 = 720 - 4 * lon - sun0.eot
    let ahead = 4 * lon
    func event(_ alt: Double, _ sign: Double, _ start: Double) -> Double {
        var t = start
        for _ in 0..<3 {
            let dm = d0 + (t + ahead) / 1440
            let s = tunisiaSun(dm, year)
            let c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if !(abs(c) <= 1) { return Double.nan }
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    let asrAltitude = atan(1 / (asrShadow + tan(abs(lat * RAD - sun0.dec))))
    let cAsr = (sin(asrAltitude) - sp * sin(sun0.dec)) / (cp * cos(sun0.dec))
    return DayMinutes(
        fajr: event(-18 - dipDeg, -1, noon0 - 400),
        sunrise: event(-0.8333 - dipSunset, -1, noon0 - 360),
        dhuhr: noon0 + 7,
        asr: abs(cAsr) <= 1 ? noon0 + (4 * acos(cAsr)) / RAD : Double.nan,
        maghrib: event(-0.8333 - dipSunset, 1, noon0 + 360) + 2,
        isha: event(-18 - dipDeg, 1, noon0 + 400))
}

/// Rounded to the nearest minute. Nil where a time does not form.
func tunisiaMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1, dipDeg: Double = 0, dipSunsetDeg: Double? = nil) -> DayMinutes? {
    let r = tunisiaRawMinutes(lat, lon, year, month0, day, asrShadow: asrShadow, dipDeg: dipDeg, dipSunsetDeg: dipSunsetDeg)
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    return r.mapped { floor($0 + 0.5) }
}

// ---------------------------------------------------------------- Saudi Arabia: the Umm al-Qura calendar

let SAUDI_FAJR = 18.5
let SAUDI_DECLINATION_HOUR = 21.0
let SAUDI_RAMADAN: [(String, String)] = [
    ("2026-02-18", "2026-03-19"),
    ("2027-02-08", "2027-03-08"),
    ("2028-01-28", "2028-02-25"),
    ("2029-01-16", "2029-02-13"),
    ("2030-01-05", "2030-02-03"),
    ("2030-12-26", "2031-01-23"),
    ("2031-12-16", "2032-01-13"),
    ("2032-12-04", "2033-01-01"),
    ("2033-11-23", "2033-12-22"),
    ("2034-11-12", "2034-12-11"),
    ("2035-11-01", "2035-11-30"),
    ("2036-10-21", "2036-11-18"),
    ("2037-10-10", "2037-11-07"),
    ("2038-09-30", "2038-10-28"),
]
let SAUDI_PREVIOUS_DAY: Set<String> = [
    "2026-01-23", "2026-02-21", "2026-02-22", "2026-03-23", "2026-04-21", "2026-05-20", "2026-05-21", "2026-06-19",
    "2026-07-18", "2026-07-19", "2026-08-17", "2026-09-15", "2026-09-16", "2026-10-15", "2026-11-13", "2026-11-14",
    "2026-12-12", "2026-12-13", "2027-01-11", "2027-02-09", "2027-02-10", "2027-03-11", "2027-04-09", "2027-04-10",
    "2027-05-09", "2027-06-07", "2027-06-08", "2027-07-06", "2027-07-07", "2027-08-05", "2027-09-03", "2027-09-04",
    "2027-10-03", "2027-11-01", "2027-11-02", "2027-12-01", "2027-12-30", "2027-12-31",
    "2028-01-28", "2028-01-29", "2028-02-27", "2028-03-27", "2028-03-28", "2028-04-26",
    "2028-05-25", "2028-05-26", "2028-06-24", "2028-07-23", "2028-07-24", "2028-08-21",
    "2028-08-22", "2028-09-20", "2028-10-19", "2028-10-20", "2028-11-18", "2028-12-17",
    "2028-12-18",
]

/// Before rounding. The Umm al-Qura calendar's service (Saudi Arabia): the precise apparent sun; Dhuhr the transit; Fajr 18.5° and Asr from the transit on the declination of 21 h UT; sunrise and Maghrib at −0.8333° iterated; a second's margin (two at sunrise), sunrise down and the rest up; Isha Maghrib + 90 (120 in its Ramadan); on SAUDI_PREVIOUS_DAY the day before's sun.
func saudiRawMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes {
    let date = String(format: "%04d-%02d-%02d", year, month0 + 1, day)
    let d0 = d0Of(year, month0, SAUDI_PREVIOUS_DAY.contains(date) ? day - 1 : day)
    func at(_ t: Double) -> SunPosition { return preciseApparentSun(d0 + t / 1440) }
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    func hourAngle(_ alt: Double, _ dec: Double) -> Double {
        let c = (sin(alt * RAD) - sp * sin(dec)) / (cp * cos(dec))
        return abs(c) <= 1 ? 4 * acos(c) / RAD : Double.nan
    }
    var transit = 720 - 4 * lon
    for _ in 0..<4 { transit = 720 - 4 * lon - at(transit).eot }
    let dayDec = at(SAUDI_DECLINATION_HOUR * 60).dec
    let asrAlt = atan(1 / (asrShadow + tan(abs(lat * RAD - dayDec)))) / RAD
    func event(_ alt: Double, _ sign: Double) -> Double {
        var t = transit + sign * 360
        for _ in 0..<4 {
            let s = at(t)
            t = 720 - 4 * lon - s.eot + sign * hourAngle(alt, s.dec)
        }
        return t
    }
    let ramadan = SAUDI_RAMADAN.contains { date >= $0.0 && date <= $0.1 }
    let maghrib = event(-0.8333, 1) + 1.0 / 60
    return DayMinutes(
        fajr: transit - hourAngle(-SAUDI_FAJR, dayDec) + 1.0 / 60,
        sunrise: event(-0.8333, -1) + 2.0 / 60,
        dhuhr: transit + 1.0 / 60,
        asr: transit + hourAngle(asrAlt, dayDec) + 1.0 / 60,
        maghrib: maghrib,
        isha: maghrib.isFinite ? ceil(maghrib) + (ramadan ? 120 : 90) : Double.nan)
}

/// On the minute the calendar prints: sunrise down, the rest up. Nil where a time does not form.
func saudiMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes? {
    var r = saudiRawMinutes(lat, lon, year, month0, day, asrShadow: asrShadow)
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    let sunrise = floor(r.sunrise)
    r = r.mapped { ceil($0) }
    r.sunrise = sunrise
    return r
}

// ---------------------------------------------------------------- United Kingdom: Wifaqul Ulama

/// Wifaqul Ulama's timetables: Fajr 18° (on the sun of 0h UT where the event's own does not reach it, else the middle of that date's sunset and the day before's sunrise), sunrise −0.8333°, Zuhr transit + 4, Asr on the noon shadow of the sun 90 minutes before 0h UT, Maghrib sunset + 5, Isha the earlier of 15° and a seventh of the night; nearest minute, the Shafi'i Asr rounded down. Nil where a time does not form.
func wifaqMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 2) -> DayMinutes? {
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    func noonOf(_ d0: Double) -> Double {
        var noon = 720 - 4 * lon - meeusApparentSun(d0 + 720.0 / 1440).eot
        for _ in 0..<2 { noon = 720 - 4 * lon - meeusApparentSun(d0 + noon / 1440).eot }
        return noon
    }
    func event(_ d0: Double, _ alt: Double, _ sign: Double, _ start: Double, fixed: Double? = nil) -> Double {
        var t = start
        for _ in 0..<3 {
            let s = meeusApparentSun(d0 + (fixed ?? t) / 1440)
            let c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if !(abs(c) <= 1) { return Double.nan }
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    let d0 = d0Of(year, month0, day)
    let noon = noonOf(d0)
    let sunrise = event(d0, -0.8333, -1, noon - 360)
    let sunset = event(d0, -0.8333, 1, noon + 360)
    var fajr = event(d0, -18, -1, 0) // the first pass reads the sun at 0h UT
    if !fajr.isFinite { fajr = event(d0, -18, -1, noon - 420, fixed: 0) }
    if !fajr.isFinite { fajr = (sunset + event(d0 - 1, -0.8333, -1, noonOf(d0 - 1) - 360)) / 2 - 720 }
    let asrAltitude = atan(1 / (asrShadow + tan(abs(lat * RAD - meeusApparentSun(d0 - 90.0 / 1440).dec)))) / RAD
    let asr = event(d0, asrAltitude, 1, noon + 200)
    let seventh = sunset + (event(d0 + 1, -0.8333, -1, noonOf(d0 + 1) - 360) + 1440 - sunset) / 7
    let isha15 = event(d0, -15, 1, noon + 420)
    let raw = [fajr, sunrise, noon + 4, asr, sunset + 5, seventh]
    if raw.contains(where: { !$0.isFinite }) { return nil }
    func near(_ v: Double) -> Double { return floor(v + 0.5) }
    let isha = isha15.isFinite ? min(near(isha15), near(seventh)) : near(seventh)
    return DayMinutes(fajr: near(fajr), sunrise: near(sunrise), dhuhr: near(noon + 4), asr: asrShadow == 1 ? floor(asr) : near(asr), maghrib: near(sunset + 5), isha: isha)
}

// ---------------------------------------------------------------- Sweden and Diyanet: the Congress method

private let RISE_SET = -0.833
private let FAJR_ANGLE = -18.0
public let CONGRESS_ISHA_DEG = 16.0
public let DIYANET_ISHA_DEG = 17.0
private let TEMKIN_SUNRISE = -7.0, TEMKIN_DHUHR = 5.0, TEMKIN_ASR = 4.0, TEMKIN_MAGHRIB = 7.0
private let FLOOR = 300.0
private let BAND = 20.0
private let ANCHOR_SLACK = 1.0
private let SEARCH_DAYS = 200
private let SUN_INSTANT_S = -45.0
private let EOT_ADD_MIN = 0.00176
private let DAY_MS = 86_400_000.0

private func midsummerOf(_ k: Int) -> Int { return dayKey(yearOf(k), 5, 21) }

private func eotResidualS(_ L: Double) -> Double {
    return 0.033377 * sin(L) + 0.007721 * cos(L) - 0.000229 * sin(2 * L) + 0.004198 * cos(2 * L)
        - 0.02346 * sin(3 * L) - 0.026434 * cos(3 * L)
}

private func decResidualDeg(_ L: Double) -> Double {
    return -1.1539e-5 - 3.6174e-5 * sin(L) - 2.1101e-5 * cos(L) + 2.0235e-5 * sin(2 * L) - 2.2534e-5 * cos(2 * L)
}

private func congressSun(_ utcMs: Double) -> SunPosition {
    let T = (utcMs / DAY_MS - 10957.5) / 36525
    let L0 = wrap360(280.46646 + T * (36000.76983 + 0.0003032 * T))
    let M = (357.52911 + T * (35999.05029 - 0.0001537 * T)) * RAD
    let C = (1.914602 - T * (0.004817 + 0.000014 * T)) * sin(M)
        + (0.019993 - 0.000101 * T) * sin(2 * M)
        + 0.000289 * sin(3 * M)
    let om = (125.04 - 1934.136 * T) * RAD
    let Ls = (280.4665 + 36000.7698 * T) * RAD
    let Lm = (218.3165 + 481267.8813 * T) * RAD
    let nut = (9.2 * cos(om) + 0.57 * cos(2 * Ls) + 0.1 * cos(2 * Lm) - 0.09 * cos(2 * om)) / 3600
    let eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + nut
    let lam = (L0 + C) * RAD
    let ra = wrap360(atan2(cos(eps * RAD) * sin(lam), cos(lam)) / RAD)
    let dec = asin(sin(eps * RAD) * sin(lam)) + decResidualDeg(L0 * RAD) * RAD
    let eot = (wrap360(L0 - ra + 180) - 180) * 4 + EOT_ADD_MIN - eotResidualS(L0 * RAD) / 60
    return SunPosition(dec: dec, eot: eot)
}

private final class Solar {
    let lat: Double
    let dec: Double
    let transit: Double

    init(day: Int, lat: Double, lon: Double) {
        self.lat = lat
        let s = congressSun(Double(day) * DAY_MS + SUN_INSTANT_S * 1000)
        dec = s.dec
        transit = 720 - 4 * lon - s.eot
    }

    private func hourAngle(_ alt: Double) -> Double? {
        let c = (sin(alt * RAD) - sin(lat * RAD) * sin(dec)) / (cos(lat * RAD) * cos(dec))
        if c < -1 || c > 1 { return nil }
        return (acos(c) / RAD) * 4
    }

    func rising(_ alt: Double) -> Double? { return hourAngle(alt).map { transit - $0 } }
    func setting(_ alt: Double) -> Double? { return hourAngle(alt).map { transit + $0 } }

    func asr(_ shadow: Double) -> Double? {
        let noonAlt = 90 - abs(lat - dec / RAD)
        if noonAlt <= 0 { return nil }
        let alt = atan(1 / (shadow + tan((90 - noonAlt) * RAD))) / RAD
        return setting(alt)
    }
}

private struct RiseSet {
    var sr: Double
    var ss: Double
    var held: Bool
}

private struct Ramp {
    let edge: Int
    let T: Double
    let far: Int?
    let bump: Bool
}

/// The method for one place and one year; what it needs of the year is worked out once.
public final class CongressYear {
    let lat: Double, lon: Double
    let year: Int
    let clockOffset: Int?
    let ishaAngle: Double
    private var solars: [Int: Solar] = [:]
    private var riseSets: [Int: RiseSet] = [:]
    private var ramps: [String: Ramp] = [:]
    private var extremes: [Int: (Double, Double)] = [:]
    private var carriedCache: [Int: (Double, Double)] = [:]
    private var ratioCache: Double??
    private var gapCache: (Int, Int)??
    private var floors: Bool?

    public init(lat: Double, lon: Double, year: Int, ishaDeg: Double = CONGRESS_ISHA_DEG, clockOffset: Int? = nil) {
        self.lat = lat
        self.lon = lon
        self.year = year
        self.clockOffset = clockOffset
        ishaAngle = -ishaDeg
    }

    private func solar(_ day: Int) -> Solar {
        if let s = solars[day] { return s }
        let s = Solar(day: day, lat: lat, lon: lon)
        solars[day] = s
        return s
    }

    /// Printed sunrise and Maghrib with the five-hour floors.
    private func riseSet(_ day: Int) -> RiseSet {
        if let c = riseSets[day] { return c }
        let s = solar(day)
        let dhuhr = s.transit + TEMKIN_DHUHR
        let half = FLOOR / 2
        let rawSr = s.rising(RISE_SET), rawSs = s.setting(RISE_SET)
        let nsr: Double, nss: Double
        if midsummerFloors(day) {
            let (hi, lo) = dhuhrExtremes(day)
            nsr = hi - 720 + half
            nss = lo + 720 - half
        } else {
            nsr = dhuhr - 720 + half
            nss = dhuhr + 720 - half
        }
        var sr: Double, ss: Double
        if let a = rawSr, let b = rawSs {
            sr = a + TEMKIN_SUNRISE
            ss = b + TEMKIN_MAGHRIB
        } else {
            let noonUp = 90 - abs(lat - s.dec / RAD) > RISE_SET
            sr = noonUp ? nsr : dhuhr - half
            ss = noonUp ? nss : dhuhr + half
        }
        sr = max(min(sr, dhuhr - half), nsr)
        ss = min(max(ss, dhuhr + half), nss)
        var held = false
        if midsummerFloors(day) {
            let mid = midsummerOf(day)
            if day == mid {
                held = true
            } else if day > mid {
                let prev = riseSet(day - 1)
                if prev.held && ss > prev.ss {
                    ss = prev.ss
                    held = true
                }
            }
        }
        let rs = RiseSet(sr: sr, ss: ss, held: held)
        riseSets[day] = rs
        return rs
    }

    private func dhuhrOf(_ day: Int) -> Double { return solar(day).transit + TEMKIN_DHUHR }

    private func maghribFloored(_ day: Int) -> Bool {
        let s = solar(day)
        guard let st = s.setting(RISE_SET) else { return true }
        return st + TEMKIN_MAGHRIB > s.transit + TEMKIN_DHUHR + 720 - FLOOR / 2
    }

    private func dhuhrExtremes(_ day: Int) -> (Double, Double) {
        if let c = extremes[day] { return c }
        let mid = midsummerOf(day)
        let out: (Double, Double)
        if day <= mid {
            var maxRun = dhuhrOf(day)
            if maghribFloored(day) {
                var d = day - 1
                while d > day - 120 && maghribFloored(d) {
                    maxRun = max(maxRun, dhuhrOf(d))
                    d -= 1
                }
            }
            out = (max(dhuhrOf(day), dhuhrOf(mid)), min(maxRun, dhuhrOf(mid)))
        } else {
            var hi = -Double.infinity, lo = Double.infinity
            for d in mid...day {
                let v = dhuhrOf(d)
                hi = max(hi, v)
                lo = min(lo, v)
            }
            out = (hi, lo)
        }
        extremes[day] = out
        return out
    }

    private func midsummerFloors(_ day: Int) -> Bool {
        if let f = floors { return f }
        let s = solar(midsummerOf(day))
        let dhuhr = s.transit + TEMKIN_DHUHR
        let half = FLOOR / 2
        let result: Bool
        if let sr = s.rising(RISE_SET), let ss = s.setting(RISE_SET) {
            let psr = max(sr + TEMKIN_SUNRISE, dhuhr - 720 + half)
            let pss = min(ss + TEMKIN_MAGHRIB, dhuhr + 720 - half)
            result = 1440 - (pss - psr) <= FLOOR + ANCHOR_SLACK
        } else {
            result = true
        }
        floors = result
        return result
    }

    private func night(_ day: Int) -> Double {
        let rs = riseSet(day)
        return 1440 - (rs.ss - rs.sr)
    }

    private func fajr18(_ day: Int) -> Double? { return solar(day).rising(FAJR_ANGLE) }
    private func isha16(_ day: Int) -> Double? { return solar(day).setting(ishaAngle) }
    private func trueTime(_ fajr: Bool, _ day: Int) -> Double? { return fajr ? fajr18(day) : isha16(day) }

    private func gapDays() -> (Int, Int)? {
        if let g = gapCache { return g }
        let mid = dayKey(year, 5, 21)
        let g: (Int, Int)?
        if fajr18(mid) != nil {
            if lat > 0, let isha = solar(mid).setting(-CONGRESS_ISHA_DEG), carriedRaw(mid).1 < isha {
                g = (mid, mid)
            } else {
                g = nil
            }
        } else {
            var a = mid
            while fajr18(a - 1) == nil && mid - a < SEARCH_DAYS { a -= 1 }
            var b = mid
            while fajr18(b + 1) == nil && b - mid < SEARCH_DAYS { b += 1 }
            g = (a, b)
        }
        gapCache = .some(g)
        return g
    }

    private func ratio() -> Double? {
        if let r = ratioCache { return r }
        var d = dayKey(year, 5, 21)
        var f = fajr18(d)
        var steps = 0
        while f == nil && steps < SEARCH_DAYS {
            d -= 1
            f = fajr18(d)
            steps += 1
        }
        let r: Double?
        if let fv = f {
            let ss = riseSet(d).ss
            let S = fv + 1440 - ss
            r = S / 3 / night(d)
        } else {
            r = nil
        }
        ratioCache = .some(r)
        return r
    }

    private func carriedRaw(_ day: Int) -> (Double, Double) {
        let r = ratio() ?? 0
        let rs = riseSet(day)
        let n = night(day)
        return (rs.sr - r * (FAJR_ANGLE / -CONGRESS_ISHA_DEG) * n, rs.ss + r * n)
    }

    private func carried(_ day: Int) -> (Double, Double) {
        if let c = carriedCache[day] { return c }
        let mid = midsummerOf(day)
        let out: (Double, Double)
        if !midsummerFloors(day) || day == mid {
            out = carriedRaw(day)
        } else if day < mid {
            let c = carriedRaw(day)
            let m = carried(mid)
            out = (max(c.0, m.0), min(c.1, m.1))
        } else {
            var prev = carried(mid)
            if mid + 1 < day {
                for d in (mid + 1)..<day {
                    if let c = carriedCache[d] {
                        prev = c
                    } else {
                        let raw = carriedRaw(d)
                        let c = (max(raw.0, prev.0), min(raw.1, prev.1))
                        carriedCache[d] = c
                        prev = c
                    }
                }
            }
            let raw = carriedRaw(day)
            out = (max(raw.0, prev.0), min(raw.1, prev.1))
        }
        carriedCache[day] = out
        return out
    }

    private func floorDiv(_ a: Double, _ b: Double) -> Double { return floor(a / b) }

    private func rampOf(_ sideIn: Bool, _ fajr: Bool) -> Ramp? {
        guard let gap = gapDays() else { return nil }
        let cacheKey = (sideIn ? "in" : "out") + (fajr ? "fajr" : "isha")
        if let r = ramps[cacheKey] { return r }
        let edge = sideIn ? gap.0 : gap.1
        let c = carried(edge)
        let T = fajr ? c.0 : c.1
        let step = sideIn ? -1 : 1
        var far: Int? = nil
        let first = trueTime(fajr, edge + step)
        var wrapped = false
        if !sideIn, fajr, let off = clockOffset, let f = first {
            let o = Double(off)
            wrapped = floorDiv(f + o, 1440) != floorDiv(T + o, 1440)
        }
        var d = edge + step
        while !wrapped && abs(d - edge) < SEARCH_DAYS {
            if let t = trueTime(fajr, d), abs(t - T) <= BAND {
                far = d
            } else if far != nil {
                break
            }
            d += step
        }
        let r = Ramp(edge: edge, T: T, far: far, bump: wrapped)
        ramps[cacheKey] = r
        return r
    }

    private func ramp(_ day: Int, _ sideIn: Bool, _ fajr: Bool) -> Double? {
        guard let r = rampOf(sideIn, fajr) else { return trueTime(fajr, day) }
        guard let far = r.far else { return trueTime(fajr, day) }
        let inside = sideIn ? (far <= day && day < r.edge) : (r.edge < day && day <= far)
        if !inside { return trueTime(fajr, day) }
        let sign: Double = fajr ? 1 : -1
        return r.T + (sign * BAND * Double(abs(day - r.edge))) / Double(abs(far - r.edge))
    }

    public func times(_ day: Int, asrShadow: Double = 1) -> DayMinutes {
        let s = solar(day)
        let rs = riseSet(day)
        let dhuhr = s.transit + TEMKIN_DHUHR
        var asr = s.asr(asrShadow).map { $0 + TEMKIN_ASR } ?? dhuhr
        asr = max(dhuhr, min(asr, rs.ss))
        var fajr = fajr18(day), isha = isha16(day)
        if let gap = gapDays() {
            if gap.0 <= day && day <= gap.1 {
                let c = carried(day)
                fajr = c.0
                isha = c.1
                if day == gap.0 || day == gap.1 {
                    let sideIn = day == gap.0
                    if let rf = rampOf(sideIn, true), rf.bump { fajr = c.0 + BAND }
                    if let ri = rampOf(sideIn, false), ri.bump { isha = c.1 - BAND }
                }
            } else if day < gap.0 {
                fajr = ramp(day, true, true)
                isha = ramp(day, true, false)
            } else {
                fajr = ramp(day, false, true)
                isha = ramp(day, false, false)
            }
        }
        return DayMinutes(fajr: fajr ?? rs.sr - 60, sunrise: rs.sr, dhuhr: dhuhr, asr: asr, maghrib: rs.ss, isha: isha ?? rs.ss + 60)
    }
}

private var congressYears: [String: CongressYear] = [:]
private var congressOrder: [String] = []

/// The Congress method's times, minutes past 00:00 UT of the date, unrounded. Not safe to call from several threads at once.
public func congressMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int,
                            asrShadow: Double = 1, ishaDeg: Double = CONGRESS_ISHA_DEG, clockOffset: Int? = nil) -> DayMinutes {
    let key = String(format: "%.5f|%.5f|%d|%g|", lat, lon, year, ishaDeg) + (clockOffset.map { String($0) } ?? "-")
    let cy: CongressYear
    if let c = congressYears[key] {
        cy = c
    } else {
        if congressOrder.count >= 12 {
            congressYears.removeValue(forKey: congressOrder.removeFirst())
        }
        cy = CongressYear(lat: lat, lon: lon, year: year, ishaDeg: ishaDeg, clockOffset: clockOffset)
        congressYears[key] = cy
        congressOrder.append(key)
    }
    return cy.times(dayKey(year, month0, day), asrShadow: asrShadow)
}

// MARK: - Norway: Islamsk Råd Norge (src/methods/norway.ts)

public let NORWAY_MAKKAH_LATITUDE = 21.424
public let NORWAY_NORTH_FROM_LATITUDE = 63.5
public let NORWAY_ALL_YEAR_LATITUDE = 75.0
/// lat, lon, year, month0, day: the last date the south's dawn is printed at one place within a second of the 300 s edge.
private let NORWAY_DAWN_PRINTED_THROUGH: [(Double, Double, Int, Int, Int)] = [(60.405973, 5.782025, 2026, 3, 11)]

/// NOAA's sun, the equation of time on the nutation-corrected obliquity.
private func nwSun(_ d: Double) -> SunPosition {
    let t = d / 36525.0
    let l0 = wrap360(280.46646 + t * (36000.76983 + 0.0003032 * t))
    let m = 357.52911 + t * (35999.05029 - 0.0001537 * t)
    let ecc = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
    let mr = m * RAD
    let c = (1.914602 - t * (0.004817 + 0.000014 * t)) * sin(mr) + (0.019993 - 0.000101 * t) * sin(2 * mr) + 0.000289 * sin(3 * mr)
    let om = (125.04 - 1934.136 * t) * RAD
    let lambda = l0 + c - 0.00569 - 0.00478 * sin(om)
    let eps = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * cos(om)
    let dec = asin(sin(eps * RAD) * sin(lambda * RAD))
    let ty = tan((eps * RAD) / 2)
    let y = ty * ty
    let l0r = l0 * RAD
    let e1 = y * sin(2 * l0r) - 2 * ecc * sin(mr) + 4 * ecc * y * sin(mr) * cos(2 * l0r)
    let e2 = 0.5 * y * y * sin(4 * l0r) + 1.25 * ecc * ecc * sin(2 * mr)
    return SunPosition(dec: dec, eot: (4 / RAD) * (e1 - e2))
}

private func nwRound(_ x: Double) -> Double { return floor(x + 0.5) }
/// Rounded to the second, then down to the minute.
private func nwMinute(_ t: Double) -> Double { return floor(nwRound(t * 60) / 60) }
private func nwSecond(_ t: Double) -> Double { return nwRound(t * 60) }
private func nwLastSunday(_ year: Int, _ month0: Int) -> Int {
    let last = dayKey(year, month0 + 1, 1) - 1
    return last - (((last + 4) % 7) + 7) % 7
}
/// Norway's clock, minutes ahead of UT, for the whole of a civil date.
func norwayOffset(_ key: Int) -> Double {
    let y = yearOf(key)
    return key >= nwLastSunday(y, 2) && key < nwLastSunday(y, 9) ? 120 : 60
}
private func nwSummerDhuhr(_ key: Int) -> Bool {
    let y = yearOf(key)
    // from 21 March to 20 September
    return key >= dayKey(y, 2, 21) && key <= dayKey(y, 8, 20)
}

private final class NwDay {
    let lat: Double, lon: Double, key: Int
    let off: Double, d0: Double, sp: Double, cp: Double, dec: Double, noon: Double
    private(set) var sunrise = Double.nan, sunset = Double.nan, shadow1 = Double.nan, shadow2 = Double.nan
    private(set) var up = false

    init(_ lat: Double, _ lon: Double, _ key: Int) {
        self.lat = lat; self.lon = lon; self.key = key
        off = norwayOffset(key)
        d0 = Double(key - J2000_DAYS) - 0.5
        sp = sin(lat * RAD); cp = cos(lat * RAD)
        let s = nwSun(d0 + (720 - off) / 1440)
        dec = s.dec
        noon = 720 - 4 * lon - s.eot
        let h = hourAngle(-0.833, dec)
        sunrise = noon - h
        sunset = noon + h
        shadow1 = shadow(1)
        shadow2 = shadow(2)
        up = sp * sin(dec) + cp * cos(dec) > 0
    }
    func hourAngle(_ altitude: Double, _ dec: Double) -> Double {
        let c = (sin(altitude * RAD) - sp * sin(dec)) / (cp * cos(dec))
        return abs(c) <= 1 ? (4 * acos(c)) / RAD : Double.nan
    }
    private func shadow(_ k: Double) -> Double { return noon + hourAngle(atan(1 / (k + tan(abs(lat * RAD - dec)))) / RAD, dec) }
    func decAt(_ t: Double) -> Double { return nwSun(d0 + t / 1440).dec }

    /// The south's twilight: from the day's declination, taken again at the moment found.
    func twilightSouth(_ altitude: Double, _ sign: Double) -> Double {
        var dc = dec
        var t = Double.nan
        for _ in 0..<4 {
            t = noon + sign * hourAngle(altitude, dc)
            if !t.isFinite { return Double.nan }
            dc = decAt(t)
        }
        return t
    }
    private func twilightNorth(_ altitude: Double, _ sign: Double) -> Double {
        var t = noon + sign * 720
        for _ in 0..<8 {
            let h = hourAngle(altitude, decAt(t))
            if !h.isFinite { return Double.nan }
            t = noon + sign * h
        }
        return t
    }
    lazy var dawn: Double = twilightNorth(-16, -1)
    lazy var red: Double = twilightNorth(-15, 1)
    /// Their loop: the time rounded to the second before the declination is taken, stopping within 0.01 s.
    lazy var dawnUnsettled: Bool = {
        if !dawn.isFinite { return false }
        func step(_ t: Double) -> Double { return noon - hourAngle(-16, decAt(nwRound(t * 60) / 60)) }
        var t = step(dawn)
        var k = 0
        while k < 30 && t.isFinite {
            let next = step(t)
            if abs(next - t) * 60 < 0.01 { return false }
            t = next
            k += 1
        }
        return true
    }()
    lazy var low: Double = {
        let ld = decAt(noon - 720)
        return asin(sp * sin(ld) - cp * cos(ld)) / RAD
    }()
    private func makkah(_ altitude: Double, _ dec: Double) -> Double {
        let ms = sin(NORWAY_MAKKAH_LATITUDE * RAD), mc = cos(NORWAY_MAKKAH_LATITUDE * RAD)
        return (4 * acos((sin(altitude * RAD) - ms * sin(dec)) / (mc * cos(dec)))) / RAD
    }
    private func makkahTwilight(_ sign: Double) -> Double {
        var t = noon + sign * makkah(-18, dec)
        for _ in 0..<6 { t = noon + sign * makkah(-18, decAt(t)) }
        return t - noon
    }
    lazy var makkahFajr: Double = makkahTwilight(-1)
    lazy var makkahSunset: Double = makkah(-0.833, dec)
    lazy var makkahIsha: Double = makkahTwilight(1)
}

/// A year of the south's times, minutes on Norway's clock: [fajr, sunrise, dhuhr, asr, maghrib, isha] per day.
private func nwSouthYear(_ lat: Double, _ lon: Double, _ year: Int) -> [[Double]] {
    let first = dayKey(year, 0, 1)
    let count = dayKey(year + 1, 0, 1) - first
    let sol = dayKey(year, 5, 21) - first
    let days = (0..<count).map { NwDay(lat, lon, first + $0) }
    let rawDawn = days.map { $0.twilightSouth(-16, -1) }
    let rawRed = days.map { $0.twilightSouth(-15, 1) }
    var dawn = rawDawn
    var red = rawRed
    func moves(_ i: Int, _ j: Int) -> Bool { return rawDawn[i].isFinite && abs(nwSecond(rawDawn[i]) - nwSecond(rawDawn[j])) <= 300 }
    var kept = -1
    for e in NORWAY_DAWN_PRINTED_THROUGH where e.0 == lat && e.1 == lon && e.2 == year { kept = dayKey(year, e.3, e.4) - first }
    for i in 1...sol {
        if moves(i, i - 1) || i == kept { continue }
        for k in i...sol { dawn[k] = Double.nan }
        break
    }
    for i in stride(from: count - 2, to: sol, by: -1) {
        if moves(i, i + 1) { continue }
        for k in stride(from: i, to: sol, by: -1) { dawn[k] = Double.nan }
        break
    }
    func within(_ i: Int) -> Bool { return nwSecond(rawRed[i]) <= 72000 }   // the red end has not passed 20:00:00 UT
    for i in 1...sol {
        if within(i - 1) { continue }
        for k in i...sol { red[k] = Double.nan }
        break
    }
    for i in stride(from: count - 2, to: sol, by: -1) {
        if within(i + 1) { continue }
        for k in stride(from: i, to: sol, by: -1) { red[k] = Double.nan }
        break
    }
    var out: [[Double]] = (0..<count).map { i in
        let s = days[i]
        return [
            dawn[i].isFinite ? nwMinute(dawn[i]) + s.off : Double.nan,
            nwMinute(s.sunrise) + s.off,
            nwMinute(s.noon) + s.off + (nwSummerDhuhr(first + i) ? 10 : 5),
            nwMinute(s.off == 120 ? s.shadow1 : s.shadow2) + s.off,
            nwMinute(s.sunset) + s.off + 5,
            red[i].isFinite ? nwMinute(red[i]) + s.off : Double.nan,
        ]
    }
    let fajr = out.map { $0[0] }
    let isha = out.map { $0[5] }
    func nearest(_ i: Int, _ values: [Double]) -> Int {
        var j = i
        if i <= sol { while j >= 0 && !values[j].isFinite { j -= 1 } } else { while j < count && !values[j].isFinite { j += 1 } }
        return j
    }
    for i in 0..<count {
        if !fajr[i].isFinite {
            let j = nearest(i, fajr)
            out[i][0] = j >= 0 && j < count ? min(fajr[j], out[i][1] - 60) : Double.nan
        }
        if !isha[i].isFinite {
            let j = nearest(i, isha)
            if j < 0 || j >= count { continue }
            let a = nwSecond(rawRed[j]) / 60
            let b = nwSecond(days[sol].sunset) / 60 + 45
            let line = floor(a + ((b - a) * Double(i - j)) / Double(sol - j)) + days[i].off
            out[i][5] = max(out[i][4] + 40, line)
        }
    }
    return out
}

/// A year of the north's times, minutes on Norway's clock.
private func nwNorthYear(_ lat: Double, _ lon: Double, _ year: Int) -> [[Double]] {
    let first = dayKey(year, 0, 1)
    let count = dayKey(year + 1, 0, 1) - first
    var days: [Int: NwDay] = [:]
    func at(_ n: Int) -> NwDay {
        if let d = days[n] { return d }
        let d = NwDay(lat, lon, n)
        days[n] = d
        return d
    }
    func cut(_ d: NwDay) -> Double { return floor(d.noon * 60) / 60 }
    func ordinarySunset(_ d: NwDay) -> Double { return min(max(d.sunset.isFinite ? d.sunset : -Double.infinity, d.noon + 120), cut(d) + 480) }
    func ordinaryFajr(_ d: NwDay) -> Double { return max(d.dawn.isFinite ? d.dawn : -Double.infinity, cut(d) - 540) }
    func ordinaryIsha(_ d: NwDay) -> Double { return min(d.red.isFinite ? d.red : Double.infinity, cut(d) + 540) }
    func mSunset(_ d: NwDay) -> Double { return d.noon + d.makkahSunset }
    func mFajr(_ d: NwDay) -> Double { return d.noon + d.makkahFajr }
    func mIsha(_ d: NwDay) -> Double { return d.noon + d.makkahIsha }
    func line(_ a: Double, _ b: Double, _ k: Int, _ n: Int) -> Double {
        let from = nwRound(a * 60) / 60
        let to = nwRound(b * 60) / 60
        return floor((from + ((to - from) * Double(k)) / Double(n)) * 60) / 60
    }
    func isShort(_ d: NwDay) -> Bool { return !d.sunset.isFinite || nwSecond(d.sunset) - nwSecond(d.noon) <= 7200 }
    // the plan: [sunset, fajr, isha], NaN where the ordinary rule stands
    var plan: [Int: [Double]] = [:]
    func put(_ n: Int, _ index: Int, _ value: Double) {
        var p = plan[n] ?? [Double.nan, Double.nan, Double.nan]
        p[index] = value
        plan[n] = p
    }

    // the light nights
    let sol = dayKey(year, 5, 21)
    func hasDawn(_ d: NwDay) -> Bool { return d.low < -16 && d.dawn.isFinite && !d.dawnUnsettled }
    var flagged: [Int] = []
    for n in first..<(first + count) {
        let d = at(n)
        let own = hasDawn(d) && d.dawn + d.off >= 0
        let next = at(n + 1)
        let following = hasDawn(next) && next.dawn + d.off < 0
        if own || following { continue }
        let seconds = d.noon * 60
        if !(seconds - floor(seconds) < 0.5) { continue }
        flagged.append(d.noon - 720 + d.off >= 0 ? n : n - 1)
    }
    let spring = flagged.filter { $0 < sol }
    let autumn = flagged.filter { $0 >= sol }
    if let firstFlag = spring.min(), let lastFlag = autumn.max() {
        let a = firstFlag + 14
        let f = lastFlag - 28
        if a <= f + 14 {
            for n in a...(f + 14) {
                let d = at(n)
                if n <= a + 7 {
                    put(n, 0, min(line(at(a).sunset, mSunset(at(a + 7)), n - a, 7), cut(d) + 480))
                } else if n < f + 7 {
                    put(n, 0, mSunset(d))
                } else {
                    put(n, 0, min(line(mSunset(at(f + 7)), at(f + 14).sunset, n - (f + 7), 7), cut(d) + 480))
                }
                if n >= a + 7 && n <= a + 14 {
                    put(n, 1, line(at(a + 7).noon - 540, mFajr(at(a + 14)), n - (a + 7), 7))
                    put(n, 2, line(at(a + 7).noon + 540, mIsha(at(a + 14)), n - (a + 7), 7))
                } else if n > a + 14 && n < f - 1 {
                    put(n, 1, mFajr(d))
                    put(n, 2, mIsha(d))
                } else if n >= f - 1 && n <= f + 6 {
                    put(n, 1, line(mFajr(at(f - 1)), at(f + 6).noon - 540, n - (f - 1), 7))
                    put(n, 2, line(mIsha(at(f - 1)), at(f + 6).noon + 540, n - (f - 1), 7))
                }
            }
        }
        let after = at(lastFlag + 1)
        if after.noon - 720 + after.off < 0 {
            let d = at(lastFlag)
            put(lastFlag, 0, mSunset(d)); put(lastFlag, 1, mFajr(d)); put(lastFlag, 2, mIsha(d))
        }
    }

    // the polar night: the winter that ends in this year, and the one that begins in it
    for y in [year - 1, year] {
        let solstice = dayKey(y, 11, 21)
        var stamps: [Int] = []
        for n in (solstice - 80)...(solstice + 80) {
            let d = at(n)
            if isShort(d) { stamps.append(d.noon + d.off >= 720 ? n : n - 1) }
        }
        if stamps.count < 61 { continue }
        let a0 = stamps.min()! - 15
        let a1 = a0 + 30
        let b0 = stamps.max()! - 15
        let b1 = b0 + 30
        let lo = max(a0, first), hi = min(b1, first + count - 1)
        if lo > hi { continue }
        for n in lo...hi {
            let d = at(n)
            if n <= a1 {
                let from = at(a0), to = at(a1)
                put(n, 0, line(ordinarySunset(from), mSunset(to), n - a0, 30))
                put(n, 1, line(ordinaryFajr(from), mFajr(to), n - a0, 30))
                put(n, 2, line(ordinaryIsha(from), mIsha(to), n - a0, 30))
            } else if n < b0 {
                put(n, 0, mSunset(d)); put(n, 1, mFajr(d)); put(n, 2, mIsha(d))
            } else {
                let from = at(b0), to = at(b1)
                put(n, 0, line(mSunset(from), ordinarySunset(to), n - b0, 30))
                put(n, 1, line(mFajr(from), ordinaryFajr(to), n - b0, 30))
                put(n, 2, line(mIsha(from), ordinaryIsha(to), n - b0, 30))
            }
        }
    }

    return (0..<count).map { i in
        let n = first + i
        let d = at(n)
        let p = lat > NORWAY_ALL_YEAR_LATITUDE ? [mSunset(d), mFajr(d), mIsha(d)] : (plan[n] ?? [Double.nan, Double.nan, Double.nan])
        let planned = !p[0].isNaN
        let floored = isShort(at(n + 1)) || !d.sunset.isFinite
        let sunset = planned ? p[0] : (floored ? ordinarySunset(d) : min(d.sunset, cut(d) + 480))
        let half = floor((nwSecond(d.noon) + nwSecond(sunset)) / 2) / 60
        let asr = floored || planned ? max(half, d.noon + 60) : half
        let sunrise = d.sunrise.isFinite ? nwMinute(d.sunrise) : (d.up ? nwMinute(d.noon - 720) : nwMinute(d.noon))
        return [
            nwMinute(p[1].isNaN ? ordinaryFajr(d) : p[1]) + d.off,
            sunrise + d.off,
            nwMinute(d.noon) + d.off + (nwSummerDhuhr(n) ? 10 : 5),
            nwMinute(asr) + d.off,
            nwMinute(sunset) + 5 + d.off,
            nwMinute(p[2].isNaN ? ordinaryIsha(d) : p[2]) + d.off,
        ]
    }
}

private var norwayYears: [String: [[Double]]] = [:]
private let norwayLock = NSLock()

/// Whole minutes of UT from the date's 00:00 UT. `method`: 3 the south, 2 the north; by latitude when nil.
func norwayMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, method: Int? = nil) -> DayMinutes? {
    let m = method ?? (lat > NORWAY_NORTH_FROM_LATITUDE ? 2 : 3)
    let cacheKey = "\(m)|\(lat)|\(lon)|\(year)"
    norwayLock.lock()
    if norwayYears.count > 1024 { norwayYears.removeAll() }
    var table = norwayYears[cacheKey]
    norwayLock.unlock()
    if table == nil {
        table = m == 3 ? nwSouthYear(lat, lon, year) : nwNorthYear(lat, lon, year)
        norwayLock.lock()
        norwayYears[cacheKey] = table
        norwayLock.unlock()
    }
    let key = dayKey(year, month0, day)
    let c = table![key - dayKey(year, 0, 1)]
    if c.contains(where: { !$0.isFinite }) { return nil }
    let off = norwayOffset(key)
    return DayMinutes(fajr: c[0] - off, sunrise: c[1] - off, dhuhr: c[2] - off, asr: c[3] - off, maghrib: c[4] - off, isha: c[5] - off)
}

// MARK: - Maldives: the Ministry of Islamic Affairs' table (src/methods/maldives.ts)

public let MALDIVES_SUN_YEAR = 1970
public let MALDIVES_LIST_YEAR = 2028
private let MALDIVES_FAJR = 19.2
private let MALDIVES_SUNRISE = 1.6
private let MALDIVES_MAGHRIB = 1.8
private let MALDIVES_ISHA = 19.6

/// Before rounding, minutes of UT: the sun of 1970 on the same month and day at 07:00 UT; the group's own minutes added.
func maldivesRawMinutes(_ lat: Double, _ lon: Double, _ month0: Int, _ day: Int, _ minutes: [Double], asrShadow: Double = 1) -> DayMinutes {
    let days = Double(dayKey(MALDIVES_SUN_YEAR, month0, day) - J2000_DAYS)
    let s = preciseApparentSun(days - 5.0 / 24)
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    func hourAngle(_ alt: Double) -> Double {
        let c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
        return abs(c) <= 1 ? 4 * acos(c) / RAD : Double.nan
    }
    let transit = 720 - 4 * lon - s.eot
    let asrAlt = atan(1 / (asrShadow + tan(abs(lat * RAD - s.dec)))) / RAD
    return DayMinutes(
        fajr: transit - hourAngle(-MALDIVES_FAJR) + minutes[0],
        sunrise: transit - hourAngle(-MALDIVES_SUNRISE) + minutes[1],
        dhuhr: transit + minutes[2],
        asr: transit + hourAngle(asrAlt) + minutes[3],
        maghrib: transit + hourAngle(-MALDIVES_MAGHRIB) + minutes[4],
        isha: transit + hourAngle(-MALDIVES_ISHA) + minutes[5])
}

/// On the nearest minute, minutes of UT. The year is not used: the table is the same every year.
func maldivesMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, _ minutes: [Double], asrShadow: Double = 1) -> DayMinutes? {
    let r = maldivesRawMinutes(lat, lon, month0, day, minutes, asrShadow: asrShadow)
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    return r.mapped { floor($0 + 0.5) }
}


// MARK: - Sri Lanka: the All Ceylon Jamiyyathul Ulama's table (src/methods/srilanka.ts)

public let SRILANKA_SUN_YEAR = 1972
public let SRILANKA_LIST_YEAR = 2028
private let SRILANKA_FAJR = 20.1
private let SRILANKA_SUNRISE = 1.55
private let SRILANKA_MAGHRIB = 1.5
private let SRILANKA_ISHA = 18.25

/// Before rounding, minutes of UT: the sun of 1972 on the same month and day at 12:00 UT; the zone's own minutes added.
func srilankaRawMinutes(_ lat: Double, _ lon: Double, _ month0: Int, _ day: Int, _ minutes: [Double], asrShadow: Double = 1) -> DayMinutes {
    let days = Double(dayKey(SRILANKA_SUN_YEAR, month0, day) - J2000_DAYS)
    let s = preciseApparentSun(days)
    let sp = sin(lat * RAD), cp = cos(lat * RAD)
    func hourAngle(_ alt: Double) -> Double {
        let c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
        return abs(c) <= 1 ? 4 * acos(c) / RAD : Double.nan
    }
    let transit = 720 - 4 * lon - s.eot
    let asrAlt = atan(1 / (asrShadow + tan(abs(lat * RAD - s.dec)))) / RAD
    return DayMinutes(
        fajr: transit - hourAngle(-SRILANKA_FAJR) + minutes[0],
        sunrise: transit - hourAngle(-SRILANKA_SUNRISE) + minutes[1],
        dhuhr: transit + minutes[2],
        asr: transit + hourAngle(asrAlt) + (asrShadow == 2 && minutes.count > 6 ? minutes[6] : minutes[3]),
        maghrib: transit + hourAngle(-SRILANKA_MAGHRIB) + minutes[4],
        isha: transit + hourAngle(-SRILANKA_ISHA) + minutes[5])
}

/// On the nearest minute, minutes of UT. The year is not used: the table is the same every year.
func srilankaMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, _ minutes: [Double], asrShadow: Double = 1) -> DayMinutes? {
    let r = srilankaRawMinutes(lat, lon, month0, day, minutes, asrShadow: asrShadow)
    if r.all.contains(where: { !$0.isFinite }) { return nil }
    return r.mapped { floor($0 + 0.5) }
}
// ---------------------------------------------------------------- Oman

let omanClock = 240.0  // UTC+4, minutes

/// The six times in hours of UTC+4 (month 1-based), before rounding, as the Ministry's app computes them.
func omanRawHours(_ lat: Double, _ lon: Double, _ year: Int, _ month: Int, _ day: Int, asrShadow: Double = 1) -> [Double] {
    let r = Double.pi / 180
    let y = Double(year), m = Double(month), d = Double(day)
    let n = 367 * y - trunc((y + trunc((m + 9) / 12)) * 1.75) + trunc((m / 9) * 275) + d - 730531.5
    let meanLon = fmod(0.9856474 * n + 280.461, 360)
    let anomaly = fmod(n * 0.9856003 + 357.528, 360)
    let lam = meanLon + sin(anomaly * r) * 1.915 + sin(anomaly * 2 * r) * 0.02
    let obl = 23.439 - n * 4e-7
    let a = atan(cos(obl * r) * tan(lam * r)) / r
    let a360 = a - floor(a / 360) * 360
    let alpha = a360 + (floor(lam / 90) - floor(a360 / 90)) * 90
    let g = n * 0.985647352 + 100.46
    let sidereal = g - floor(g / 360) * 360
    let dec = asin(sin(obl * r) * sin(lam * r)) / r
    let h = alpha - sidereal - floor((alpha - sidereal) / 360) * 360
    let transit = (h - lon) / 15 + omanClock / 60
    let noonAlt = asin(sin(lat * r) * sin(dec * r) + cos(lat * r) * cos(dec * r)) / r
    let asrZenith = 90 - atan(1 / (1 / tan(noonAlt * r) + asrShadow)) / r
    func ha(_ alt: Double) -> Double {
        let c = (sin(alt) - sin(dec * r) * sin(lat * r)) / (cos(dec * r) * cos(lat * r))
        return acos(c) / r / 15
    }
    let asr = ha((90 - asrZenith) * r), rise = ha(-0.01454441043328608), tw = ha(-0.3141592653589793)
    let mm = 5.0 / 60
    return [transit - tw, transit - rise, transit + mm, transit + mm + asr, transit + rise + mm, transit + tw]
}

/// On the Ministry's minute (the nearest second, then up from 30 seconds), minutes of UT. Nil where a time does not form.
func omanMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes? {
    let h = omanRawHours(lat, lon, year, month0 + 1, day, asrShadow: asrShadow)
    if h.contains(where: { !$0.isFinite }) { return nil }
    func minute(_ x: Double) -> Double {
        let s = floor(x * 3600 + 0.5)
        let sec = s - floor(s / 60) * 60
        return floor(s / 60) + (sec >= 30 ? 1 : 0) - omanClock
    }
    return DayMinutes(fajr: minute(h[0]), sunrise: minute(h[1]), dhuhr: minute(h[2]), asr: minute(h[3]), maghrib: minute(h[4]), isha: minute(h[5]))
}

// MARK: - South Africa: the Muslim Judicial Council (Cape Town)

let mjcClock = 120.0

private func mjcFix(_ a: Double, _ b: Double) -> Double {
    let x = a - b * floor(a / b)
    return x < 0 ? x + b : x
}

private func mjcJulian(_ year: Int, _ month: Int, _ day: Int) -> Double {
    var y = Double(year), m = Double(month)
    if month <= 2 { y -= 1; m += 12 }
    let a = floor(y / 100)
    let b = 2 - a + floor(a / 4)
    return floor(365.25 * (y + 4716)) + floor(30.6001 * (m + 1)) + Double(day) + b - 1524.5
}

private func mjcSun(_ jd: Double) -> (dec: Double, eqt: Double) {
    let r = Double.pi / 180
    let d = jd - 2451545.0
    let g = mjcFix(357.529 + 0.98560028 * d, 360)
    let q = mjcFix(280.459 + 0.98564736 * d, 360)
    let l = mjcFix(q + 1.915 * sin(g * r) + 0.02 * sin(2 * g * r), 360)
    let e = 23.439 - 0.00000036 * d
    let ra = atan2(cos(e * r) * sin(l * r), cos(l * r)) / r / 15
    return (asin(sin(e * r) * sin(l * r)) / r, q / 15 - mjcFix(ra, 24))
}

/// The declination (degrees) the MJC's noon shadow is of: Spencer's series at the day of the year, a day on, in a year of 366.
func mjcShadowDeclination(_ year: Int, _ month: Int, _ day: Int) -> Double {
    let g = 2 * Double.pi * (mjcJulian(year, month, day) - mjcJulian(year, 1, 1) + 2) / 366
    let a = 0.006918 - 0.399912 * cos(g) + 0.070257 * sin(g) - 0.006758 * cos(2 * g)
    let b = 0.000907 * sin(2 * g) - 0.002697 * cos(3 * g) + 0.00148 * sin(3 * g)
    return (a + b) / (Double.pi / 180)
}

/// The six times in hours of UTC+2 (month 1-based), before rounding: the PrayTimes arithmetic, Muslim World League.
func mjcRawHours(_ lat: Double, _ lon: Double, _ year: Int, _ month: Int, _ day: Int, asrShadow: Double = 1) -> [Double] {
    let r = Double.pi / 180
    let jdate = mjcJulian(year, month, day) - lon / (15 * 24)
    func mid(_ t: Double) -> Double { return mjcFix(12 - mjcSun(jdate + t).eqt, 24) }
    func at(_ angle: Double, _ t: Double, _ ccw: Bool, noon given: Double? = nil) -> Double {
        let dec = mjcSun(jdate + t).dec
        let noon = given ?? mid(t)
        let c = (-sin(angle * r) - sin(dec * r) * sin(lat * r)) / (cos(dec * r) * cos(lat * r))
        if !(c >= -1 && c <= 1) { return .nan }
        let h = acos(c) / r / 15
        return ccw ? noon - h : noon + h
    }
    let asrAngle = -atan(1 / (asrShadow + tan(abs(lat - mjcShadowDeclination(year, month, day)) * r))) / r
    let raw = [at(18, 5.0 / 24, true), at(0.833, 6.0 / 24, true), mid(12.0 / 24), at(asrAngle, 0, false, noon: mid(12.0 / 24)), at(0.833, 18.0 / 24, false), at(17, 18.0 / 24, false)]
    return raw.map { $0 + mjcClock / 60 - lon / 15 }
}

/// On the MJC's minute (the nearest), minutes of UT. Nil where a time does not form.
func mjcMinutes(_ lat: Double, _ lon: Double, _ year: Int, _ month0: Int, _ day: Int, asrShadow: Double = 1) -> DayMinutes? {
    let h = mjcRawHours(lat, lon, year, month0 + 1, day, asrShadow: asrShadow)
    if h.contains(where: { !$0.isFinite }) { return nil }
    func minute(_ x: Double) -> Double { return floor(x * 60 + 0.5) - mjcClock }
    return DayMinutes(fajr: minute(h[0]), sunrise: minute(h[1]), dhuhr: minute(h[2]), asr: minute(h[3]), maghrib: minute(h[4]), isha: minute(h[5]))
}
