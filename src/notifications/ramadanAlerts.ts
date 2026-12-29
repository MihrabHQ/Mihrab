/**
 * The Ramadan notices (docs/ramadan-excused-plan.md T8) — writing them.
 * Which ones and when is `ramadan/ramadanAlertPlan.ts`; this cancels its
 * own (`ram-…`), writes the plan, and answers the fast notice's buttons.
 * It never touches another module's id.
 *
 * ── THE TWO QUESTIONS NEVER ASK FOR PERMISSION ────────────────────────
 *
 * They are on by default (D14), so they are written only while the app
 * already holds notification permission. Every other switch asked for it
 * when it was turned on, the way the end-of-day prompt does.
 *
 * ── THE DATE TRAVELS IN THE PAYLOAD ──────────────────────────────────
 *
 * "Fasted" pressed the next morning is about yesterday's fast. So the
 * notice carries the date it is about, and the answer is written to that
 * date — through the one writer, and only to a day still blank: the button
 * answers the question it asked, it does not overwrite what the Log says
 * (the same rule as `endOfDayLog.ts`).
 */
import { Platform } from 'react-native';
import notifee, {
  AndroidImportance,
  AuthorizationStatus,
  EventType,
  type Event,
} from '../native/Alerts';
import i18n from '../i18n';
import { durableEncryptedGet } from '../storage/durableWrite';
import { FASTING_KEY } from '../practice/practiceStore';
import {
  coerceFastEntries,
  fastStateOf,
  findFastEntry,
  markFasted,
  markNotFasted,
  type FastEntry,
} from '../fasting/fasting';
import { fastBalance } from '../fasting/balance';
import { changeFasts } from '../fasting/fastWrites';
import { flushRecordSync } from '../sync/recordChanged';
import { civilDayKey } from '../hijri/islamicDay';
import { currentRamadanOptions, ramadanRows, type RamadanOptions } from '../ramadan/ramadanSettings';
import { hijriUserMonthStarts } from '../hijri/calendar';
import { loadCachedAnnouncements, refreshAnnouncements } from '../hijri/announcements';
import { announcedSentence } from '../ramadan/announcedSentence';
import { daysBetween, ramadanDayOfDate } from '../ramadan/ramadanYear';
import { storedFastExcusedFn } from '../excused/excusedStore';
import {
  ASK_END_AGAIN_AFTER,
  RAMADAN_LOOK_AHEAD_DAYS,
  planRamadanAlerts,
  type PlannedRamadanAlert,
  type RamadanAlertSwitches,
} from '../ramadan/ramadanAlertPlan';
import type { TimingsMap } from '../types/prayer';
import { addDays, startOfLocalDay } from '../utils/prayerTimes';
import { COVERED_UNTIL_KEY } from './alertCoverage';
import { formatCivilDay } from '../ramadan/formatDay';
import { noted, quiet } from '../utils/quiet';
import { SYSTEM_TONE } from './systemTone';
import { buildTimestampTrigger, canUseExactAlarms } from './scheduling';
import {
  RAMADAN_ALERT_PREFIX,
  ROUTE_FASTING,
  ROUTE_RAMADAN_ASK,
  ROUTE_TODAY,
  ramadanAlertId,
} from './ramadanAlertIds';

export const RAMADAN_FASTED_ACTION_ID = 'ramadan-fasted';
export const RAMADAN_NOT_FASTED_ACTION_ID = 'ramadan-not-fasted';
export const RAMADAN_FAST_CATEGORY_ID = 'ramadan_fast_log';
export const RAMADAN_CHANNEL_ID = 'prayer_app_ramadan';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function ensureChannel(): Promise<string> {
  if (Platform.OS !== 'android') return RAMADAN_CHANNEL_ID;
  return notifee.createChannel({
    id: RAMADAN_CHANNEL_ID,
    name: i18n.t('ramadan.channelName', 'Ramadan'),
    importance: AndroidImportance.DEFAULT,
    sound: SYSTEM_TONE,
  });
}

