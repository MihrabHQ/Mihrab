import notifee, {
  AndroidCategory,
  AndroidImportance,
  AndroidStyle,
  AndroidVisibility,
  AuthorizationStatus,
  TriggerType,
  asPosted,
  type Notification,
  type TimestampTrigger,
  type Trigger,
} from '../native/Alerts';
import { Platform } from 'react-native';
import { makeClockFormatter } from '../utils/clockFormat';
import { alertModeFor, type AlertModeMap } from '../settings/alertModes';
import {
  buildDaruriAlertEvents,
  buildDaruriEndEvents,
  daruriAlertRelevantUntil,
  DARURI_KEYS,
  DARURI_OF,
  daruriAlertDay,
  localYmd,
  type DaruriKey,
  type LoggedByDate,
} from '../prayer/daruriTimes';
import { buildIqamahAlertEvents, type IqamahMinutes } from '../prayer/iqamah';
import i18n from '../i18n';
import { APP_ACCENT_SWATCHES } from '../settings/widgetAccent';
import {
  getNotificationSoundOption,
  NOTIFICATION_SOUND_OPTIONS,
  registerCustomAdhan,
  resolveSoundTargets,
  registerAlarmTwin,
  isCustomAdhanReady,
  SYSTEM_DEFAULT_ALARM_SOUND,
  alarmChannelId,
  type NotificationSoundId,
} from './notificationSounds';
import {
  ensureCustomAdhanChannel,
  ensureAlarmAdhanChannel,
  deleteAdhanChannel,
  syncCustomAdhan,
} from '../native/CustomAdhan';
import {
  ADHAN_ACTION_SKIP,
  ADHAN_CONTROLS_CATEGORY_ID,
  ADHAN_CONTROLS_NOLOG_CATEGORY_ID,
  PRE_REMINDER_SKIP_CATEGORY_ID,
} from './adhanActionIds';
import { adhanVoiceInUse } from '../settings/adhanVoice';
import { SNOOZE_PRESETS, prayerAlertActions } from './prayerAlertActions';
import { prayerEndsAt, snoozeMenu, windowEdges } from './snoozeWindow';
import { cardDayOfPrayerAt, NEVER_PRAYED, prayedAt, storedPrayedFn, type PrayedFn } from './prayedStore';
import { JOURNAL_LOG_ACTION_ID } from './prayerLogAction';
import { AdhanPlayer, AdhanPreview } from '../native/AdhanPlayer';
import { preReminderSoundTargets } from './reminderSound';
import { getNextAlertOverride, overrideAppliesTo } from './adhanMute';
import { fullScreenAlarmAndroid, fullScreenAlarmData } from './fullScreenAlarm';
import {
  clearPrayerAlarms,
  prayerAlarmAccess,
  keepsAlertPlan,
  saveAlertPlan,
  schedulePrayerAlarms,
  type PrayerAlarm,
} from '../native/PrayerAlarms';
import { FULL_SCREEN_SNOOZE_MIN } from './fullScreenAlarm';
import {
  buildTimestampTrigger,
  canUseExactAlarms,
  clampPrePrayerReminderMinutes,
  ymdLocal,
} from './scheduling';
import { quiet } from '../utils/quiet';
import { loadSettings } from '../settings/storage';
import { SILENT_CHANNEL_IDS, SYSTEM_TONE, retireSilentChannel } from './systemTone';

// Re-exported: this was its home before the Live Activity's button became
// a second writer of the same alerts and the primitives had to move
// somewhere neither module imports the other from.
export { clampPrePrayerReminderMinutes };
import type { TimingsMap } from '../types/prayer';
import { answeredByDate, storedJournalEntries } from '../journal/loggedPrayers';
import { storedAlertsPausedFn, storedExcusedFn } from '../excused/excusedStore';
import type { JournalPrayer } from '../journal/journal';
import { isNonPrayerEvent } from '../types/prayer';
import {
  addDays,
  buildPrePrayerReminderEvents,
  buildUpcomingSalahEvents,
  oneEventPerInstant,
  startOfLocalDay,
} from '../utils/prayerTimes';
import { COVERED_UNTIL_KEY, coveredUntilOf } from './alertCoverage';
import {
  ALERT_DAYS,
  ANDROID_ALERT_DAYS,
  COVERAGE_NOTICE_ID,
  IOS_ALERT_DAYS,
  MAX_LINGER_MS,
  alertBudget,
  noticeTimeFor,
  noticeTimes,
  registeredUntil,
} from './alertPlan';
import type { AlertWindow } from './afterUpdate';
import { daysBeforeRamadanNotice } from './daysBeforeRamadanNotice';
import { furtherAlerts, type FurtherAlerts } from './furtherAlerts';

/** Sunrise + the two night times are not salāh: default sound, no adhan, no
 *  journal action. The predicate lives in types/prayer beside the list, so
 *  every path that has to ask asks the same question — this file used to own
 *  the only copy, and the mute task did not have one. */

/** The days a second-time schedule can reach: today and the cached week. */
function daruriDatesFrom(base: Date): string[] {
  const out: string[] = [];
  for (let i = 0; i < 8; i++) {
    const d = new Date(base);
    d.setDate(d.getDate() + i);
    out.push(localYmd(d));
  }
  return out;
}

/**
 * The id of an end-of-window notification, carrying the prayers it covers.
 *
 * The keys are IN THE ID on purpose. Ẓuhr and ʿAṣr expire together at
 * Maghrib and are therefore one notification, so when only one of them is
 * logged the right move is not to cancel it but to redraw it naming the
 * other — and the code that does that runs from a journal write, in a
 * background handler that has no prayer times and no schedule in front of
 * it. Everything it needs is the instant and the keys, and both are here.
 */
/** An iqamah alert's id: under the prayer prefix, so the keep/cancel diff manages it with the rest. */
export function iqamahAlertId(ms: number, name: string): string {
  return `${PRAYER_NOTIFICATION_ID_PREFIX}iqamah-${ms}-${name}`;
}
/** How long an iqamah alert stays in the shade after the iqamah, minutes. */
const IQAMAH_ALERT_STAYS_MIN = 10;

export function daruriEndId(ms: number, keys: readonly DaruriKey[]): string {
  return `${PRAYER_NOTIFICATION_ID_PREFIX}daruri-end-${ms}-${keys.join('+')}`;
}

/** Read an end-of-window id back. Null for anything else. */
export function parseDaruriEndId(
  id: string,
): { ms: number; keys: DaruriKey[] } | null {
  const m = new RegExp(
    `^${PRAYER_NOTIFICATION_ID_PREFIX}daruri-end-(\\d+)-(.+)$`,
  ).exec(id);
  if (!m) return null;
  const keys = (m[2] ?? '')
    .split('+')
    .filter((k): k is DaruriKey =>
      (DARURI_KEYS as readonly string[]).includes(k),
    );
  return keys.length ? { ms: Number(m[1]), keys } : null;
}

/** Read a boundary (start) alert id back. Null for anything else. */
export function parseDaruriStartId(
  id: string,
): { ms: number; key: DaruriKey } | null {
  const m = new RegExp(
    `^${PRAYER_NOTIFICATION_ID_PREFIX}daruri-(\\d+)-(\\w+)$`,
  ).exec(id);
  if (!m) return null;
  const key = m[2] ?? '';
  return (DARURI_KEYS as readonly string[]).includes(key)
    ? { ms: Number(m[1]), key: key as DaruriKey }
    : null;
}

/** Where the week cannot say when a second time ends: how long past the
 *  boundary a silent first-time alert stays. */
const DARURI_STAYS_FALLBACK_MS = 2 * 60 * 60 * 1000;
/** A delivered prayer/reminder notification older than this (its scheduled time
 *  is this far in the past) is considered stale and cleared on the next sync. */
const STALE_DISPLAYED_GRACE_MS = 60 * 60 * 1000;

/** Extract the scheduled epoch-ms encoded in one of our notification ids
 *  (`pt-<ms>-<name>` or `pt-pre-<ms>-<name>`). Returns null for foreign ids. */
function prayerNotificationTime(id: string): number | null {
  const m = /^pt-(?:pre-)?(\d+)-/.exec(id);
  return m ? Number(m[1]) : null;
}

/**
 * Clear already-DELIVERED prayer/reminder notifications whose scheduled time is
 * well in the past. `cancelOwnedPrayerNotifications` only cancels pending
 * *triggers*; once a notification has fired it lingers in the shade / AOD until
 * dismissed — which is how a previous prayer's "Prayer time" alert stayed on
 * screen next to the next prayer's reminder (the reported "it says Isha when it
 * isn't"). Going forward `timeoutAfter` auto-dismisses each one when the next
 * prayer arrives; this pass also cleans up ones delivered before that fix.
 */
async function clearStaleDisplayedPrayerNotifications(
  now: number,
): Promise<void> {
  if (Platform.OS !== 'android') return; // iOS delivered list isn't reliably enumerable
  let displayed;
  try {
    displayed = await notifee.getDisplayedNotifications();
  } catch (quietError) {
    quiet('notifications/prayerNotifications', quietError);
    return;
  }
  for (const d of displayed) {
    const id = d.notification?.id;
    if (
      typeof id !== 'string' ||
      !id.startsWith(PRAYER_NOTIFICATION_ID_PREFIX)
    ) {
      continue;
    }
    const t = prayerNotificationTime(id);
    if (t != null && t < now - STALE_DISPLAYED_GRACE_MS) {
      await notifee.cancelDisplayedNotification(id).catch(() => {});
    }
  }
}

