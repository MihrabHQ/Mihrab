/**
 * Iqamah: when the congregation stands, a set number of minutes after each
 * adhan (issue #149).
 *
 * ── WHAT IT IS, AND WHAT IT IS NOT ────────────────────────────────────
 *
 * A mosque gives the iqamah some minutes after the adhan, and which
 * minutes is the mosque's own decision: there is no method to compute it
 * from and no source that publishes it for every mosque. So the minutes
 * are the reader's, typed in once for the mosque they pray at, and what
 * the app does with them is arithmetic: adhan plus minutes.
 *
 * It is off until switched on (`iqamahEnabled`), and nothing here reads a
 * setting: the functions take the minutes and the days and answer.
 *
 * ── THE FIVE, AND NOT FRIDAY'S DHUHR ──────────────────────────────────
 *
 * Only the five prayers have an iqamah; Sunrise and the night marks do
 * not. On Friday the Dhuhr row is Jumuʿah in a mosque, where a khuṭbah
 * stands between the adhan and the prayer and its length is not these
 * minutes — a countdown there would be confidently wrong, so Friday's
 * Dhuhr has none.
 *
 * A prayer set to 0 minutes has no iqamah of its own: 0 is "not for this
 * prayer", which is how one prayer is left out without a sixth switch.
 */
import type { TimingsMap } from '../types/prayer';
import { addDays, eventAt, startOfLocalDay, wallClockDate } from '../utils/prayerTimes';

export const IQAMAH_KEYS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'] as const;
export type IqamahKey = (typeof IQAMAH_KEYS)[number];
export type IqamahMinutes = Record<IqamahKey, number>;

/** The defaults asked for on issue #149. */
export const DEFAULT_IQAMAH_MINUTES: IqamahMinutes = {
  Fajr: 20,
  Dhuhr: 15,
  Asr: 15,
  Maghrib: 10,
  Isha: 15,
};
export const IQAMAH_MAX_MINUTES = 90;

/** How long before the iqamah its notification may come; 0 is at the iqamah. */
export const IQAMAH_ALERT_LEADS = [0, 2, 5, 10] as const;
export const DEFAULT_IQAMAH_ALERT_LEAD = 5;

export function isIqamahKey(key: string): key is IqamahKey {
  return (IQAMAH_KEYS as readonly string[]).includes(key);
}

export function clampIqamahMinutes(n: unknown, fallback: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(IQAMAH_MAX_MINUTES, Math.round(n)));
}

/** A stored blob back as five whole minutes, each in range; anything else is the default. */
export function coerceIqamahMinutes(raw: unknown): IqamahMinutes {
  const from = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out = { ...DEFAULT_IQAMAH_MINUTES };
  for (const key of IQAMAH_KEYS) out[key] = clampIqamahMinutes(from[key], DEFAULT_IQAMAH_MINUTES[key]);
  return out;
}

export function coerceIqamahAlertLead(raw: unknown): number {
  return (IQAMAH_ALERT_LEADS as readonly number[]).includes(raw as number)
    ? (raw as number)
    : DEFAULT_IQAMAH_ALERT_LEAD;
}

export type IqamahWindow = {
  key: IqamahKey;
  /** The adhan: the prayer's own time. */
  adhanAt: Date;
  /** The iqamah. */
  at: Date;
};

/**
 * Every iqamah of the days given, in order. `days[0]` is the day on
 * `base`; a missing day is skipped and its date still counted.
 */
export function iqamahWindows(
  days: readonly (TimingsMap | undefined)[],
  base: Date,
  minutes: IqamahMinutes,
  dayClock?: string | null,
): IqamahWindow[] {
  const dayStart = startOfLocalDay(base);
  const out: IqamahWindow[] = [];
  days.forEach((day, offset) => {
    if (!day) return;
    const on = offset === 0 ? dayStart : addDays(dayStart, offset);
    for (const key of IQAMAH_KEYS) {
      const wait = minutes[key];
      if (!day[key] || !(wait > 0)) continue;
      const adhanAt = eventAt(key, day, on, dayClock);
      if (Number.isNaN(adhanAt.getTime())) continue;
      // Friday's Dhuhr is Jumuʿah: see the note at the top. The weekday is
      // the place's own, on the clock its times are written on.
      if (key === 'Dhuhr' && wallClockDate(adhanAt, dayClock).getDay() === 5) continue;
      out.push({ key, adhanAt, at: new Date(adhanAt.getTime() + wait * 60_000) });
    }
  });
  return out.sort((a, b) => a.adhanAt.getTime() - b.adhanAt.getTime());
}

/** The iqamah being waited for: its adhan has been called and it has not come. */
export function currentIqamah(windows: readonly IqamahWindow[], now: Date): IqamahWindow | null {
  const t = now.getTime();
  let found: IqamahWindow | null = null;
  // The latest adhan wins: a long wait must not outlast the next prayer's own.
  for (const w of windows) {
    if (w.adhanAt.getTime() <= t && t < w.at.getTime()) found = w;
  }
  return found;
}

/**
 * The lead a prayer's alert really gets: never so long that it would come
 * at or before the adhan itself — a notification about the iqamah at the
 * moment of the adhan is the adhan's alert said twice.
 */
export function iqamahAlertLead(wait: number, lead: number): number {
  return Math.max(0, Math.min(lead, wait - 1));
}

export type IqamahAlertEvent = {
  name: IqamahKey;
  /** When the notification is shown. */
  at: Date;
  /** The iqamah it is about. */
  iqamahAt: Date;
  /** Minutes between the two. */
  lead: number;
};

/**
 * The iqamah notifications still ahead of `now`.
 *
 * Built from the days and not from the prayers' own pending alerts: in
 * the minutes after an adhan that prayer is already past, and its iqamah
 * is exactly the one that must stay scheduled.
 *
 * `isAudible` is asked about the PRAYER (its name and its instant): a
 * prayer set to silent has no alarm at all, and its iqamah follows it
 * into silence — the same rule the reminder before a prayer keeps.
 */
export function buildIqamahAlertEvents(
  days: readonly (TimingsMap | undefined)[],
  base: Date,
  minutes: IqamahMinutes,
  lead: number,
  now: Date,
  isAudible?: (prayerName: string, prayerAtMs: number) => boolean,
  dayClock?: string | null,
): IqamahAlertEvent[] {
  const out: IqamahAlertEvent[] = [];
  for (const w of iqamahWindows(days, base, minutes, dayClock)) {
    if (isAudible && !isAudible(w.key, w.adhanAt.getTime())) continue;
    const by = iqamahAlertLead(minutes[w.key], lead);
    const at = new Date(w.at.getTime() - by * 60_000);
    if (at.getTime() <= now.getTime()) continue;
    out.push({ name: w.key, at, iqamahAt: w.at, lead: by });
  }
  return out;
}