async function ensureIosCategory(): Promise<void> {
  if (Platform.OS !== 'ios') return;
  const existing = await notifee.getNotificationCategories().catch(() => []);
  await notifee.setNotificationCategories([
    ...existing.filter(c => c.id !== RAMADAN_FAST_CATEGORY_ID),
    {
      id: RAMADAN_FAST_CATEGORY_ID,
      actions: [
        { id: RAMADAN_FASTED_ACTION_ID, title: i18n.t('ramadan.fastCheckFasted', 'Fasted') },
        { id: RAMADAN_NOT_FASTED_ACTION_ID, title: i18n.t('ramadan.fastNotFasted', 'Not fasted') },
      ],
    },
  ]);
}

async function permissionHeld(): Promise<boolean> {
  try {
    const s = await notifee.getNotificationSettings();
    return (
      s.authorizationStatus === AuthorizationStatus.AUTHORIZED ||
      s.authorizationStatus === AuthorizationStatus.PROVISIONAL
    );
  } catch (quietError) {
    quiet('notifications/ramadanAlerts', quietError);
    return false;
  }
}

/** Cancel every pending Ramadan notice, and nothing else. */
export async function cancelRamadanAlerts(): Promise<void> {
  const ids = await notifee.getTriggerNotificationIds().catch(() => [] as string[]);
  const mine = ids.filter(id => id.startsWith(RAMADAN_ALERT_PREFIX));
  if (mine.length) await notifee.cancelTriggerNotifications(mine).catch(noted('notifications/ramadanAlerts'));
}

/** A notice whose time has come and which the system has not shown yet is left this long to arrive. */
export const DUE_GRACE_MS = 2 * 60 * 60 * 1000;

/**
 * The pending notices a rebuild may clear: all of them but those already
 * DUE. Without exact alarms the system shows a notice anywhere in the hour
 * after its time, and the rebuild runs whenever the app is opened: opened
 * a minute after Maghrib it cancelled the odd night's notice, which was
 * still waiting, and did not plan it again (its time had passed) — so
 * opening the app at Maghrib lost that evening's notice. A due one is left
 * to arrive. Not the fast's question: that one depends on the record, and
 * a rebuild after the fast is logged must take it away.
 */
export function clearablePending(
  pending: readonly { id: string; at: number | null }[],
  now: number,
): string[] {
  return pending
    .filter(p => p.id.startsWith(RAMADAN_ALERT_PREFIX))
    .filter(p => {
      const due = p.at != null && p.at <= now && now - p.at < DUE_GRACE_MS;
      return !due || p.id.startsWith(`${RAMADAN_ALERT_PREFIX}fast-log-`);
    })
    .map(p => p.id);
}

async function cancelForRebuild(now: Date): Promise<void> {
  let pending: { id: string; at: number | null }[];
  try {
    const list = await notifee.getTriggerNotifications();
    pending = list.map(n => {
      const at = (n.trigger as { timestamp?: unknown } | undefined)?.timestamp;
      return { id: n.notification.id ?? '', at: typeof at === 'number' ? at : null };
    });
  } catch (quietError) {
    quiet('notifications/ramadanAlerts', quietError);
    return cancelRamadanAlerts();
  }
  const ids = clearablePending(pending, now.getTime());
  if (ids.length) await notifee.cancelTriggerNotifications(ids).catch(noted('notifications/ramadanAlerts'));
}

async function storedFasts(): Promise<FastEntry[]> {
  const raw = await durableEncryptedGet(FASTING_KEY).catch(noted('notifications/ramadanAlerts', null));
  if (!raw) return [];
  try {
    return coerceFastEntries(JSON.parse(raw));
  } catch (quietError) {
    quiet('notifications/ramadanAlerts', quietError);
    return [];
  }
}

