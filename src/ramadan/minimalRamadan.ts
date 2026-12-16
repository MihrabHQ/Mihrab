/**
 * RAMADAN IN TODAY'S HERO — the full page's and Minimal's.
 *
 * The full page had a row under the table for this ("Suhoor ends in 7h 4m
 * … 04:18"), a second countdown beside the hero's to a moment that is the
 * hero's own or ten minutes from it, and the page was a row longer for it.
 * The hero says it now, and only when it is what comes next:
 *
 *   not Ramadan, an excused day, a fast answered "not fasting"
 *       the hero as it always is (`lead` null)
 *   Suhoor ends at Fajr, Iftar at Maghrib (the usual case)
 *       the prayer's line takes the word: "Iftar · Maghrib in",
 *       "Suhoor ends · Fajr in" — the count and the time are the prayer's
 *   Suhoor ends before Fajr (Imsak set earlier)
 *       it is a moment of its own: the hero counts to it ("Suhoor ends
 *       in", `imsakAt`) once Fajr is what is next, and then to Fajr
 *
 * While Dhuhr, Asr or one of the night's times is next the hero says
 * nothing of the fast: one countdown, to one thing.
 *
 * Minimal's page is one thing — the countdown — and gets no Ramadan rows.
 * The month changes the words already on it instead:
 *
 *  - the line under the figures names what the prayer counted to also is:
 *    "Iftar" before Maghrib, "Suhoor ends" before Fajr (with Imsak's time
 *    when Imsak is set before Fajr). The countdown itself is already to
 *    the right moment; the prayer's name and time stay on the line;
 *  - on an odd night of the last ten, the footer's Hijri date gives way to
 *    "Night 21 of Ramadan";
 *  - on the evenings a question is due, the footer asks it and takes a tap
 *    — the one time it does. Without this a Minimal user with the question
 *    notices off only ever met the two questions in Settings.
 *
 * The rows themselves (the countdown, the Dua, the offer of the odd-night
 * reminder) are under today's times in the sheet. Pure.
 */
import type { TimingsMap } from '../types/prayer';
import { civilDayKey } from '../hijri/islamicDay';
import { getNextRamadanEvent } from './countdown';
import { oddNightNumber } from './oddNights';
import type { RamadanToday } from './ramadanYear';

export type MinimalRamadan = {
  /**
   * The prayer whose line takes a lead; and, when Imsak is not Fajr's time,
   * Imsak as printed and the moment it is — what the hero counts to.
   */
  lead: { prayer: 'Maghrib' } | { prayer: 'Fajr'; imsak: string | null; imsakAt: Date | null } | null;
  /** The odd night it is (21, 23, …), from its Maghrib to its Fajr. */
  night: number | null;
  /** The question due now. */
  question: 'start' | 'end' | null;
};

export const NO_MINIMAL_RAMADAN: MinimalRamadan = { lead: null, night: null, question: null };

export function minimalRamadan(
  r: RamadanToday,
  today: TimingsMap | undefined,
  tomorrow: TimingsMap | undefined,
  now: Date,
  /**
   * Is the fast of this civil day one the hero should say nothing about —
   * an excused period touches it, or it was answered "not fasting"?
   */
  skipFast?: (date: string) => boolean,
): MinimalRamadan {
  let lead: MinimalRamadan['lead'] = null;
  // The countdown card's own gate: Ramadan's Islamic days, never the day
  // after the 29th while it is undecided.
  if (today && r.ramadanIslamicDay && r.phase !== 'pending-end') {
    const event = getNextRamadanEvent(today, tomorrow, now);
    // Whose fast: the day's own while it is being kept, and the one that
    // Suhoor opens — this morning's, or after Maghrib tomorrow's.
    const fastDate = event ? civilDayKey(event.type === 'iftar' ? now : event.at) : null;
    if (!event || (fastDate && skipFast?.(fastDate))) {
      lead = null;
    } else if (event.type === 'iftar') lead = { prayer: 'Maghrib' };
    else {
      // This morning's Fajr, or (after Maghrib) tomorrow's.
      const day = civilDayKey(event.at) === civilDayKey(now) ? today : tomorrow;
      const imsak = day?.Imsak && day.Fajr && day.Imsak !== day.Fajr ? day.Imsak : null;
      lead = { prayer: 'Fajr', imsak, imsakAt: imsak ? event.at : null };
    }
  }
  return { lead, night: oddNightNumber(r), question: r.question };
}
