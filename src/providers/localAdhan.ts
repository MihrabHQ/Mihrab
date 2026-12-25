import {
  CalculationMethod,
  type CalculationParameters,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PrayerTimes,
} from 'adhan';
import type { PrayerTimesResult } from './types';
import { clockFor, placeCivilDay, type PlaceClock } from './locationClock';
import { DEVICE_CLOCK } from '../utils/prayerTimes';
import { autoMethodForCoords } from './autoMethod';
import { calendarGregorianToHijri } from '../hijri/convert';
import {
  adhanHighLatitudeRule,
  CUSTOM_METHOD_ID,
  getCalculationPreferences,
} from '../prayer/calculationPreferences';
import { isRamadan } from '../hijri/events';

/** AlAdhan's id for Umm al-Qura University, Makkah. */
export const UMM_AL_QURA_METHOD_ID = 4;
/** Isha after Maghrib in Ramadan, against 90 minutes the rest of the year. */
export const UMM_AL_QURA_RAMADAN_ISHA_MINUTES = 120;
import { computeImsakAt, DEFAULT_IMSAK_OFFSET_MINUTES } from './imsak';
import {
  horizonDipMinutes,
  solarDeclinationDegrees,
} from '../prayer/horizonDip';
import { SWEDEN_METHOD_ID } from './swedenMethodId';
import { congressTimes } from './congressMethod';
import { packInstants } from './methodPackCompute';
import {
  type CorrectionAuthority,
  algeriaCorrection,
  albaniaCorrection,
  correctionFor,
  bulgariaCorrection,
  cdumCorrection,
  indonesiaCorrection,
  moroccoCorrection,
  swedenCorrection,
  tatarstanCorrection,
} from './swedenCorrections';
import { DIYANET_METHOD_ID } from './diyanetMethodId';
import { diyanetInstants } from './diyanetMethod';
import { algeriaTimes } from './algeriaMethod';
import { tatarstanTimes } from './tatarstanMethod';
import { cdumTimes } from './cdumMethod';
import { albaniaTimes } from './albaniaMethod';
import { bulgariaTimes } from './bulgariaMethod';
import { ALBANIA_METHOD_ID, BULGARIA_METHOD_ID } from './balkanTowns';
import { egyptTimes } from './egyptMethod';
import { banuriTimes } from './banuriMethod';
import { BANURI_METHOD_ID } from './banuriTimetable';
import { uaeTimes } from './uaeMethod';
import { tehranTimes } from './tehranMethod';
import { TEHRAN_INSTITUTE_METHOD_ID } from './tehranTimetable';
import { wifaqTimes } from './wifaqMethod';
import { WIFAQ_METHOD_ID } from './wifaqTimetable';
import { tunisiaTimes, tunisiaTwilightDip } from './tunisiaMethod';
import { TUNISIA_METHOD_ID } from './tunisiaTimetable';
import { wifaqShafiiAsrCorrection } from './wifaqShafiiAsr';
import { tunisiaPlaceAt } from '../utils/tunisiaRegion';
import { saudiTimes } from './saudiMethod';
import { SAUDI_METHOD_ID } from './saudiTimetable';
import { norwayTimes } from './norwayMethod';
import { NORWAY_METHOD_ID } from './norwayTimetable';
import { maldivesTimes } from './maldivesMethod';
import { MALDIVES_METHOD_ID } from './maldivesTimetable';
import { maldivesGroupAt } from '../utils/maldivesRegion';
import { srilankaTimes } from './srilankaMethod';
import { srilankaHanafiAsrCorrection } from './srilankaHanafiAsr';
import { SRILANKA_METHOD_ID } from './srilankaTimetable';
import { srilankaZoneAt } from '../utils/srilankaRegion';
import { mjcTimes } from './mjcMethod';
import { MJC_METHOD_ID } from './mjcTimetable';
import { mjcPlaceAt } from '../utils/mjcRegion';
import { omanTimes } from './omanMethod';
import { OMAN_METHOD_ID } from './omanTimetable';
import { UAE_METHOD_ID, uaeZoneAt } from './uaeTimetable';
import { kuwaitTimes } from './kuwaitMethod';
import { qatarTimes } from './qatarMethod';
import { jordanTimes } from './jordanMethod';
import { kazakhstanTimes } from './kazakhstanMethod';
import { bruneiTimes } from './bruneiMethod';
import {
  BRUNEI_METHOD_ID,
  EGYPT_METHOD_ID,
  JORDAN_METHOD_ID,
  KAZAKHSTAN_METHOD_ID,
  KUWAIT_METHOD_ID,
  QATAR_METHOD_ID,
  jordanZoneAt,
} from './ministryPlaces';
import { CDUM_METHOD_ID, TATARSTAN_METHOD_ID, tatarstanDipAt } from './russiaPlaces';
import { moroccoTimes, moroccoDipEast, moroccoDipWest } from './moroccoMethod';
import { kemenagTimes } from './indonesiaMethod';
import { jakimTimes } from './malaysiaMethod';
import { sure } from '../utils/sure';

// ── METHOD IDS ARE ALADHAN'S, AND SO ARE THE ANGLES ───────────────────
//
// `calculationMethod` is an AlAdhan method id everywhere in this app: the
// picker stores it, `aladhan.ts` forwards it verbatim, and this file is
// what computes with it when the network is gone. So the two must agree,
// or a user's times change depending on whether they have signal.
//
// They did not agree. This switch mapped several named methods onto some
// OTHER method's angles, silently:
//
//   id  method                        was              should be
//    0  Shia Ithna-Ashari, Qum        Tehran 17.7/14   16/14, Maghrib +16
//    8  Gulf Region                   Dubai 18.2/18.2  19.5/90-min Isha
//   12  Union Org. Islamic de France  MWL 18/17        12/12
//   14  Spiritual Adm. of Russia      Moonsighting     16/15
//   21  Morocco                       (absent → MWL)   19/17, Dhuhr+5 Maghrib+5
//
// Morocco is the one that got reported (issue #10, "prayer times in my
// location are a bit off by minutes"), and only because AlAdhan already
// auto-selects Morocco for Moroccan coordinates — so the gap showed only
// when someone picked a method by hand or dropped to this file offline.
// The others are the same bug, unreported.
//
// Every set of numbers below was checked against AlAdhan's own output for
// a city that uses it, on 2026-08-30, and they agree to the minute on
// Fajr, Sunrise, Dhuhr, Maghrib and Isha. `__tests__/calculationMethods.test.ts`
// keeps those readings.
//
// Morocco is the one deliberate exception, and it is checked against
// something better: a month of the ministry's own published table. AlAdhan
// is a very good secondary source, but where it and the authority a method
// is named after disagree, the authority wins. See the case below.
//
// Two things that table does NOT say, and which /methods will not tell
// you either — both found by comparing real output rather than reading
// the docs:
//
//   • Morocco publishes Dhuhr and Maghrib with a five-minute margin. Set
//     19/17 alone and those two are five minutes early, which is exactly
//     the complaint being fixed.
//   • Shia Ithna-Ashari holds Maghrib until the redness goes, +16 minutes
//     past sunset.
//
// Known residual: adhan.js computes Asr one to two minutes before AlAdhan
// does, for EVERY method including the presets. It is a shadow-length
// rounding difference, not a parameter, and it is left alone here rather
// than papered over per-method.

