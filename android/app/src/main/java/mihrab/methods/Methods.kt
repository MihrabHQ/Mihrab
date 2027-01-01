// A copy of mihrab-methods' ports/kotlin/src/Methods.kt, made by scripts/sync-methods.ts. Never edit it here.
// The methods: Sweden and Diyanet (the Congress method), Morocco, Algeria,
// Indonesia, Türkiye Takvimi, Kazakhstan, Egypt, Brunei, Qatar, Kuwait, Jordan, Tatarstan, Russia's Central Muftiate, Albania, Bulgaria, Pakistan's Jamia Banuri Town, the United Arab Emirates, Iran's Institute of Geophysics, the United Kingdom's Wifaqul Ulama and Tunisia's Institut National de la Météorologie. A port of src/methods/*.ts — the TypeScript is the reference,
// docs/methods.md says what each does, and the vector check holds this to it.
//
// Every function takes a civil date with the month 0-based, as the TypeScript
// does, and gives minutes past 00:00 UT of that date.
package mihrab.methods

import java.lang.StrictMath.abs
import java.lang.StrictMath.acos
import java.lang.StrictMath.asin
import java.lang.StrictMath.atan
import java.lang.StrictMath.atan2
import java.lang.StrictMath.ceil
import java.lang.StrictMath.cos
import java.lang.StrictMath.floor
import java.lang.StrictMath.sin
import java.lang.StrictMath.sqrt
import java.lang.StrictMath.tan
import java.time.LocalDate

/** Whole days since 1970-01-01 of a civil date; a day past the month's end rolls over, as Date.UTC does. */
fun dayKey(year: Int, month0: Int, day: Int): Long = LocalDate.of(year, month0 + 1, 1).toEpochDay() + day - 1

internal fun yearOf(key: Long): Int = LocalDate.ofEpochDay(key).year

private const val J2000_DAYS = 10957L

/** Days from J2000.0 (noon) of the date's 00:00 UT. */
private fun d0Of(year: Int, month0: Int, day: Int): Double = (dayKey(year, month0, day) - J2000_DAYS).toDouble() - 0.5

class DayMinutes(var fajr: Double, var sunrise: Double, var dhuhr: Double, var asr: Double, var maghrib: Double, var isha: Double) {
    internal val allFinite: Boolean get() = doubleArrayOf(fajr, sunrise, dhuhr, asr, maghrib, isha).all { it.isFinite() }
    internal fun mapped(f: (Double) -> Double) = DayMinutes(f(fajr), f(sunrise), f(dhuhr), f(asr), f(maghrib), f(isha))
}

// ---------------------------------------------------------------- Morocco

const val MOROCCO_SUNRISE_MARGIN = -1.0
const val MOROCCO_MAGHRIB_MARGIN = 1.8

fun moroccoDipEast(heightM: Double): Double = 0.32 + 0.025 * sqrt(maxOf(heightM, 0.0))
fun moroccoDipWest(heightM: Double): Double = 0.37 + 0.021 * sqrt(maxOf(heightM, 0.0))

private fun refractionFromTrue(h: Double) = (1.02 / tan((h + 10.3 / (h + 5.11)) * RAD)) / 60
private fun refractionFromApparent(h: Double) = (1 / tan((h + 7.31 / (h + 4.4)) * RAD)) / 60

fun moroccoRawMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, dipDeg: Double? = null, asrShadow: Double = 1.0, dipMaghribDeg: Double? = null): DayMinutes {
    val dip = dipDeg ?: moroccoDipEast(0.0)
    val dipMaghrib = dipMaghribDeg ?: (dip + (moroccoDipWest(0.0) - moroccoDipEast(0.0)))
    val d0 = d0Of(year, month0, day)
    fun at(t: Double) = meeusApparentSun(d0 + t / 1440)
    var noon = 720 - 4 * lon
    repeat(3) { noon = 720 - 4 * lon - at(noon).eot }
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    val T = (d0 + noon / 1440) / 36525
    val Ma = (357.52911 + 35999.05029 * T) * RAD
    val horizon = -(34.0 / 60 + 0.26667 / (1.00014 - 0.016708 * cos(Ma) - 0.00014 * cos(2 * Ma)))
    fun event(alt: Double, sign: Double, start: Double): Double {
        var t = start
        repeat(3) {
            val s = at(t)
            val c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if (!(abs(c) <= 1)) return Double.NaN
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    val noonDec = at(noon).dec
    val noonTrue = 90 - abs(lat - noonDec / RAD)
    val noonApparent = noonTrue + refractionFromTrue(noonTrue)
    val asrApparent = atan(1 / (asrShadow + 1 / tan(noonApparent * RAD))) / RAD
    val asrTrue = asrApparent - refractionFromApparent(asrApparent)
    return DayMinutes(
        fajr = event(-19.0, -1.0, noon - 420) - 0.5,
        sunrise = event(horizon - dip, -1.0, noon - 360) + MOROCCO_SUNRISE_MARGIN,
        dhuhr = noon + 5,
        asr = event(asrTrue, 1.0, noon + 200),
        maghrib = event(horizon - dipMaghrib, 1.0, noon + 360) + MOROCCO_MAGHRIB_MARGIN,
        isha = event(-17.0, 1.0, noon + 420),
    )
}

/** On the minute; null where a time does not form. */
fun moroccoMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, dipDeg: Double? = null, asrShadow: Double = 1.0, dipMaghribDeg: Double? = null): DayMinutes? {
    val r = moroccoRawMinutes(lat, lon, year, month0, day, dipDeg, asrShadow, dipMaghribDeg)
    return if (r.allFinite) r.mapped { floor(it + 0.5) } else null
}

// ---------------------------------------------------------------- Algeria

/** The six events before rounding; `maghrib` here is the sunset. */
fun algeriaRawMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes {
    val d0 = d0Of(year, month0, day)
    fun at(t: Double) = noaaSun(d0 + t / 1440)
    var noon = 720 - 4 * lon
    repeat(3) { noon = 720 - 4 * lon - at(noon).eot }
    val transit = 720 - 4 * lon - at(noon).eot
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    fun event(altitudeOf: (Double) -> Double, sign: Double, start: Double): Double {
        var t = start
        repeat(3) {
            val dec = at(t).dec
            val c = (sin(altitudeOf(dec) * RAD) - sp * sin(dec)) / (cp * cos(dec))
            if (!(abs(c) <= 1)) return Double.NaN
            t = transit + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    // the signed noon shadow is a northern one: south of the equator, its length
    val asrAltitude = { dec: Double ->
        val noonShadow = tan((lat - dec / RAD) * RAD)
        atan(1 / (asrShadow + (if (lat >= 0) noonShadow else abs(noonShadow)))) / RAD
    }
    return DayMinutes(
        fajr = event({ -18.0 }, -1.0, noon - 420),
        sunrise = event({ -0.833 }, -1.0, noon - 360),
        dhuhr = noon,
        asr = event(asrAltitude, 1.0, noon + 200),
        maghrib = event({ -0.833 }, 1.0, noon + 360),
        isha = event({ -17.0 }, 1.0, noon + 420),
    )
}

/** Rounded up to the minute, Maghrib three minutes after sunset; null where a time does not form. */
fun algeriaMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes? {
    val r = algeriaRawMinutes(lat, lon, year, month0, day, asrShadow)
    if (!r.allFinite) return null
    r.maghrib += 3
    return r.mapped { ceil(it - 1e-9) }
}

// ---------------------------------------------------------------- Indonesia

fun kemenagRawMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, highland: Boolean = false, twilightDip: Boolean = false, asrShadow: Double = 1.0): DayMinutes {
    val d0 = d0Of(year, month0, day)
    // the ministry's program takes Universal Time for the ephemeris' time: no ΔT
    fun at(t: Double) = preciseApparentSun(d0 + t / 1440, 0.0)
    var noon = 720 - 4 * lon
    repeat(3) { noon = 720 - 4 * lon - at(noon).eot }
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    fun hourAngle(alt: Double, dec: Double): Double {
        val c = (sin(alt * RAD) - sp * sin(dec)) / (cp * cos(dec))
        return if (abs(c) <= 1) (4 * acos(c)) / RAD else Double.NaN
    }
    fun event(alt: Double, sign: Double, start: Double): Double {
        var t = start
        repeat(3) {
            val s = at(t)
            t = 720 - 4 * lon - s.eot + sign * hourAngle(alt, s.dec)
            if (!t.isFinite()) return Double.NaN
        }
        return t
    }
    val twilight = if (twilightDip) 1.0 else 0.0
    val horizon = if (highland) -2.0 else -1.0
    val shadowDec = at(0.0).dec
    val asrAlt = atan(1 / (asrShadow + tan(abs(lat * RAD - shadowDec)))) / RAD
    var asr = noon + 200
    repeat(4) {
        val s = at(asr)
        asr = 720 - 4 * lon - s.eot + hourAngle(asrAlt, s.dec)
    }
    return DayMinutes(
        fajr = event(-20 - twilight, -1.0, noon - 420) + 2,
        sunrise = event(horizon, -1.0, noon - 360) + -3,
        dhuhr = noon + 3,
        asr = asr + 2,
        maghrib = event(horizon, 1.0, noon + 360) + 2,
        isha = event(-18 - twilight, 1.0, noon + 420) + 2,
    )
}

fun kemenagMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, highland: Boolean = false, twilightDip: Boolean = false, asrShadow: Double = 1.0, afternoon: Pair<Double, Double>? = null): DayMinutes? {
    val r = kemenagRawMinutes(lat, lon, year, month0, day, highland, twilightDip, asrShadow)
    if (afternoon != null) {
        val pm = kemenagRawMinutes(afternoon.first, afternoon.second, year, month0, day, highland, twilightDip, asrShadow)
        r.asr = pm.asr
        r.maghrib = pm.maghrib
        r.isha = pm.isha
    }
    return if (r.allFinite) r.mapped { ceil(it - 1e-9) } else null
}

// ---------------------------------------------------------------- Türkiye Takvimi

private const val TAKVIM_SOLSTICE_DECLINATION = 23.38
private const val TAKVIM_HORIZON_MARGIN = 2.0
private const val TAKVIM_HOLD_SEARCH_DAYS = 200

/** The calendar's temkin by its formula, minutes; a listed place carries its own. */
fun takvimTemkin(lat: Double, heightM: Double = 250.0): Double {
    val phi = minOf(abs(lat), 62.0) * RAD
    val dec = TAKVIM_SOLSTICE_DECLINATION * RAD
    val depth = 0.8416 + 0.03924 * sqrt(maxOf(0.0, heightM))
    fun hourAngle(alt: Double) = acos(maxOf(-1.0, minOf(1.0, (sin(alt * RAD) - sin(phi) * sin(dec)) / (cos(phi) * cos(dec)))))
    return ((hourAngle(-depth) - hourAngle(0.0)) / RAD) * 4
}

/** The sun's events of a day at a point, minutes past the day's 00:00 UT; NaN where one does not happen. */
private class TakvimEvents(val lat: Double, val lon: Double, key: Long) {
    private val d0 = (key - J2000_DAYS).toDouble() - 0.5
    val noon: Double
    private val noonDec: Double
    private val sp = sin(lat * RAD)
    private val cp = cos(lat * RAD)

    init {
        var n = 720 - 4 * lon
        repeat(3) { n = 720 - 4 * lon - preciseApparentSun(d0 + n / 1440).eot }
        noon = n
        noonDec = preciseApparentSun(d0 + n / 1440).dec
    }

    fun event(alt: Double, sign: Double, start: Double): Double {
        var t = start
        repeat(3) {
            val s = preciseApparentSun(d0 + t / 1440)
            val c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if (!(abs(c) <= 1)) return Double.NaN
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }

    fun asr(shadow: Double): Double = event(atan(1 / (shadow + tan(abs(lat * RAD - noonDec)))) / RAD, 1.0, noon + 200)
}

private fun takvimReaches19(lat: Double, lon: Double, key: Long): Boolean {
    val d0 = (key - J2000_DAYS).toDouble() - 0.5
    fun lowest(d: Double) = abs(lat + preciseApparentSun(d).dec / RAD) - 90
    return minOf(lowest(d0 - lon / 360), lowest(d0 + 0.5)) <= -19
}

/** The day whose night times stand for this one: itself, or the last before it whose night reached 19°. */
fun takvimHeldNight(lat: Double, lon: Double, key: Long): Long {
    for (i in 0..TAKVIM_HOLD_SEARCH_DAYS) if (takvimReaches19(lat, lon, key - i)) return key - i
    return key
}

/** The calendar's times before rounding: the six the library gives, and İmsâk (first). */
/** How many years back each published year of the calendar takes its sun from
 *  (src/methods/turkiyeTakvimi.ts, WHICH YEAR'S SUN): 2027's is 2026's sun on
 *  2027's dates. A year not yet read follows the latest one read. */
val TAKVIM_SUN_YEARS_BACK: Map<Int, Int> = mapOf(2026 to 0, 2027 to 1)
private val TAKVIM_LATEST_READ = TAKVIM_SUN_YEARS_BACK.keys.max()

/** The calendar's year a date is printed in (31 December is the next year's, once it is out). */
fun takvimYearOf(year: Int, month0: Int, day: Int): Int {
    val unpublished = TAKVIM_LATEST_READ + 1
    if (month0 == 11 && day == 31) return if (year + 1 == unpublished) year else year + 1
    if (month0 == 0 && day <= 2 && year == unpublished) return year - 1
    return year
}

/** The day whose sun the calendar computes the date with. */
fun takvimSunDay(year: Int, month0: Int, day: Int): Long {
    val cal = takvimYearOf(year, month0, day)
    val back = TAKVIM_SUN_YEARS_BACK[cal] ?: (if (cal > TAKVIM_LATEST_READ) TAKVIM_SUN_YEARS_BACK.getValue(TAKVIM_LATEST_READ) else 0)
    return dayKey(year - back, month0, day)
}

fun takvimRawMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, temkin: Double? = null, asrShadow: Double = 1.0): Pair<Double, DayMinutes> {
    val T = temkin ?: takvimTemkin(lat)
    val key = takvimSunDay(year, month0, day)
    val today = TakvimEvents(lat, lon, key)
    val night = takvimHeldNight(lat, lon, key)
    val nightSun = if (night == key) today else TakvimEvents(lat, lon, night)
    val ishaNight = takvimHeldNight(lat, lon, key + 1)
    val ishaDay = if (ishaNight == key + 1) key else ishaNight - 1
    val ishaSun = if (ishaDay == key) today else TakvimEvents(lat, lon, ishaDay)
    val times = DayMinutes(
        fajr = nightSun.event(-18.0, -1.0, nightSun.noon - 420),
        sunrise = today.event(0.0, -1.0, today.noon - 360) - T - TAKVIM_HORIZON_MARGIN,
        dhuhr = today.noon + T,
        asr = today.asr(asrShadow) + T,
        maghrib = today.event(0.0, 1.0, today.noon + 360) + T + TAKVIM_HORIZON_MARGIN,
        isha = ishaSun.event(-17.0, 1.0, ishaSun.noon + 420) + T,
    )
    return Pair(nightSun.event(-19.0, -1.0, nightSun.noon - 420) - T, times)
}

/** Rounded up to the minute; Fajr is the calendar's Sabâh. Null where a time does not form. */
fun takvimMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, temkin: Double? = null, asrShadow: Double = 1.0): DayMinutes? {
    val r = takvimRawMinutes(lat, lon, year, month0, day, temkin, asrShadow).second
    return if (r.allFinite) r.mapped { ceil(it - 1e-9) } else null
}