/** The words and the tap of one notice. */
function content(
  a: PlannedRamadanAlert,
  switches: RamadanAlertSwitches,
  owed: number,
): { title: string; body: string; data: Record<string, string> } {
  const t = i18n.t.bind(i18n);
  switch (a.kind) {
    case 'ask-start':
      return {
        title: t('ramadan.askStartTitle', 'Has Ramadan been announced?'),
        body: t('ramadan.notifAskBody', 'Tap to answer.'),
        data: { route: ROUTE_RAMADAN_ASK },
      };
    case 'ask-end':
    case 'ask-end-again':
      return {
        title: t('ramadan.askEndTitle', 'Eid, or the 30th day?'),
        body: t('ramadan.notifAskBody', 'Tap to answer.'),
        data: { route: ROUTE_RAMADAN_ASK },
      };
    case 'fast-log':
      // Dated, not "today": it is often read the next morning.
      return {
        title: t('ramadan.fastAskDayTitle', {
          date: formatCivilDay(a.date, i18n.language ?? 'en'),
          defaultValue: 'The fast of {{date}}',
        }),
        body: t('ramadan.fastAskDayBody', 'Was this day fasted?'),
        data: { route: ROUTE_TODAY, targetDate: a.date },
      };
    case 'suhoor':
      return {
        title: t('ramadan.notifSuhoorTitle', 'Suhoor'),
        body: t('ramadan.notifSuhoorBody', {
          minutes: switches.suhoorLeadMinutes,
          defaultValue: 'Imsak in {{minutes}} min.',
        }),
        data: { route: ROUTE_TODAY },
      };
    case 'odd-night': {
      // Fired at Maghrib on the eve: the night is the next day's. Named,
      // with what is sought in it — never a claim about which night (D5).
      // The tap lands on Today, where the night's row has the dua's door.
      const eve = ramadanDayOfDate(a.date, currentRamadanOptions());
      return {
        title:
          eve != null
            ? t('ramadan.nightOf', { night: eve + 1, defaultValue: 'Night {{night}} of Ramadan' })
            : t('ramadan.notifTitle', 'Ramadan'),
        body: t('ramadan.oddNightSought', 'Laylat al-Qadr is sought in the odd nights of the last ten.'),
        data: { route: ROUTE_TODAY },
      };
    }
    case 'make-up':
      return {
        title: t('ramadan.notifMakeUpTitle', 'Ramadan is 30 days away'),
        body: t('fasting.makeUpLine', { count: owed, defaultValue: 'Fasts to make up: {{count}}' }),
        data: { route: ROUTE_FASTING },
      };
  }
}

export type RamadanAlertSettings = {
  ramadanConfirmEdges: boolean;
  hijriUserMonthStarts: RamadanOptions['rows'];
  ramadanAskNotify: boolean;
  ramadanFastLogAlert: boolean;
  ramadanSuhoorAlert: boolean;
  ramadanSuhoorLeadMinutes: number;
  ramadanOddNightAlert: boolean;
  fastMakeUpReminder: boolean;
  fastingReminderHour: number;
};

/**
 * Rebuild the window of Ramadan notices. Idempotent: ids come from the kind
 * and the date. Called beside the end-of-day prompt, from the same week.
 */
