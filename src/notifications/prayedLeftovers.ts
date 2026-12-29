/**
 * A PRAYER HAS BEEN PRAYED — TAKE AWAY WHAT WAS STILL WAITING FOR IT.
 *
 * The reminder for Ẓuhr was snoozed for half an hour, the mosque's iqamah
 * is in ten minutes, the phone is on Do Not Disturb until 13:35 — and the
 * person prays and logs it. Everything still armed for that prayer is now
 * about something that has happened: the snooze comes back to remind them
 * of a prayer in their own record, the iqamah is announced to someone who
 * has prayed, and the phone stays quiet for no one.
 *
 * So a log that says the prayer was prayed (`prayedStore.isPrayedStatus`)
 * takes these away, for that prayer on that day only:
 *
 *   • the snoozed alert waiting to come back, and the "last chance" one;
 *   • the iqamah's alert;
 *   • the reminder before the prayer (a prayer logged ahead of its time —
 *     ʿAṣr joined to Ẓuhr on a journey);
 *   • the same three if they are already in the shade, and the prayer's
 *     own alert if it is there — its adhan has been called and it now
 *     only offers to log, or to be reminded of, what is in the record;
 *   • the quiet the phone is in for it (Android), when the window that is
 *     on is that prayer's alone.
 *
 * The prayer's own alert still TO COME is left: it says the time has come,
 * which will be true. (The Mālikī second-time alerts are the schedule's own
 * business whatever this setting says: `dropDaruriAlertsForLogged`.) Nothing of another prayer or another day is touched.
 *
 * On by default (`clearAlertsWhenPrayed`), and a switch in Settings →
 * Log turns it off. The schedules ask `prayedStore` the same
 * question, so their next write does not put any of it back; a log that is
 * taken back is a different answer, and Today writes them again.
 *
 * Runs from a journal write — the Log, Today's quick log, and the "Log
 * prayer" action on a notification with no screen mounted — so everything
 * it needs is read here: the settings, the pending alerts, and the prayer's
 * own times as Today last stored them (`journal/logTiming`).
 */
import { Platform } from 'react-native';
import notifee from '../native/Alerts';
import AsyncStorage from '../storage/appStorage';
import { loadSettings } from '../settings/storage';
import { clampPrePrayerReminderMinutes } from './scheduling';
import type { PrayerSilenceSettings } from '../settings/prayerSilence';
import { iqamahAlertLead } from '../prayer/iqamah';
import { endSilenceEndingAt } from '../native/PrayerSilence';
import { LOG_TIMING_KEY } from '../journal/logTiming';
import { silenceSpanOf } from './prayerSilence';
import { cardDayOfPrayerAt } from './prayedStore';
import { noted, quiet } from '../utils/quiet';

const MINUTE = 60_000;

/** Must match `SNOOZE_ID_PREFIX` in notificationActions.ts. */
export const SNOOZED_ALERT_ID_PREFIX = 'adhan-snooze-';
/** Must match `iqamahAlertId` and the reminder's id in prayerNotifications.ts. */
const IQAMAH_ID = /^pt-iqamah-(\d+)-(\w+)$/;
const PRE_REMINDER_ID = /^pt-pre-(\d+)-(\w+)$/;

/** An alert as the system holds it: its id and what it carries. */
export type HeldAlert = { id?: string; data?: Record<string, unknown> | null };

export type LeftoverTimes = {
  /** Minutes before a prayer its reminder comes; 0 is none. */
  reminderMinutes: number;
  /** Minutes from each adhan to its iqamah. */
  iqamahMinutes: Partial<Record<string, number>>;
  /** Minutes before the iqamah its alert comes. */
  iqamahAlertLeadMinutes: number;
};

/**
 * The ids, among `held`, that are about `prayers` on `date` and have
 * nothing left to say once they are prayed. Pure: the ids and the payloads
 * say which prayer and which day.
 *
 * A snoozed alert carries the prayer and its day (`targetDate`), copied
 * from the alert it was snoozed from. An iqamah alert and a reminder carry
 * the instant they are shown at in their id; the prayer's own instant is
 * that plus the lead they were scheduled with, and the day of ITS card
 * (`cardDayOfPrayerAt`) is the one that has to match — a reminder at 23:55
 * for a 00:10 Fajr belongs to tomorrow's Fajr, and an ʿIshāʾ at 00:20 to
 * yesterday's card.
 */
export function leftoverAlertIds(
  held: readonly HeldAlert[],
  date: string,
  prayers: readonly string[],
  times: LeftoverTimes,
): string[] {
  const asked = new Set(prayers);
  const out: string[] = [];
  for (const n of held) {
    const id = n.id;
    if (typeof id !== 'string') continue;
    if (id.startsWith(SNOOZED_ALERT_ID_PREFIX)) {
      const d = n.data ?? {};
      const prayer = String(d.prayer ?? '');
      if (!asked.has(prayer)) continue;
      if (d.targetDate === date) out.push(id);
      continue;
    }
    const iq = IQAMAH_ID.exec(id);
    if (iq) {
      if (!asked.has(iq[2] ?? '')) continue;
      const wait = Number(times.iqamahMinutes[iq[2] ?? '']);
      const shownAt = Number(iq[1]);
      // Shown `lead` before the iqamah, which is `wait` after the adhan.
      const adhanAt = Number.isFinite(wait)
        ? shownAt + (iqamahAlertLead(wait, times.iqamahAlertLeadMinutes) - wait) * MINUTE
        : shownAt;
      if (cardDayOfPrayerAt(iq[2] ?? '', adhanAt) === date) out.push(id);
      continue;
    }
    const pre = PRE_REMINDER_ID.exec(id);
    if (pre) {
      if (!asked.has(pre[2] ?? '')) continue;
      if (cardDayOfPrayerAt(pre[2] ?? '', Number(pre[1]) + times.reminderMinutes * MINUTE) === date) {
        out.push(id);
      }
    }
  }
  return out;
}