/** Prefix used for all prayer-time and pre-prayer trigger notification IDs.
 *  Used to identify "ours" vs other notifications (e.g. the adhan preview)
 *  in the diff-based cancellation pass.
 */
const PRAYER_NOTIFICATION_ID_PREFIX = 'pt-';
/** The brand green (APP_ACCENT_SWATCHES.green), for a caller with no palette to hand. */
const DEFAULT_NOTIFICATION_ACCENT =
  APP_ACCENT_SWATCHES.find(s => s.id === 'green')?.light ??
  APP_ACCENT_SWATCHES[0].light;

const PREVIEW_NOTIFICATION_ID = 'adhan_preview';
let _previewCancelTimeout: ReturnType<typeof setTimeout> | null = null;

async function ensureChannel(
  selectedSound: NotificationSoundId,
  alarmStream = false,
) {
  // BEFORE the Android-only part, because iOS needs this too: what it
  // registers is the converted clip's filename, which is how the notification
  // addresses the user's recording there.
  if (selectedSound === 'custom') {
    const imported = await syncCustomAdhan();
    if (imported) {
      const channelId = await ensureCustomAdhanChannel(
        `Prayer times (${imported.name})`,
      );
      registerCustomAdhan({ ...imported, channelId: channelId ?? undefined });
    }
  }
  if (Platform.OS !== 'android') {
    return;
  }
  const selected = getNotificationSoundOption(selectedSound);
  const defaultOption = getNotificationSoundOption('default');
  // Only two channels are ever used: the `default` channel (pre-prayer
  // reminders + Sunrise) and the selected adhan channel (the five daily
  // prayers). Previously ALL 17 adhan channels were created on every sync,
  // leaving users with 17 near-identical "Prayer times" entries in Android's
  // notification settings. We now create only what's needed and delete the
  // surplus so existing users' settings get cleaned up too. (Channel sound is
  // immutable after creation, which is why each sound still needs its own
  // channel rather than mutating one.)
  //
  // The user's own recording is handled above and is deliberately absent from
  // the loop below: its channel is built natively, around a token derived from
  // the file, because Notifee's channel `sound` only ever resolves a `res/raw`
  // resource. If its file has gone — a reinstall drops it while the setting
  // that selects it survives — `resolveSoundTargets` has already fallen back
  // to the default channel, which is what gets created here.
  const needed = new Set([
    defaultOption.androidChannelId,
    resolveSoundTargets(selectedSound).androidChannelId,
  ]);
  for (const option of NOTIFICATION_SOUND_OPTIONS) {
    // Notifee neither created nor owns the custom channel, and this entry's
    // ids are placeholders — deleting by them would take out the default
    // channel. The native module prunes its own stale channels on import.
    if (option.id === 'custom') continue;
    if (needed.has(option.androidChannelId)) {
      await notifee.createChannel({
        id: option.androidChannelId,
        name:
          option.id === selected.id
            ? `Prayer times (${i18n.t(option.labelKey)})`
            : 'Prayer times',
        importance: AndroidImportance.HIGH,
        vibration: true,
        // A bundled adhan by its res/raw name, otherwise the phone's own
        // tone — said outright, because a channel that names no sound is
        // silent (#134, `systemTone.ts`).
        sound: option.androidSound ?? SYSTEM_TONE,
      });
    } else {
      // No-op when the channel was never created (e.g. fresh installs).
      await notifee.deleteChannel(option.androidChannelId).catch(() => {});
    }
  }

  // Before #134 the default channel was `prayer-times-default`, created
  // without a sound and so silent. Everything this sync schedules goes to
  // its successor; nothing is left pointing at it.
  await retireSilentChannel(SILENT_CHANNEL_IDS.prayerDefault);

  // ── THE ALARM-STREAM TWIN (issue #9) ────────────────────────────────
  //
  // Built natively, because Notifee's `createChannel` cannot express audio
  // attributes and `USAGE_ALARM` is the entire point: it routes the adhan
  // to the alarm stream, which the ringer switch does not silence.
  //
  // Only ever ONE of these exists — the twin of whatever adhan is
  // selected. The ordinary channels above are still created either way:
  // the pre-prayer reminder and Sunrise keep using them, because a
  // reminder that overrides a silenced phone is not what was asked for.
  //
  // Turning the setting off deletes it, so Android's notification settings
  // do not keep an entry that nothing posts to any more.
  const selectedTargets = resolveSoundTargets(selectedSound);
  const alarmId = alarmChannelId(selectedTargets.androidChannelId);
  if (alarmStream) {
    const option = getNotificationSoundOption(selectedSound);
    // The imported recording only while it is there: with its file gone the
    // channel above has fallen back to the default one, and so does this.
    const imported = selectedSound === 'custom' && isCustomAdhanReady();
    const made = await ensureAlarmAdhanChannel(
      alarmId,
      `Prayer times (${i18n.t(option.labelKey)}) — alarm`,
      // null means "the imported recording", which the native side reads
      // from disk. Bundled adhans name their res/raw resource. The system's
      // own tone ("Default notification") has neither: it was handed over
      // as null, the native side found no recording and made no channel,
      // and every prayer set to Adhan was posted to a channel that did not
      // exist — no sound, no card (#129).
      imported ? null : option.androidSound ?? SYSTEM_DEFAULT_ALARM_SOUND,
    );
    // Said either way: a twin that could not be made is not addressed
    // (notificationSounds.ts, `registerAlarmTwin`).
    registerAlarmTwin(made);
  } else {
    await deleteAdhanChannel(alarmId);
    registerAlarmTwin(undefined);
  }
}

function iosNotificationsAllowed(status: AuthorizationStatus): boolean {
  return (
    status === AuthorizationStatus.AUTHORIZED ||
    status === AuthorizationStatus.PROVISIONAL
  );
}

/**
 * Cancel any existing prayer-time / pre-prayer trigger notifications whose
 * IDs are NOT in `keepIds`. Preserves unrelated notifications (e.g. the
 * adhan preview).
 *
 * This replaces the previous `cancelTriggerNotifications()` bulk call. The
 * bulk call created a window where ALL prayer notifications vanished
 * between cancel and recreate; if the app was killed in that gap, prayer
 * alerts silently disappeared. The diff-based approach only cancels truly
 * obsolete IDs and lets `createTriggerNotification` replace existing IDs
 * atomically (notifee's documented behavior).
 */
async function cancelOwnedPrayerNotifications(
  keepIds: string[],
): Promise<void> {
  const keep = new Set(keepIds);
  let existing;
  try {
    existing = await notifee.getTriggerNotifications();
  } catch (quietError) {
    quiet('notifications/prayerNotifications', quietError);
    // Older notifee versions / flaky native module — fall back to bulk cancel
    // so we at least don't leak orphan notifications. Better than skipping.
    await notifee.cancelTriggerNotifications().catch(() => {});
    return;
  }
  for (const t of existing) {
    const id = t.notification?.id;
    if (typeof id !== 'string') continue;
    if (id === PREVIEW_NOTIFICATION_ID) continue; // never cancel the preview
    if (!id.startsWith(PRAYER_NOTIFICATION_ID_PREFIX)) continue; // only ours
    if (keep.has(id)) continue;
    await notifee.cancelTriggerNotification(id).catch(() => {});
  }
}

/** Play a short preview of the given adhan/notification sound. */
export async function previewAdhanSound(
  soundId: NotificationSoundId,
): Promise<void> {
  // Cancel any in-flight preview
  if (_previewCancelTimeout !== null) {
    clearTimeout(_previewCancelTimeout);
    _previewCancelTimeout = null;
  }
  await notifee.cancelNotification(PREVIEW_NOTIFICATION_ID).catch(() => {});

  // iOS: play the FULL adhan in-app (the Settings screen is open, so this is
  // foreground playback). The notification sound is capped at 30s, so previewing
  // via a notification would only play a 29s clip — playing the bundled full
  // recording lets the user actually hear the complete adhan they're choosing.
  if (Platform.OS === 'ios' && soundId !== 'default') {
    if (soundId === 'custom') {
      // Not a bundle resource, so it is played by path — and by the FULL
      // original rather than the 29s clip the notification would get, which is
      // the whole reason the original is kept alongside it.
      const imported = await syncCustomAdhan();
      if (imported?.path) void AdhanPlayer.playPath(imported.path);
      return;
    }
    void AdhanPlayer.play(soundId);
    return;
  }

  // Android: in the app as well, as media. It was a notification on the
  // adhan's own channel, and a phone on vibrate plays no notification
  // sound: the "Adhan preview" card came down and nothing was heard
  // (reported from a Pixel 7 Pro, Dec 2026). The notification below is
  // what is left for a build without the player, or a sound it cannot open.
  if (Platform.OS === 'android' && soundId !== 'default') {
    let started = false;
    if (soundId === 'custom') {
      const imported = await syncCustomAdhan();
      if (imported?.path) started = await AdhanPreview.playPath(imported.path);
    } else {
      const resource = getNotificationSoundOption(soundId).androidSound;
      if (resource) started = await AdhanPreview.play(resource);
    }
    if (started) return;
  }

  await ensureChannel(soundId);
  const targets = resolveSoundTargets(soundId);

  await notifee.displayNotification({
    id: PREVIEW_NOTIFICATION_ID,
    title: i18n.t('settings.adhanPreviewTitle'),
    body: i18n.t('settings.adhanPreviewBody', { defaultValue: '' }),
    ios: { sound: targets.iosSound },
    android: {
      channelId: targets.androidChannelId,
      smallIcon: 'ic_stat_prayer',
      color: DEFAULT_NOTIFICATION_ACCENT,
      pressAction: { id: 'default' },
    },
  });

  // Auto-cancel after 30 s (adhan recordings are ~30–60 s; this clears the banner)
  _previewCancelTimeout = setTimeout(() => {
    _previewCancelTimeout = null;
    notifee.cancelNotification(PREVIEW_NOTIFICATION_ID).catch(() => {});
  }, 30000);
}