export async function rescheduleRamadanAlerts(params: {
  settings: RamadanAlertSettings;
  week: readonly TimingsMap[];
  baseDate: Date;
  now?: Date;
  /** The fast record, when the caller has it; read otherwise. */
  fasts?: FastEntry[];
  /** Excused fasts (§4.7), when the caller has them; read otherwise. */
  excused?: (date: string) => boolean;
}): Promise<PlannedRamadanAlert[]> {
  const s = params.settings;
  const now = params.now ?? new Date();
  await cancelForRebuild(now);
  const switches: RamadanAlertSwitches = {
    ask: s.ramadanAskNotify && s.ramadanConfirmEdges,
    fastLog: s.ramadanFastLogAlert,
    suhoor: s.ramadanSuhoorAlert,
    suhoorLeadMinutes: s.ramadanSuhoorLeadMinutes,
    oddNight: s.ramadanOddNightAlert,
    makeUp: s.fastMakeUpReminder,
    makeUpHour: s.fastingReminderHour,
  };
  if (!switches.ask && !switches.fastLog && !switches.suhoor && !switches.oddNight && !switches.makeUp) {
    return [];
  }
  if (!params.week.length) return [];
  if (switches.ask && !(await permissionHeld())) switches.ask = false;

  const opts: RamadanOptions = { confirmEdges: s.ramadanConfirmEdges, rows: ramadanRows(s.hijriUserMonthStarts) };
  // The fast record is encrypted: read only for the two notices that need
  // it, so the default (the questions alone) costs no decrypt on a resync.
  const fasts =
    params.fasts ?? (switches.fastLog || switches.makeUp ? await storedFasts() : []);
  const owed = switches.makeUp ? fastBalance(fasts, opts, civilDayKey(now)).remaining : 0;
  // The excused periods, beside the fasts and on the same gate: only the
  // two notices about a day's fast stand down for them (§4.7, T14).
  const excused =
    params.excused ?? (switches.fastLog || switches.suhoor ? await storedFastExcusedFn() : undefined);
  const plan = planRamadanAlerts({
    now,
    week: params.week,
    baseDate: params.baseDate,
    opts,
    switches,
    fastState: date => fastStateOf(findFastEntry(fasts, date)),
    excused,
    owed,
  });
  if (!plan.length) return plan;

  const channelId = await ensureChannel().catch(() => RAMADAN_CHANNEL_ID);
  // On AlarmManager like the prayer alerts (`scheduling.ts`), not WorkManager:
  // a Suhoor notice deferred by a battery manager is a late Suhoor notice.
  // Exact when exact alarms are already allowed; never asks for them.
  const exact = await canUseExactAlarms().catch(() => false);
  if (plan.some(a => a.kind === 'fast-log')) await ensureIosCategory().catch(noted('notifications/ramadanAlerts'));

  // WHERE THIS SCHEDULE ENDS, on every notice (`alertCoverage.ts`). These
  // are written three days ahead, and were written again only when a
  // PRAYER alert ran low: with prayer alerts off, Suhoor and the odd nights
  // stopped after three days without the app opened. A notice shown with
  // less than two days of this window left now has the next days written.
  // The questions say "now": Android then starts JavaScript for them even
  // with the app closed, which is what lets a question that arrives after
  // the announcement say what was announced (`handleRamadanAskDelivered`).
  const windowEnd = addDays(
    startOfLocalDay(params.baseDate),
    Math.min(params.week.length, RAMADAN_LOOK_AHEAD_DAYS),
  ).getTime();
  for (const a of plan) {
    const c = content(a, switches, owed);
    const fastLog = a.kind === 'fast-log';
    const covered = a.kind.startsWith('ask-') ? a.at.getTime() : windowEnd;
    await notifee
      .createTriggerNotification(
        {
          id: ramadanAlertId(a.kind, a.date),
          title: c.title,
          body: c.body,
          data: { ...c.data, [COVERED_UNTIL_KEY]: String(covered) },
          ios: fastLog ? { categoryId: RAMADAN_FAST_CATEGORY_ID } : undefined,
          android: {
            channelId,
            smallIcon: 'ic_stat_prayer',
            pressAction: { id: 'default' },
            // "Imsak in 45 min." is untrue after Imsak: it goes then.
            ...(a.kind === 'suhoor' ? { timeoutAfter: switches.suhoorLeadMinutes * 60_000 } : null),
            // The first end question goes when the second comes, so the
            // shade never holds the same question twice.
            ...(a.kind === 'ask-end' ? { timeoutAfter: ASK_END_AGAIN_AFTER * 60_000 } : null),
            ...(fastLog
              ? {
                  actions: [
                    {
                      title: i18n.t('ramadan.fastCheckFasted', 'Fasted'),
                      pressAction: { id: RAMADAN_FASTED_ACTION_ID },
                    },
                    {
                      title: i18n.t('ramadan.fastNotFasted', 'Not fasted'),
                      pressAction: { id: RAMADAN_NOT_FASTED_ACTION_ID },
                    },
                  ],
                }
              : null),
          },
        },
        buildTimestampTrigger(a.at.getTime(), exact),
      )
      .catch(e => console.warn('ramadanAlerts: schedule failed', a.kind, e));
  }
  return plan;
}

/** The date a fast notice is about: from its data, else from its id. */
function targetDateOf(notification: Event['detail']['notification']): string | null {
  const fromData = notification?.data?.targetDate;
  if (typeof fromData === 'string' && DATE.test(fromData)) return fromData;
  const prefix = ramadanAlertId('fast-log', '');
  const id = notification?.id;
  if (typeof id === 'string' && id.startsWith(prefix)) {
    const d = id.slice(prefix.length);
    if (DATE.test(d)) return d;
  }
  return null;
}

/**
 * A press on "Fasted" / "Not fasted". True when the event was this
 * feature's, so the caller stops looking.
 */
