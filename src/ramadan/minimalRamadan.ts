/**
 * RAMADAN ON THE MINIMAL TODAY.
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
  /** The prayer whose line takes a lead, and Imsak's time when it is not Fajr's. */
  lead: { prayer: 'Maghrib' } | { prayer: 'Fajr'; imsak: string | null } | null;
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
): MinimalRamadan {
  let lead: MinimalRamadan['lead'] = null;
  // The countdown card's own gate: Ramadan's Islamic days, never the day
  // after the 29th while it is undecided.
  if (today && r.ramadanIslamicDay && r.phase !== 'pending-end') {
    const event = getNextRamadanEvent(today, tomorrow, now);
    if (event?.type === 'iftar') lead = { prayer: 'Maghrib' };
    else if (event?.type === 'suhoor') {
      // This morning's Fajr, or (after Maghrib) tomorrow's.
      const day = civilDayKey(event.at) === civilDayKey(now) ? today : tomorrow;
      const imsak = day?.Imsak && day.Fajr && day.Imsak !== day.Fajr ? day.Imsak : null;
      lead = { prayer: 'Fajr', imsak };
    }
  }
  return { lead, night: oddNightNumber(r), question: r.question };
}
