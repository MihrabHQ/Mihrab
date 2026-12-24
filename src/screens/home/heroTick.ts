/**
 * WHEN THE HERO NEXT TICKS.
 *
 * On its minute: the instant the time left crosses the next whole minute — a
 * prayer's time is on the minute, so that is on the clock's minute too, and
 * the figures turn when the status bar's clock does. "5h 49m", the rail, the
 * sky: nothing on the hero but the seconds changes in between, and those are
 * the figures' own (HeroFigures.tsx).
 *
 * It used to tick every second on the full page, and work the whole hero out
 * sixty times for every change anyone could see. Measured on the emulator,
 * Today standing still under Minimal: about 0.9 % of a core on the JS thread
 * for the per-second tick.
 */

/** A hair past the boundary, so the tick reads the minute it was set for. */
const PAST_MS = 5;

/** Milliseconds from `nowMs` to the next tick, counting to `targetMs`. */
export function heroTickDelay(nowMs: number, targetMs: number): number {
  const left = targetMs - nowMs;
  // Past the target, where the parent moves on to the next prayer: on the
  // seconds, until it has.
  if (left <= 0) return 1000 - (((nowMs % 1000) + 1000) % 1000);
  // The figures change when the time left crosses a whole minute — and on
  // the mark itself they change a hair later: "1h 53m" is true for that
  // instant alone.
  return (left % 60_000) + PAST_MS;
}