/** A method adhan.js has no preset for, built from its published angles. */
function angles(
  fajrAngle: number,
  ishaAngle: number,
  adjustments?: Partial<CalculationParameters['methodAdjustments']>,
): CalculationParameters {
  const p = CalculationMethod.Other();
  p.fajrAngle = fajrAngle;
  p.ishaAngle = ishaAngle;
  if (adjustments) {
    p.methodAdjustments = { ...p.methodAdjustments, ...adjustments };
  }
  return p;
}

function parametersForMethod(methodId: number): CalculationParameters {
  switch (methodId) {
    case 0:
      // Shia Ithna-Ashari, Leva Institute, Qum.
      return angles(16, 14, { maghrib: 16 });
    case 1:
      return CalculationMethod.Karachi();
    case 2:
      return CalculationMethod.NorthAmerica();
    case 3:
      return CalculationMethod.MuslimWorldLeague();
    case 4:
      return CalculationMethod.UmmAlQura();
    case 5:
      return CalculationMethod.Egyptian();
    case 7:
      return CalculationMethod.Tehran();
    case 8: {
      // Gulf Region: 19.5° Fajr, and Isha as a fixed 90 minutes after
      // Maghrib rather than an angle. `Dubai()` is a different method.
      const p = CalculationMethod.Other();
      p.fajrAngle = 19.5;
      p.ishaAngle = 0;
      p.ishaInterval = 90;
      return p;
    }
    case 9:
      return CalculationMethod.Kuwait();
    case 10:
      return CalculationMethod.Qatar();
    case 11:
      return CalculationMethod.Singapore();
    case 12:
      // Union Organization Islamic de France.
      return angles(12, 12);
    case 13:
      return CalculationMethod.Turkey();
    case 14:
      // Spiritual Administration of Muslims of Russia.
      return angles(16, 15);
    case 15:
      return CalculationMethod.MoonsightingCommittee();
    case 19:
      // Algeria — Ministry of Religious Affairs and Wakfs. Read from its
      // 1448 AH timetables for Algiers, Djelfa and Adrar (355 days each):
      // Fajr 18°, Isha 17°, sunrise, Dhuhr and Asr as the standard
      // calculation, and Maghrib 3.6 minutes past true sunset on average —
      // a 3-minute margin, rounded up. AlAdhan's own id 19 has the angles and
      // not the margin, which is why Maghrib there is three minutes early.
      // The times themselves are computed by `algeriaTimes`
      // (`algeriaMethod.ts`), the Ministry's own method as its table shows
      // it — NOAA's Sun, every time rounded up — not by adhan.js; these
      // parameters are its description, and what a point where a time
      // does not form falls back to. Issue #70.
      return angles(18, 17, { maghrib: 3 });
    case 16:
      // Dubai — 18.2° both ends, Dhuhr and Maghrib held three minutes:
      // AlAdhan's id 16, read against its Gulf method on two dates.
      return angles(18.2, 18.2, { dhuhr: 3, maghrib: 3 });
    case 17:
      // Jabatan Kemajuan Islam Malaysia (JAKIM). AlAdhan's id 17 is
      // 20° / 18°, but JAKIM's own e-Solat tables — all 59 zones, the
      // whole of 2026 (data/prayer-times/malaysia) — sit ten minutes
      // after a 20° Fajr and a minute and a half after an 18° one: the
      // department publishes Subuh at 18°, with a small margin on every
      // time, Dhuhr's a little larger. Fitted so that nine times in ten
      // land within a minute of the zone's table; the rest of the spread
      // is the zone's own reference point against the town matched to.
      // Where the table is available the app serves that (the 'jakim'
      // provider). For a zone (`jakimZone`) the fallback past 31 December
      // is the zone's own computation (`malaysiaMethod.ts`), on JAKIM's
      // minute about 95 % of the time and within one otherwise; these
      // angles are for a point outside the zones.
      return angles(18, 18, {
        fajr: 1.5,
        sunrise: -0.5,
        dhuhr: 2.4,
        asr: 1.5,
        maghrib: 1.5,
        isha: 1.3,
      });
    case 18:
      // Tunisia: 18° / 18°.
      return angles(18, 18);
    case 20:
      // Kementerian Agama Republik Indonesia: 20° / 18°, plus the
      // ministry's ihtiyat — a safety margin on every time, rounded up:
      // two minutes on Fajr, Asr and Isha, three on Dhuhr and Maghrib,
      // and sunrise three minutes early. Read from the ministry's own
      // tables for Jakarta, Medan, Makassar and Jayapura over four months
      // of 2026 (__tests__/fixtures/kemenag): with these, 91–97 % of the
      // times land on the ministry's minute and the rest a minute off.
      // AlAdhan's id 20 has the angles alone, so it runs two to three
      // minutes early.
      //
      // October 2026: the times are computed by `kemenagTimes`
      // (`indonesiaMethod.ts`), the ministry's method as its tables for all
      // 517 regencies show it — on its minute for 99.965 % of them; these
      // parameters are its description and the fallback where a time does
      // not form.
      return angles(20, 18, {
        fajr: 2.5,
        sunrise: -3.1,
        dhuhr: 3.5,
        asr: 2.5,
        maghrib: 3.2,
        isha: 2.5,
      });
    case 22: {
      // Comunidade Islâmica de Lisboa: Fajr 18°, Dhuhr held five minutes
      // and Maghrib three, Isha a fixed 77 minutes after Maghrib — which
      // adhan.js counts from true sunset, so 80 here. Read from AlAdhan's
      // id 22 on two dates against the plain MWL times for Lisbon.
      const p = CalculationMethod.Other();
      p.fajrAngle = 18;
      p.ishaAngle = 0;
      p.ishaInterval = 80;
      p.methodAdjustments = { ...p.methodAdjustments, dhuhr: 5, maghrib: 3 };
      return p;
    }
    case 23:
      // Ministry of Awqaf, Islamic Affairs and Holy Places, Jordan:
      // 18° / 18°, Maghrib held five minutes.
      return angles(18, 18, { maghrib: 5 });
    case SWEDEN_METHOD_ID: {
      // Sweden — Islamiska Förbundet's tables, which are Diyanet's output
      // of the International Prayer Times Congress method: Fajr 18°, Isha
      // 16°, sunrise seven minutes early, Maghrib seven late, Dhuhr five
      // late, Asr four late, with the five-hour floors and the carried
      // night share of the summer. Computed by `congressTimes`, not by
      // adhan.js; these parameters are the method's description only.
      const p = angles(18, 16, { sunrise: -7, dhuhr: 5, asr: 4, maghrib: 7 });
      p.highLatitudeRule = HighLatitudeRule.MiddleOfTheNight;
      return p;
    }
    case CUSTOM_METHOD_ID: {
      // The user's own angles, from Settings — what a mosque publishes
      // as "we use 16° and 14°". AlAdhan's `method=99`.
      const p = getCalculationPreferences();
      return angles(p.customFajrAngle, p.customIshaAngle);
    }
    case 21:
      // Morocco — Ministry of Habous and Islamic Affairs.
      //
      // These three offsets are the ministry's own published margins, and
      // they are measured, not guessed. A month of the ministry's table for
      // Rabat (habous.gov.ma index.php?ville=1, Rabi' al-Awwal 1448) is
      // kept in __tests__/fixtures/habousRabat.ts; against all thirty days:
      //
      //   Chourouq is true sunrise MINUS 3   — the Fajr window is closed
      //                                        early, on the cautious side
      //   Maghrib  is true sunset  PLUS  4   — likewise, held a little late
      //   Dhuhr    is solar noon   PLUS  5
      //
      // Our own sunset agrees with theirs to the second once the +4 is
      // removed, and Dhuhr lands exactly on the ministry's minute all
      // thirty days — so these are their conventions, not our error.
      //
      // Note this deliberately does NOT match AlAdhan's method 21, which
      // omits the Chourouq margin and uses +5 for Maghrib. Where the two
      // disagree the ministry wins: it is the authority the method is
      // named after. Issue #10.
      //
      // October 2026: the times are computed by `moroccoTimes`
      // (`moroccoMethod.ts`), the ministry's method as 77 days of its tables
      // for 164 cities show it; these parameters are its description, and
      // what a point where a time does not form falls back to.
      return angles(19, 17, { sunrise: -3, dhuhr: 5, maghrib: 4 });
    default:
      return CalculationMethod.MuslimWorldLeague();
  }
}