export async function handleRamadanAlertEvent(event: Event): Promise<boolean> {
  if (event.type !== EventType.ACTION_PRESS) return false;
  const action = event.detail.pressAction?.id;
  if (action !== RAMADAN_FASTED_ACTION_ID && action !== RAMADAN_NOT_FASTED_ACTION_ID) return false;
  const notification = event.detail.notification;
  const date = targetDateOf(notification);
  if (date) {
    await changeFasts(cur => {
      if (fastStateOf(findFastEntry(cur, date)) !== 'blank') return cur;
      return action === RAMADAN_FASTED_ACTION_ID ? markFasted(cur, date, 'ramadan') : markNotFasted(cur, date);
    }).catch(noted('notifications/ramadanAlerts', null));
  }
  if (notification?.id) await notifee.cancelNotification(notification.id).catch(noted('notifications/ramadanAlerts'));
  // A background process may be torn down as soon as this resolves.
  await flushRecordSync().catch(noted('notifications/ramadanAlerts'));
  return true;
}

/**
 * D18 (docs/ramadan-excused-plan.md §4.10): a question notice says what
 * was announced instead of asking, when the announcement is known by the
 * moment it is delivered. Off: the question is delivered as scheduled.
 */
export const ANNOUNCED_NOTICE = true;

/** In the data of a question notice already replaced by what was announced. */
export const ANNOUNCED_MARK = 'announced';
const ASK_KINDS: Record<string, 9 | 10> = { 'ask-start': 9, 'ask-end': 10, 'ask-end-again': 10 };

/** The kind and evening of a question notice, from its id; null for any other. */
function askOf(id: string | undefined): { kind: string; date: string; month: 9 | 10 } | null {
  if (!id || !id.startsWith(RAMADAN_ALERT_PREFIX)) return null;
  for (const [kind, month] of Object.entries(ASK_KINDS)) {
    const prefix = ramadanAlertId(kind, '');
    if (id.startsWith(prefix) && DATE.test(id.slice(prefix.length))) {
      return { kind, date: id.slice(prefix.length), month };
    }
  }
  return null;
}

/**
 * A question notice was delivered: ask the server, and if the authority
 * the user follows has announced this month by now, the same notice (same
 * id, so in place) states it — "Morocco announced Eid al-Fitr for Tuesday 9
 * March." — and a tap opens the question to confirm or change it. Not a
 * new notification, and never one when nothing is announced. True when the
 * event was a question notice's.
 */
export async function handleRamadanAskDelivered(event: Event): Promise<boolean> {
  if (event.type !== EventType.DELIVERED) return false;
  const notification = event.detail.notification;
  const ask = askOf(notification?.id);
  if (!ask || !notification?.id) return false;
  // The notice this function itself put up (below, under the same id) is
  // delivered too. Without this it asked the server and showed itself again
  // for as long as the announcement stood.
  if (notification.data?.[ANNOUNCED_MARK] === '1') return true;
  if (!ANNOUNCED_NOTICE) return true;
  try {
    // The settings set the authority and the user's answers on the Hijri
    // layer; the cached file first, then the server's.
    const { loadSettings } = require('../settings/storage') as typeof import('../settings/storage');
    await loadSettings();
    await loadCachedAnnouncements();
    await refreshAnnouncements({ force: true });
    // The month this evening asks about: the followed authority's row in
    // force, beginning tomorrow or the day after (or today, announced early).
    const row = hijriUserMonthStarts().find(r => {
      if (r.month !== ask.month || !r.announcedBy) return false;
      const d = daysBetween(ask.date, r.start);
      return d >= 0 && d <= 2;
    });
    if (!row?.announcedBy) return true;
    const t = i18n.t.bind(i18n);
    const body = announcedSentence(
      { by: row.announcedBy, kind: ask.month === 9 ? 'start' : 'end', date: row.start },
      t,
      i18n.language ?? 'en',
    );
    const channelId = await ensureChannel().catch(() => RAMADAN_CHANNEL_ID);
    await notifee.displayNotification({
      id: notification.id,
      title: t('ramadan.notifTitle', 'Ramadan'),
      body,
      data: { route: ROUTE_RAMADAN_ASK, [ANNOUNCED_MARK]: '1' },
      android: { channelId, smallIcon: 'ic_stat_prayer', pressAction: { id: 'default' } },
    });
    // The second end question would only ask what is now known.
    if (ask.kind === 'ask-end') {
      await notifee.cancelTriggerNotification(ramadanAlertId('ask-end-again', ask.date)).catch(noted('notifications/ramadanAlerts'));
    }
  } catch (quietError) {
    quiet('notifications/ramadanAlerts', quietError);
  }
  return true;
}
