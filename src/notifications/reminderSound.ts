/**
 * The sound of the reminder before a prayer (issue #165): the phone's
 * notification tone, or a sound the reader brought.
 *
 * `token` is the stored choice (`prePrayerReminderSoundToken`): null for
 * the phone's tone, otherwise the imported file's token. The token is only
 * what the schedule's fingerprint moves on; which file plays is whatever is
 * on disk now. A file that has gone (a reinstall keeps the setting and
 * drops the file) or a channel that cannot be made leaves the phone's
 * tone, never silence and never a channel that does not exist.
 *
 * Its own module so the scheduler and the Live Activity's headless task
 * (`adhanMute.ts`) resolve it the same way.
 */
import i18n from '../i18n';
import {
  ensureReminderSoundChannel,
  syncReminderSound,
} from '../native/CustomAdhan';
import {
  registerCustomReminder,
  resolveReminderTargets,
} from './notificationSounds';

export async function preReminderSoundTargets(
  token: string | null | undefined,
): Promise<{ androidChannelId: string; iosSound: string }> {
  if (!token) return resolveReminderTargets(false);
  const imported = await syncReminderSound();
  if (imported) {
    // Android: the channel built around this file. iOS has none, and the
    // clip's name is already in `imported`.
    const channelId = await ensureReminderSoundChannel(
      `${i18n.t('settings.prePrayerReminder', 'Advance reminder')} (${imported.name})`,
    );
    registerCustomReminder({ ...imported, channelId: channelId ?? undefined });
  }
  return resolveReminderTargets(true);
}
