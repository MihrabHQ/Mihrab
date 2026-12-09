/**
 * WHEN THE HIJRI DATE TURNS — at midnight, or at maghrib.
 *
 * The Hijri day begins at sunset. The app has always printed the date of
 * the civil day instead: "12 Ramadan" from midnight to midnight, the date
 * whose DAYLIGHT is today. That is what most printed calendars do and it
 * is the default. Asked for from Indonesia (a Play review, 2026-12-09):
 * the date should move on at maghrib, as it does at the mosque.
 *
 * `hijriDateFromMaghrib` (Settings → Prayer times → Calendar & Ramadan) is
 * that choice. On, "the Hijri date now" is the date of the civil day whose
 * daylight belongs to the Islamic day we are in: today's until maghrib,
 * tomorrow's from maghrib to midnight, and today's again after midnight —
 * the small hours are the back half of a day that began last evening.
 *
 * ── WHAT IT MOVES, AND WHAT IT DOES NOT ───────────────────────────────
 *
 * It moves every place that states the date NOW: the line over Today's
 * table (the page the card lands on), the Minimal layout's footer, the
 * preview in Settings, the widgets and the Android Live Activity.
 *
 * It does not move a date that labels a CIVIL DAY — a row of the month
 * table, a day picked in the Log, a page of Today turned to another day,
 * a fasting reminder. Those say which Hijri date a day's daylight is, and
 * that is the same under either rule. Nor does it move Ramadan itself:
 * which evening is the first night, when the app asks whether the month
 * was announced, the odd nights, the fast check — `ramadan/ramadanYear`
 * already counts those from maghrib, with or without this.
 *
 * It is separate from `islamicDayFromMaghrib` (Qur'an → "Start the day at
 * sunset"), which decides what a khatmah COUNTS in a day. Someone may
 * want the date to turn at maghrib and their reading counted to midnight,
 * or the other way round.
 *
 * ── AND WHEN MAGHRIB IS NOT KNOWN ─────────────────────────────────────
 *
 * The civil date, as before: no location yet, a polar day with no sunset,
 * a maghrib left over from yesterday. Unknown means unchanged, never a
 * guess (`islamicCivilDateAt` declines a maghrib that is not today's).
 */
import { islamicCivilDateAt } from './islamicDay';

let enabled = false;
let maghrib: Date | null = null;
let version = 0;
let wake: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

const DAY_MS = 24 * 60 * 60 * 1000;

function bump(): void {
  version += 1;
  for (const l of [...listeners]) l();
}

/** One wake for the instant maghrib passes, so a screen on the glass turns. */
function scheduleWake(): void {
  if (wake !== null) {
    clearTimeout(wake);
    wake = null;
  }
  if (!enabled || maghrib === null) return;
  const delay = maghrib.getTime() - Date.now();
  if (delay <= 0 || delay > DAY_MS) return;
  wake = setTimeout(() => {
    wake = null;
    bump();
  }, delay);
}

/** The setting. Anything but `true` is off. */
export function setHijriDateFromMaghrib(on: unknown): void {
  const next = on === true;
  if (next === enabled) return;
  enabled = next;
  scheduleWake();
  bump();
}

export function hijriDateFromMaghrib(): boolean {
  return enabled;
}

/**
 * Today's maghrib, from whoever holds today's timings: the app-root
 * republish (`widget/republishWidgetPayload`, which also runs headless)
 * and Today itself (`HomeScreen`), so a launch whose republish had no
 * schedule on disk yet does not leave the date waiting for the next time
 * the app comes forward. Kept whether or not the setting is on, so
 * switching it on takes effect at once.
 */
export function setHijriMaghrib(at: Date | null): void {
  if (at !== null && Number.isNaN(at.getTime())) at = null;
  const same =
    (maghrib === null && at === null) ||
    (maghrib !== null && at !== null && maghrib.getTime() === at.getTime());
  if (same) return;
  maghrib = at ? new Date(at) : null;
  scheduleWake();
  // Off, no date depends on it: nobody needs waking.
  if (enabled) bump();
}

/**
 * The civil date to convert for a Hijri date meant as "now": `at` itself,
 * or the day after it once maghrib has passed and the setting is on.
 */
export function hijriCivilDate(at: Date = new Date()): Date {
  return enabled ? islamicCivilDateAt(at, maghrib) : new Date(at);
}

/** Changes when the answer above may have: the setting, a new maghrib, maghrib passing. */
export function hijriDayStartVersion(): number {
  return version;
}

export function subscribeHijriDayStart(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** For tests. */
export function _resetHijriDayStart(): void {
  if (wake !== null) {
    clearTimeout(wake);
    wake = null;
  }
  enabled = false;
  maghrib = null;
  version = 0;
  listeners.clear();
}
