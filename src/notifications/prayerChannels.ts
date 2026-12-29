/**
 * The Android channels the prayer alerts are heard on.
 */
import { noted } from '../utils/quiet';
import notifee, { AndroidImportance } from '../native/Alerts';
import { Platform } from 'react-native';
import i18n from '../i18n';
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
import { ensureCustomAdhanChannel, ensureAlarmAdhanChannel, deleteAdhanChannel, syncCustomAdhan } from '../native/CustomAdhan';
import { SILENT_CHANNEL_IDS, SYSTEM_TONE, retireSilentChannel } from './systemTone';

/** `quietBeside` in AdhanAlarmService.kt makes them. */
export const PLAYED_CHANNELS = ['mihrab-adhan-played', 'mihrab-adhan-played-still'] as const;

export async function ensureChannel(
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
      await notifee.deleteChannel(option.androidChannelId).catch(noted('notifications/prayerChannels'));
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
    // …and the ones its alerts are shown on while the app plays (AdhanAlarmService.kt).
    for (const id of PLAYED_CHANNELS) await deleteAdhanChannel(id);
  }
}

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
export async function daruriDelivery(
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
      .catch(noted('notifications/prayerChannels'));
  }
  return { ios: { interruptionLevel: 'passive' }, androidChannelId: DARURI_SILENT_CHANNEL_ID };
}