/** Cancel any in-flight adhan preview notification. */
export async function stopAdhanPreview(): Promise<void> {
  if (_previewCancelTimeout !== null) {
    clearTimeout(_previewCancelTimeout);
    _previewCancelTimeout = null;
  }
  void AdhanPlayer.stop();
  void AdhanPreview.stop();
  await notifee.cancelNotification(PREVIEW_NOTIFICATION_ID).catch(() => {});
}

/**
 * Result of a sync attempt. Exposed so callers (HomeScreen) can react —
 * e.g. show an "exact-alarm permission revoked" banner when
 * `status === 'scheduled'` and `exactAlarms === false` on Android.
 */
export type SyncPrayerNotificationsResult =
  | { status: 'disabled' }
  | { status: 'ios-permission-denied' }
  | {
      status: 'scheduled';
      scheduledCount: number;
      exactAlarms: boolean;
      reminderMinutes: number;
    };

/**
 * Stable id for the "Log prayer in journal" notification action — task #99.
 *
 * Every prayer-time notification carries this action. Pressing it RECORDS
 * the prayer — see `prayerLogAction`, which owns the write and works with
 * the app closed. It used only to hand a deep-link to the Log screen, which
 * meant it did nothing at all unless that screen happened to be open;
 * fixed 2026-08-07.
 */
export { JOURNAL_LOG_ACTION_ID };

/**
 * A prayer has just been recorded — take its boundaries off the schedule.
 *
 * The counterpart to `syncEndOfDayReminderForDay`, and it exists for the
 * same reason: the schedule was written before the journal knew anything,
 * and by the time a boundary fires the person may have answered the
 * question it is about. An alert saying ʿAṣr's preferred time has closed,
 * or that ʿAṣr is now qaḍāʾ, sent to someone who prayed ʿAṣr at 16:35 and
 * logged it, is the app contradicting its own records.
 *
 * Runs off the PENDING IDS rather than off the times, because this is
 * called from a journal write — including the one inside a notification
 * action handler, where there is no screen, no week of prayer times and
 * no settings in front of us. Everything needed is in the ids.
 *
 * The end-of-window notification is shared: Ẓuhr and ʿAṣr expire together
 * at Maghrib. Logging one of them must not cancel the other's warning, so
 * a partially-answered one is REDRAWN with the remaining prayers rather
 * than dropped — same instant, same trigger, one fewer name.
 */
/** The second times' silent channel on Android: in the shade, no sound, no vibration. */
export const DARURI_SILENT_CHANNEL_ID = 'prayer-second-times-silent';

/**
 * HOW A SECOND-TIME NOTIFICATION IS DELIVERED: as the reminders are, or
 * silently (`malikiSecondTimeAlertsSilent`).
 *
 * A boundary is not a prayer, and someone who wants to be told that
 * ʿAṣr's first time is closing may not want five more sounds a day for
 * it. Silent is Android's own notion — a channel of LOW importance, which
 * the shade files under "Silent": no sound, no vibration, no heads-up —
 * and iOS's nearest: a passive notification with no sound, which is
 * added to the list without lighting the screen.
 *
 * The channel is made here, when something is about to be scheduled on
 * it, and named for what it carries so it can be found in Android's
 * settings.
 */
async function daruriDelivery(
  silent: boolean,
  normal: { iosSound: string | undefined; androidChannelId: string },
): Promise<{ ios: { sound?: string; interruptionLevel?: 'passive' }; androidChannelId: string }> {
  if (!silent) return { ios: { sound: normal.iosSound }, androidChannelId: normal.androidChannelId };
  if (Platform.OS === 'android') {
    await notifee
      .createChannel({
        id: DARURI_SILENT_CHANNEL_ID,
        name: i18n.t('settings.malikiSilentChannel', { defaultValue: 'Second times (silent)' }),
        importance: AndroidImportance.LOW,
        vibration: false,
        // Silent on purpose, and said so (#134, `systemTone.ts`).
        sound: undefined,
      })
      .catch(() => {});
  }
  return { ios: { interruptionLevel: 'passive' }, androidChannelId: DARURI_SILENT_CHANNEL_ID };
}

export async function dropDaruriAlertsForLogged(
  date: string,
  prayers: readonly string[],
): Promise<void> {
  if (prayers.length === 0) return;
  const answered = new Set(prayers);
  // The same plain sound the schedule gives these: a boundary is not a
  // prayer and never speaks with the adhan.
  const sound = getNotificationSoundOption('default');
  const ids = await notifee.getTriggerNotificationIds().catch(() => []);
  // Redrawn as it was scheduled: silently, where that is the setting. Read
  // only when there is something to redraw.
  let delivery: Awaited<ReturnType<typeof daruriDelivery>> | null = null;

  // Answered: this prayer, on the day asked about. The day is the one the
  // WINDOW belongs to (`daruriAlertDay`), not the date the alert is shown
  // on — which for Ishāʾ's boundary past midnight, and for the end of
  // Maghrib's and Ishāʾ's second time at the next Fajr, is the day after —
  // and an alert of the same prayer on another day is left alone.
  const isAnswered = (key: DaruriKey, ms: number) =>
    answered.has(DARURI_OF[key]) && daruriAlertDay(key, ms) === date;

  // What has already been shown goes too: "First time until 15:10" stays
  // in the shade until the second time has run out, and "The time has
  // ended — pray it as qada" until it is dismissed — to someone who has
  // since recorded the prayer. An end alert that names two prayers stays
  // while either is still unanswered.
  try {
    for (const s of await notifee.getDisplayedNotifications()) {
      const id = s.notification?.id ?? s.id;
      if (typeof id !== 'string') continue;
      const start = parseDaruriStartId(id);
      const end = start ? null : parseDaruriEndId(id);
      if ((start && isAnswered(start.key, start.ms)) || (end && end.keys.every(k => isAnswered(k, end.ms)))) {
        await notifee.cancelDisplayedNotification(id).catch(() => {});
      }
    }
  } catch (quietError) {
    quiet('notifications/prayerNotifications', quietError);
  }

  for (const id of ids) {
    const start = parseDaruriStartId(id);
    if (start) {
      if (isAnswered(start.key, start.ms)) {
        await notifee.cancelTriggerNotification(id).catch(() => {});
      }
      continue;
    }

    const end = parseDaruriEndId(id);
    if (!end) continue;
    const keep = end.keys.filter(k => !isAnswered(k, end.ms));
    if (keep.length === end.keys.length) continue;
    await notifee.cancelTriggerNotification(id).catch(() => {});
    if (keep.length === 0) continue;
    // Redrawn from the id alone: the instant is in it, and the body of
    // this notification never mentions a time.
    const names = keep
      .map(k =>
        i18n.t(`prayer.${DARURI_OF[k]}`, { defaultValue: DARURI_OF[k] }),
      )
      .join(i18n.t('common.listJoin', { defaultValue: ' & ' }));
    const body = i18n.t('alertCopy.daruriExpired', {
      defaultValue: 'The time has ended — pray it as qada',
    });
    if (!delivery) {
      const silent = await loadSettings()
        .then(st => st.malikiSecondTimeAlertsSilent === true)
        .catch(() => false);
      delivery = await daruriDelivery(silent, sound);
    }
    await notifee
      .createTriggerNotification(
        {
          id: daruriEndId(end.ms, keep),
          title: names,
          body,
          ios: delivery.ios,
          android: {
            style: { type: AndroidStyle.BIGTEXT, text: body },
            channelId: delivery.androidChannelId,
            smallIcon: 'ic_stat_prayer',
            color: DEFAULT_NOTIFICATION_ACCENT,
            pressAction: { id: 'default' },
            timeoutAfter: MAX_LINGER_MS,
          },
        },
        { type: TriggerType.TIMESTAMP, timestamp: end.ms },
      )
      .catch(() => {});
  }
}

/**
 * One write of the schedule at a time.
 *
 * Each run cancels what the app owns and writes the next days again. Two
 * at once — Today's, and the one an update starts at the app's root
 * (`afterUpdate.ts`) — interleave their cancels and their writes, and can
 * leave an alert twice or not at all. A run waits for the one before it.
 */
let syncChain: Promise<unknown> = Promise.resolve();
let syncsAsked = 0;
/**
 * How many writes of the schedule this process has asked for. The write an
 * update starts (`afterUpdate.ts`) is built from storage; one asked for
 * while it was being built — Today's, from what is on screen — is the
 * better one, and the later write in the chain wins.
 */
export function prayerSyncsAsked(): number {
  return syncsAsked;
}
/**
 * Every write of the schedule asked for so far has been made (or has
 * failed). For work that runs in time that is lent — a move found in the
 * background (`location/backgroundLocation.ts`) — and must not give the
 * time back while Today's write, which it stood down for, is still on its
 * way to the system: the app is suspended the moment it does, and the
 * alerts would stay on the place left behind until the app was next opened.
 */
export function prayerSyncsSettled(): Promise<void> {
  return syncChain.then(
    () => undefined,
    () => undefined,
  );
}
export function syncPrayerNotifications(
  params: Parameters<typeof syncPrayerNotificationsNow>[0],
): Promise<SyncPrayerNotificationsResult> {
  syncsAsked += 1;
  const run = syncChain.then(
    () => syncPrayerNotificationsNow(params),
    () => syncPrayerNotificationsNow(params),
  );
  syncChain = run.catch(() => undefined);
  return run;
}