/**
 * WHERE THE SUN DOES NOT RISE OR SET — issue #61.
 *
 * Inside the polar circles there are days with no sunrise or no sunset at
 * all: midsummer in Tromsø or Svalbard, most of the year at the poles.
 * adhan.js answers those days honestly, with Invalid Date for every time
 * that hangs on the horizon, and that went on to the screen as "NaN:NaN" —
 * which the Today card could not read, so the app closed on launch, every
 * launch, with the location that caused it saved.
 *
 * For those days the times are taken at the NEAREST LATITUDE where the day
 * still has a sunrise and a sunset all year (aqrab al-bilād, the "nearest
 * place" opinion), on the same longitude, so Dhuhr stays the local solar
 * noon. 48.5° is the usual choice for it: the highest latitude at which
 * the sun still sinks 18° below the horizon on midsummer night, so even
 * Fajr and Isha are real there all year. Only a day that cannot be
 * computed is moved; every ordinary day, however far north, keeps its own
 * sun.
 */
export const NEAREST_LATITUDE = 48.5;

/**
 * Every time is a real instant, and they come in order. The order is
 * checked as instants, not clock faces, so it does not care what timezone
 * the phone is in. Near the polar circles adhan.js can return a Fajr from
 * the evening before, after its own sunrise — a day it could compute but
 * not sensibly; that day is moved too.
 */
function allTimesValid(pt: PrayerTimes): boolean {
  const times = [pt.fajr, pt.sunrise, pt.dhuhr, pt.asr, pt.maghrib, pt.isha];
  if (!times.every(d => d instanceof Date && !Number.isNaN(d.getTime())))
    return false;
  for (const [i, at] of times.entries()) {
    const before = times[i - 1];
    if (before && !(before.getTime() < at.getTime())) return false;
  }
  return true;
}

/**
 * The latitude a day is actually computed at: the real one, or — where the
 * real one has no sunrise or sunset that day — the nearest latitude, on the
 * same side of the equator.
 */
export function computedLatitude(
  latitude: number,
  longitude: number,
  dayDate: Date,
  calc: CalculationParameters,
): number {
  if (
    allTimesValid(
      new PrayerTimes(new Coordinates(latitude, longitude), dayDate, calc),
    )
  ) {
    return latitude;
  }
  return (
    (latitude < 0 ? -1 : 1) * Math.min(Math.abs(latitude), NEAREST_LATITUDE)
  );
}

/** The instants of the day's prayers, before any clock is applied. */
export type PrayerInstants = {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
};

