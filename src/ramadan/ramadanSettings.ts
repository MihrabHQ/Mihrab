/**
 * The Ramadan settings the core needs, as module state — the same
 * arrangement as the Hijri calendar (`hijri/calendar.ts`), and for the same
 * reason: the widget republish, a notification's background handler and the
 * alert scheduler have no React around them, and they must agree with the
 * screens about which day of Ramadan it is.
 *
 * Set from settings wherever the calendar is: `storage.ts` on load,
 * `PrayerSettingsContext` on change, `republishWidgetPayload` before it
 * builds. The user's month starts themselves are the calendar's
 * (`hijriUserMonthStarts`).
 */
import { hijriUserMonthStarts } from '../hijri/calendar';
import type { UserMonthStart } from '../hijri/userMonthStarts';

let confirmEdges = true;

/** Ask the user when Ramadan begins and ends (true), or take the calendar's dates. */
export function setRamadanConfirmEdges(value: unknown): void {
  confirmEdges = value !== false;
}

export type RamadanOptions = {
  /** `ramadanConfirmEdges`: ask about the first and last day. */
  confirmEdges: boolean;
  /** The Ramadan and Shawwal the user confirmed (`hijriUserMonthStarts`). */
  rows: readonly UserMonthStart[];
};

/** What the core is asked with, outside a test. */
export function currentRamadanOptions(): RamadanOptions {
  return { confirmEdges, rows: hijriUserMonthStarts() };
}
