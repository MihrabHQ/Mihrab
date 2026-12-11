/**
 * Ishrāq — when the prayer after sunrise may begin (issue #157).
 *
 * ── WHAT IS AGREED, AND WHAT IS NOT ───────────────────────────────────
 *
 * The time is defined by the sun and not by a clock: it begins once the
 * sun has risen "a spear's length" above the horizon, which is when the
 * disliked time after sunrise ends. The prohibition of praying at sunrise
 * until the sun has risen is in Ṣaḥīḥ Muslim; the prayer after sunrise
 * following Fajr in congregation is Sunan al-Tirmidhī 586. No source
 * gives the spear's length as a number of its own, so every clock time
 * for it is somebody's reading — and the readings differ by more than
 * half an hour. The app therefore does not pick one silently: the reader
 * chooses whose reading to follow (`ISHRAQ_RULES`), and the settings page
 * names the source beside each.
 *
 *   - `minutes15` — Mufti of the Federal Territories, Malaysia, Al-Kafi
 *     #1255: the height of a spear, "12–15 minutes after the sun rises".
 *   - `minutes20` — Darul Uloom Deoband, fatwa 58/58/M=1434: "after 20
 *     minutes of sunrise". Darul Iftaa Leicester (Mufti Muhammad ibn Adam
 *     al-Kawthari) and Darul Ifta Birmingham (citing Mirqāt al-Mafātīḥ)
 *     give "approximately fifteen to twenty minutes".
 *   - `altitude5` — the sun five degrees above the horizon, the measure
 *     reported as the one adopted in Turkey for işrak (and its mirror, the
 *     same five degrees before sunset, for isfirar). Reported by secondary
 *     sources only: Diyanet's own statement of it was not found, and the
 *     settings page says "used in Turkey", not "Diyanet's".
 *
 * ── WHERE A SOURCE GIVES A RANGE, THE LATER END ───────────────────────
 *
 * The same rule `daruriTimes.ts` holds, turned the way this window faces.
 * Ishrāq OPENS a time, and what lies before it is a time in which prayer
 * is disliked: a row placed early tells someone they may pray when by
 * their own source they may not yet, and a row placed late costs them a
 * few minutes. So "12–15" is 15 and "15–20" is 20.
 *
 * ── WHY THE DEFAULT IS THE ANGLE ──────────────────────────────────────
 *
 * The minute figures were worked out where their authors live. The sun
 * climbs steeply near the equator and slantwise near the poles: twenty
 * minutes after sunrise it stands about four degrees up in Kuala Lumpur
 * and under one in a Stockholm December. An angle is the same height of
 * sun everywhere, which is what a spear's length describes. It is also
 * the latest of the three everywhere — the sun needs 23 minutes to reach
 * five degrees at the equator and more at any other latitude — so no
 * reader following another reading is told "now" too soon by it. The
 * cost is at high latitude in winter: an hour and a half after sunrise
 * in Stockholm in December. The row itself is off until turned on.
 *
 * ── GATED AGAINST THE CARD'S OWN ROWS ─────────────────────────────────
 *
 * Strictly after the Sunrise row and strictly before Dhuhr, or nothing —
 * as every boundary in `daruriTimes.ts` is. That drops the angle on a day
 * the sun never reaches it, a minute rule that would run past noon in a
 * polar winter, and a time that is hours off because the device's zone
 * is not the place's. Blank, never wrong.
 *
 * The Sunrise it follows is the card's own row — offsets and a source's
 * own caution included — whether or not the reader shows that row.
 */
import type { TimingsMap } from '../types/prayer';
import { morningAltitudeClock } from './daruriTimes';
import type { IshraqRule } from './ishraqRule';

export {
  DEFAULT_ISHRAQ_RULE,
  ISHRAQ_RULES,
  coerceIshraqRule,
  type IshraqRule,
} from './ishraqRule';

/** The sun's height at Ishrāq under `altitude5`, in degrees. Geometric. */
export const ISHRAQ_ALTITUDE_DEGREES = 5;

/** Minutes after the Sunrise row, for the rules that are a count of them. */
export const ISHRAQ_MINUTES: Readonly<Partial<Record<IshraqRule, number>>> = {
  minutes15: 15,
  minutes20: 20,
};

function minutesOf(clock: string | undefined): number | null {
  const m = clock ? /(\d{1,2}):(\d{2})/.exec(clock) : null;
  if (!m) return null;
  const at = Number(m[1]) * 60 + Number(m[2]);
  return at < 1440 ? at : null;
}

function clockOf(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** Where the day is: the angle needs it, the minute rules do not. */
export type IshraqPlace = { latitude: number; longitude: number } | null;

/**
 * Ishrāq for one day of a card, as `HH:mm` on the card's clock, or
 * undefined where the day has no honest answer.
 *
 * `date` is the card's local calendar day. `timings` must still carry
 * its Sunrise: call this before the optional rows are filtered.
 */
export function ishraqForDay(
  date: Date,
  timings: TimingsMap,
  rule: IshraqRule,
  place: IshraqPlace,
  /** The clock the day is written on (`DEVICE_CLOCK`). */
  clock?: string | null,
): string | undefined {
  const sunrise = minutesOf(timings.Sunrise);
  const dhuhr = minutesOf(timings.Dhuhr);
  if (sunrise === null || dhuhr === null || dhuhr <= sunrise) return undefined;

  let at: number | null = null;
  const count = ISHRAQ_MINUTES[rule];
  if (count != null) {
    at = sunrise + count;
  } else if (
    place &&
    Number.isFinite(place.latitude) &&
    Number.isFinite(place.longitude) &&
    // Never (0, 0): that is a missing place, not the Gulf of Guinea.
    !(place.latitude === 0 && place.longitude === 0)
  ) {
    const noon = new Date(date);
    noon.setHours(12, 0, 0, 0);
    try {
      at = minutesOf(
        morningAltitudeClock(
          noon,
          place.latitude,
          place.longitude,
          ISHRAQ_ALTITUDE_DEGREES,
          clock,
        ),
      );
    } catch {
      at = null;
    }
  }
  if (at === null || at <= sunrise || at >= dhuhr) return undefined;
  return clockOf(at);
}

/**
 * A week with `Ishraq` on each day that has one. `week[0]` is `startDate`.
 *
 * Call it only when the reader has Ishrāq on: its presence in the map is
 * the toggle, as with every other optional time, and every consumer —
 * the card, the alerts, the widget, the Live Activity — skips an absent
 * key on its own.
 *
 * Pure: new array, new day objects, input untouched.
 */
export function injectIshraq(
  week: TimingsMap[],
  startDate: Date,
  rule: IshraqRule,
  place: IshraqPlace,
  clock?: string | null,
): TimingsMap[] {
  return week.map((day, i) => {
    const date = new Date(startDate);
    date.setDate(date.getDate() + i);
    const at = ishraqForDay(date, day, rule, place, clock);
    return at ? { ...day, Ishraq: at } : day;
  });
}