/** Alerts waiting that are not the prayers' own: the reminders of every other kind. */
async function otherAlertsWaiting(): Promise<number> {
  try {
    const ids = await notifee.getTriggerNotificationIds();
    return ids.filter(id => !id.startsWith(PRAYER_NOTIFICATION_ID_PREFIX) && id !== COVERAGE_NOTICE_ID).length;
  } catch (quietError) {
    quiet('notifications/prayerNotifications', quietError);
    return 0;
  }
}

/**
 * The days the alerts are written from, as many as `days`. Today holds a
 * week; the rest are read from the phone, by the reader an update uses
 * (`afterUpdate.ts`), and taken only where that reader's today is this
 * one's: another place or another source has nothing to add here.
 */
async function daysAhead(
  params: { today: TimingsMap; tomorrow?: TimingsMap; week?: TimingsMap[]; windowWeek?: TimingsMap[]; baseDate?: Date },
  now: Date,
  days: number,
): Promise<{ week?: TimingsMap[]; windowWeek?: TimingsMap[]; stored?: AlertWindow }> {
  const held = params.week ?? (params.tomorrow ? [params.today, params.tomorrow] : undefined);
  // Android's further days are looked through for Ramadan's below: without
  // that look, four.
  const most = Platform.OS === 'android' ? ALERT_DAYS : undefined;
  const as = { week: params.week?.slice(0, most), windowWeek: params.windowWeek?.slice(0, most) };
  if (!held || held.length >= days || days <= ALERT_DAYS) return as;
  const base = startOfLocalDay(params.baseDate ?? now);
  if (base.getTime() !== startOfLocalDay(now).getTime()) return as;
  try {
    // Asked for here: that module reads this one.
    const { alertWindowFromStorage } = require('./afterUpdate') as typeof import('./afterUpdate');
    const stored = await alertWindowFromStorage(now);
    if (!stored) return as;
    const agree = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].every(
      k => stored.alertWeek[0]?.[k] === params.today[k],
    );
    if (!agree) return as;
    // On Android the app writes the days with a Ramadan notice in them itself.
    const end =
      Platform.OS === 'android'
        ? Math.max(ALERT_DAYS, daysBeforeRamadanNotice(stored.settings, stored.windowWeek.slice(0, days), base))
        : undefined;
    return {
      week: [...held, ...stored.alertWeek.slice(held.length)].slice(0, end),
      windowWeek: params.windowWeek
        ? [...params.windowWeek, ...stored.windowWeek.slice(params.windowWeek.length)]
        : undefined,
      stored,
    };
  } catch (quietError) {
    quiet('notifications/prayerNotifications', quietError);
    return as;
  }
}

/** Alerts off, or not allowed: nothing is to be registered in the background either. */
async function forgetAlertPlan(): Promise<void> {
  await saveAlertPlan(null);
  if (Platform.OS !== 'ios') return;
  await notifee.cancelTriggerNotification(COVERAGE_NOTICE_ID).catch(() => {});
}

/**
 * Leave every alert made with the native side, and set the last one: the
 * alert that asks for the app before the registered ones end (alertPlan.ts).
 */
async function keepAlertPlan(
  planned: ReadonlyArray<{ at: number; notification: Notification; trigger: Trigger }>,
  until: number,
  now: Date,
  days: number,
  sound: string | undefined,
  further: FurtherAlerts | null,
): Promise<void> {
  try {
    const offered = noticeTimes(now, days);
    const registered = planned.filter(p => p.at <= until);
    const last = registered.reduce((m, p) => Math.max(m, p.at), 0);
    const at = last > 0 ? noticeTimeFor(last, offered, now.getTime()) : null;
    const notice: Notification = {
      id: COVERAGE_NOTICE_ID,
      title: i18n.t('alertCopy.coverageEndsTitle', 'Open Mihrab to keep your prayer alerts'),
      body: i18n.t(
        'alertCopy.coverageEndsBody',
        'Your device holds only so many alerts ahead. Open the app once and the next ones are set.',
      ),
      ios: { sound },
    };
    const noticeTrigger = (timestamp: number): TimestampTrigger => ({ type: TriggerType.TIMESTAMP, timestamp });
    // One already shown has been answered: the next alerts are written.
    await notifee.cancelDisplayedNotification(COVERAGE_NOTICE_ID).catch(() => {});
    if (at != null) await notifee.createTriggerNotification(notice, noticeTrigger(at));
    else await notifee.cancelTriggerNotification(COVERAGE_NOTICE_ID).catch(() => {});
    await saveAlertPlan({
      v: 1,
      alerts: planned.map(p => ({ at: p.at, ...asPosted(p.notification, p.trigger) })),
      further,
      noticeTimes: offered,
      // The time is the native side's to set, where it moves the alert on.
      notice: asPosted(notice, noticeTrigger(offered[offered.length - 1] ?? now.getTime() + 60_000)),
    });
  } catch (quietError) {
    quiet('notifications/prayerNotifications', quietError);
    /* what is registered stands; the next sync tries again */
  }
}