export type LocalAdhanParams = {
  latitude: number;
  longitude: number;
  date: Date;
  calculationMethod: number | 'auto';
  school: number;
  /** Minutes before Fajr that Imsak fires. Defaults to the canonical 10. */
  imsakOffsetMinutes?: number;
  /**
   * The place's own clock, for a place listed by an authority whose table
   * prints it there (`locationClock.ts`): the times are written on that
   * clock when the phone is on another — as the table, and AlAdhan for the
   * same place, show them. On the phone's clock otherwise.
   */
  placeClock?: PlaceClock;
  /**
   * Height above sea level, metres, when the place is a listed one whose
   * authority lowers the horizon for it (see `horizonDip.ts`). Sunrise
   * comes earlier and Maghrib later by the dip; nothing else moves.
   */
  heightM?: number;
  /**
   * The authority's own allowance for the place's horizon, minutes, where
   * it is a figure rather than a height: Kemenag gives its highland
   * regencies four and a half minutes whatever their height. Takes the
   * place of the dip when set.
   */
  horizonMin?: number;
  /**
   * The horizon dip itself, degrees, where the authority's own figure for
   * the place is known (Morocco's cities, fitted from its tables:
   * `moroccoMethodPoints.json`). Takes the place of `heightM` when set.
   */
  horizonDipDeg?: number;
  /**
   * Morocco: the horizon's dip westward, at Maghrib, where the ministry's
   * own figure for the city is known (it differs from the eastward one).
   */
  horizonDipMaghribDeg?: number;
  /**
   * Kemenag's six Papuan highland regencies, where the highland degree is
   * taken off Fajr and Isha as well (`indonesiaMethod.ts`).
   */
  twilightDip?: boolean;
  /** Kemenag: where the ministry computes this regency's Asr, Maghrib and Isha, when not at its point. */
  afternoonPoint?: readonly [number, number];
  /**
   * The JAKIM zone (1-based, as `jakim-zones.ts` orders them) whose times
   * these are: method 17 then computes the zone's own (`malaysiaMethod.ts`),
   * not a point's.
   */
  jakimZone?: number;
  /**
   * The authority's own source, asking for one of its own listed places at
   * the point and with the figures its table is computed with (Habous,
   * the Algerian ministry, Kemenag). What lets a method pack answer for the
   * three ids that are also by-hand methods (`PACK_AUTHORITY`).
   */
  ownPlace?: boolean;
};

/**
 * How much horizon each authority allows a height, degrees per √m.
 * JAKIM's summit zones follow the textbook 1.76′; the Moroccan ministry's
 * cities a gentler figure, and Kemenag's regencies their own — each read
 * off the tables (tools/verify-methods). Any other method given a height
 * gets the textbook value.
 */
export const HORIZON_DIP_DEGREES_PER_SQRT_M: Readonly<Record<number, number>> =
  {
    17: 0.0293,
    20: 0, // Kemenag classes a regency as highland or not (`horizonMin`); the height itself is not used
    21: 0.02,
  };
const DEFAULT_DIP_DEGREES_PER_SQRT_M = 0.0293;

/** Who listens to what is asked of the calculation (nativeDays.ts): nobody, but for the length of one question. */
let listener: ((params: LocalAdhanParams, methodId: number) => void) | null = null;
export function onCalculation(heard: (params: LocalAdhanParams, methodId: number) => void): () => void {
  listener = heard;
  return () => {
    if (listener === heard) listener = null;
  };
}

/** Whose method an id computes, where it is an authority's own. */
export const authorityOfMethod = (methodId: number): CorrectionAuthority | undefined => PACK_AUTHORITY[methodId];

/**
 * The day's prayers as instants (Date), from the method's parameters —
 * what `computeLocalAdhanTimes` formats on the phone's clock. Exposed so
 * the verification tool can format them on the authority's clock
 * instead, whatever zone the process runs in.
 */
