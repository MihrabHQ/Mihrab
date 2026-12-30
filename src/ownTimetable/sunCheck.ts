/**
 * Whether a loaded timetable can be this place's: every day held to the sun.
 *
 * A mosque's times are its own — a wait after noon, some minutes after
 * sunset — so nothing here asks them to be the app's. What is refused is what
 * no timetable of this place could say: a sunrise that is another town's or an
 * hour out, a Dhuhr before the sun has turned, a Maghrib while it is up (a fast
 * broken in daylight), a Fajr or an Isha in the light. Days that jump from the
 * one before are shown to the reader and not refused: a table that moves by
 * the week does that, and so does a slip of the hand.
 *
 * Far to the north a timetable leaves the sun by convention (Tromsø's April,
 * Luleå's January), the app's own among them: a time close to the app's is
 * therefore let through whatever the sun says (`load.ts`).
 */
import { computeLocalAdhanTimes } from '../providers/localAdhan';
import { placeZoneFor } from '../providers/placeZone';
import { OWN_KEYS, dateOfKey, dayOfKey, keyOfDay, ownDayAt, ownDayCount, type OwnKey, type OwnTimetable } from '../settings/ownTimetable';

export type SunMisfit = { date: string; key: OwnKey; time: string };
export type OwnJump = { date: string; key: OwnKey; before: string; time: string };

export const min = (t: string | undefined): number => {
  const [h = NaN, m = NaN] = (t ?? '').split(':').map(Number);
  return h * 60 + m;
};

/** How far a printed time may stand from the sun's own, in minutes: before it, and after it. */
const SUNRISE = 25;
const DHUHR = { before: 5, after: 90 };
const ASR_BEFORE = 20;
const MAGHRIB = { before: 10, after: 45 };
const FAJR_BEFORE_SUNRISE = 30;
const ISHA_AFTER_SUNSET = 30;
/** A step from one day to the next that a table seldom takes. */
const JUMP = 10;

/** The first time of a day the sun does not allow, or null. */
export function misfitOf(own: Readonly<Record<OwnKey, string>>, sun: Readonly<Record<string, string | undefined>>): OwnKey | null {
  const rise = min(sun.Sunrise);
  const noon = min(sun.Dhuhr);
  const asr = min(sun.Asr);
  const set = min(sun.Maghrib);
  // Where the sun does not rise or set that day there is nothing to hold it to.
  if (![rise, noon, asr, set].every(Number.isFinite) || !(rise < noon && noon < asr && asr < set)) return null;
  if (Math.abs(min(own.Sunrise) - rise) > SUNRISE) return 'Sunrise';
  if (min(own.Fajr) > rise - FAJR_BEFORE_SUNRISE) return 'Fajr';
  const dhuhr = min(own.Dhuhr) - noon;
  if (dhuhr < -DHUHR.before || dhuhr > DHUHR.after) return 'Dhuhr';
  if (min(own.Asr) < asr - ASR_BEFORE) return 'Asr';
  const late = min(own.Maghrib);
  const maghrib = (late < 6 * 60 ? late + 1440 : late) - set;
  if (maghrib < -MAGHRIB.before || maghrib > MAGHRIB.after) return 'Maghrib';
  const isha = min(own.Isha);
  if ((isha < 6 * 60 ? isha + 1440 : isha) < set + ISHA_AFTER_SUNSET) return 'Isha';
  return null;
}

/** The sun's day at a place, on the place's clock: its rise, its height, the first Asr, its setting. */
const sunAt = (p: { latitude: number; longitude: number; zone?: string }, date: Date) =>
  // The Muslim World League's, for the four that are the sun's and no convention's.
  computeLocalAdhanTimes({ latitude: p.latitude, longitude: p.longitude, date, calculationMethod: 3, school: 0, placeClock: placeZoneFor(p.latitude, p.longitude, date, { zone: p.zone }) }).timings;

/** Every day of a table held to the sun over its place; a pause now and then keeps the screen alive. */
export async function checkAgainstSun(t: OwnTimetable): Promise<{ misfits: SunMisfit[]; jumps: OwnJump[] }> {
  const misfits: SunMisfit[] = [];
  const jumps: OwnJump[] = [];
  const first = dayOfKey(t.from);
  let before: Record<OwnKey, string> | null = null;
  let riseBefore = NaN;
  for (let n = 0; n < ownDayCount(t); n++) {
    const own = ownDayAt(t, n);
    if (!own) break;
    const date = keyOfDay(first + n);
    const sun = sunAt(t, dateOfKey(date));
    const key = misfitOf(own, sun);
    if (key) misfits.push({ date, key, time: own[key] });
    // The clocks changing moves the sunrise and every prayer with it: only the rest is a jump.
    const rise = min(sun.Sunrise);
    const clocks = Math.abs(rise - riseBefore) > 45 ? Math.sign(rise - riseBefore) * 60 : 0;
    if (before) {
      for (const k of OWN_KEYS) {
        let step = min(own[k]) - min(before[k]);
        if (Math.abs(step) > 720) step -= Math.sign(step) * 1440;
        if (Math.abs(step - clocks) > JUMP) jumps.push({ date, key: k, before: before[k], time: own[k] });
      }
    }
    before = own;
    riseBefore = rise;
    if (n % 40 === 39) await new Promise(resolve => setTimeout(() => resolve(undefined), 0));
  }
  return { misfits, jumps };
}