// ---------------------------------------------------------------- Kazakhstan

private fun kzFix(a: Double, b: Double): Double = a - b * floor(a / b)

private fun kzJulian(year: Int, month: Int, day: Int): Double {
    var y = year.toDouble()
    var m = month.toDouble()
    if (month <= 2) {
        y -= 1
        m += 12
    }
    val a = floor(y / 100)
    val b = 2 - a + floor(a / 4)
    return floor(365.25 * (y + 4716)) + floor(30.6001 * (m + 1)) + day + b - 1524.5
}

/** The method's sun: declination (degrees), equation of time (hours). */
private fun kzSun(jd: Double): DoubleArray {
    val D = jd - 2451545.0
    val g = kzFix(357.529 + 0.98560028 * D, 360.0)
    val q = kzFix(280.459 + 0.98564736 * D, 360.0)
    val L = kzFix(q + 1.915 * sin(g * RAD) + 0.02 * sin(2 * g * RAD), 360.0)
    val e = 23.439 - 0.00000036 * D
    val ra = atan2(cos(e * RAD) * sin(L * RAD), cos(L * RAD)) / RAD / 15
    return doubleArrayOf(asin(sin(e * RAD) * sin(L * RAD)) / RAD, q / 15 - kzFix(ra, 24.0))
}

/** The margin the Administration prints a place's day with: Alatau has the north's five minutes from 4 August to 31 December 2027. */
fun kazakhstanMarginOn(lat: Double, lon: Double, year: Int, month0: Int, day: Int): Double {
    val d = (year * 100 + month0) * 100 + day
    return if (abs(lat - 43.681261) < 1e-4 && abs(lon - 77.116046) < 1e-4 && d in 20270704..20271131) 5.0 else kazakhstanMargin(lat)
}

fun kazakhstanMargin(lat: Double): Double = if (lat >= 48) 5.0 else 3.0

/** Before rounding: the six times, and second the sunset the method prints beside Maghrib. */
fun kazakhstanRawMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int): Pair<DayMinutes, Double> {
    val jd = kzJulian(year, month0 + 1, day) - lon / 360
    fun midday(t: Double) = kzFix(12 - kzSun(jd + t)[1], 24.0)
    fun at(angle: Double, t: Double, before: Boolean): Double {
        val decl = kzSun(jd + t)[0]
        val x = (-sin(angle * RAD) - sin(decl * RAD) * sin(lat * RAD)) / (cos(decl * RAD) * cos(lat * RAD))
        if (!(abs(x) <= 1)) return Double.NaN
        val h = acos(x) / RAD / 15
        return midday(t) + (if (before) -h else h)
    }
    fun asrAngle(t: Double) = -atan(1 / (2 + tan(abs(lat - kzSun(jd + t)[0]) * RAD))) / RAD
    var fajr = at(15.0, 5.0 / 24, true)
    val sunrise = at(0.833, 6.0 / 24, true)
    val dhuhr = midday(12.0 / 24)
    val asr = at(asrAngle(13.0 / 24), 13.0 / 24, false)
    val sunset = at(0.833, 18.0 / 24, false)
    var isha = at(15.0, 18.0 / 24, false)
    val portion = (15.0 / 60) * kzFix(sunrise - sunset, 24.0)
    if (!fajr.isFinite() || kzFix(sunrise - fajr, 24.0) > portion) fajr = sunrise - portion
    if (!isha.isFinite() || kzFix(isha - sunset, 24.0) > portion) isha = sunset + portion
    val margin = kazakhstanMarginOn(lat, lon, year, month0, day)
    fun ut(h: Double) = (h - lon / 15) * 60
    return Pair(DayMinutes(ut(fajr), ut(sunrise) - margin, ut(dhuhr) + margin, ut(asr) + margin, ut(sunset) + margin, ut(isha)), ut(sunset))
}

/** Rounded to the nearest minute; Asr is the Hanafi one the table carries. Null where a time does not form. */
fun kazakhstanMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int): DayMinutes? {
    val r = kazakhstanRawMinutes(lat, lon, year, month0, day).first
    return if (r.allFinite) r.mapped { floor(it + 0.5) } else null
}

// ---------------------------------------------------------------- Egypt