export function computeLocalAdhanInstants(
  params: LocalAdhanParams,
): PrayerInstants {
  // The place's own day: the phone's, unless the place's clock is another
  // one and the date line is between them (`placeCivilDay`).
  const { y, m, d: day } = placeCivilDay(params.date, params.placeClock);
  const dayDate = new Date(y, m, day);

  // "Automatic" is AlAdhan's server-side choice; off the network we make the
  // same choice ourselves from the coordinates (see `autoMethod.ts`), rather
  // than falling back to MWL in a country that publishes its own parameters.
  const methodId =
    params.calculationMethod === 'auto'
      ? autoMethodForCoords(params.latitude, params.longitude)
      : params.calculationMethod;
  listener?.(params, methodId);
  // A newer revision of the authority's method, taken from the feed and in
  // use for this point (`methodPackUse.ts`): its times, with its own list.
  // Null for nearly every call — no pack held, not an authority a pack
  // stands in for, not one of its places — and then everything below is as
  // it was.
  // Morocco's, Algeria's and Kemenag's ids are also methods a reader can
  // choose by hand, computed for the raw spot with none of the place's own
  // figures; a pack computes the place. So for those three, only when the
  // authority's own source is asking for its own listed place (`ownPlace`).
  const packAuthority = PACK_AUTHORITY[methodId];
  if (packAuthority && (params.ownPlace === true || !BY_HAND_TOO.has(methodId))) {
    const viaPack = packInstants(packAuthority, params.latitude, params.longitude, y, m, day, params.school);
    // Jamia Banuri Town's page prints the zenith and no Dhuhr: Dhuhr is the minute after it, as below.
    if (viaPack) return methodId === BANURI_METHOD_ID ? { ...viaPack, dhuhr: new Date(viaPack.dhuhr.getTime() + 60_000) } : viaPack;
  }
  const calc = parametersForMethod(methodId);
  // Umm al-Qura holds Isha 120 minutes after Maghrib in Ramadan rather
  // than 90 — the convention the university publishes and AlAdhan serves
  // (1 March 2026, Makkah: Maghrib 18:25, Isha 20:25). adhan.js's preset
  // is the 90 all year, which was thirty minutes early offline each
  // Ramadan. The month is read from the app's own Hijri calendar — the
  // calendar's, never the Ramadan the user confirmed: an answer to "has
  // Ramadan been announced?" must not move a prayer time
  // (`calendarGregorianToHijri`).
  if (
    methodId === UMM_AL_QURA_METHOD_ID &&
    isRamadan(calendarGregorianToHijri(dayDate))
  ) {
    calc.ishaInterval = UMM_AL_QURA_RAMADAN_ISHA_MINUTES;
  }

  calc.madhab = params.school === 1 ? Madhab.Hanafi : Madhab.Shafi;
  // The summer-night rule, the same one AlAdhan is asked for (`aladhan.ts`),
  // so online and offline agree north of 48.5°. The presets' own rules
  // (Moonsighting's seasonal one) are left alone.
  if (methodId !== 15 && methodId !== SWEDEN_METHOD_ID) {
    calc.highLatitudeRule = adhanHighLatitudeRule(
      getCalculationPreferences().highLatitudeRule,
    );
  }
  // Sweden's tables are computed at the city's own latitude to the polar
  // edge, with floors on the day and the night (`congressMethod.ts`); the
  // nearest-latitude substitute is for methods with no rule of their own.
  const latitude =
    methodId === SWEDEN_METHOD_ID
      ? params.latitude
      : computedLatitude(params.latitude, params.longitude, dayDate, calc);
  // The Algerian ministry's Asr takes the noon shadow as tan(φ − δ) with
  // its sign — no absolute value — so on the days the sun passes north
  // of the zenith (In Guezzam and Tamanrasset about the June solstice)
  // its shadow is shorter and its Asr earlier, thirteen minutes at In
  // Guezzam on 5 June. Read off its tables (tools/verify-methods); the
  // tables are served as published, and the stand-in follows them.
  const signedShadowAsr =
    methodId === ALGERIA_SIGNED_SHADOW_METHOD_ID &&
    params.school !== 1 &&
    // a northern convention (`algeriaMethod.ts`): south of the equator the plain shadow
    params.latitude >= 0 &&
    solarDeclinationDegrees(dayDate) > params.latitude;
  const horizonMinutes =
    params.horizonMin ??
    (params.heightM && params.heightM > 0
      ? horizonDipMinutes(
          params.latitude,
          dayDate,
          params.heightM,
          HORIZON_DIP_DEGREES_PER_SQRT_M[methodId] ??
            DEFAULT_DIP_DEGREES_PER_SQRT_M,
        )
      : 0);
  if (methodId === DIYANET_METHOD_ID) {
    // Türkiye's method is Diyanet's: computed as its tables are, for the
    // spot (`diyanetMethod.ts`) — not adhan.js's "Turkey" preset, which is
    // its angles without the temkins, the floors or the summer rule.
    const written = clockFor(params.placeClock).zone;
    return diyanetInstants(
      params.latitude,
      params.longitude,
      params.placeClock ? dayDate : params.date,
      params.school,
      // On the place's clock, its changeover is the place's (`placeZone.ts`).
      written === DEVICE_CLOCK ? undefined : written,
    );
  }
  if (methodId === SWEDEN_METHOD_ID) {
    // The Congress method, as Diyanet computes the Swedish tables
    // (`congressMethod.ts`); rounded to the minute as they are printed, then
    // the correction list for the few times Diyanet's program rounds the
    // other way (`swedenCorrections.ts`; at its points, the standard Asr only).
    const at = congressTimes(
      latitude,
      params.longitude,
      y,
      m,
      day,
      params.school === 1 ? 2 : 1,
    );
    const c = swedenCorrection(latitude, params.longitude, y, m, day);
    const fix = (d: Date, step: number | undefined) =>
      new Date(toMinute(d).getTime() + (step ?? 0) * 60_000);
    return {
      fajr: fix(at.fajr, c?.fajr),
      sunrise: fix(at.sunrise, c?.sunrise),
      dhuhr: fix(at.dhuhr, c?.dhuhr),
      asr: fix(at.asr, params.school === 1 ? 0 : c?.asr),
      maghrib: fix(at.maghrib, c?.maghrib),
      isha: fix(at.isha, c?.isha),
    };
  }
  if (methodId === JAKIM_METHOD_ID_LOCAL && params.jakimZone != null) {
    // The zone's times as JAKIM computes them (`malaysiaMethod.ts`), on the minute.
    const at = jakimTimes(
      params.jakimZone,
      y,
      m,
      day,
      params.school === 1 ? 2 : 1,
    );
    if (at) return at;
  }
  if (methodId === KEMENAG_METHOD_ID_LOCAL) {
    // The ministry's method (`indonesiaMethod.ts`), on the minute as it prints.
    const at = kemenagTimes(params.latitude, params.longitude, y, m, day, {
      highland: (params.horizonMin ?? 0) > 0,
      twilightDip: params.twilightDip,
      asrShadow: params.school === 1 ? 2 : 1,
      afternoon: params.afternoonPoint,
    });
    // at a regency's own point, Kemenag's few times on the other side of a minute (`indonesiaCorrections.json`)
    if (at)
      return corrected(
        at,
        indonesiaCorrection(params.latitude, params.longitude, y, m, day),
        params.school,
      );
  }
  if (methodId === MOROCCO_METHOD_ID_LOCAL) {
    // The ministry's method (`moroccoMethod.ts`), on the minute as it prints.
    const dip = params.horizonDipDeg ?? moroccoDipEast(params.heightM ?? 0);
    const at = moroccoTimes(
      params.latitude,
      params.longitude,
      y,
      m,
      day,
      dip,
      params.school === 1 ? 2 : 1,
      params.horizonDipMaghribDeg ?? (params.horizonDipDeg === undefined ? moroccoDipWest(params.heightM ?? 0) : undefined),
    );
    // at a city's own point, the ministry's few times on the other side of a minute (`moroccoCorrections.json`)
    if (at)
      return corrected(
        at,
        moroccoCorrection(params.latitude, params.longitude, y, m, day),
        params.school,
      );
  }
  if (methodId === ALGERIA_SIGNED_SHADOW_METHOD_ID) {
    // The Ministry's method (`algeriaMethod.ts`), on the minute as it prints.
    const at = algeriaTimes(
      params.latitude,
      params.longitude,
      y,
      m,
      day,
      params.school === 1 ? 2 : 1,
    );
    // at a city's own point, the Ministry's few times on the other side of a minute (`algeriaCorrections.json`)
    if (at)
      return corrected(
        at,
        algeriaCorrection(params.latitude, params.longitude, y, m, day),
        params.school,
      );
  }
  if (methodId === TATARSTAN_METHOD_ID) {
    // Tatarstan's Administration's method (`tatarstanMethod.ts`), on the
    // minute as it prints, with the place's own small horizon allowance.
    const at = tatarstanTimes(
      params.latitude,
      params.longitude,
      y,
      m,
      day,
      tatarstanDipAt(params.latitude, params.longitude),
    );
    // at a place's own point, the few times on the other side of a minute
    // (`tatarstanCorrections.json`); the Asr it prints is the Hanafi one,
    // and the list is for that Asr
    if (at)
      return corrected(
        at,
        tatarstanCorrection(params.latitude, params.longitude, y, m, day),
        0,
      );
  }
  if (methodId === SAUDI_METHOD_ID) {
    // Saudi Arabia — the Umm al-Qura calendar's own method
    // (`saudiTimetable.ts`), on the minute it prints at a city's point,
    // then the few times on the other side of a minute. The list is for the
    // calendar's Asr, at one shadow length; a Hanafi reader's is the
    // method's own at two, which the list does not touch.
    const at = saudiTimes(params.latitude, params.longitude, y, m, day, params.school === 1 ? 2 : 1);
    if (at) return corrected(at, correctionFor('saudi', params.latitude, params.longitude, y, m, day), params.school ?? 0);
  }
  if (methodId === NORWAY_METHOD_ID) {
    // Norway — Islamsk Råd Norge's own method (`norwayTimetable.ts`), the
    // south's or the north's by the latitude, on the minute its calendar
    // gives at a municipality's point, then the few times on the other side
    // of a minute. Its Asr is the calendar's own, whatever the school.
    const at = norwayTimes(params.latitude, params.longitude, y, m, day);
    if (at) return corrected(at, correctionFor('norway', params.latitude, params.longitude, y, m, day), 0);
  }
  if (methodId === OMAN_METHOD_ID) {
    // Oman — the Ministry of Endowments and Religious Affairs' own method
    // (`omanTimetable.ts`), the arithmetic of the Ministry's app, on the
    // minute it prints at a listed place's point or at the reader's own
    // spot. The method is the Ministry's to the minute, so its list is
    // empty. Its Asr is at one shadow length; a Hanafi reader's is the
    // method's at two.
    const at = omanTimes(params.latitude, params.longitude, y, m, day, params.school === 1 ? 2 : 1);
    if (at) return corrected(at, correctionFor('oman', params.latitude, params.longitude, y, m, day), params.school ?? 0);
  }
  if (methodId === SRILANKA_METHOD_ID) {
    // Sri Lanka — ACJU's own method (`srilankaTimetable.ts`) at the zone's
    // point with the zone's own minutes, then the times on the other side of
    // a minute; the list repeats by the month and the day, as the table does.
    // The main list is for the table's Shafi'i Asr; a Hanafi reader's is the
    // method's at two shadow lengths, with the zone's minute for it and a
    // list of its own (`srilankaHanafiAsr.ts`) that holds it to the printed
    // Hanafi column.
    const hanafi = params.school === 1;
    const zone = srilankaZoneAt(params.latitude, params.longitude);
    const at = zone && srilankaTimes(zone.lat, zone.lon, y, m, day, zone.minutes, hanafi ? 2 : 1);
    if (zone && at) {
      const out = corrected(at, correctionFor('srilanka', zone.lat, zone.lon, y, m, day), params.school ?? 0);
      const step = hanafi ? srilankaHanafiAsrCorrection(zone.lat, zone.lon, m, day) : 0;
      return step ? { ...out, asr: new Date(out.asr.getTime() + step * 60_000) } : out;
    }
  }
  if (methodId === MJC_METHOD_ID) {
    // South Africa — the Muslim Judicial Council's own method
    // (`mjcTimetable.ts`) at Cape Town's point, then the few times on the
    // other side of a minute. The list is for its Asr at one shadow length; a
    // Hanafi reader's is the method's at two.
    const place = mjcPlaceAt(params.latitude, params.longitude);
    const at = place && mjcTimes(place.lat, place.lon, y, m, day, params.school === 1 ? 2 : 1);
    if (place && at) return corrected(at, correctionFor('mjc', place.lat, place.lon, y, m, day), params.school ?? 0);
  }
  if (methodId === MALDIVES_METHOD_ID) {
    // The Maldives — the Ministry's own method (`maldivesTimetable.ts`) at
    // the island group's point with the group's own minutes, then the few
    // times on the other side of a minute; the list repeats by the month and
    // the day, as the table does. The list is for the table's Asr, at one
    // shadow length; a Hanafi reader's is the method's at two.
    const group = maldivesGroupAt(params.latitude, params.longitude);
    const at = group && maldivesTimes(group.lat, group.lon, y, m, day, group.minutes, params.school === 1 ? 2 : 1);
    if (at) return corrected(at, correctionFor('maldives', group.lat, group.lon, y, m, day), params.school ?? 0);
  }
  if (methodId === TUNISIA_METHOD_ID) {
    // Tunisia — the Institut National de la Météorologie's own method
    // (`tunisiaTimetable.ts`), on the minute it gives at a listed place's
    // point with that place's horizon, then the few times on the other
    // side of a minute. The list is for the Institute's Asr, at one shadow
    // length; a Hanafi reader's is the method's own at two. It gives no
    // sunrise, so the list never touches the method's.
    // Kairouan, Sidi Bouzid and the delegations around them had a plain 18°
    // at Fajr and Isha in 2026 alone, so the place says which year has which.
    const place = tunisiaPlaceAt(params.latitude, params.longitude);
    const twilight = place
      ? tunisiaTwilightDip({ dipDeg: place.dip, dipDegEarlier: place.dipEarlier, dipDegFrom: place.dipEarlierFrom, dipDegUntil: place.dipEarlierUntil }, y)
      : undefined;
    const at = tunisiaTimes(params.latitude, params.longitude, y, m, day, params.school === 1 ? 2 : 1, twilight, place?.dipSunset);
    if (at) return corrected(at, correctionFor('tunisia', params.latitude, params.longitude, y, m, day), params.school ?? 0);
  }
  if (methodId === WIFAQ_METHOD_ID) {
    // United Kingdom — Wifaqul Ulama's own method (`wifaqTimetable.ts`), on
    // the minute its timetable prints at a town's point, then the few times
    // on the other side of a minute. The timetable prints both Asrs; the
    // main list is for the Hanafi one, and a reader of another school gets
    // the same method's Shafi'i Asr with the list of its own
    // (`wifaqShafiiAsr.ts`), which holds it to the printed Shafi'i column.
    const hanafi = params.school === 1;
    const at = wifaqTimes(params.latitude, params.longitude, y, m, day, hanafi ? 2 : 1);
    if (at) {
      const out = corrected(at, correctionFor('wifaq', params.latitude, params.longitude, y, m, day), hanafi ? 0 : 1);
      const step = hanafi ? 0 : wifaqShafiiAsrCorrection(params.latitude, params.longitude, y, m, day);
      return step ? { ...out, asr: new Date(out.asr.getTime() + step * 60_000) } : out;
    }
  }
  if (methodId === TEHRAN_INSTITUTE_METHOD_ID) {
    // Iran — the Institute of Geophysics' own method (`tehranTimetable.ts`),
    // on the minute its sheets print at a capital's point, then the few
    // times on the other side of a minute. The sheets print neither Asr
    // nor Isha, so the list touches neither; a Hanafi reader's Asr is the
    // method's at two shadow lengths.
    const at = tehranTimes(params.latitude, params.longitude, y, m, day, params.school === 1 ? 2 : 1);
    if (at) return corrected(at, correctionFor('tehran', params.latitude, params.longitude, y, m, day), params.school ?? 0);
  }
  if (methodId === UAE_METHOD_ID) {
    // The United Arab Emirates — the Authority's own method
    // (`uaeTimetable.ts`), on the minute it publishes at the zone's point
    // with the zone's horizons and morning margin, then the few times on
    // the other side of a minute. The list is for the first Asr, which the
    // Authority prints; a Hanafi reader's is the method's own at two shadow
    // lengths.
    const zone = uaeZoneAt(params.latitude, params.longitude);
    const at = uaeTimes(params.latitude, params.longitude, y, m, day, zone?.dipEast, params.school === 1 ? 2 : 1, zone?.dipWest, zone?.morningMinutes);
    if (at) return corrected(at, correctionFor('uae', params.latitude, params.longitude, y, m, day), params.school ?? 0);
  }
  if (methodId === BANURI_METHOD_ID) {
    // Pakistan — Jamia Banuri Town's own method (`banuriTimetable.ts`), on
    // the minute its page prints at a listed city's point, then the few
    // times on the other side of a minute. The page's Asr, and the list's,
    // is the Hanafi one; a reader of another school gets the same method's
    // at one shadow length, which the list does not touch. The page prints
    // the zenith and no Dhuhr: Dhuhr is the minute after it.
    const hanafi = params.school === 1;
    const at = banuriTimes(params.latitude, params.longitude, y, m, day, hanafi ? 2 : 1);
    if (at) {
      const t = corrected(at, correctionFor('banuri', params.latitude, params.longitude, y, m, day), hanafi ? 0 : 1);
      return { ...t, dhuhr: new Date(t.dhuhr.getTime() + 60_000) };
    }
  }
  if (methodId >= EGYPT_METHOD_ID && methodId <= BRUNEI_METHOD_ID) {
    // Six national timetables by the authority's own method
    // (`ministryTimetables.ts`), each on the minute it prints at the point
    // of its table this is, then the few times on the other side of a
    // minute. The lists are for the Asr the table prints: the first — a
    // Hanafi reader's is the method's own at two shadow lengths — and for
    // Kazakhstan's, which prints the Hanafi one alone, that one.
    const shadow = params.school === 1 ? 2 : 1;
    const { latitude: lat, longitude: lon } = params;
    const zone = methodId === JORDAN_METHOD_ID ? jordanZoneAt(lat, lon) : undefined;
    const at =
      methodId === EGYPT_METHOD_ID
        ? egyptTimes(lat, lon, y, m, day, shadow)
        : methodId === KUWAIT_METHOD_ID
        ? kuwaitTimes(lon, y, m, day, shadow)
        : methodId === QATAR_METHOD_ID
        ? qatarTimes(lat, lon, y, m, day, shadow)
        : methodId === JORDAN_METHOD_ID
        ? jordanTimes(lat, lon, y, m, day, zone?.dipEast, shadow, zone?.dipWest, zone?.fajrMinutes)
        : methodId === KAZAKHSTAN_METHOD_ID
        ? kazakhstanTimes(lat, lon, y, m, day)
        : bruneiTimes(lon, y, m, day, shadow);
    const authority = sure(MINISTRY_AUTHORITY[methodId], 'the ministry of this method');
    if (at)
      return corrected(
        at,
        correctionFor(authority, lat, lon, y, m, day),
        methodId === KAZAKHSTAN_METHOD_ID ? 0 : params.school ?? 0,
      );
  }
  if (methodId === ALBANIA_METHOD_ID || methodId === BULGARIA_METHOD_ID) {
    // Albania's calendar and Bulgaria's timetable: one town's table with
    // the sun taken once a day (`townTableMethod.ts`), for the town whose
    // point this is, then the few times on the other side of a minute
    // (the first Asr only; the Hanafi one is the method's own at two
    // shadow lengths).
    const albania = methodId === ALBANIA_METHOD_ID;
    const at = (albania ? albaniaTimes : bulgariaTimes)(
      params.longitude,
      y,
      m,
      day,
      params.school === 1 ? 2 : 1,
    );
    return corrected(
      at,
      (albania ? albaniaCorrection : bulgariaCorrection)(
        params.latitude,
        params.longitude,
        y,
        m,
        day,
      ),
      params.school ?? 0,
    );
  }
  if (methodId === CDUM_METHOD_ID) {
    // The Central Muftiate of Russia's method (`cdumMethod.ts`), likewise.
    const at = cdumTimes(params.latitude, params.longitude, y, m, day);
    if (at)
      return corrected(
        at,
        cdumCorrection(params.latitude, params.longitude, y, m, day),
        0,
      );
  }
  if (!(horizonMinutes > 0) && !signedShadowAsr) {
    const pt = new PrayerTimes(
      new Coordinates(latitude, params.longitude),
      dayDate,
      calc,
    );
    return {
      fajr: pt.fajr,
      sunrise: pt.sunrise,
      dhuhr: pt.dhuhr,
      asr: pt.asr,
      maghrib: pt.maghrib,
      isha: pt.isha,
    };
  }
  // The horizon moves sunrise and Maghrib by a fraction of a minute, so
  // the rounding to the minute has to come after the move, not before:
  // the authority rounds its exact time, and so must this.
  calc.rounding = 'none' as CalculationParameters['rounding'];
  const pt = new PrayerTimes(
    new Coordinates(latitude, params.longitude),
    dayDate,
    calc,
  );
  const shiftMs = horizonMinutes * 60_000;
  return {
    fajr: toMinute(pt.fajr),
    sunrise: toMinute(new Date(pt.sunrise.getTime() - shiftMs)),
    dhuhr: toMinute(pt.dhuhr),
    asr: toMinute(
      signedShadowAsr
        ? signedShadowAsrInstant(pt.dhuhr, params.latitude, dayDate)
        : pt.asr,
    ),
    maghrib: toMinute(new Date(pt.maghrib.getTime() + shiftMs)),
    isha: toMinute(pt.isha),
  };
}

