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
import { hijriAnnouncedStarts, hijriUserMonthStarts } from '../hijri/calendar';
import type { UserMonthStart } from '../hijri/userMonthStarts';
import { effectiveMonthStarts, type MonthStartRow } from '../hijri/effectiveMonthStarts';

let confirmEdges = true;

/** Ask the user when Ramadan begins and ends (true), or take the calendar's dates. */
export function setRamadanConfirmEdges(value: unknown): void {
  confirmEdges = value !== false;
}

export type RamadanOptions = {
  /** `ramadanConfirmEdges`: ask about the first and last day. */
  confirmEdges: boolean;
  /**
   * The Ramadan and Shawwal in force: the user's answers and the followed
   * authority's announcements (`ramadanRows`).
   */
  rows: readonly MonthStartRow[];
};

/** What the core is asked with, outside a test. */
export function currentRamadanOptions(): RamadanOptions {
  return { confirmEdges, rows: hijriUserMonthStarts() };
}

/**
 * The rows in force for a list of the user's own answers — the settings'
 * `hijriUserMonthStarts`, which a screen holds a render before the Hijri
 * layer does — merged with the announcements the layer holds now. Screens
 * calling this list `useHijriCalendarVersion()` among their dependencies.
 */
export function ramadanRows(own: readonly UserMonthStart[]): MonthStartRow[] {
  return effectiveMonthStarts(own, hijriAnnouncedStarts());
}