/** Time for an adhan to finish before its alert may be taken out of the shade: a margin, not a measurement of any one recording. */
export const ADHAN_MAY_STILL_SOUND_MS = 6 * MINUTE;

/** The prayer's own alert: `pt-<its instant>-<its name>` (`prayerNotifications.ts`). */
const OWN_ALERT_ID = /^pt-(\d+)-(\w+)$/;

/**
 * The prayers' own alerts ALREADY SHOWN — the adhan's notification sitting
 * in the shade, still offering "Log prayer" and a snooze for a prayer that
 * is in the record. Only ever asked of what is displayed: an alert still
 * to come at the prayer's time is not a leftover (the head of this file).
 */
export function shownOwnAlertIds(
  shown: readonly HeldAlert[],
  date: string,
  prayers: readonly string[],
  nowMs: number = Number.POSITIVE_INFINITY,
): string[] {
  const asked = new Set(prayers);
  const out: string[] = [];
  for (const n of shown) {
    const m = typeof n.id === 'string' ? OWN_ALERT_ID.exec(n.id) : null;
    if (!m || !asked.has(m[2] ?? '')) continue;
    // Not while its adhan may still be sounding: on Android the adhan is
    // the notification's own sound, and taking the notification away cuts
    // it off mid-call. Whether a log should silence an adhan is a decision
    // of its own, not a side effect of tidying the shade.
    if (nowMs - Number(m[1]) < ADHAN_MAY_STILL_SOUND_MS) continue;
    if (cardDayOfPrayerAt(m[2] ?? '', Number(m[1])) === date) out.push(n.id as string);
  }
  return out;
}

/**
 * Where the quiet for `prayer` on `date` ends, if `nowMs` is inside it:
 * what the native side is asked to end. `startsAt` is the prayer's own
 * instant. Null when the phone is not quiet for this prayer now.
 */
export function silenceEndIfOn(
  prayer: string,
  startsAt: number | null | undefined,
  silence: PrayerSilenceSettings,
  nowMs: number,
): number | null {
  if (startsAt == null || !Number.isFinite(startsAt)) return null;
  const span = silenceSpanOf(prayer, new Date(startsAt), silence);
  if (!span) return null;
  return span.start <= nowMs && nowMs < span.end ? span.end : null;
}

/** The prayer's own instant, as Today last stored the day's windows. */
async function storedStartOf(date: string, prayer: string): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(LOG_TIMING_KEY);
    if (!raw) return null;
    const windows = (JSON.parse(raw) as { windows?: unknown }).windows;
    if (!Array.isArray(windows)) return null;
    // Stored under the day of its instant; asked for by the day of its
    // card, which for an ʿIshāʾ past midnight is the day before.
    const hit = windows.find(
      (w): w is { d: string; p: string; s: number } =>
        !!w &&
        (w as { p?: unknown }).p === prayer &&
        Number.isFinite((w as { s?: unknown }).s) &&
        cardDayOfPrayerAt(prayer, (w as { s: number }).s) === date,
    );
    return hit ? hit.s : null;
  } catch (quietError) {
    quiet('notifications/prayedLeftovers', quietError);
    return null;
  }
}

/**
 * `prayers` on `date` are recorded as prayed: take away what was still
 * waiting for them. Never throws — a journal write must not fail on its
 * alerts — and does nothing with the setting off.
 */
export async function clearLeftoversForPrayed(
  date: string,
  prayers: readonly string[],
  nowMs: number = Date.now(),
): Promise<void> {
  if (prayers.length === 0) return;
  let settings: Awaited<ReturnType<typeof loadSettings>>;
  try {
    settings = await loadSettings();
  } catch (quietError) {
    quiet('notifications/prayedLeftovers', quietError);
    return;
  }
  if (settings.clearAlertsWhenPrayed === false) return;
  const times: LeftoverTimes = {
    reminderMinutes: clampPrePrayerReminderMinutes(settings.prePrayerReminderMinutes),
    iqamahMinutes: settings.iqamahMinutes ?? {},
    iqamahAlertLeadMinutes: settings.iqamahAlertLeadMinutes ?? 0,
  };

  // Each of the three by itself: one that fails leaves the others to run.
  try {
    const pending = await notifee.getTriggerNotifications();
    for (const id of leftoverAlertIds(
      pending.map(p => p.notification),
      date,
      prayers,
      times,
    )) {
      await notifee.cancelTriggerNotification(id).catch(noted('notifications/prayedLeftovers'));
    }
  } catch (quietError) {
    quiet('notifications/prayedLeftovers', quietError);
  }

  try {
    const shown = (await notifee.getDisplayedNotifications()).map(s => ({ id: s.notification?.id ?? s.id, data: s.notification?.data }));
    for (const id of [...leftoverAlertIds(shown, date, prayers, times), ...shownOwnAlertIds(shown, date, prayers, nowMs)]) {
      await notifee.cancelDisplayedNotification(id).catch(noted('notifications/prayedLeftovers'));
    }
  } catch (quietError) {
    quiet('notifications/prayedLeftovers', quietError);
  }

  try {
    if (Platform.OS === 'android' && settings.prayerSilence?.enabled) {
      for (const prayer of prayers) {
        const end = silenceEndIfOn(
          prayer,
          await storedStartOf(date, prayer),
          settings.prayerSilence,
          nowMs,
        );
        if (end != null) await endSilenceEndingAt(end);
      }
    }
  } catch (quietError) {
    quiet('notifications/prayedLeftovers', quietError);
  }
}