const ALGERIA_SIGNED_SHADOW_METHOD_ID = 19;
/** Whose correction list each of the six national methods' is. */
const MINISTRY_AUTHORITY: Readonly<Record<number, 'egypt' | 'kuwait' | 'qatar' | 'jordan' | 'kazakhstan' | 'brunei'>> = {
  [EGYPT_METHOD_ID]: 'egypt',
  [KUWAIT_METHOD_ID]: 'kuwait',
  [QATAR_METHOD_ID]: 'qatar',
  [JORDAN_METHOD_ID]: 'jordan',
  [KAZAKHSTAN_METHOD_ID]: 'kazakhstan',
  [BRUNEI_METHOD_ID]: 'brunei',
};
const MOROCCO_METHOD_ID_LOCAL = 21;
const KEMENAG_METHOD_ID_LOCAL = 20;
/**
 * Whose method each id computes, for the ones a method pack can stand in
 * for (`PACK_ASR` in methodPackUse.ts says which, and why not the rest).
 */
/** The ids among them that a reader can also pick as a calculation method. */
const BY_HAND_TOO: ReadonlySet<number> = new Set([MOROCCO_METHOD_ID_LOCAL, ALGERIA_SIGNED_SHADOW_METHOD_ID, KEMENAG_METHOD_ID_LOCAL]);
const PACK_AUTHORITY: Readonly<Record<number, CorrectionAuthority>> = {
  ...MINISTRY_AUTHORITY,
  [MOROCCO_METHOD_ID_LOCAL]: 'morocco',
  [ALGERIA_SIGNED_SHADOW_METHOD_ID]: 'algeria',
  [KEMENAG_METHOD_ID_LOCAL]: 'indonesia',
  [TATARSTAN_METHOD_ID]: 'tatarstan',
  [CDUM_METHOD_ID]: 'cdum',
  [ALBANIA_METHOD_ID]: 'albania',
  [UAE_METHOD_ID]: 'uae',
  [TUNISIA_METHOD_ID]: 'tunisia',
  [SAUDI_METHOD_ID]: 'saudi',
  [NORWAY_METHOD_ID]: 'norway',
  [OMAN_METHOD_ID]: 'oman',
  [MJC_METHOD_ID]: 'mjc',
  [SWEDEN_METHOD_ID]: 'sweden',
  [BULGARIA_METHOD_ID]: 'bulgaria',
  [MALDIVES_METHOD_ID]: 'maldives',
  [SRILANKA_METHOD_ID]: 'srilanka',
  [WIFAQ_METHOD_ID]: 'wifaq',
  [TEHRAN_INSTITUTE_METHOD_ID]: 'tehran',
  [BANURI_METHOD_ID]: 'banuri',
};
type PrayerInstantKey =
  | 'fajr'
  | 'sunrise'
  | 'dhuhr'
  | 'asr'
  | 'maghrib'
  | 'isha';