async function syncPrayerNotificationsNow(params: {
  enabled: boolean;
  prePrayerReminderMinutes: number;
  /** The reminder's own sound, by its file's token; null or absent for the phone's tone (#165). */
  prePrayerReminderSoundToken?: string | null;
  notificationSound: NotificationSoundId;
  /** Android: post the adhan to the alarm-stream channel, so the ringer
   *  switch does not silence it (issue #9). */
  adhanUsesAlarmStream?: boolean;
  /** Android: Log prayer, Snooze and a tap leave the adhan playing (`keepAdhan.ts`). */
  adhanKeepsPlaying?: boolean;
  /** Android: the five prayers' alerts take the whole screen when the phone
   *  is locked, like an alarm clock (issue #63). See `fullScreenAlarm.ts`. */
  prayerAlertFullScreen?: boolean;
  today: TimingsMap;
  tomorrow?: TimingsMap;
  /**
   * The day before `today`, where the caller holds it: an ʿIshāʾ printed
   * past midnight is that evening's and still ahead in today's small hours
   * (`rowDateShift`); a sync then, from today on, dropped its alert.
   */
  yesterday?: TimingsMap;
  /** The local calendar day `today` was fetched for — see
   *  buildUpcomingSalahEvents. Pass whenever available. */
  baseDate?: Date;
  /** Consecutive cached days starting today (`week[0]` = today). Days beyond
   *  tomorrow extend alert coverage so alerts keep firing when the app isn't
   *  opened for a couple of days (v2.7.40) — capped internally. */
  week?: TimingsMap[];
  /**
   * The same days WITHOUT the display toggles applied — Sunrise is there
   * whether or not its row is shown. The snooze menu needs it: Fajr ends at
   * sunrise, and a reader who hid the Sunrise row has not moved the end of
   * Fajr to Dhuhr. Absent, the (filtered) days above are used.
   */
  windowWeek?: TimingsMap[];
  /** When true, the prayer-time alert gets a "Log prayer" action — task #99. */
  journalLogActionEnabled?: boolean;
  /**
   * Draw clock times in alert copy on a 12-hour clock — issue #18.
   *
   * Only Sunrise and the night marks print a time at all (a prayer alert
   * says "Prayer time"), but that time is read on a lock screen next to
   * the system clock, so it follows what the app shows. The RESOLVED
   * answer, not the stored preference: the caller has already asked the
   * device (via `useClockFormatter`), and resolving again here would be
   * a second place for the two to disagree. Defaults to 24-hour for
   * callers that predate the setting.
   */
  hour12?: boolean;
  /**
   * Which Mālikī second-time boundaries alert — issue #19. A subset of
   * `DARURI_KEYS`, empty by default. See `buildDaruriAlertEvents` for
   * why this is chosen a prayer at a time rather than by one switch.
   */
  daruriAlerts?: readonly string[];
  /** Minutes of warning before each of those; 0 means at the boundary. */
  daruriAlertMinutes?: number;
  /**
   * Also announce the far end of each chosen window — the instant the
   * prayer becomes qaḍāʾ (issue #19).
   *
   * One switch over the boundaries already chosen rather than a second
   * per-prayer list: someone who wants to know when ʿAṣr's preferred time
   * closes is the same person who wants to know when ʿAṣr runs out, and
   * two lists to keep in step would be two chances to disagree.
   */
  daruriEndAlerts?: boolean;
  /** The second times' notifications arrive silently (`daruriDelivery`). */
  daruriSilent?: boolean;
  /**
   * Iqamah alerts (issue #149): the minutes from each adhan to its iqamah,
   * or absent for none — the caller passes them only with the feature and
   * its alert switch both on. See `buildIqamahAlertEvents`.
   */
  iqamahMinutes?: IqamahMinutes;
  /** Minutes before the iqamah its alert comes; 0 is at the iqamah. */
  iqamahAlertLeadMinutes?: number;
  /**
   * Which prayers are already prayed, by local day and name: such a prayer
   * has no reminder before it and no iqamah alert (`prayedLeftovers.ts`).
   * Left out, it is read from the journal and the setting.
   */
  prayed?: PrayedFn;
  /**
   * Which prayers are already recorded, by local date — issue #23.
   *
   * A boundary alert for a prayer the journal already holds is the app
   * telling someone they are late for something they have done.
   *
   * Optional, and read from storage when it is absent — the same shape
   * `rescheduleEndOfDayLogReminders` uses, and for the same reason: the
   * callers are screens that do not otherwise hold the journal, and
   * making each of them learn about it to schedule a notification is a
   * worse trade than one decrypt here. It is skipped entirely unless a
   * second-time alert is actually armed, which for almost everyone means
   * it never happens.
   */
  daruriLogged?: LoggedByDate;
  /**
   * How each row announces itself — adhan / notification / silent, keyed
   * by prayer. Sparse: a row that is absent keeps what the app did
   * before the setting existed. See `settings/alertModes.ts`.
   */
  alertModes?: AlertModeMap;
  /**
   * The app's accent as a solid hex, for the notification's tint — the
   * small icon, the app name in the header, the action labels. Android
   * paints them in whatever the app declares; undeclared they take a
   * grey that reads as a system notice, not as the app. The Material You
   * accent counts: the shade should match the app the reader opens.
   */
  accentColor?: string;
  /**
   * "Tinted surfaces" — when on, the prayer notifications are colourised
   * (Android) so the whole notification takes the accent as its background,
   * matching the app's tinted chrome. Off keeps the neutral notification
   * with the accent only as the small-icon / header tint.
   */
  tinted?: boolean;
}): Promise<SyncPrayerNotificationsResult> {
  if (!params.enabled) {
    await cancelOwnedPrayerNotifications([]);
    await clearPrayerAlarms();
    await forgetAlertPlan();
    return { status: 'disabled' };
  }
  if (Platform.OS === 'ios') {
    const n = await notifee.getNotificationSettings();
    if (!iosNotificationsAllowed(n.authorizationStatus)) {
      await cancelOwnedPrayerNotifications([]);
      await clearPrayerAlarms();
      await forgetAlertPlan();
      return { status: 'ios-permission-denied' };
    }
  }
  const useAlarmStream = params.adhanUsesAlarmStream === true;
  const accent =
    params.accentColor && /^#[0-9a-fA-F]{6}$/.test(params.accentColor)
      ? params.accentColor
      : DEFAULT_NOTIFICATION_ACCENT;
  // Tinted surfaces: colourise the whole notification with the accent.
  const colorized = params.tinted === true;
  const clock = makeClockFormatter(params.hour12 === true, i18n.language);
  const reminderSound = getNotificationSoundOption('default');
  const exactAlarms = await canUseExactAlarms();
  const now = new Date();
  // The Live Activity's one-occurrence override — the card's action button
  // sets the upcoming event to adhan / alert / silent for that time only.
  // Read here so a full resync (app focus, a settings change, the daily
  // rearm) rebuilds that one alert the way the button left it instead of
  // flattening it back to the standing per-prayer mode.
  const nextAlertOverride = await getNextAlertOverride();
  // ── Per-row modes (v2.14.5) ─────────────────────────────────────────
  //
  // `adhanChosen` is the old global answer, and it is what a row falls
  // back to: an install that upgrades into this feature sounds exactly as
  // it did until somebody actually changes a row.
  const alertModes = params.alertModes ?? {};
  const adhanChosen = params.notificationSound !== 'default';
  // WHICH adhan, apart from whether (settings/adhanVoice.ts, #129): a
  // prayer set to Adhan plays one even where "Default notification" is all
  // that was ever chosen — and its channel exists before anything is
  // scheduled against it.
  const adhanVoice = adhanVoiceInUse(
    params.notificationSound,
    alertModes,
    nextAlertOverride?.mode === 'adhan',
  );
  await ensureChannel(adhanVoice, useAlarmStream);
  const prayerTimeSound = getNotificationSoundOption(adhanVoice);
  const standingModeOf = (name: string) =>
    alertModeFor(name, alertModes, adhanChosen);
  /**
   * What this OCCURRENCE sounds like.
   *
   * The standing per-prayer mode, unless the Live Activity's button spoke
   * for this exact instant. Every consumer below goes through here — the
   * audible filter included, because "silent" has to mean no alarm is
   * registered rather than a quiet one, and that decision is made when
   * the list is built rather than when a row is written.
   */
  const modeAt = (name: string, atMs: number) =>
    overrideAppliesTo(nextAlertOverride, atMs, name)
      ? (nextAlertOverride as NonNullable<typeof nextAlertOverride>).mode
      : standingModeOf(name);

  // Made further ahead than they are registered, where the native side
  // keeps the rest (alertPlan.ts); everywhere else, four days.
  const alertDays =
    Platform.OS === 'ios' ? IOS_ALERT_DAYS : Platform.OS === 'android' && keepsAlertPlan() ? ANDROID_ALERT_DAYS : ALERT_DAYS;
  const { week, windowWeek, stored } = await daysAhead(params, now, alertDays);

  const salahEvents = buildUpcomingSalahEvents(
    params.today,
    params.tomorrow,
    now,
    params.baseDate ?? now,
    // Two extra cached days beyond tomorrow (4 days of coverage total).
    // Capped so a sync stays a few dozen AlarmManager registrations, well
    // under the per-app alarm limit and quick enough for an on-focus sync.
    week?.slice(2, alertDays) ?? [],
    undefined,
    params.yesterday,
  );
  // Where each prayer's window ends, for the snooze menu: the next edge of
  // the day's own order, from the same cached days the events came from.
  const edgeDays =
    windowWeek && windowWeek.length > 0
      ? windowWeek.slice(0, alertDays)
      : [params.today, params.tomorrow, ...(week?.slice(2, alertDays) ?? [])];
  const windowEdgeList = windowEdges(
    params.yesterday ? [params.yesterday, ...edgeDays] : edgeDays,
    params.yesterday
      ? addDays(startOfLocalDay(params.baseDate ?? now), -1)
      : params.baseDate ?? now,
  );
  const reminderMinutes = clampPrePrayerReminderMinutes(
    params.prePrayerReminderMinutes,
  );
  // Silent means no alarm is registered, not a muted one. It is the only
  // version of "silent" that also keeps the prayer off the lock screen,
  // and it is what someone who silenced Fajr is asking for.
  let audibleEvents = salahEvents.filter(
    e => modeAt(e.name, e.at.getTime()) !== 'silent',
  );
  // One alert per instant (`oneEventPerInstant`): a polar-night Asr printed
  // at Dhuhr's minute is not a second alarm. After the silent filter, so a
  // silenced Dhuhr leaves the Asr at that minute to ring.
  audibleEvents = oneEventPerInstant(audibleEvents);
  // Excused days, with "Pause prayer alerts" on (the Log's ⋯ menu): an
  // excused prayer has no alert and no reminder before it. Only the five
  // — Sunrise and the night times are not prayers. Off (the default), an
  // excused prayer's alert comes as any other, without "Log prayer".
  const alertsPaused = await storedAlertsPausedFn();
  const beforePause = audibleEvents.length;
  audibleEvents = audibleEvents.filter(
    e => isNonPrayerEvent(e.name) || !alertsPaused(ymdLocal(e.at), e.name as JournalPrayer),
  );
  // Paused, not empty: the early return below keeps what is scheduled when
  // the data has nothing ahead, and a pause must take the alarms away.
  const pausedSome = audibleEvents.length < beforePause;
  // A prayer already logged as prayed (ʿAṣr joined to Ẓuhr on a journey)
  // has no reminder before it and no iqamah to be told of — what
  // `clearLeftoversForPrayed` took away at the log must not be written
  // back here. Its alert at its own time stays. NEVER with the setting off.
  // Read only when it can change something: the journal read decrypts.
  const prayed: PrayedFn =
    params.prayed ??
    (reminderMinutes > 0 || params.iqamahMinutes ? await storedPrayedFn() : NEVER_PRAYED);
  const reminderEvents = (
    reminderMinutes > 0
      ? buildPrePrayerReminderEvents(audibleEvents, reminderMinutes, now)
      : []
  ).filter(
    e =>
      isNonPrayerEvent(e.name) ||
      !prayedAt(prayed, e.name, e.at.getTime() + reminderMinutes * 60_000),
  );

  // The Mālikī second times, for whichever boundaries the reader asked to
  // be told about. Built from the same window the prayers are, so they
  // roll over with everything else; the boundaries themselves ride in the
  // timings maps under keys nothing else looks at (`daruriTimes.ts`).
  const daruriMinutes = clampPrePrayerReminderMinutes(
    params.daruriAlertMinutes ?? 0,
  );
  // Only when something is armed: with no boundary chosen there is
  // nothing for the journal to suppress, and this read decrypts.
  const daruriLogged =
    (params.daruriAlerts ?? []).length === 0
      ? undefined
      : params.daruriLogged ??
        // Recorded, or excused (§4.6): either way already answered.
        answeredByDate(
          await storedJournalEntries().catch(() => []),
          daruriDatesFrom(params.baseDate ?? now),
          await storedExcusedFn(),
        );

  /**
   * A boundary belongs to its prayer, and follows it into silence.
   *
   * `silent` means no alarm is registered — the reading that also keeps
   * the prayer off the lock screen, and the one the pre-prayer reminder
   * already obeys. The ikhtiyārī-window alerts did not, so someone who
   * silenced Fajr to avoid being woken at 04:30 was woken at 05:00
   * instead by an alert about the prayer they had just switched off.
   * Through `modeAt`, so the Live Activity's one-occurrence override
   * carries here too: silencing tonight's Isha silences tonight's
   * boundary and says nothing about tomorrow's.
   */
  const prayerSpeaksAt = (name: string, atMs: number) =>
    modeAt(name, atMs) !== 'silent';

  // Yesterday's boundaries past midnight are still ahead (`eventAt`).
  const leadDays = [
    ...(params.yesterday ? [params.yesterday] : []),
    params.today,
    ...(params.tomorrow ? [params.tomorrow] : []),
    ...(week?.slice(2, alertDays) ?? []),
  ];
  const leadBase = params.yesterday
    ? addDays(startOfLocalDay(params.baseDate ?? now), -1)
    : params.baseDate ?? now;
  const daruriEvents = buildDaruriAlertEvents(
    leadDays,
    leadBase,
    params.daruriAlerts ?? [],
    daruriMinutes,
    now,
    daruriLogged,
    prayerSpeaksAt,
  );

  const daruriWeek = [
    params.today,
    ...(params.tomorrow ? [params.tomorrow] : []),
    ...(week?.slice(2, alertDays + 1) ?? []),
  ];
  const daruriEndEvents = params.daruriEndAlerts
    ? buildDaruriEndEvents(
        daruriWeek,
        params.baseDate ?? now,
        params.daruriAlerts ?? [],
        now,
        daruriLogged,
        // Same rule as the lead-in alert above: the end of a window is
        // still an alert about that prayer.
        prayerSpeaksAt,
      )
    : [];

  // The iqamah of each prayer still ahead — and of the one whose adhan has
  // just been called, which is why these are built from the days and not
  // from `audibleEvents` (issue #149). A prayer that is silent, or paused
  // for an excused day, takes its iqamah with it.
  const iqamahEvents = params.iqamahMinutes
    ? buildIqamahAlertEvents(
        leadDays,
        leadBase,
        params.iqamahMinutes,
        params.iqamahAlertLeadMinutes ?? 0,
        now,
        (name, atMs) =>
          prayerSpeaksAt(name, atMs) &&
          !alertsPaused(ymdLocal(new Date(atMs)), name as JournalPrayer) &&
          !prayedAt(prayed, name, atMs),
      )
    : [];

  // Nothing schedulable — the data is entirely in the past (e.g. a sync
  // fired with state fetched 2+ days ago, before the refetch landed).
  // Keep whatever is already scheduled rather than wiping the pending
  // alarms and leaving the user with NO alerts until the next good sync.
  if (
    !pausedSome &&
    audibleEvents.length === 0 &&
    reminderEvents.length === 0 &&
    daruriEvents.length === 0 &&
    daruriEndEvents.length === 0 &&
    iqamahEvents.length === 0
  ) {
    return {
      status: 'scheduled',
      scheduledCount: 0,
      exactAlarms,
      reminderMinutes,
    };
  }

  // Compute desired ID set BEFORE cancelling, so we know which existing
  // notifications to keep. createTriggerNotification with the same ID
  // replaces atomically (no cancel/recreate gap).
  // On an iPhone only as many as it has room for (`alertPlan.ts`): what is
  // later is made all the same, and kept for the background to register.
  const times = [audibleEvents, reminderEvents, daruriEvents, daruriEndEvents, iqamahEvents]
    .flat()
    .map(e => e.at.getTime());
  const madeAhead = (week?.length ?? 0) > ALERT_DAYS;
  const until =
    Platform.OS === 'ios'
      ? registeredUntil(times, alertBudget(await otherAlertsWaiting()))
      : madeAhead && alertDays > ALERT_DAYS
        ? addDays(startOfLocalDay(params.baseDate ?? now), ALERT_DAYS).getTime() - 1
        : Infinity;
  const desiredIds = new Set<string>();
  const planned: Array<{ at: number; notification: Notification; trigger: Trigger }> = [];
  const post = async (notification: Notification, trigger: TimestampTrigger): Promise<void> => {
    if (Platform.OS === 'ios') {
      // Android's half is not the iPhone's to keep.
      const { android: _android, ...rest } = notification;
      planned.push({ at: trigger.timestamp, notification: rest, trigger });
    } else if (trigger.timestamp > until) {
      const { ios: _ios, ...rest } = notification;
      planned.push({ at: trigger.timestamp, notification: rest, trigger });
    }
    if (trigger.timestamp <= until) await notifee.createTriggerNotification(notification, trigger);
  };
  const registered = (e: { at: Date }) => e.at.getTime() <= until;
  for (const e of audibleEvents.filter(registered)) {
    desiredIds.add(
      `${PRAYER_NOTIFICATION_ID_PREFIX}${e.at.getTime()}-${e.name}`,
    );
  }
  for (const e of reminderEvents.filter(registered)) {
    desiredIds.add(
      `${PRAYER_NOTIFICATION_ID_PREFIX}pre-${e.at.getTime()}-${e.name}`,
    );
  }
  for (const e of daruriEvents.filter(registered)) {
    desiredIds.add(
      `${PRAYER_NOTIFICATION_ID_PREFIX}daruri-${e.at.getTime()}-${e.name}`,
    );
  }
  for (const e of daruriEndEvents.filter(registered)) {
    desiredIds.add(daruriEndId(e.at.getTime(), e.keys));
  }
  for (const e of iqamahEvents.filter(registered)) {
    desiredIds.add(iqamahAlertId(e.at.getTime(), e.name));
  }
  await cancelOwnedPrayerNotifications([...desiredIds]);
  // Sweep up any previously-delivered prayer/reminder alerts that are now stale
  // (their time is well past) so an old prayer's banner can't sit next to the
  // current one in the shade / AOD.
  await clearStaleDisplayedPrayerNotifications(now.getTime());

  // ── iPhone: the prayers ring as AlarmKit alarms (issue #63) ──────────
  //
  // Only with the switch on AND the person's permission. Without either the
  // alert stays the notification it always was — a switch that silently
  // removed the adhan would be worse than not having one.
  const iosAlarms: PrayerAlarm[] = [];
  const iosAlarmsOn =
    Platform.OS === 'ios' &&
    params.prayerAlertFullScreen === true &&
    (await prayerAlarmAccess()) === 'authorized';

  // Where this schedule ends, carried by each of its alerts: the one shown
  // with little of it left is what has the next days written (alertCoverage.ts).
  const coveredUntil = coveredUntilOf(audibleEvents.filter(registered));

  // An excused prayer's alert offers no "Log prayer" (T16). The alert itself
  // — the adhan, the reminder before it — is unchanged: it marks the time
  // and asks nothing. Read once for the whole run.
  const excusedAt = await storedExcusedFn();
  for (let i = 0; i < audibleEvents.length; i++) {
    const e = audibleEvents[i];
    if (e === undefined) continue;
    const notificationId = `${PRAYER_NOTIFICATION_ID_PREFIX}${e.at.getTime()}-${
      e.name
    }`;
    // Sunrise, Islamic Midnight and the Last Third are NOT prayers, so they
    // must never play the adhan even when one is selected for the five daily
    // prayers. They fall back to the plain default notification sound; every
    // actual prayer uses the user's chosen adhan/sound.
    const isNonPrayer = isNonPrayerEvent(e.name);
    const logOffered =
      isNonPrayer || !excusedAt(ymdLocal(e.at), e.name as JournalPrayer);
    // The row's own mode decides, unless the card's button spoke for this
    // one instant. `isNonPrayer` stays in the condition rather than being
    // folded into the mode: Sunrise can never reach 'adhan' through the
    // setting, and it must not reach it through a stored value either.
    const wantsAdhan =
      !isNonPrayer && modeAt(e.name, e.at.getTime()) === 'adhan';
    const eventSound = wantsAdhan ? prayerTimeSound : reminderSound;
    // The alarm twin is for the CALL TO PRAYER only. Sunrise and the night
    // times are not prayers, and an occurrence the card's button has just
    // moved off the adhan was moved off it on purpose — neither should
    // override a silenced phone.
    const eventTargets = resolveSoundTargets(
      eventSound.id,
      useAlarmStream && wantsAdhan,
    );
    // An alarm carries this prayer: it makes the sound, so the notification
    // beside it stays (it is where "Log prayer" lives once the alarm is
    // stopped) but says nothing, and a tap on it must not start the adhan a
    // second time in the app.
    // Four days of them, as before: a later prayer keeps its sound on the
    // notification until a sync gives it an alarm.
    const alarmCovers =
      iosAlarmsOn && !isNonPrayer && e.at.getTime() < addDays(startOfLocalDay(params.baseDate ?? now), ALERT_DAYS).getTime();
    const usesAdhan = eventSound.id !== 'default' && !alarmCovers;
    const keepsAdhan = Platform.OS === 'android' && usesAdhan && params.adhanKeepsPlaying === true;
    const atPrayerTitle = i18n.t(`prayer.${e.name}`, { defaultValue: e.name });
    if (alarmCovers) {
      iosAlarms.push({
        at: e.at.getTime(),
        title: atPrayerTitle,
        prayer: e.name,
        // The bundled clip, by its file name with the extension — and only
        // a bundled one: the user's own recording lives in Library/Sounds,
        // which AlarmKit does not read, so it rings the system tone.
        sound:
          wantsAdhan && eventSound.id !== 'custom' ? eventTargets.iosSound : '',
        stopLabel: i18n.t('common.stop', { defaultValue: 'Stop' }),
        snoozeLabel: i18n.t('alertCopy.snoozeAction', 'Snooze'),
        pauseLabel: i18n.t('common.pause', 'Pause'),
        resumeLabel: i18n.t('common.resume', 'Resume'),
        snoozeMinutes: FULL_SCREEN_SNOOZE_MIN,
        tint: accent,
      });
    }
    /**
     * WHAT THE CARD SAYS — v2.18.
     *
     * It said "Fajr" over "Prayer time": the word most people already
     * know from the sound, and a line that told them nothing they could
     * use. The header now carries the clock time (`subtitle`, drawn as
     * "Mihrab · 03:37" beside the app name), the body says whose time it
     * is, and the expanded card adds the one thing worth knowing next —
     * the following event and its time — so a glance at the shade
     * answers "what now, and how long have I got". Sunrise and the night
     * marks are not prayers and are not called one: their body is the
     * next-event line alone.
     */
    const nextEvent = audibleEvents[i + 1];
    const nextLine = nextEvent
      ? i18n.t('alertCopy.nextEvent', {
          defaultValue: 'Next: {{prayer}} at {{time}}',
          prayer: i18n.t(`prayer.${nextEvent.name}`, {
            defaultValue: nextEvent.name,
          }),
          time: clock.fromDate(nextEvent.at),
        })
      : '';
    const atPrayerBody = isNonPrayer
      ? nextLine || clock.fromDate(e.at)
      : i18n.t('alertCopy.atPrayerBody', {
          defaultValue: 'It is time for {{prayer}}',
          prayer: atPrayerTitle,
        });
    const atPrayerExpanded =
      isNonPrayer || !nextLine ? atPrayerBody : `${atPrayerBody}\n${nextLine}`;
    // The five prayers only. Sunrise and the night marks are not a call to
    // prayer, and waking someone with a full screen for the Last Third is
    // not what this switch was asked for.
    const fullScreen = params.prayerAlertFullScreen === true && !isNonPrayer;
    // How long this prayer has, and so which snoozes are still honest when
    // the alert rings (`snoozeWindow`). Null where the cached days do not
    // reach the end: no limit, never a guess.
    const endsAt = isNonPrayer
      ? null
      : prayerEndsAt(windowEdgeList, e.at.getTime());
    const snoozeOptions =
      endsAt != null
        ? snoozeMenu(e.at.getTime(), endsAt, SNOOZE_PRESETS)
        : undefined;
    // Auto-dismiss this alert when the NEXT event is due, so a fired prayer's
    // notification never lingers into (or past) the following prayer. Capped
    // for the long Isha→Fajr gap. Android honours this even if the app is
    // killed, which is the case that produced the stale "Isha" alert.
    const nextAt = audibleEvents[i + 1]?.at.getTime();
    const timeoutAfterMs = Math.max(
      60_000,
      Math.min(nextAt ? nextAt - e.at.getTime() : MAX_LINGER_MS, MAX_LINGER_MS),
    );
    await post(
      {
        id: notificationId,
        // Translate the prayer name through i18n so the notification reads
        // in the active app language ("الفجر" rather than "Fajr" for an
        // Arabic user). `e.name` is the canonical English key (Fajr,
        // Sunrise, …) which doubles as the i18n lookup key under
        // `prayer.<name>`. Falls back to the raw English name if the
        // active locale is missing the entry.
        title: atPrayerTitle,
        subtitle: clock.fromDate(e.at),
        body: atPrayerBody,
        data: {
          kind: 'prayer_time',
          usesAdhan: usesAdhan ? '1' : '0',
          // Android: Log prayer, Snooze and a tap leave this adhan playing
          // (`keepAdhan.ts`); read by the handlers, and by the alarm screen.
          ...(keepsAdhan ? { keep: '1' } : {}),
          // The day this alert is FOR. The "Log prayer" action writes to it
          // rather than to whatever day it is when the button is pressed:
          // Isha fires at 23:40 in a Swedish winter and gets answered after
          // midnight, and crediting the wrong day is the one thing a record
          // must not do. `prayerLogAction` reads this, falling back to the
          // timestamp in the notification id. The day of the prayer's CARD:
          // an ʿIshāʾ past midnight is the last row of the day before, where
          // the Log and Today's quick log record it (`cardDayOfPrayerAt`).
          targetDate: cardDayOfPrayerAt(e.name, e.at.getTime()),
          prayer: e.name,
          // When this prayer ends; the snooze reads it at the press.
          ...(endsAt != null ? { deadline: String(endsAt) } : {}),
          // The selected adhan's id doubles as the bundled audio base name
          // (e.g. 'adhan_makkah' → adhan_makkah.mp3). The iOS foreground handler
          // uses it to play the FULL adhan on tap / when the app is open, since
          // iOS caps the notification sound itself at 30s.
          adhanSound: eventSound.id,
          ...(coveredUntil ? { [COVERED_UNTIL_KEY]: coveredUntil } : {}),
          ...(fullScreen
            ? fullScreenAlarmData(e.name, nextLine, snoozeOptions, endsAt, e.at, logOffered)
            : {}),
          ...(fullScreen && keepsAdhan ? { fsKeep: '1' } : {}),
        },
        ios: {
          ...(alarmCovers ? {} : { sound: eventTargets.iosSound }),
          // Every real prayer (adhan or plain) carries the Stop + Snooze
          // category so both actions are available; non-prayer events (Sunrise,
          // night times) get no actions.
          ...(isNonPrayer
            ? {}
            : {
                categoryId: logOffered
                  ? ADHAN_CONTROLS_CATEGORY_ID
                  : ADHAN_CONTROLS_NOLOG_CATEGORY_ID,
              }),
        },
        android: {
          channelId: eventTargets.androidChannelId,
          smallIcon: 'ic_stat_prayer',
          color: accent,
          colorized,
          // The prayer's own instant in the header, not the moment the
          // alarm happened to fire — a delayed alarm still says 03:37.
          showTimestamp: true,
          timestamp: e.at.getTime(),
          // On the lock screen in full: a prayer time is nothing to hide,
          // and a redacted card there is the one place the alert is read.
          visibility: AndroidVisibility.PUBLIC,
          // The call to prayer is an alarm; a plain alert is a reminder.
          // Android ranks and styles the two differently.
          category: wantsAdhan
            ? AndroidCategory.ALARM
            : AndroidCategory.REMINDER,
          pressAction: { id: 'default' },
          // Opening the app from it leaves it, and so its adhan, where it is.
          ...(keepsAdhan ? { autoCancel: false } : {}),
          // Self-clear when the next prayer arrives (see timeoutAfterMs above).
          timeoutAfter: timeoutAfterMs,
          // BigText style: the body in full when expanded — here with the
          // next event on a second line — and more room in the collapsed
          // grouped-summary view than a single-line ticker.
          style: { type: AndroidStyle.BIGTEXT, text: atPrayerExpanded },
          // Built in prayerAlertActions so the alert and the copy a snooze
          // re-fires can never drift apart again. Non-prayer events
          // (Sunrise, the night times) carry none: there is nothing to log
          // and nothing to be late for.
          actions: isNonPrayer
            ? []
            : prayerAlertActions(
                e.name,
                fullScreen ? FULL_SCREEN_SNOOZE_MIN : undefined,
                snoozeOptions,
                logOffered,
              ),
          // Last, so its ALARM category wins over the plain alert's
          // REMINDER: Do Not Disturb lets alarms through by default.
          ...(fullScreen ? fullScreenAlarmAndroid() : {}),
        },
      },
      buildTimestampTrigger(e.at.getTime(), exactAlarms),
    );
  }

  // Registered after the loop so the set is whole; empty when the switch is
  // off or the permission is not there, which also takes down any alarms a
  // previous sync left.
  await (iosAlarmsOn ? schedulePrayerAlarms(iosAlarms) : clearPrayerAlarms());

  // The reminder's own sound where the reader brought one (#165), resolved
  // only when there is a reminder to play it: its channel is made here.
  const preReminderSound =
    reminderEvents.length > 0
      ? await preReminderSoundTargets(params.prePrayerReminderSoundToken)
      : reminderSound;
  for (const e of reminderEvents) {
    const notificationId = `${PRAYER_NOTIFICATION_ID_PREFIX}pre-${e.at.getTime()}-${
      e.name
    }`;
    // Sunrise and the three night marks get the warning too — a reader who
    // turned on the Last Third to be up for it wants the same fifteen
    // minutes' notice the five salāh get, and an alert at the moment itself
    // is no use to someone who needs to be awake before it. What they don't
    // get is being called a prayer: the alert AT the time shows their clock
    // time instead of "Prayer time", and the one ahead of it says the same
    // thing — "02:30 · starts in 15 min" — so the reader knows what is
    // coming without doing the arithmetic.
    const preBody = isNonPrayerEvent(e.name)
      ? `${clock.fromDate(
          new Date(e.at.getTime() + reminderMinutes * 60_000),
        )} · ${i18n.t('alertCopy.prePrayer', { count: reminderMinutes })}`
      : i18n.t('alertCopy.prePrayer', { count: reminderMinutes });
    // "Skip adhan" (issue #152), only where there is an adhan to skip: a
    // prayer whose alert will play it. Someone in a meeting can then keep it
    // from starting instead of waiting for it so they can stop it.
    const prayerAtMs = e.at.getTime() + reminderMinutes * 60_000;
    const offersSkip =
      !isNonPrayerEvent(e.name) && modeAt(e.name, prayerAtMs) === 'adhan';
    await post(
      {
        id: notificationId,
        title: i18n.t(`prayer.${e.name}`, { defaultValue: e.name }),
        ...(offersSkip
          ? {
              data: {
                kind: 'pre_reminder',
                prayer: e.name,
                prayerAt: String(prayerAtMs),
              },
            }
          : {}),
        // The prayer's clock time in the header — the reminder's whole
        // point is the arithmetic it saves.
        subtitle: clock.fromDate(
          new Date(e.at.getTime() + reminderMinutes * 60_000),
        ),
        body: preBody,
        ios: {
          sound: preReminderSound.iosSound,
          ...(offersSkip ? { categoryId: PRE_REMINDER_SKIP_CATEGORY_ID } : {}),
        },
        android: {
          style: { type: AndroidStyle.BIGTEXT, text: preBody },
          actions: offersSkip
            ? [
                {
                  title: i18n.t('alertCopy.skipAdhanAction', 'Skip adhan'),
                  pressAction: { id: ADHAN_ACTION_SKIP },
                },
              ]
            : [],
          channelId: preReminderSound.androidChannelId,
          smallIcon: 'ic_stat_prayer',
          color: accent,
          colorized,
          visibility: AndroidVisibility.PUBLIC,
          category: AndroidCategory.REMINDER,
          pressAction: { id: 'default' },
          // The "starts in N min" reminder auto-dismisses when the prayer
          // actually begins, so it never lingers past its own prayer.
          timeoutAfter: Math.max(60_000, reminderMinutes * 60_000),
        },
      },
      buildTimestampTrigger(e.at.getTime(), exactAlarms),
    );
  }

  // ── Iqamah (issue #149) ─────────────────────────────────────────────
  //
  // The reminder's sound, never the adhan: the adhan has just been called.
  // No actions — there is nothing to log or snooze about a congregation
  // standing — and it leaves the shade a few minutes after the iqamah.
  for (const e of iqamahEvents) {
    const iqamahBody =
      e.lead > 0
        ? i18n.t('alertCopy.iqamahIn', { count: e.lead })
        : i18n.t('alertCopy.iqamahNow');
    await post(
      {
        id: iqamahAlertId(e.at.getTime(), e.name),
        title: i18n.t('iqamah.rowName', {
          prayer: i18n.t(`prayer.${e.name}`, { defaultValue: e.name }),
        }),
        subtitle: clock.fromDate(e.iqamahAt),
        body: iqamahBody,
        ios: { sound: reminderSound.iosSound },
        android: {
          style: { type: AndroidStyle.BIGTEXT, text: iqamahBody },
          channelId: reminderSound.androidChannelId,
          smallIcon: 'ic_stat_prayer',
          color: accent,
          colorized,
          visibility: AndroidVisibility.PUBLIC,
          category: AndroidCategory.REMINDER,
          pressAction: { id: 'default' },
          timeoutAfter: (e.lead + IQAMAH_ALERT_STAYS_MIN) * 60_000,
        },
      },
      buildTimestampTrigger(e.at.getTime(), exactAlarms),
    );
  }

  // ── The Mālikī second times ─────────────────────────────────────────
  //
  // Never the adhan, never a log action, never a snooze: a boundary is
  // not a prayer, and the call to prayer belongs to the five. Same
  // reasoning as Sunrise and the night marks, and the same sound.
  const daruriHow =
    daruriEvents.length > 0 || daruriEndEvents.length > 0
      ? await daruriDelivery(params.daruriSilent === true, reminderSound)
      : null;
  for (const e of daruriEvents) {
    if (!daruriHow) break;
    const notificationId = `${PRAYER_NOTIFICATION_ID_PREFIX}daruri-${e.at.getTime()}-${
      e.name
    }`;
    const prayerName = i18n.t(`prayer.${DARURI_OF[e.name]}`, {
      defaultValue: DARURI_OF[e.name],
    });
    const closesAt = clock.fromDate(
      new Date(e.at.getTime() + daruriMinutes * 60_000),
    );
    // ── HOW LONG IT STAYS ───────────────────────────────────────────────
    //
    // With a sound, "ends in 15 min" is taken away when the 15 minutes are
    // up: a banner still saying it an hour later is worse than none.
    //
    // Without one that rule made the alert impossible to see. It arrives
    // with no sound, no vibration and no heads-up, so it is read when the
    // phone is next picked up — and it had already removed itself (Fajr's
    // came at 07:05, was gone at 07:20, and the phone was looked at at
    // 07:31; at zero lead it lasted one minute). So a silent one, and one
    // that states a boundary already reached, stays until the second time
    // has run out as well, and says only what stays true: the clock time.
    const stays = daruriHow.androidChannelId === DARURI_SILENT_CHANNEL_ID || daruriMinutes === 0;
    const boundaryMs = e.at.getTime() + daruriMinutes * 60_000;
    const until = stays ? daruriAlertRelevantUntil(leadDays, leadBase, e.name, boundaryMs) : null;
    const lingerMs = !stays
      ? Math.max(60_000, daruriMinutes * 60_000)
      : Math.min(
          MAX_LINGER_MS,
          Math.max(60_000, (until ? until.getTime() : boundaryMs + DARURI_STAYS_FALLBACK_MS) - e.at.getTime()),
        );
    const body =
      stays && daruriMinutes > 0
        ? i18n.t('prayer.firstTimeUntil', {
            defaultValue: 'First time until {{time}}',
            time: closesAt,
          })
        : daruriMinutes > 0
        ? i18n.t('alertCopy.daruriEndsIn', {
            defaultValue: 'First time ends at {{time}} — in {{count}} min',
            time: closesAt,
            count: daruriMinutes,
          })
        : i18n.t('alertCopy.daruriEnded', {
            defaultValue: 'First time has ended at {{until}}',
            until: closesAt,
          });
    await post(
      {
        id: notificationId,
        title: prayerName,
        body,
        ios: daruriHow.ios,
        android: {
          style: { type: AndroidStyle.BIGTEXT, text: body },
          channelId: daruriHow.androidChannelId,
          smallIcon: 'ic_stat_prayer',
          color: accent,
          colorized,
          pressAction: { id: 'default' },
          // See "how long it stays", above.
          timeoutAfter: lingerMs,
        },
      },
      buildTimestampTrigger(e.at.getTime(), exactAlarms),
    );
  }

  // ── And the far end of those windows ────────────────────────────────
  //
  // "This prayer is now qaḍāʾ." Fired at the instant and never early —
  // see buildDaruriEndEvents for why the lead does not reach here — and
  // one notification per instant, because Ẓuhr and ʿAṣr run out together
  // at Maghrib and so do Maghrib and Ishāʾ at the next Fajr.
  for (const e of daruriEndEvents) {
    if (!daruriHow) break;
    const names = e.keys
      .map(k =>
        i18n.t(`prayer.${DARURI_OF[k]}`, { defaultValue: DARURI_OF[k] }),
      )
      .join(i18n.t('common.listJoin', { defaultValue: ' & ' }));
    const body = i18n.t('alertCopy.daruriExpired', {
      defaultValue: 'The time has ended — pray it as qaḍāʾ',
    });
    await post(
      {
        id: daruriEndId(e.at.getTime(), e.keys),
        title: names,
        body,
        ios: daruriHow.ios,
        android: {
          style: { type: AndroidStyle.BIGTEXT, text: body },
          channelId: daruriHow.androidChannelId,
          smallIcon: 'ic_stat_prayer',
          color: accent,
          colorized,
          pressAction: { id: 'default' },
          // A statement about a state that does not change back, so it
          // keeps the ordinary floor rather than a lead-shaped timeout.
          timeoutAfter: MAX_LINGER_MS,
        },
      },
      buildTimestampTrigger(e.at.getTime(), exactAlarms),
    );
  }

  // What the native side may make itself once these have run out (furtherAlerts.ts).
  const base = startOfLocalDay(params.baseDate ?? now);
  const further =
    stored && week && planned.length > 0
      ? await furtherAlerts({
          made: planned, week: stored.windowWeek.slice(0, week.length), base,
          from: Platform.OS === 'ios' ? 1 : ALERT_DAYS + 1, source: stored.source,
          hour12: clock.hour12, locale: i18n.language, ramadan: Platform.OS === 'android' ? stored.settings : null,
        }).catch(quietError => {
          quiet('notifications/prayerNotifications', quietError);
          return null;
        })
      : null;
  if (Platform.OS === 'ios') await keepAlertPlan(planned, until, now, alertDays, reminderSound.iosSound, further);
  else if (alertDays > ALERT_DAYS) {
    await saveAlertPlan(
      planned.length > 0
        ? { v: 1, registeredUntil: until, alerts: planned.map(p => ({ at: p.at, ...asPosted(p.notification, p.trigger) })), further }
        : null,
    );
  }

  // ── THE LAST LOOK, FOR A PRAYER LOGGED WHILE THIS RAN — issue #69 ────
  //
  // `daruriLogged` was read at the top, and writing a week of
  // notifications takes seconds. A prayer logged in that time was written
  // AFTER the read: this run built its alerts from the old journal, and the
  // cancel that `dropDaruriAlertsForLogged` does on every journal write had
  // already come and gone — so the "first time is ending" alert for a
  // prayer already logged was created after the thing that removes it.
  // Slow storage widens the window (an encrypted write on an older phone
  // takes long enough to lose this race every time).
  //
  // So look once more, now everything is scheduled, and take away what the
  // journal has since answered. Both orders are covered: if the write ends
  // after this look, its own cancel runs after these notifications exist.
  if (
    daruriLogged !== undefined &&
    (daruriEvents.length > 0 || daruriEndEvents.length > 0)
  ) {
    try {
      const latest = answeredByDate(
        await storedJournalEntries().catch(() => []),
        daruriDatesFrom(params.baseDate ?? now),
        await storedExcusedFn(),
      );
      for (const [date, prayers] of Object.entries(latest)) {
        const before = daruriLogged[date]?.length ?? 0;
        if (prayers.length > before) {
          await dropDaruriAlertsForLogged(date, prayers);
        }
      }
    } catch (quietError) {
      quiet('notifications/prayerNotifications', quietError);
      /* the alerts stand; the next journal write cancels them */
    }
  }

  return {
    status: 'scheduled',
    scheduledCount:
      audibleEvents.length +
      reminderEvents.length +
      daruriEvents.length +
      daruriEndEvents.length +
      iqamahEvents.length,
    exactAlarms,
    reminderMinutes,
  };
}