/** Before rounding: Meeus's sun at each time's own moment; Asr's noon shadow from the declination of local noon. */
fun egyptRawMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes {
    val d0 = d0Of(year, month0, day)
    fun at(t: Double) = meeusApparentSun(d0 + t / 1440)
    var noon = 720 - 4 * lon
    repeat(3) { noon = 720 - 4 * lon - at(noon).eot }
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    val asrAltitude = atan(1 / (asrShadow + tan(abs(lat * RAD - at(noon).dec)))) / RAD
    fun event(altitude: Double, sign: Double, start: Double): Double {
        var t = noon + start
        repeat(4) {
            val s = at(t)
            val c = (sin(altitude * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if (!(abs(c) <= 1)) return Double.NaN
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    return DayMinutes(
        fajr = event(-19.5, -1.0, -420.0),
        sunrise = event(-0.845, -1.0, -360.0),
        dhuhr = noon,
        asr = event(asrAltitude, 1.0, 200.0),
        maghrib = event(-0.845, 1.0, 360.0),
        isha = event(-17.5, 1.0, 420.0),
    )
}

/** Rounded to the nearest minute. Null where a time does not form. */
fun egyptMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes? {
    val r = egyptRawMinutes(lat, lon, year, month0, day, asrShadow)
    return if (r.allFinite) r.mapped { floor(it + 0.5) } else null
}

// ---------------------------------------------------------------- Brunei

const val BRUNEI_LAT = 4.892
const val BRUNEI_LON = 114.9355

/** The whole minutes a district adds to the capital's table: those its longitude lies west of the capital's. */
fun bruneiDistrictMinutes(lon: Double): Double = maxOf(0.0, floor((BRUNEI_LON - lon) * 4 + 0.5))

/** Before rounding: the capital's table from Meeus's sun at 0h UT of the date, plus the district's minutes. */
fun bruneiRawMinutes(lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes {
    val s = meeusApparentSun(d0Of(year, month0, day))
    val add = bruneiDistrictMinutes(lon)
    val transit = 720 - 4 * BRUNEI_LON - s.eot
    val sp = sin(BRUNEI_LAT * RAD)
    val cp = cos(BRUNEI_LAT * RAD)
    fun event(altitude: Double, sign: Double): Double {
        val c = (sin(altitude * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
        return transit + (sign * 4 * acos(c)) / RAD
    }
    val asrAltitude = atan(1 / (asrShadow + tan(abs(BRUNEI_LAT * RAD - s.dec)))) / RAD
    return DayMinutes(
        fajr = event(-20.0, -1.0) + add,
        sunrise = event(-0.833, -1.0) + add,
        dhuhr = transit + 1.06 + add,
        asr = event(asrAltitude, 1.0) + add,
        maghrib = event(-0.833, 1.0) + add,
        isha = event(-18.0, 1.0) + add,
    )
}

/** Rounded to the nearest minute. */
fun bruneiMinutes(lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes? =
    bruneiRawMinutes(lon, year, month0, day, asrShadow).mapped { floor(it + 0.5) }

// ---------------------------------------------------------------- Qatar

/** The year whose sun the kept table is computed with, and how far into its date (days). */
const val QATAR_SUN_YEAR = 2009
const val QATAR_SUN_AT = -0.28
/** 1 Muharram 1448: Dhuhr and Asr carry their minute from here (month 0-based). */
val QATAR_NEW_TIMES_FROM = intArrayOf(2026, 5, 16)
/** Ramadan as the House's calendar dates it (month 0-based), first and last day: Maghrib a minute later. */
/** Maghrib a minute later on these days every year (month 0-based, day; first and last): the kept table's own. */
val QATAR_KEPT_MAGHRIB = listOf(intArrayOf(8, 13) to intArrayOf(8, 16), intArrayOf(8, 25) to intArrayOf(8, 27))
val QATAR_RAMADAN = listOf(
    intArrayOf(2025, 2, 1) to intArrayOf(2025, 2, 29),
    intArrayOf(2026, 1, 18) to intArrayOf(2026, 2, 19),
    intArrayOf(2027, 1, 8) to intArrayOf(2027, 2, 8),
    intArrayOf(2028, 0, 28) to intArrayOf(2028, 1, 25),
)

/** Before rounding: the kept table: Meeus's sun of the same month and day of 2009, 6.7 hours before the date begins, at each time's own moment; Asr from noon's declination; margins -1, 0, +1, +1, +2 (Dhuhr and Asr from 16 June 2026; Maghrib a minute more in the House's Ramadan and on the September days the table carries by hand); Isha ninety minutes on the rounded Maghrib. */
fun qatarRawMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes {
    val d0 = d0Of(QATAR_SUN_YEAR, month0, day) + QATAR_SUN_AT
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    var noonDec = 0.0
    run {
        var t = 720 - 4 * lon
        repeat(4) {
            val s = meeusApparentSun(d0 + t / 1440)
            t = 720 - 4 * lon - s.eot
            noonDec = s.dec
        }
    }
    fun event(altitude: Double, sign: Double, asr: Boolean = false): Double {
        var t = 720 - 4 * lon
        repeat(4) {
            val s = meeusApparentSun(d0 + t / 1440)
            val transit = 720 - 4 * lon - s.eot
            if (sign == 0.0) {
                t = transit
            } else {
                val a = if (asr) atan(1 / (asrShadow + tan(abs(lat * RAD - noonDec)))) / RAD else altitude
                val c = (sin(a * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
                if (!(abs(c) <= 1)) return Double.NaN
                t = transit + (sign * 4 * acos(c)) / RAD
            }
        }
        return t
    }
    val key = dayKey(year, month0, day)
    val k = { a: IntArray -> dayKey(a[0], a[1], a[2]) }
    val late = if (key >= k(QATAR_NEW_TIMES_FROM)) 1.0 else 0.0
    val ramadan = if (QATAR_RAMADAN.any { (a, b) -> k(a) <= key && key <= k(b) }) 1.0 else 0.0
    val md = month0 * 100 + day
    val kept = if (QATAR_KEPT_MAGHRIB.any { (a, b) -> a[0] * 100 + a[1] <= md && md <= b[0] * 100 + b[1] }) 1.0 else 0.0
    val maghrib = event(-0.8333, 1.0) + 2 + ramadan + kept
    return DayMinutes(
        fajr = event(-18.0, -1.0) - 1,
        sunrise = event(-0.8333, -1.0),
        dhuhr = event(0.0, 0.0) + late,
        asr = event(0.0, 1.0, true) + late,
        maghrib = maghrib,
        isha = floor(maghrib + 0.5) + 90,
    )
}

/** Rounded to the nearest minute. Null where a time does not form. */
fun qatarMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes? {
    val r = qatarRawMinutes(lat, lon, year, month0, day, asrShadow)
    return if (r.allFinite) r.mapped { floor(it + 0.5) } else null
}

// ---------------------------------------------------------------- Kuwait

const val KUWAIT_LAT = 29.33
const val KUWAIT_LON = 48.005
const val KUWAIT_TABLE_YEAR = 1978

/** The whole minutes an area adds to the city's table (west later, east earlier). */
fun kuwaitAreaMinutes(lon: Double): Double = floor((KUWAIT_LON - lon) * 4 + 0.5)

/** Before rounding: Kuwait City's table — the day of 1978, whatever the year — plus the area's minutes. */
fun kuwaitRawMinutes(lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes {
    val d0 = d0Of(KUWAIT_TABLE_YEAR, month0, if (month0 == 1 && day == 29) 28 else day)
    val add = kuwaitAreaMinutes(lon)
    fun at(t: Double) = meeusApparentSun(d0 + t / 1440)
    var noon = 720 - 4 * KUWAIT_LON
    repeat(3) { noon = 720 - 4 * KUWAIT_LON - at(noon).eot }
    val sp = sin(KUWAIT_LAT * RAD)
    val cp = cos(KUWAIT_LAT * RAD)
    val asrAltitude = atan(1 / (asrShadow + tan(abs(KUWAIT_LAT * RAD - at(noon).dec)))) / RAD
    fun event(altitude: Double, sign: Double, start: Double): Double {
        var t = noon + start
        repeat(4) {
            val s = at(t)
            val c = (sin(altitude * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            t = 720 - 4 * KUWAIT_LON - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    return DayMinutes(
        fajr = event(-18.0, -1.0, -420.0) + add,
        sunrise = event(-0.8333, -1.0, -360.0) + add,
        dhuhr = noon + add,
        asr = event(asrAltitude, 1.0, 200.0) + 0.15 + add,
        maghrib = event(-0.8333, 1.0, 360.0) + add,
        isha = event(-17.5, 1.0, 420.0) + add,
    )
}

/** Rounded to the nearest minute. */
fun kuwaitMinutes(lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes? =
    kuwaitRawMinutes(lon, year, month0, day, asrShadow).mapped { floor(it + 0.5) }

// ---------------------------------------------------------------- Jordan

/** Before rounding: Morocco's kind of program with Jordan's figures — 18° and 18°, the zone's horizon allowances, its Fajr margin. */
fun jordanRawMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, dipDeg: Double = 0.0, asrShadow: Double = 1.0, dipMaghribDeg: Double? = null, fajrMinutes: Double = 0.0): DayMinutes {
    val dipMaghrib = dipMaghribDeg ?: dipDeg
    val d0 = d0Of(year, month0, day)
    fun at(t: Double) = meeusApparentSun(d0 + t / 1440)
    var noon = 720 - 4 * lon
    repeat(3) { noon = 720 - 4 * lon - at(noon).eot }
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    val T = (d0 + noon / 1440) / 36525
    val Ma = (357.52911 + 35999.05029 * T) * RAD
    val horizon = -(34.0 / 60 + 0.26667 / (1.00014 - 0.016708 * cos(Ma) - 0.00014 * cos(2 * Ma)))
    fun event(alt: Double, sign: Double, start: Double): Double {
        var t = start
        repeat(3) {
            val s = at(t)
            val c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if (!(abs(c) <= 1)) return Double.NaN
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    val noonTrue = 90 - abs(lat - at(noon).dec / RAD)
    val noonApparent = noonTrue + refractionFromTrue(noonTrue)
    val asrApparent = atan(1 / (asrShadow + 1 / tan(noonApparent * RAD))) / RAD
    val asrTrue = asrApparent - refractionFromApparent(asrApparent)
    return DayMinutes(
        fajr = event(-18.0, -1.0, noon - 420) + fajrMinutes,
        sunrise = event(horizon - dipDeg, -1.0, noon - 360),
        dhuhr = noon,
        asr = event(asrTrue, 1.0, noon + 200),
        maghrib = event(horizon - dipMaghrib, 1.0, noon + 360),
        isha = event(-18.0, 1.0, noon + 420),
    )
}

/** Rounded to the nearest minute. Null where a time does not form. */
fun jordanMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, dipDeg: Double = 0.0, asrShadow: Double = 1.0, dipMaghribDeg: Double? = null, fajrMinutes: Double = 0.0): DayMinutes? {
    val r = jordanRawMinutes(lat, lon, year, month0, day, dipDeg, asrShadow, dipMaghribDeg, fajrMinutes)
    return if (r.allFinite) r.mapped { floor(it + 0.5) } else null
}

// ---------------------------------------------------------------- Tatarstan

/** As printed, whole minutes: the dawn at 18° rounded down, the rest rounded up, Asr at two shadows on the apparent sun, Isha at 15°; where the 18° twilight does not form, the dawn 121 minutes before sunrise and Isha 90 after Maghrib. Null where a time does not form. */
fun tatarstanMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, dipDeg: Double = 0.0): DayMinutes? {
    val d0 = d0Of(year, month0, day)
    fun at(t: Double) = meeusApparentSun(d0 + t / 1440)
    var noon = 720 - 4 * lon
    repeat(3) { noon = 720 - 4 * lon - at(noon).eot }
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    fun event(alt: Double, sign: Double): Double {
        var t = noon + sign * 300
        var forms = true
        repeat(6) {
            val s = at(t)
            val c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            forms = abs(c) <= 1
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(maxOf(-1.0, minOf(1.0, c)))) / RAD
        }
        return if (forms) t else Double.NaN
    }
    // The hour angle held at its limit where the sun only grazes the altitude.
    fun clamped(alt: Double, sign: Double): Double {
        var t = noon + sign * 300
        repeat(6) {
            val s = at(t)
            val c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(maxOf(-1.0, minOf(1.0, c)))) / RAD
        }
        return t
    }
    // Revision 2: the 18° twilight forms if the sun gets that low at the lower
    // transit after (Isha) or before (the dawn) this noon, that moment's declination.
    fun reaches(depression: Double, sign: Double): Boolean {
        val dec = at(noon + sign * 720).dec
        return sp * sin(dec) - cp * cos(dec) <= sin(-depression * RAD)
    }
    val noonTrue = 90 - abs(lat - at(noon).dec / RAD)
    val noonApparent = noonTrue + refractionFromTrue(noonTrue)
    val asrApparent = atan(1 / (2 + 1 / tan(noonApparent * RAD))) / RAD
    val asr = event(asrApparent - refractionFromApparent(asrApparent), 1.0)
    val rise = event(-(0.8333 + dipDeg), -1.0)
    val sset = event(-(0.8333 + dipDeg), 1.0)
    if (!(rise.isFinite() && sset.isFinite() && asr.isFinite())) return null
    val sunrise = ceil(rise)
    val maghrib = ceil(sset)
    val dawnForms = reaches(18.0, -1.0)
    val duskForms = reaches(18.0, 1.0)
    return DayMinutes(
        fajr = if (dawnForms) floor(clamped(-18.0, -1.0)) else sunrise - 121,
        sunrise = sunrise,
        dhuhr = ceil(noon),
        asr = ceil(asr),
        maghrib = maghrib,
        isha = if (duskForms) ceil(event(-15.0, 1.0)) else maghrib + 90,
    )
}

// ---------------------------------------------------------------- Russia: the Central Muftiate

/** The six with margin and rounding, whole minutes; NaN where the sun does not reach a time's altitude. */
private fun cdumPrinted(lat: Double, lon: Double, year: Int, month0: Int, day: Int): DayMinutes {
    val jd = kzJulian(year, month0 + 1, day) - lon / 360
    fun midday(t: Double) = kzFix(12 - kzSun(jd + t)[1], 24.0)
    fun at(angle: Double, t: Double, before: Boolean): Double {
        val decl = kzSun(jd + t)[0]
        val x = (-sin(angle * RAD) - sin(decl * RAD) * sin(lat * RAD)) / (cos(decl * RAD) * cos(lat * RAD))
        if (!(abs(x) <= 1)) return Double.NaN
        val h = acos(x) / RAD / 15
        return midday(t) + (if (before) -h else h)
    }
    val asrAngle = -atan(1 / (2 + tan(abs(lat - kzSun(jd + 13.0 / 24)[0]) * RAD))) / RAD
    fun minute(h: Double, margin: Double) = floor((h - lon / 15) * 60 + margin + 0.5)
    return DayMinutes(
        fajr = minute(at(18.0, 5.0 / 24, true), -2.0),
        sunrise = minute(at(0.833, 6.0 / 24, true), -2.0),
        dhuhr = minute(midday(12.0 / 24), 2.0),
        asr = minute(at(asrAngle, 13.0 / 24, false), 2.0),
        maghrib = minute(at(0.833, 18.0 / 24, false), 2.0),
        isha = minute(at(17.0, 18.0 / 24, false), 2.0),
    )
}

/** As printed, whole minutes: Kazakhstan's sun and arithmetic, Fajr at 18° and Isha at 17°, Asr at two shadows, 2 minutes' margin on every time and the nearest minute; where the twilight does not form, the 45th parallel's share of the night, on the printed minutes, cut to the minute. Null where the sun does not rise or set. */
fun cdumMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int): DayMinutes? {
    val p = cdumPrinted(lat, lon, year, month0, day)
    if (!(p.sunrise.isFinite() && p.dhuhr.isFinite() && p.asr.isFinite() && p.maghrib.isFinite())) return null
    if (p.fajr.isFinite() && p.isha.isFinite()) return p
    val r = cdumPrinted(45.0, lon, year, month0, day)
    val night = 1440 - (p.maghrib - p.sunrise)
    val there = 1440 - (r.maghrib - r.sunrise)
    return DayMinutes(
        fajr = if (p.fajr.isFinite()) p.fajr else p.sunrise - ceil((r.sunrise - r.fajr) * night / there),
        sunrise = p.sunrise,
        dhuhr = p.dhuhr,
        asr = p.asr,
        maghrib = p.maghrib,
        isha = if (p.isha.isFinite()) p.isha else p.maghrib + floor((r.isha - r.maghrib) * night / there),
    )
}

// ---------------------------------------------------------------- Albania and Bulgaria: a reference town's table

/** The town a table is computed at, when the day's sun is taken (days after 0h UT of the date), and the margins. */
class TownTable(val lat: Double, val lon: Double, val sunAt: Double, val margins: DoubleArray)

val ALBANIA_TABLE = TownTable(41.3333, 19.8167, 0.0, doubleArrayOf(0.0, -7.0, 5.0, 4.0, 7.0, 0.0))
val BULGARIA_TABLE = TownTable(42.708, 23.3219, -13.0 / 24, doubleArrayOf(-1.0, -7.0, 5.0, 4.0, 7.0, 0.0))

/** The whole minutes a town adds to the reference town's table (west later, east earlier). */
fun townMinutes(table: TownTable, lon: Double): Double = floor((table.lon - lon) * 4 + 0.5)

/** Before rounding: the reference town's table — the sun taken once for the whole day — plus the town's minutes. */
fun townTableRawMinutes(table: TownTable, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes {
    val s = meeusApparentSun(d0Of(year, month0, day) + table.sunAt)
    val add = townMinutes(table, lon)
    val noon = 720 - 4 * table.lon - s.eot
    val sp = sin(table.lat * RAD)
    val cp = cos(table.lat * RAD)
    fun event(altitude: Double, sign: Double): Double {
        val c = (sin(altitude * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
        return noon + (sign * 4 * acos(c)) / RAD
    }
    val asrAltitude = atan(1 / (asrShadow + tan(abs(table.lat * RAD - s.dec)))) / RAD
    val m = table.margins
    return DayMinutes(
        fajr = event(-18.0, -1.0) + m[0] + add,
        sunrise = event(-0.8333, -1.0) + m[1] + add,
        dhuhr = noon + m[2] + add,
        asr = event(asrAltitude, 1.0) + m[3] + add,
        maghrib = event(-0.8333, 1.0) + m[4] + add,
        isha = event(-17.0, 1.0) + m[5] + add,
    )
}

/** Tirana's table, the sun taken at 0h UT of the date; rounded to the nearest minute. */
fun albaniaMinutes(lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes? =
    townTableRawMinutes(ALBANIA_TABLE, lon, year, month0, day, asrShadow).mapped { floor(it + 0.5) }

/** The table is made once and reprinted every year: the sun is always this year's, on the same day of the year. */
const val BULGARIA_SUN_YEAR = 2026

/** Sofia's table for a date of this year: the sun of the same day of the year in BULGARIA_SUN_YEAR. */
fun bulgariaTableFor(year: Int): TownTable =
    TownTable(BULGARIA_TABLE.lat, BULGARIA_TABLE.lon, BULGARIA_TABLE.sunAt + (dayKey(BULGARIA_SUN_YEAR, 0, 1) - dayKey(year, 0, 1)).toDouble(), BULGARIA_TABLE.margins)

/** Sofia's reprinted table, the sun taken at 11h UT of the day before (of BULGARIA_SUN_YEAR); rounded to the nearest minute. */
fun bulgariaMinutes(lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes? =
    townTableRawMinutes(bulgariaTableFor(year), lon, year, month0, day, asrShadow).mapped { floor(it + 0.5) }

// ---------------------------------------------------------------- Pakistan: Jamia Banuri Town

/** As printed, whole minutes: Kazakhstan's sun and arithmetic, Fajr and Isha at 18°, the zenith as Dhuhr, Asr at two shadows (one where asked), no margins, the nearest minute. Null where a time does not form. */
fun banuriMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Int = 2): DayMinutes? {
    val jd = kzJulian(year, month0 + 1, day) - lon / 360
    fun midday(t: Double) = kzFix(12 - kzSun(jd + t)[1], 24.0)
    fun at(angle: Double, t: Double, before: Boolean): Double {
        val decl = kzSun(jd + t)[0]
        val x = (-sin(angle * RAD) - sin(decl * RAD) * sin(lat * RAD)) / (cos(decl * RAD) * cos(lat * RAD))
        if (!(abs(x) <= 1)) return Double.NaN
        val h = acos(x) / RAD / 15
        return midday(t) + (if (before) -h else h)
    }
    val asrAngle = -atan(1 / (asrShadow + tan(abs(lat - kzSun(jd + 13.0 / 24)[0]) * RAD))) / RAD
    fun minute(h: Double) = floor((h - lon / 15) * 60 + 0.5)
    val p = DayMinutes(
        fajr = minute(at(18.0, 5.0 / 24, true)),
        sunrise = minute(at(0.833, 6.0 / 24, true)),
        dhuhr = minute(midday(12.0 / 24)),
        asr = minute(at(asrAngle, 13.0 / 24, false)),
        maghrib = minute(at(0.833, 18.0 / 24, false)),
        isha = minute(at(18.0, 18.0 / 24, false)),
    )
    if (!(p.fajr.isFinite() && p.sunrise.isFinite() && p.dhuhr.isFinite() && p.asr.isFinite() && p.maghrib.isFinite() && p.isha.isFinite())) return null
    return p
}

// ---------------------------------------------------------------- United Arab Emirates

/** Before rounding: Jordan's kind of program with the Emirates' figures — 18° and 18°, the zone's horizon allowances, its morning margin on Fajr and sunrise, Dhuhr two minutes after the transit, the noon shadow taken at Dhuhr. */
fun uaeRawMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, dipDeg: Double = 0.0, asrShadow: Double = 1.0, dipMaghribDeg: Double? = null, morningMinutes: Double = 0.0): DayMinutes {
    val dipMaghrib = dipMaghribDeg ?: dipDeg
    val d0 = d0Of(year, month0, day)
    fun at(t: Double) = meeusApparentSun(d0 + t / 1440)
    var noon = 720 - 4 * lon
    repeat(3) { noon = 720 - 4 * lon - at(noon).eot }
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    val T = (d0 + noon / 1440) / 36525
    val Ma = (357.52911 + 35999.05029 * T) * RAD
    val horizon = -(34.0 / 60 + 0.26667 / (1.00014 - 0.016708 * cos(Ma) - 0.00014 * cos(2 * Ma)))
    fun event(alt: Double, sign: Double, start: Double): Double {
        var t = start
        repeat(3) {
            val s = at(t)
            val c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if (!(abs(c) <= 1)) return Double.NaN
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    val dhuhr = noon + 2
    val sd = at(dhuhr)
    val noonTrue = asin(sp * sin(sd.dec) + cp * cos(sd.dec) * cos(((dhuhr - (720 - 4 * lon - sd.eot)) / 4) * RAD)) / RAD
    val noonApparent = noonTrue + refractionFromTrue(noonTrue)
    val asrApparent = atan(1 / (asrShadow + 1 / tan(noonApparent * RAD))) / RAD
    val asrTrue = asrApparent - refractionFromApparent(asrApparent)
    return DayMinutes(
        fajr = event(-18.0, -1.0, noon - 420) + morningMinutes,
        sunrise = event(horizon - dipDeg, -1.0, noon - 360) + morningMinutes,
        dhuhr = dhuhr,
        asr = event(asrTrue, 1.0, noon + 200),
        maghrib = event(horizon - dipMaghrib, 1.0, noon + 360),
        isha = event(-18.0, 1.0, noon + 420),
    )
}

/** Rounded to the nearest minute. Null where a time does not form. */
fun uaeMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, dipDeg: Double = 0.0, asrShadow: Double = 1.0, dipMaghribDeg: Double? = null, morningMinutes: Double = 0.0): DayMinutes? {
    val r = uaeRawMinutes(lat, lon, year, month0, day, dipDeg, asrShadow, dipMaghribDeg, morningMinutes)
    return if (r.allFinite) r.mapped { floor(it + 0.5) } else null
}

// ---------------------------------------------------------------- Iran: the Institute of Geophysics, Tehran

/** Before rounding: the Institute of Geophysics' plain program — Meeus's apparent sun iterated, Fajr 17.7°, sunrise −0.8333°, Dhuhr the transit, Asr at the noon shadow plus the lengths asked, Maghrib 4.5°, Isha 14°; no margins. */
fun tehranRawMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes {
    val d0 = d0Of(year, month0, day)
    fun at(t: Double) = meeusApparentSun(d0 + t / 1440)
    var noon = 720 - 4 * lon
    repeat(3) { noon = 720 - 4 * lon - at(noon).eot }
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    fun event(alt: Double, sign: Double, start: Double): Double {
        var t = start
        repeat(3) {
            val s = at(t)
            val c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if (!(abs(c) <= 1)) return Double.NaN
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    val asrAltitude = atan(1 / (asrShadow + tan(abs(lat * RAD - at(noon).dec)))) / RAD
    return DayMinutes(
        fajr = event(-17.7, -1.0, noon - 420),
        sunrise = event(-0.8333, -1.0, noon - 360),
        dhuhr = noon,
        asr = event(asrAltitude, 1.0, noon + 200),
        maghrib = event(-4.5, 1.0, noon + 380),
        isha = event(-14.0, 1.0, noon + 420),
    )
}

/** Rounded to the nearest minute. Null where a time does not form. */
fun tehranMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes? {
    val r = tehranRawMinutes(lat, lon, year, month0, day, asrShadow)
    return if (r.allFinite) r.mapped { floor(it + 0.5) } else null
}

// ---------------------------------------------------------------- Tunisia: the Institut National de la Météorologie

val TUNISIA_EOT_SERIES_SECONDS = doubleArrayOf(0.134, -0.095, -0.059, 0.082, 0.532, 0.661, -0.437, -0.13, 0.468, 0.7, 0.272, -0.01, -0.409)

/** Minutes the Institute's equation of time stands from Meeus's at `d` days from J2000.0: harmonics of the sun's mean longitude, the constant then (cos kL, sin kL) for k = 1…6. */
fun tunisiaEotRipple(d: Double): Double {
    val L = (280.46646 + (d / 36525) * 36000.76983) * RAD
    var s = TUNISIA_EOT_SERIES_SECONDS[0]
    for (k in 1..6) {
        s += TUNISIA_EOT_SERIES_SECONDS[2 * k - 1] * cos(k * L) + TUNISIA_EOT_SERIES_SECONDS[2 * k] * sin(k * L)
    }
    return s / 60
}

const val TUNISIA_SUN_FROM = 2027

/** The Institute's sun for a date in `year`: up to 2026 Meeus's with the Institute's equation-of-time ripple; from 2027 Meeus's without the aberration. */
fun tunisiaSun(d: Double, year: Int): SunPosition =
    if (year >= TUNISIA_SUN_FROM) meeusApparentSun(d, false)
    else meeusApparentSun(d).let { SunPosition(it.dec, it.eot + tunisiaEotRipple(d)) }

/** Before rounding. The Institut National de la Météorologie's program — Meeus's apparent sun with the Institute's equation of time (a ripple of the sun's mean longitude, up to three seconds); Dhuhr seven minutes after the transit and Asr (plain geometry) on the sun of 0 h UT; Fajr and Isha at 18° and sunset at 0.8333° with the sun iterated at each time's own moment on the place's mean-time clock read as UT (four minutes later per degree east), the horizon lowered by the place's allowance; Maghrib two minutes after sunset. The sunrise mirrors the sunset and is not checked: the Institute gives none. */
fun tunisiaRawMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0, dipDeg: Double = 0.0, dipSunsetDeg: Double? = null): DayMinutes {
    val dipSunset = dipSunsetDeg ?: dipDeg
    val d0 = d0Of(year, month0, day)
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    val sun0 = tunisiaSun(d0, year)
    val noon0 = 720 - 4 * lon - sun0.eot
    val ahead = 4 * lon
    fun event(alt: Double, sign: Double, start: Double): Double {
        var t = start
        repeat(3) {
            val dm = d0 + (t + ahead) / 1440
            val s = tunisiaSun(dm, year)
            val c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if (!(abs(c) <= 1)) return Double.NaN
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    val asrAltitude = atan(1 / (asrShadow + tan(abs(lat * RAD - sun0.dec))))
    val cAsr = (sin(asrAltitude) - sp * sin(sun0.dec)) / (cp * cos(sun0.dec))
    return DayMinutes(
        fajr = event(-18 - dipDeg, -1.0, noon0 - 400),
        sunrise = event(-0.8333 - dipSunset, -1.0, noon0 - 360),
        dhuhr = noon0 + 7,
        asr = if (abs(cAsr) <= 1) noon0 + (4 * acos(cAsr)) / RAD else Double.NaN,
        maghrib = event(-0.8333 - dipSunset, 1.0, noon0 + 360) + 2,
        isha = event(-18 - dipDeg, 1.0, noon0 + 400),
    )
}

/** Rounded to the nearest minute. Null where a time does not form. */
fun tunisiaMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0, dipDeg: Double = 0.0, dipSunsetDeg: Double? = null): DayMinutes? {
    val r = tunisiaRawMinutes(lat, lon, year, month0, day, asrShadow, dipDeg, dipSunsetDeg)
    return if (r.allFinite) r.mapped { floor(it + 0.5) } else null
}

// ---------------------------------------------------------------- Saudi Arabia: the Umm al-Qura calendar

const val SAUDI_FAJR = 18.5
const val SAUDI_DECLINATION_HOUR = 21.0
val SAUDI_RAMADAN: List<Pair<String, String>> = listOf(
    "2026-02-18" to "2026-03-19",
    "2027-02-08" to "2027-03-08",
    "2028-01-28" to "2028-02-25",
    "2029-01-16" to "2029-02-13",
    "2030-01-05" to "2030-02-03",
    "2030-12-26" to "2031-01-23",
    "2031-12-16" to "2032-01-13",
    "2032-12-04" to "2033-01-01",
    "2033-11-23" to "2033-12-22",
    "2034-11-12" to "2034-12-11",
    "2035-11-01" to "2035-11-30",
    "2036-10-21" to "2036-11-18",
    "2037-10-10" to "2037-11-07",
    "2038-09-30" to "2038-10-28",
)
val SAUDI_PREVIOUS_DAY: Set<String> = setOf(
    "2026-01-23", "2026-02-21", "2026-02-22", "2026-03-23", "2026-04-21", "2026-05-20", "2026-05-21", "2026-06-19",
    "2026-07-18", "2026-07-19", "2026-08-17", "2026-09-15", "2026-09-16", "2026-10-15", "2026-11-13", "2026-11-14",
    "2026-12-12", "2026-12-13", "2027-01-11", "2027-02-09", "2027-02-10", "2027-03-11", "2027-04-09", "2027-04-10",
    "2027-05-09", "2027-06-07", "2027-06-08", "2027-07-06", "2027-07-07", "2027-08-05", "2027-09-03", "2027-09-04",
    "2027-10-03", "2027-11-01", "2027-11-02", "2027-12-01", "2027-12-30", "2027-12-31",
    "2028-01-28", "2028-01-29", "2028-02-27", "2028-03-27", "2028-03-28", "2028-04-26",
    "2028-05-25", "2028-05-26", "2028-06-24", "2028-07-23", "2028-07-24", "2028-08-21",
    "2028-08-22", "2028-09-20", "2028-10-19", "2028-10-20", "2028-11-18", "2028-12-17",
    "2028-12-18",
)

/** Before rounding. The Umm al-Qura calendar's service (Saudi Arabia): the precise apparent sun; Dhuhr the transit; Fajr 18.5° and Asr from the transit on the declination of 21 h UT; sunrise and Maghrib at −0.8333° iterated; a second's margin (two at sunrise), sunrise down and the rest up; Isha Maghrib + 90 (120 in its Ramadan); on SAUDI_PREVIOUS_DAY the day before's sun. */
fun saudiRawMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes {
    val date = "%04d-%02d-%02d".format(year, month0 + 1, day)
    val d0 = d0Of(year, month0, if (date in SAUDI_PREVIOUS_DAY) day - 1 else day)
    fun at(t: Double) = preciseApparentSun(d0 + t / 1440)
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    fun hourAngle(alt: Double, dec: Double): Double {
        val c = (sin(alt * RAD) - sp * sin(dec)) / (cp * cos(dec))
        return if (abs(c) <= 1) 4 * acos(c) / RAD else Double.NaN
    }
    var transit = 720 - 4 * lon
    repeat(4) { transit = 720 - 4 * lon - at(transit).eot }
    val dayDec = at(SAUDI_DECLINATION_HOUR * 60).dec
    val asrAlt = atan(1 / (asrShadow + tan(abs(lat * RAD - dayDec)))) / RAD
    fun event(alt: Double, sign: Double): Double {
        var t = transit + sign * 360
        repeat(4) {
            val s = at(t)
            t = 720 - 4 * lon - s.eot + sign * hourAngle(alt, s.dec)
        }
        return t
    }
    val ramadan = SAUDI_RAMADAN.any { (a, b) -> date >= a && date <= b }
    val maghrib = event(-0.8333, 1.0) + 1.0 / 60
    return DayMinutes(
        transit - hourAngle(-SAUDI_FAJR, dayDec) + 1.0 / 60,
        event(-0.8333, -1.0) + 2.0 / 60,
        transit + 1.0 / 60,
        transit + hourAngle(asrAlt, dayDec) + 1.0 / 60,
        maghrib,
        if (maghrib.isFinite()) ceil(maghrib) + (if (ramadan) 120 else 90) else Double.NaN,
    )
}

/** On the minute the calendar prints: sunrise down, the rest up. Null where a time does not form. */
fun saudiMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes? {
    val r = saudiRawMinutes(lat, lon, year, month0, day, asrShadow)
    if (!r.allFinite) return null
    return r.mapped { ceil(it) }.also { it.sunrise = floor(r.sunrise) }
}

// ---------------------------------------------------------------- United Kingdom: Wifaqul Ulama

/** Wifaqul Ulama's timetables: Fajr 18° (on the sun of 0h UT where the event's own does not reach it, else the middle of that date's sunset and the day before's sunrise), sunrise −0.8333°, Zuhr transit + 4, Asr on the noon shadow of the sun 90 minutes before 0h UT, Maghrib sunset + 5, Isha the earlier of 15° and a seventh of the night; nearest minute, the Shafi'i Asr rounded down. Null where a time does not form. */
fun wifaqMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 2.0): DayMinutes? {
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    fun noonOf(d0: Double): Double {
        var noon = 720 - 4 * lon - meeusApparentSun(d0 + 720.0 / 1440).eot
        repeat(2) { noon = 720 - 4 * lon - meeusApparentSun(d0 + noon / 1440).eot }
        return noon
    }
    fun event(d0: Double, alt: Double, sign: Double, start: Double, fixed: Double? = null): Double {
        var t = start
        repeat(3) {
            val s = meeusApparentSun(d0 + (fixed ?: t) / 1440)
            val c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
            if (!(abs(c) <= 1)) return Double.NaN
            t = 720 - 4 * lon - s.eot + (sign * 4 * acos(c)) / RAD
        }
        return t
    }
    val d0 = d0Of(year, month0, day)
    val noon = noonOf(d0)
    val sunrise = event(d0, -0.8333, -1.0, noon - 360)
    val sunset = event(d0, -0.8333, 1.0, noon + 360)
    var fajr = event(d0, -18.0, -1.0, 0.0) // the first pass reads the sun at 0h UT
    if (!fajr.isFinite()) fajr = event(d0, -18.0, -1.0, noon - 420, 0.0)
    if (!fajr.isFinite()) fajr = (sunset + event(d0 - 1, -0.8333, -1.0, noonOf(d0 - 1) - 360)) / 2 - 720
    val asrAltitude = atan(1 / (asrShadow + tan(abs(lat * RAD - meeusApparentSun(d0 - 90.0 / 1440).dec)))) / RAD
    val asr = event(d0, asrAltitude, 1.0, noon + 200)
    val seventh = sunset + (event(d0 + 1, -0.8333, -1.0, noonOf(d0 + 1) - 360) + 1440 - sunset) / 7
    val isha15 = event(d0, -15.0, 1.0, noon + 420)
    if (!doubleArrayOf(fajr, sunrise, noon + 4, asr, sunset + 5, seventh).all { it.isFinite() }) return null
    fun near(v: Double) = floor(v + 0.5)
    val isha = if (isha15.isFinite()) minOf(near(isha15), near(seventh)) else near(seventh)
    return DayMinutes(near(fajr), near(sunrise), near(noon + 4), if (asrShadow == 1.0) floor(asr) else near(asr), near(sunset + 5), isha)
}

// ---------------------------------------------------------------- Sweden and Diyanet: the Congress method

private const val RISE_SET = -0.833
private const val FAJR_ANGLE = -18.0
const val CONGRESS_ISHA_DEG = 16.0
const val DIYANET_ISHA_DEG = 17.0
private const val TEMKIN_SUNRISE = -7.0
private const val TEMKIN_DHUHR = 5.0
private const val TEMKIN_ASR = 4.0
private const val TEMKIN_MAGHRIB = 7.0
private const val FLOOR = 300.0
private const val BAND = 20.0
private const val ANCHOR_SLACK = 1.0
private const val SEARCH_DAYS = 200
private const val SUN_INSTANT_S = -45.0
private const val EOT_ADD_MIN = 0.00176
private const val DAY_MS = 86_400_000.0

private fun midsummerOf(k: Long): Long = dayKey(yearOf(k), 5, 21)

private fun eotResidualS(L: Double): Double =
    0.033377 * sin(L) + 0.007721 * cos(L) - 0.000229 * sin(2 * L) + 0.004198 * cos(2 * L) -
        0.02346 * sin(3 * L) - 0.026434 * cos(3 * L)

private fun decResidualDeg(L: Double): Double =
    -1.1539e-5 - 3.6174e-5 * sin(L) - 2.1101e-5 * cos(L) + 2.0235e-5 * sin(2 * L) - 2.2534e-5 * cos(2 * L)

private fun congressSun(utcMs: Double): SunPosition {
    val T = (utcMs / DAY_MS - 10957.5) / 36525
    val L0 = wrap360(280.46646 + T * (36000.76983 + 0.0003032 * T))
    val M = (357.52911 + T * (35999.05029 - 0.0001537 * T)) * RAD
    val C = (1.914602 - T * (0.004817 + 0.000014 * T)) * sin(M) +
        (0.019993 - 0.000101 * T) * sin(2 * M) +
        0.000289 * sin(3 * M)
    val om = (125.04 - 1934.136 * T) * RAD
    val Ls = (280.4665 + 36000.7698 * T) * RAD
    val Lm = (218.3165 + 481267.8813 * T) * RAD
    val nut = (9.2 * cos(om) + 0.57 * cos(2 * Ls) + 0.1 * cos(2 * Lm) - 0.09 * cos(2 * om)) / 3600
    val eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + nut
    val lam = (L0 + C) * RAD
    val ra = wrap360(atan2(cos(eps * RAD) * sin(lam), cos(lam)) / RAD)
    val dec = asin(sin(eps * RAD) * sin(lam)) + decResidualDeg(L0 * RAD) * RAD
    val eot = (wrap360(L0 - ra + 180) - 180) * 4 + EOT_ADD_MIN - eotResidualS(L0 * RAD) / 60
    return SunPosition(dec, eot)
}

private class Solar(day: Long, val lat: Double, lon: Double) {
    val dec: Double
    val transit: Double

    init {
        val s = congressSun(day.toDouble() * DAY_MS + SUN_INSTANT_S * 1000)
        dec = s.dec
        transit = 720 - 4 * lon - s.eot
    }

    private fun hourAngle(alt: Double): Double? {
        val c = (sin(alt * RAD) - sin(lat * RAD) * sin(dec)) / (cos(lat * RAD) * cos(dec))
        if (c < -1 || c > 1) return null
        return (acos(c) / RAD) * 4
    }

    fun rising(alt: Double): Double? = hourAngle(alt)?.let { transit - it }
    fun setting(alt: Double): Double? = hourAngle(alt)?.let { transit + it }

    fun asr(shadow: Double): Double? {
        val noonAlt = 90 - abs(lat - dec / RAD)
        if (noonAlt <= 0) return null
        val alt = atan(1 / (shadow + tan((90 - noonAlt) * RAD))) / RAD
        return setting(alt)
    }
}

private class RiseSet(val sr: Double, val ss: Double, val held: Boolean)
private class Ramp(val edge: Long, val T: Double, val far: Long?, val bump: Boolean)

/** The method for one place and one year; what it needs of the year is worked out once. */
class CongressYear(val lat: Double, val lon: Double, val year: Int, ishaDeg: Double = CONGRESS_ISHA_DEG, val clockOffset: Int? = null) {
    private val ishaAngle = -ishaDeg
    private val solars = HashMap<Long, Solar>()
    private val riseSets = HashMap<Long, RiseSet>()
    private val ramps = HashMap<String, Ramp>()
    private val extremes = HashMap<Long, DoubleArray>()
    private val carriedCache = HashMap<Long, DoubleArray>()
    private var ratioDone = false
    private var ratioValue: Double? = null
    private var gapDone = false
    private var gapValue: LongArray? = null
    private var floors: Boolean? = null

    private fun solar(day: Long): Solar = solars.getOrPut(day) { Solar(day, lat, lon) }

    /** Printed sunrise and Maghrib with the five-hour floors. */
    private fun riseSet(day: Long): RiseSet {
        riseSets[day]?.let { return it }
        val s = solar(day)
        val dhuhr = s.transit + TEMKIN_DHUHR
        val half = FLOOR / 2
        val rawSr = s.rising(RISE_SET)
        val rawSs = s.setting(RISE_SET)
        val nsr: Double
        val nss: Double
        if (midsummerFloors(day)) {
            val e = dhuhrExtremes(day)
            nsr = e[0] - 720 + half
            nss = e[1] + 720 - half
        } else {
            nsr = dhuhr - 720 + half
            nss = dhuhr + 720 - half
        }
        var sr: Double
        var ss: Double
        if (rawSr == null || rawSs == null) {
            val noonUp = 90 - abs(lat - s.dec / RAD) > RISE_SET
            sr = if (noonUp) nsr else dhuhr - half
            ss = if (noonUp) nss else dhuhr + half
        } else {
            sr = rawSr + TEMKIN_SUNRISE
            ss = rawSs + TEMKIN_MAGHRIB
        }
        sr = maxOf(minOf(sr, dhuhr - half), nsr)
        ss = minOf(maxOf(ss, dhuhr + half), nss)
        var held = false
        if (midsummerFloors(day)) {
            val mid = midsummerOf(day)
            if (day == mid) {
                held = true
            } else if (day > mid) {
                val prev = riseSet(day - 1)
                if (prev.held && ss > prev.ss) {
                    ss = prev.ss
                    held = true
                }
            }
        }
        val rs = RiseSet(sr, ss, held)
        riseSets[day] = rs
        return rs
    }

    private fun dhuhrOf(day: Long): Double = solar(day).transit + TEMKIN_DHUHR

    private fun maghribFloored(day: Long): Boolean {
        val s = solar(day)
        val st = s.setting(RISE_SET) ?: return true
        return st + TEMKIN_MAGHRIB > s.transit + TEMKIN_DHUHR + 720 - FLOOR / 2
    }

    private fun dhuhrExtremes(day: Long): DoubleArray {
        extremes[day]?.let { return it }
        val mid = midsummerOf(day)
        val out: DoubleArray
        if (day <= mid) {
            var maxRun = dhuhrOf(day)
            if (maghribFloored(day)) {
                var d = day - 1
                while (d > day - 120 && maghribFloored(d)) {
                    maxRun = maxOf(maxRun, dhuhrOf(d))
                    d -= 1
                }
            }
            out = doubleArrayOf(maxOf(dhuhrOf(day), dhuhrOf(mid)), minOf(maxRun, dhuhrOf(mid)))
        } else {
            var hi = Double.NEGATIVE_INFINITY
            var lo = Double.POSITIVE_INFINITY
            for (d in mid..day) {
                val v = dhuhrOf(d)
                hi = maxOf(hi, v)
                lo = minOf(lo, v)
            }
            out = doubleArrayOf(hi, lo)
        }
        extremes[day] = out
        return out
    }

    private fun midsummerFloors(day: Long): Boolean {
        floors?.let { return it }
        val s = solar(midsummerOf(day))
        val sr = s.rising(RISE_SET)
        val ss = s.setting(RISE_SET)
        val dhuhr = s.transit + TEMKIN_DHUHR
        val half = FLOOR / 2
        val result = if (sr == null || ss == null) {
            true
        } else {
            val psr = maxOf(sr + TEMKIN_SUNRISE, dhuhr - 720 + half)
            val pss = minOf(ss + TEMKIN_MAGHRIB, dhuhr + 720 - half)
            1440 - (pss - psr) <= FLOOR + ANCHOR_SLACK
        }
        floors = result
        return result
    }

    private fun night(day: Long): Double {
        val rs = riseSet(day)
        return 1440 - (rs.ss - rs.sr)
    }

    private fun fajr18(day: Long): Double? = solar(day).rising(FAJR_ANGLE)
    private fun isha16(day: Long): Double? = solar(day).setting(ishaAngle)
    private fun trueTime(fajr: Boolean, day: Long): Double? = if (fajr) fajr18(day) else isha16(day)

    private fun gapDays(): LongArray? {
        if (gapDone) return gapValue
        val mid = dayKey(year, 5, 21)
        val g: LongArray?
        if (fajr18(mid) != null) {
            val isha = solar(mid).setting(-CONGRESS_ISHA_DEG)
            g = if (lat > 0 && isha != null && carriedRaw(mid)[1] < isha) longArrayOf(mid, mid) else null
        } else {
            var a = mid
            while (fajr18(a - 1) == null && mid - a < SEARCH_DAYS) a -= 1
            var b = mid
            while (fajr18(b + 1) == null && b - mid < SEARCH_DAYS) b += 1
            g = longArrayOf(a, b)
        }
        gapValue = g
        gapDone = true
        return g
    }

    private fun ratio(): Double? {
        if (ratioDone) return ratioValue
        var d = dayKey(year, 5, 21)
        var f = fajr18(d)
        var steps = 0
        while (f == null && steps < SEARCH_DAYS) {
            d -= 1
            f = fajr18(d)
            steps += 1
        }
        val r: Double? = if (f == null) {
            null
        } else {
            val ss = riseSet(d).ss
            val S = f + 1440 - ss
            S / 3 / night(d)
        }
        ratioValue = r
        ratioDone = true
        return r
    }

    private fun carriedRaw(day: Long): DoubleArray {
        val r = ratio() ?: 0.0
        val rs = riseSet(day)
        val n = night(day)
        return doubleArrayOf(rs.sr - r * (FAJR_ANGLE / -CONGRESS_ISHA_DEG) * n, rs.ss + r * n)
    }

    private fun carried(day: Long): DoubleArray {
        carriedCache[day]?.let { return it }
        val mid = midsummerOf(day)
        val out: DoubleArray
        if (!midsummerFloors(day) || day == mid) {
            out = carriedRaw(day)
        } else if (day < mid) {
            val c = carriedRaw(day)
            val m = carried(mid)
            out = doubleArrayOf(maxOf(c[0], m[0]), minOf(c[1], m[1]))
        } else {
            var prev = carried(mid)
            for (d in (mid + 1) until day) {
                var c = carriedCache[d]
                if (c == null) {
                    val raw = carriedRaw(d)
                    c = doubleArrayOf(maxOf(raw[0], prev[0]), minOf(raw[1], prev[1]))
                    carriedCache[d] = c
                }
                prev = c
            }
            val raw = carriedRaw(day)
            out = doubleArrayOf(maxOf(raw[0], prev[0]), minOf(raw[1], prev[1]))
        }
        carriedCache[day] = out
        return out
    }

    private fun rampOf(sideIn: Boolean, fajr: Boolean): Ramp? {
        val gap = gapDays() ?: return null
        val cacheKey = (if (sideIn) "in" else "out") + (if (fajr) "fajr" else "isha")
        ramps[cacheKey]?.let { return it }
        val edge = if (sideIn) gap[0] else gap[1]
        val T = carried(edge)[if (fajr) 0 else 1]
        val step = if (sideIn) -1L else 1L
        var far: Long? = null
        val first = trueTime(fajr, edge + step)
        var wrapped = false
        val off = clockOffset
        if (!sideIn && fajr && off != null && first != null) {
            wrapped = floor((first + off) / 1440) != floor((T + off) / 1440)
        }
        var d = edge + step
        while (!wrapped && kotlin.math.abs(d - edge) < SEARCH_DAYS) {
            val t = trueTime(fajr, d)
            if (t != null && abs(t - T) <= BAND) {
                far = d
            } else if (far != null) {
                break
            }
            d += step
        }
        val r = Ramp(edge, T, far, wrapped)
        ramps[cacheKey] = r
        return r
    }

    private fun ramp(day: Long, sideIn: Boolean, fajr: Boolean): Double? {
        val r = rampOf(sideIn, fajr) ?: return trueTime(fajr, day)
        val far = r.far ?: return trueTime(fajr, day)
        val inside = if (sideIn) (far <= day && day < r.edge) else (r.edge < day && day <= far)
        if (!inside) return trueTime(fajr, day)
        val sign = if (fajr) 1.0 else -1.0
        return r.T + (sign * BAND * kotlin.math.abs(day - r.edge).toDouble()) / kotlin.math.abs(far - r.edge).toDouble()
    }

    fun times(day: Long, asrShadow: Double = 1.0): DayMinutes {
        val s = solar(day)
        val rs = riseSet(day)
        val dhuhr = s.transit + TEMKIN_DHUHR
        val rawAsr = s.asr(asrShadow)
        var asr = if (rawAsr == null) dhuhr else rawAsr + TEMKIN_ASR
        asr = maxOf(dhuhr, minOf(asr, rs.ss))
        var fajr = fajr18(day)
        var isha = isha16(day)
        val gap = gapDays()
        if (gap != null) {
            if (gap[0] <= day && day <= gap[1]) {
                val c = carried(day)
                fajr = c[0]
                isha = c[1]
                if (day == gap[0] || day == gap[1]) {
                    val sideIn = day == gap[0]
                    if (rampOf(sideIn, true)?.bump == true) fajr = c[0] + BAND
                    if (rampOf(sideIn, false)?.bump == true) isha = c[1] - BAND
                }
            } else if (day < gap[0]) {
                fajr = ramp(day, true, true)
                isha = ramp(day, true, false)
            } else {
                fajr = ramp(day, false, true)
                isha = ramp(day, false, false)
            }
        }
        return DayMinutes(fajr ?: (rs.sr - 60), rs.sr, dhuhr, asr, rs.ss, isha ?: (rs.ss + 60))
    }
}

private val congressYears = object : LinkedHashMap<String, CongressYear>() {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, CongressYear>?): Boolean = size > 12
}

/** The Congress method's times, minutes past 00:00 UT of the date, unrounded. */
@Synchronized
fun congressMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0, ishaDeg: Double = CONGRESS_ISHA_DEG, clockOffset: Int? = null): DayMinutes {
    val key = "$lat|$lon|$year|$ishaDeg|$clockOffset"
    val cy = congressYears.getOrPut(key) { CongressYear(lat, lon, year, ishaDeg, clockOffset) }
    return cy.times(dayKey(year, month0, day), asrShadow)
}

// ---------------------------------------------------------------- Norway: Islamsk Råd Norge (src/methods/norway.ts)

const val NORWAY_MAKKAH_LATITUDE = 21.424
const val NORWAY_NORTH_FROM_LATITUDE = 63.5
const val NORWAY_ALL_YEAR_LATITUDE = 75.0
/** lat, lon, year, month0, day: the last date the south's dawn is printed at one place within a second of the 300 s edge. */
private val NORWAY_DAWN_PRINTED_THROUGH = listOf(doubleArrayOf(60.405973, 5.782025, 2026.0, 3.0, 11.0))

/** NOAA's sun, the equation of time on the nutation-corrected obliquity. */
private fun nwSun(d: Double): SunPosition {
    val t = d / 36525
    val l0 = wrap360(280.46646 + t * (36000.76983 + 0.0003032 * t))
    val m = 357.52911 + t * (35999.05029 - 0.0001537 * t)
    val ecc = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
    val mr = m * RAD
    val c = (1.914602 - t * (0.004817 + 0.000014 * t)) * sin(mr) + (0.019993 - 0.000101 * t) * sin(2 * mr) + 0.000289 * sin(3 * mr)
    val om = (125.04 - 1934.136 * t) * RAD
    val lambda = l0 + c - 0.00569 - 0.00478 * sin(om)
    val eps = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * cos(om)
    val dec = asin(sin(eps * RAD) * sin(lambda * RAD))
    val y = tan((eps * RAD) / 2).let { it * it }
    val l0r = l0 * RAD
    val eot = (4 / RAD) * (y * sin(2 * l0r) - 2 * ecc * sin(mr) + 4 * ecc * y * sin(mr) * cos(2 * l0r) - 0.5 * y * y * sin(4 * l0r) - 1.25 * ecc * ecc * sin(2 * mr))
    return SunPosition(dec, eot)
}

private fun nwRound(x: Double): Double = floor(x + 0.5)
/** Rounded to the second, then down to the minute. */
private fun nwMinute(t: Double): Double = floor(nwRound(t * 60) / 60)
private fun nwSecond(t: Double): Double = nwRound(t * 60)
private fun nwLastSunday(year: Int, month0: Int): Long {
    val last = dayKey(year, month0 + 1, 1) - 1
    return last - Math.floorMod(last + 4, 7L)
}
/** Norway's clock, minutes ahead of UT, for the whole of a civil date. */
fun norwayOffset(key: Long): Double {
    val y = yearOf(key)
    return if (key >= nwLastSunday(y, 2) && key < nwLastSunday(y, 9)) 120.0 else 60.0
}
private fun nwSummerDhuhr(key: Long): Boolean {
    val dt = LocalDate.ofEpochDay(key)
    val m = dt.monthValue - 1
    val d = dt.dayOfMonth
    return (m > 2 || (m == 2 && d >= 21)) && (m < 8 || (m == 8 && d <= 20))
}

private class NwDay(val lat: Double, val lon: Double, val key: Long) {
    val off = norwayOffset(key)
    val d0 = (key - J2000_DAYS).toDouble() - 0.5
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    private val noonSun = nwSun(d0 + (720 - off) / 1440)
    val dec = noonSun.dec
    val noon = 720 - 4 * lon - noonSun.eot
    fun hourAngle(altitude: Double, dec: Double): Double {
        val c = (sin(altitude * RAD) - sp * sin(dec)) / (cp * cos(dec))
        return if (abs(c) <= 1) (4 * acos(c)) / RAD else Double.NaN
    }
    private fun shadow(k: Double): Double = noon + hourAngle(atan(1 / (k + tan(abs(lat * RAD - dec)))) / RAD, dec)
    val sunrise = noon - hourAngle(-0.833, dec)
    val sunset = noon + hourAngle(-0.833, dec)
    val shadow1 = shadow(1.0)
    val shadow2 = shadow(2.0)
    val up = sp * sin(dec) + cp * cos(dec) > 0
    fun decAt(t: Double): Double = nwSun(d0 + t / 1440).dec

    /** The south's twilight: from the day's declination, taken again at the moment found. */
    fun twilightSouth(altitude: Double, sign: Double): Double {
        var dc = dec
        var t = Double.NaN
        for (k in 0 until 4) {
            t = noon + sign * hourAngle(altitude, dc)
            if (!t.isFinite()) return Double.NaN
            dc = decAt(t)
        }
        return t
    }
    private fun twilightNorth(altitude: Double, sign: Double): Double {
        var t = noon + sign * 720
        for (k in 0 until 8) {
            val h = hourAngle(altitude, decAt(t))
            if (!h.isFinite()) return Double.NaN
            t = noon + sign * h
        }
        return t
    }
    val dawn: Double by lazy { twilightNorth(-16.0, -1.0) }
    val red: Double by lazy { twilightNorth(-15.0, 1.0) }
    /** Their loop: the time rounded to the second before the declination is taken, stopping within 0.01 s. */
    val dawnUnsettled: Boolean by lazy {
        if (!dawn.isFinite()) false else {
            val step = { t: Double -> noon - hourAngle(-16.0, decAt(nwRound(t * 60) / 60)) }
            var t = step(dawn)
            var unsettled = true
            var k = 0
            while (k < 30 && t.isFinite()) {
                val next = step(t)
                if (abs(next - t) * 60 < 0.01) { unsettled = false; break }
                t = next
                k++
            }
            unsettled
        }
    }
    val low: Double by lazy {
        val ld = decAt(noon - 720)
        asin(sp * sin(ld) - cp * cos(ld)) / RAD
    }
    private fun makkah(altitude: Double, dec: Double): Double {
        val ms = sin(NORWAY_MAKKAH_LATITUDE * RAD)
        val mc = cos(NORWAY_MAKKAH_LATITUDE * RAD)
        return (4 * acos((sin(altitude * RAD) - ms * sin(dec)) / (mc * cos(dec)))) / RAD
    }
    private fun makkahTwilight(sign: Double): Double {
        var t = noon + sign * makkah(-18.0, dec)
        for (k in 0 until 6) t = noon + sign * makkah(-18.0, decAt(t))
        return t - noon
    }
    val makkahFajr: Double by lazy { makkahTwilight(-1.0) }
    val makkahSunset: Double by lazy { makkah(-0.833, dec) }
    val makkahIsha: Double by lazy { makkahTwilight(1.0) }
}

/** A year of the south's times, minutes on Norway's clock: [fajr, sunrise, dhuhr, asr, maghrib, isha] per day. */
private fun nwSouthYear(lat: Double, lon: Double, year: Int): Array<DoubleArray> {
    val first = dayKey(year, 0, 1)
    val count = (dayKey(year + 1, 0, 1) - first).toInt()
    val sol = (dayKey(year, 5, 21) - first).toInt()
    val days = Array(count) { NwDay(lat, lon, first + it) }
    val rawDawn = DoubleArray(count) { days[it].twilightSouth(-16.0, -1.0) }
    val rawRed = DoubleArray(count) { days[it].twilightSouth(-15.0, 1.0) }
    val dawn = rawDawn.copyOf()
    val red = rawRed.copyOf()
    val moves = { i: Int, j: Int -> rawDawn[i].isFinite() && abs(nwSecond(rawDawn[i]) - nwSecond(rawDawn[j])) <= 300 }
    var kept = -1
    for (e in NORWAY_DAWN_PRINTED_THROUGH) if (e[0] == lat && e[1] == lon && e[2].toInt() == year) kept = (dayKey(year, e[3].toInt(), e[4].toInt()) - first).toInt()
    for (i in 1..sol) {
        if (moves(i, i - 1) || i == kept) continue
        for (k in i..sol) dawn[k] = Double.NaN
        break
    }
    for (i in count - 2 downTo sol + 1) {
        if (moves(i, i + 1)) continue
        for (k in i downTo sol + 1) dawn[k] = Double.NaN
        break
    }
    val within = { i: Int -> nwSecond(rawRed[i]) <= 72000 }   // the red end has not passed 20:00:00 UT
    for (i in 1..sol) {
        if (within(i - 1)) continue
        for (k in i..sol) red[k] = Double.NaN
        break
    }
    for (i in count - 2 downTo sol + 1) {
        if (within(i + 1)) continue
        for (k in i downTo sol + 1) red[k] = Double.NaN
        break
    }
    val out = Array(count) { i ->
        val s = days[i]
        doubleArrayOf(
            if (dawn[i].isFinite()) nwMinute(dawn[i]) + s.off else Double.NaN,
            nwMinute(s.sunrise) + s.off,
            nwMinute(s.noon) + s.off + (if (nwSummerDhuhr(first + i)) 10 else 5),
            nwMinute(if (s.off == 120.0) s.shadow1 else s.shadow2) + s.off,
            nwMinute(s.sunset) + s.off + 5,
            if (red[i].isFinite()) nwMinute(red[i]) + s.off else Double.NaN,
        )
    }
    val fajr = DoubleArray(count) { out[it][0] }
    val isha = DoubleArray(count) { out[it][5] }
    val nearest = { i: Int, values: DoubleArray ->
        var j = i
        if (i <= sol) { while (j >= 0 && !values[j].isFinite()) j-- } else { while (j < count && !values[j].isFinite()) j++ }
        j
    }
    for (i in 0 until count) {
        if (!fajr[i].isFinite()) {
            val j = nearest(i, fajr)
            out[i][0] = if (j in 0 until count) minOf(fajr[j], out[i][1] - 60) else Double.NaN
        }
        if (!isha[i].isFinite()) {
            val j = nearest(i, isha)
            if (j < 0 || j >= count) continue
            val a = nwSecond(rawRed[j]) / 60
            val b = nwSecond(days[sol].sunset) / 60 + 45
            val line = floor(a + ((b - a) * (i - j)) / (sol - j)) + days[i].off
            out[i][5] = maxOf(out[i][4] + 40, line)
        }
    }
    return out
}

/** A year of the north's times, minutes on Norway's clock. */
private fun nwNorthYear(lat: Double, lon: Double, year: Int): Array<DoubleArray> {
    val first = dayKey(year, 0, 1)
    val count = (dayKey(year + 1, 0, 1) - first).toInt()
    val days = HashMap<Long, NwDay>()
    val at = { n: Long -> days.getOrPut(n) { NwDay(lat, lon, n) } }
    val cut = { d: NwDay -> floor(d.noon * 60) / 60 }
    val ordinarySunset = { d: NwDay -> minOf(maxOf(if (d.sunset.isFinite()) d.sunset else Double.NEGATIVE_INFINITY, d.noon + 120), cut(d) + 480) }
    val ordinaryFajr = { d: NwDay -> maxOf(if (d.dawn.isFinite()) d.dawn else Double.NEGATIVE_INFINITY, cut(d) - 540) }
    val ordinaryIsha = { d: NwDay -> minOf(if (d.red.isFinite()) d.red else Double.POSITIVE_INFINITY, cut(d) + 540) }
    val mSunset = { d: NwDay -> d.noon + d.makkahSunset }
    val mFajr = { d: NwDay -> d.noon + d.makkahFajr }
    val mIsha = { d: NwDay -> d.noon + d.makkahIsha }
    val line = { a: Double, b: Double, k: Long, n: Int ->
        val from = nwRound(a * 60) / 60
        val to = nwRound(b * 60) / 60
        floor((from + ((to - from) * k) / n) * 60) / 60
    }
    val isShort = { d: NwDay -> !d.sunset.isFinite() || nwSecond(d.sunset) - nwSecond(d.noon) <= 7200 }
    // the plan: [sunset, fajr, isha], NaN where the ordinary rule stands
    val plan = HashMap<Long, DoubleArray>()
    val slot = { n: Long -> plan.getOrPut(n) { doubleArrayOf(Double.NaN, Double.NaN, Double.NaN) } }

    // the light nights
    val sol = dayKey(year, 5, 21)
    val hasDawn = { d: NwDay -> d.low < -16 && d.dawn.isFinite() && !d.dawnUnsettled }
    val flagged = ArrayList<Long>()
    for (n in first until first + count) {
        val d = at(n)
        val own = hasDawn(d) && d.dawn + d.off >= 0
        val next = at(n + 1)
        val following = hasDawn(next) && next.dawn + d.off < 0
        if (own || following) continue
        val seconds = d.noon * 60
        if (!(((seconds % 1.0) + 1.0) % 1.0 < 0.5)) continue
        flagged.add(if (d.noon - 720 + d.off >= 0) n else n - 1)
    }
    val spring = flagged.filter { it < sol }
    val autumn = flagged.filter { it >= sol }
    if (spring.isNotEmpty() && autumn.isNotEmpty()) {
        val a = spring.min() + 14
        val lastFlag = autumn.max()
        val f = lastFlag - 28
        for (n in a..f + 14) {
            val d = at(n)
            val p = slot(n)
            p[0] = when {
                n <= a + 7 -> minOf(line(at(a).sunset, mSunset(at(a + 7)), n - a, 7), cut(d) + 480)
                n < f + 7 -> mSunset(d)
                else -> minOf(line(mSunset(at(f + 7)), at(f + 14).sunset, n - (f + 7), 7), cut(d) + 480)
            }
            if (n >= a + 7 && n <= a + 14) {
                p[1] = line(at(a + 7).noon - 540, mFajr(at(a + 14)), n - (a + 7), 7)
                p[2] = line(at(a + 7).noon + 540, mIsha(at(a + 14)), n - (a + 7), 7)
            } else if (n > a + 14 && n < f - 1) {
                p[1] = mFajr(d)
                p[2] = mIsha(d)
            } else if (n >= f - 1 && n <= f + 6) {
                p[1] = line(mFajr(at(f - 1)), at(f + 6).noon - 540, n - (f - 1), 7)
                p[2] = line(mIsha(at(f - 1)), at(f + 6).noon + 540, n - (f - 1), 7)
            }
        }
        val after = at(lastFlag + 1)
        if (after.noon - 720 + after.off < 0) {
            val d = at(lastFlag)
            val p = slot(lastFlag)
            p[0] = mSunset(d); p[1] = mFajr(d); p[2] = mIsha(d)
        }
    }

    // the polar night: the winter that ends in this year, and the one that begins in it
    for (y in intArrayOf(year - 1, year)) {
        val solstice = dayKey(y, 11, 21)
        val stamps = ArrayList<Long>()
        for (n in solstice - 80..solstice + 80) {
            val d = at(n)
            if (isShort(d)) stamps.add(if (d.noon + d.off >= 720) n else n - 1)
        }
        if (stamps.size < 61) continue
        val a0 = stamps.min() - 15
        val a1 = a0 + 30
        val b0 = stamps.max() - 15
        val b1 = b0 + 30
        for (n in maxOf(a0, first)..minOf(b1, first + count - 1)) {
            val d = at(n)
            val p = slot(n)
            if (n <= a1) {
                val from = at(a0)
                val to = at(a1)
                p[0] = line(ordinarySunset(from), mSunset(to), n - a0, 30)
                p[1] = line(ordinaryFajr(from), mFajr(to), n - a0, 30)
                p[2] = line(ordinaryIsha(from), mIsha(to), n - a0, 30)
            } else if (n < b0) {
                p[0] = mSunset(d); p[1] = mFajr(d); p[2] = mIsha(d)
            } else {
                val from = at(b0)
                val to = at(b1)
                p[0] = line(mSunset(from), ordinarySunset(to), n - b0, 30)
                p[1] = line(mFajr(from), ordinaryFajr(to), n - b0, 30)
                p[2] = line(mIsha(from), ordinaryIsha(to), n - b0, 30)
            }
        }
    }

    return Array(count) { i ->
        val n = first + i
        val d = at(n)
        val p = if (lat > NORWAY_ALL_YEAR_LATITUDE) doubleArrayOf(mSunset(d), mFajr(d), mIsha(d)) else plan[n] ?: doubleArrayOf(Double.NaN, Double.NaN, Double.NaN)
        val planned = !p[0].isNaN()
        val floored = isShort(at(n + 1)) || !d.sunset.isFinite()
        val sunset = if (planned) p[0] else if (floored) ordinarySunset(d) else minOf(d.sunset, cut(d) + 480)
        val half = floor((nwSecond(d.noon) + nwSecond(sunset)) / 2) / 60
        val asr = if (floored || planned) maxOf(half, d.noon + 60) else half
        val sunrise = if (d.sunrise.isFinite()) nwMinute(d.sunrise) else if (d.up) nwMinute(d.noon - 720) else nwMinute(d.noon)
        doubleArrayOf(
            nwMinute(if (p[1].isNaN()) ordinaryFajr(d) else p[1]) + d.off,
            sunrise + d.off,
            nwMinute(d.noon) + d.off + (if (nwSummerDhuhr(n)) 10 else 5),
            nwMinute(asr) + d.off,
            nwMinute(sunset) + 5 + d.off,
            nwMinute(if (p[2].isNaN()) ordinaryIsha(d) else p[2]) + d.off,
        )
    }
}

private val norwayYears = HashMap<String, Array<DoubleArray>>()

/** Whole minutes of UT from the date's 00:00 UT. `method`: 3 the south, 2 the north; by latitude when null. */
fun norwayMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, method: Int? = null): DayMinutes? {
    val m = method ?: if (lat > NORWAY_NORTH_FROM_LATITUDE) 2 else 3
    if (norwayYears.size > 1024) norwayYears.clear()
    val table = norwayYears.getOrPut("$m|$lat|$lon|$year") { if (m == 3) nwSouthYear(lat, lon, year) else nwNorthYear(lat, lon, year) }
    val key = dayKey(year, month0, day)
    val c = table[(key - dayKey(year, 0, 1)).toInt()]
    if (!c.all { it.isFinite() }) return null
    val off = norwayOffset(key)
    return DayMinutes(c[0] - off, c[1] - off, c[2] - off, c[3] - off, c[4] - off, c[5] - off)
}

// ---------------------------------------------------------------- Maldives: the Ministry of Islamic Affairs' table (src/methods/maldives.ts)

const val MALDIVES_SUN_YEAR = 1970
const val MALDIVES_LIST_YEAR = 2028
private const val MALDIVES_FAJR = 19.2
private const val MALDIVES_SUNRISE = 1.6
private const val MALDIVES_MAGHRIB = 1.8
private const val MALDIVES_ISHA = 19.6

/** Before rounding, minutes of UT: the sun of 1970 on the same month and day at 07:00 UT; the group's own minutes added. */
fun maldivesRawMinutes(lat: Double, lon: Double, month0: Int, day: Int, minutes: DoubleArray, asrShadow: Double = 1.0): DayMinutes {
    val days = (dayKey(MALDIVES_SUN_YEAR, month0, day) - J2000_DAYS).toDouble()
    val s = preciseApparentSun(days - 5.0 / 24)
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    fun hourAngle(alt: Double): Double {
        val c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
        return if (abs(c) <= 1) 4 * acos(c) / RAD else Double.NaN
    }
    val transit = 720 - 4 * lon - s.eot
    val asrAlt = atan(1 / (asrShadow + tan(abs(lat * RAD - s.dec)))) / RAD
    return DayMinutes(
        transit - hourAngle(-MALDIVES_FAJR) + minutes[0],
        transit - hourAngle(-MALDIVES_SUNRISE) + minutes[1],
        transit + minutes[2],
        transit + hourAngle(asrAlt) + minutes[3],
        transit + hourAngle(-MALDIVES_MAGHRIB) + minutes[4],
        transit + hourAngle(-MALDIVES_ISHA) + minutes[5],
    )
}

/** On the nearest minute, minutes of UT. The year is not used: the table is the same every year. */
@Suppress("UNUSED_PARAMETER")
fun maldivesMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, minutes: DoubleArray, asrShadow: Double = 1.0): DayMinutes? {
    val r = maldivesRawMinutes(lat, lon, month0, day, minutes, asrShadow)
    if (!r.allFinite) return null
    return r.mapped { floor(it + 0.5) }
}


// ---------------------------------------------------------------- Sri Lanka: the All Ceylon Jamiyyathul Ulama's table (src/methods/srilanka.ts)

const val SRILANKA_SUN_YEAR = 1972
const val SRILANKA_LIST_YEAR = 2028
private const val SRILANKA_FAJR = 20.1
private const val SRILANKA_SUNRISE = 1.55
private const val SRILANKA_MAGHRIB = 1.5
private const val SRILANKA_ISHA = 18.25

/** Before rounding, minutes of UT: the sun of 1972 on the same month and day at 12:00 UT; the zone's own minutes added. */
fun srilankaRawMinutes(lat: Double, lon: Double, month0: Int, day: Int, minutes: DoubleArray, asrShadow: Double = 1.0): DayMinutes {
    val days = (dayKey(SRILANKA_SUN_YEAR, month0, day) - J2000_DAYS).toDouble()
    val s = preciseApparentSun(days)
    val sp = sin(lat * RAD)
    val cp = cos(lat * RAD)
    fun hourAngle(alt: Double): Double {
        val c = (sin(alt * RAD) - sp * sin(s.dec)) / (cp * cos(s.dec))
        return if (abs(c) <= 1) 4 * acos(c) / RAD else Double.NaN
    }
    val transit = 720 - 4 * lon - s.eot
    val asrAlt = atan(1 / (asrShadow + tan(abs(lat * RAD - s.dec)))) / RAD
    return DayMinutes(
        transit - hourAngle(-SRILANKA_FAJR) + minutes[0],
        transit - hourAngle(-SRILANKA_SUNRISE) + minutes[1],
        transit + minutes[2],
        transit + hourAngle(asrAlt) + (if (asrShadow == 2.0 && minutes.size > 6) minutes[6] else minutes[3]),
        transit + hourAngle(-SRILANKA_MAGHRIB) + minutes[4],
        transit + hourAngle(-SRILANKA_ISHA) + minutes[5],
    )
}

/** On the nearest minute, minutes of UT. The year is not used: the table is the same every year. */
@Suppress("UNUSED_PARAMETER")
fun srilankaMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, minutes: DoubleArray, asrShadow: Double = 1.0): DayMinutes? {
    val r = srilankaRawMinutes(lat, lon, month0, day, minutes, asrShadow)
    if (!r.allFinite) return null
    return r.mapped { floor(it + 0.5) }
}
// ---------------------------------------------------------------- Oman

const val OMAN_CLOCK = 240.0  // UTC+4, minutes

/** The six times in hours of UTC+4 (month 1-based), before rounding, as the Ministry's app computes them. */
fun omanRawHours(lat: Double, lon: Double, year: Int, month: Int, day: Int, asrShadow: Double = 1.0): DoubleArray {
    val r = Math.PI / 180
    val y = year.toDouble(); val m = month.toDouble(); val d = day.toDouble()
    fun tr(x: Double) = if (x < 0) kotlin.math.ceil(x) else kotlin.math.floor(x)
    val n = 367 * y - tr((y + tr((m + 9) / 12)) * 1.75) + tr((m / 9) * 275) + d - 730531.5
    val meanLon = (0.9856474 * n + 280.461) % 360
    val anomaly = (n * 0.9856003 + 357.528) % 360
    val lam = meanLon + Math.sin(anomaly * r) * 1.915 + Math.sin(anomaly * 2 * r) * 0.02
    val obl = 23.439 - n * 4e-7
    val a = Math.atan(Math.cos(obl * r) * Math.tan(lam * r)) / r
    val a360 = a - Math.floor(a / 360) * 360
    val alpha = a360 + (Math.floor(lam / 90) - Math.floor(a360 / 90)) * 90
    val g = n * 0.985647352 + 100.46
    val sidereal = g - Math.floor(g / 360) * 360
    val dec = Math.asin(Math.sin(obl * r) * Math.sin(lam * r)) / r
    val h = alpha - sidereal - Math.floor((alpha - sidereal) / 360) * 360
    val transit = (h - lon) / 15 + OMAN_CLOCK / 60
    val noonAlt = Math.asin(Math.sin(lat * r) * Math.sin(dec * r) + Math.cos(lat * r) * Math.cos(dec * r)) / r
    val asrZenith = 90 - Math.atan(1 / (1 / Math.tan(noonAlt * r) + asrShadow)) / r
    fun ha(alt: Double): Double {
        val c = (Math.sin(alt) - Math.sin(dec * r) * Math.sin(lat * r)) / (Math.cos(dec * r) * Math.cos(lat * r))
        return Math.acos(c) / r / 15
    }
    val asr = ha((90 - asrZenith) * r); val rise = ha(-0.01454441043328608); val tw = ha(-0.3141592653589793)
    val mm = 5.0 / 60
    return doubleArrayOf(transit - tw, transit - rise, transit + mm, transit + mm + asr, transit + rise + mm, transit + tw)
}

/** On the Ministry's minute (the nearest second, then up from 30 seconds), minutes of UT. Null where a time does not form. */
fun omanMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes? {
    val h = omanRawHours(lat, lon, year, month0 + 1, day, asrShadow)
    if (h.any { !it.isFinite() }) return null
    fun minute(x: Double): Double {
        val s = Math.floor(x * 3600 + 0.5)
        val sec = s - Math.floor(s / 60) * 60
        return Math.floor(s / 60) + (if (sec >= 30) 1 else 0) - OMAN_CLOCK
    }
    return DayMinutes(minute(h[0]), minute(h[1]), minute(h[2]), minute(h[3]), minute(h[4]), minute(h[5]))
}

// ---------------------------------------------------------------- South Africa: the Muslim Judicial Council (Cape Town)
const val MJC_CLOCK = 120.0

private fun mjcFix(a: Double, b: Double): Double {
    val x = a - b * Math.floor(a / b)
    return if (x < 0) x + b else x
}

private fun mjcJulian(year: Int, month: Int, day: Int): Double {
    var y = year.toDouble()
    var m = month.toDouble()
    if (month <= 2) { y -= 1; m += 12 }
    val a = Math.floor(y / 100)
    val b = 2 - a + Math.floor(a / 4)
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5
}

private fun mjcSun(jd: Double): DoubleArray {
    val r = Math.PI / 180
    val d = jd - 2451545.0
    val g = mjcFix(357.529 + 0.98560028 * d, 360.0)
    val q = mjcFix(280.459 + 0.98564736 * d, 360.0)
    val l = mjcFix(q + 1.915 * Math.sin(g * r) + 0.02 * Math.sin(2 * g * r), 360.0)
    val e = 23.439 - 0.00000036 * d
    val ra = Math.atan2(Math.cos(e * r) * Math.sin(l * r), Math.cos(l * r)) / r / 15
    return doubleArrayOf(Math.asin(Math.sin(e * r) * Math.sin(l * r)) / r, q / 15 - mjcFix(ra, 24.0))
}

/** The declination (degrees) the MJC's noon shadow is of: Spencer's series at the day of the year, a day on, in a year of 366. */
fun mjcShadowDeclination(year: Int, month: Int, day: Int): Double {
    val g = 2 * Math.PI * (mjcJulian(year, month, day) - mjcJulian(year, 1, 1) + 2) / 366
    return (0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g)) / (Math.PI / 180)
}

/** The six times in hours of UTC+2 (month 1-based), before rounding: the PrayTimes arithmetic, Muslim World League. */
fun mjcRawHours(lat: Double, lon: Double, year: Int, month: Int, day: Int, asrShadow: Double = 1.0): DoubleArray {
    val r = Math.PI / 180
    val jdate = mjcJulian(year, month, day) - lon / (15 * 24)
    fun mid(t: Double) = mjcFix(12 - mjcSun(jdate + t)[1], 24.0)
    fun at(angle: Double, t: Double, ccw: Boolean, noon: Double = mid(t)): Double {
        val dec = mjcSun(jdate + t)[0]
        val c = (-Math.sin(angle * r) - Math.sin(dec * r) * Math.sin(lat * r)) / (Math.cos(dec * r) * Math.cos(lat * r))
        if (!(c >= -1 && c <= 1)) return Double.NaN
        val h = Math.acos(c) / r / 15
        return if (ccw) noon - h else noon + h
    }
    val asrAngle = -Math.atan(1 / (asrShadow + Math.tan(Math.abs(lat - mjcShadowDeclination(year, month, day)) * r))) / r
    val raw = doubleArrayOf(at(18.0, 5.0 / 24, true), at(0.833, 6.0 / 24, true), mid(12.0 / 24), at(asrAngle, 0.0, false, mid(12.0 / 24)), at(0.833, 18.0 / 24, false), at(17.0, 18.0 / 24, false))
    return DoubleArray(6) { raw[it] + MJC_CLOCK / 60 - lon / 15 }
}

/** On the MJC's minute (the nearest), minutes of UT. Null where a time does not form. */
fun mjcMinutes(lat: Double, lon: Double, year: Int, month0: Int, day: Int, asrShadow: Double = 1.0): DayMinutes? {
    val h = mjcRawHours(lat, lon, year, month0 + 1, day, asrShadow)
    if (h.any { !it.isFinite() }) return null
    fun minute(x: Double) = Math.floor(x * 60 + 0.5) - MJC_CLOCK
    return DayMinutes(minute(h[0]), minute(h[1]), minute(h[2]), minute(h[3]), minute(h[4]), minute(h[5]))
}