/** An authority's correction list applied: each listed time a minute over (the standard Asr only). */
function corrected<T extends Record<PrayerInstantKey, Date>>(
  at: T,
  c: Partial<Record<PrayerInstantKey, number>> | undefined,
  school: number,
): T {
  if (!c) return at;
  const mv = (k: PrayerInstantKey) =>
    new Date(
      at[k].getTime() + (k === 'asr' && school === 1 ? 0 : c[k] ?? 0) * 60_000,
    );
  return {
    ...at,
    fajr: mv('fajr'),
    sunrise: mv('sunrise'),
    dhuhr: mv('dhuhr'),
    asr: mv('asr'),
    maghrib: mv('maghrib'),
    isha: mv('isha'),
  };
}
const JAKIM_METHOD_ID_LOCAL = 17;

export { SWEDEN_METHOD_ID };

/**
 * Asr from the signed noon shadow: the sun at the altitude whose shadow
 * is one length plus tan(φ − δ), φ − δ negative when the sun culminates
 * north of the zenith. `transit` is the exact solar noon (Dhuhr with no
 * margin and no rounding, which method 19 has).
 */
function signedShadowAsrInstant(
  transit: Date,
  latitude: number,
  day: Date,
): Date {
  const rad = Math.PI / 180;
  const phi = latitude * rad;
  const delta = solarDeclinationDegrees(day) * rad;
  const shadow = 1 + Math.tan(phi - delta);
  const altitude = Math.atan(1 / shadow);
  const cosH =
    (Math.sin(altitude) - Math.sin(phi) * Math.sin(delta)) /
    (Math.cos(phi) * Math.cos(delta));
  const hours = Math.acos(Math.max(-1, Math.min(1, cosH))) / rad / 15;
  return new Date(transit.getTime() + hours * 3_600_000);
}

/** The nearest minute, as adhan.js's own rounding gives it. */
function toMinute(d: Date): Date {
  return new Date(Math.round(d.getTime() / 60_000) * 60_000);
}

export function computeLocalAdhanTimes(
  params: LocalAdhanParams,
): PrayerTimesResult {
  const pt = computeLocalAdhanInstants(params);
  const { format, zone } = clockFor(params.placeClock);
  const fajrStr = format(pt.fajr);
  // Imsak is computed locally (adhan.js does not expose it). Default offset
  // is the most-common 10 minutes; will become user-configurable via task #21.
  const imsakOffset = params.imsakOffsetMinutes ?? DEFAULT_IMSAK_OFFSET_MINUTES;
  return {
    timings: {
      Fajr: fajrStr,
      Sunrise: format(pt.sunrise),
      Dhuhr: format(pt.dhuhr),
      Asr: format(pt.asr),
      Maghrib: format(pt.maghrib),
      Isha: format(pt.isha),
      // On the instant, not the clock face: a spring-forward morning has
      // no 02:55 (imsak.ts).
      Imsak: computeImsakAt(pt.fajr, format, imsakOffset),
    },
    clock: zone,
  };
}
