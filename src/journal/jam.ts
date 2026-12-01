/**
 * JAMʿ — praying two prayers together (in travel, illness and the like):
 * Ẓuhr with ʿAṣr in Ẓuhr's time, Maghrib with ʿIshāʾ in Maghrib's.
 *
 * The app does not decide whether the combining is allowed; the person
 * knows. It only makes the second prayer loggable at the moment the first
 * is: for ten seconds after Ẓuhr (or Maghrib) is logged as prayed inside
 * its own window, today, a "+ Jamʿ" sits by ʿAṣr (or ʿIshāʾ), on the Log
 * and on Today. One tap logs it on time — prayed in a time it may be
 * prayed in — and it can be un-logged like any other. Otherwise the rule
 * that a prayer whose time has not come cannot be logged stands.
 *
 * Only the early combining (jamʿ al-taqdīm) needs this: the late one puts
 * both prayers in the second's time, where both can already be logged.
 */
import type { JournalPrayer, LoggedStatus } from './journal';

/** The prayer each one can be joined with, in its own time. */
export const JAM_PARTNER: Readonly<Partial<Record<JournalPrayer, JournalPrayer>>> = {
  Dhuhr: 'Asr',
  Maghrib: 'Isha',
};

/** How long the offer stays. */
export const JAM_OFFER_MS = 10_000;

export type JamOffer = {
  /** The prayer offered (ʿAṣr or ʿIshāʾ). */
  prayer: JournalPrayer;
  /** The one it would be joined with (Ẓuhr or Maghrib). */
  with: JournalPrayer;
  /** The day, yyyy-mm-dd. */
  date: string;
};

/**
 * What to offer after `prayer` was just logged as `status`, or null.
 * - `prayer` has a partner (Ẓuhr, Maghrib);
 * - it was prayed (on time, or late within its second window) — not missed
 *   and not a make-up, which say nothing about praying it now;
 * - the log is for today, inside `prayer`'s own window (`inOwnWindow`);
 * - the partner is not logged already, and not excused.
 */
export function jamOfferAfter(args: {
  prayer: JournalPrayer;
  status: LoggedStatus | null;
  date: string;
  today: string;
  inOwnWindow: boolean;
  partnerStatus: LoggedStatus | null;
  partnerExcused: boolean;
}): JamOffer | null {
  const partner = JAM_PARTNER[args.prayer];
  if (!partner) return null;
  if (args.status !== 'on-time' && args.status !== 'late') return null;
  if (args.date !== args.today || !args.inOwnWindow) return null;
  if (args.partnerStatus != null || args.partnerExcused) return null;
  return { prayer: partner, with: args.prayer, date: args.date };
}
