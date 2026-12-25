import type { TextKey } from '../i18n/textKey';
export type NotificationSoundId =
  | 'default'
  | 'custom'
  | 'adhan_abdul_basit'
  | 'adhan_abdul_ghaffar'
  | 'adhan_abdul_hakam'
  | 'adhan_makkah'
  | 'adhan_madina'
  | 'adhan_aqsa'
  | 'adhan_egypt'
  | 'adhan_halab'
  | 'adhan_al_hussaini'
  | 'adhan_bakir_bash'
  | 'adhan_hafez'
  | 'adhan_hafiz_murad'
  | 'adhan_minshawi'
  | 'adhan_naghshbandi'
  | 'adhan_saber'
  | 'adhan_sharif_doman'
  | 'adhan_yusuf_islam';

/**
 * The channel of the system's own tone: prayers on "Default notification",
 * the reminder before a prayer and Sunrise. A new id since #134 — its
 * predecessor, `prayer-times-default`, was created without a sound and so
 * was silent (`systemTone.ts`).
 */
export const DEFAULT_PRAYER_CHANNEL_ID = 'prayer-times-tone';

export type NotificationSoundOption = {
  id: NotificationSoundId;
  labelKey: TextKey;
  helpKey: TextKey;
  androidChannelId: string;
  androidSound?: string;
  iosSound: string;
};

export const NOTIFICATION_SOUND_OPTIONS: NotificationSoundOption[] = [
  {
    id: 'default',
    labelKey: 'settings.notificationSoundDefault',
    helpKey: 'settings.notificationSoundDefaultHelp',
    androidChannelId: DEFAULT_PRAYER_CHANNEL_ID,
    iosSound: 'default',
  },
  {
    id: 'adhan_abdul_basit',
    labelKey: 'settings.notificationSoundAbdulBasit',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-abdul-basit',
    androidSound: 'adhan_abdul_basit',
    iosSound: 'adhan_abdul_basit.caf',
  },
  {
    id: 'adhan_abdul_ghaffar',
    labelKey: 'settings.notificationSoundAbdulGhaffar',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-abdul-ghaffar',
    androidSound: 'adhan_abdul_ghaffar',
    iosSound: 'adhan_abdul_ghaffar.caf',
  },
  {
    id: 'adhan_abdul_hakam',
    labelKey: 'settings.notificationSoundAbdulHakam',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-abdul-hakam',
    androidSound: 'adhan_abdul_hakam',
    iosSound: 'adhan_abdul_hakam.caf',
  },
  {
    id: 'adhan_makkah',
    labelKey: 'settings.notificationSoundMakkah',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-makkah',
    androidSound: 'adhan_makkah',
    iosSound: 'adhan_makkah.caf',
  },
  {
    id: 'adhan_madina',
    labelKey: 'settings.notificationSoundMadina',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-madina',
    androidSound: 'adhan_madina',
    iosSound: 'adhan_madina.caf',
  },
  {
    id: 'adhan_aqsa',
    labelKey: 'settings.notificationSoundAqsa',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-aqsa',
    androidSound: 'adhan_aqsa',
    iosSound: 'adhan_aqsa.caf',
  },
  {
    id: 'adhan_egypt',
    labelKey: 'settings.notificationSoundEgypt',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-egypt',
    androidSound: 'adhan_egypt',
    iosSound: 'adhan_egypt.caf',
  },
  {
    id: 'adhan_halab',
    labelKey: 'settings.notificationSoundHalab',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-halab',
    androidSound: 'adhan_halab',
    iosSound: 'adhan_halab.caf',
  },
  {
    id: 'adhan_al_hussaini',
    labelKey: 'settings.notificationSoundAlHussaini',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-al-hussaini',
    androidSound: 'adhan_al_hussaini',
    iosSound: 'adhan_al_hussaini.caf',
  },
  {
    id: 'adhan_bakir_bash',
    labelKey: 'settings.notificationSoundBakirBash',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-bakir-bash',
    androidSound: 'adhan_bakir_bash',
    iosSound: 'adhan_bakir_bash.caf',
  },
  {
    id: 'adhan_hafez',
    labelKey: 'settings.notificationSoundHafez',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-hafez',
    androidSound: 'adhan_hafez',
    iosSound: 'adhan_hafez.caf',
  },
  {
    id: 'adhan_hafiz_murad',
    labelKey: 'settings.notificationSoundHafizMurad',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-hafiz-murad',
    androidSound: 'adhan_hafiz_murad',
    iosSound: 'adhan_hafiz_murad.caf',
  },
  {
    id: 'adhan_minshawi',
    labelKey: 'settings.notificationSoundMinshawi',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-minshawi',
    androidSound: 'adhan_minshawi',
    iosSound: 'adhan_minshawi.caf',
  },
  {
    id: 'adhan_naghshbandi',
    labelKey: 'settings.notificationSoundNaghshbandi',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-naghshbandi',
    androidSound: 'adhan_naghshbandi',
    iosSound: 'adhan_naghshbandi.caf',
  },
  {
    id: 'adhan_saber',
    labelKey: 'settings.notificationSoundSaber',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-saber',
    androidSound: 'adhan_saber',
    iosSound: 'adhan_saber.caf',
  },
  {
    id: 'adhan_sharif_doman',
    labelKey: 'settings.notificationSoundSharifDoman',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-sharif-doman',
    androidSound: 'adhan_sharif_doman',
    iosSound: 'adhan_sharif_doman.caf',
  },
  {
    id: 'adhan_yusuf_islam',
    labelKey: 'settings.notificationSoundYusufIslam',
    helpKey: 'settings.notificationSoundVoiceHelp',
    androidChannelId: 'prayer-times-adhan-yusuf-islam',
    androidSound: 'adhan_yusuf_islam',
    iosSound: 'adhan_yusuf_islam.caf',
  },
  {
    id: 'custom',
    labelKey: 'settings.notificationSoundCustom',
    helpKey: 'settings.notificationSoundCustomHelp',
    // BOTH OF THESE ARE PLACEHOLDERS, and nothing should ever schedule
    // against them. The real channel and the real sound file depend on which
    // recording the user imported, so they arrive at runtime through
    // `registerCustomAdhan` and are read back through `resolveSoundTargets`.
    // They are the default option's values so that a caller which reaches for
    // the raw fields anyway gets a working notification rather than a silent
    // one.
    androidChannelId: DEFAULT_PRAYER_CHANNEL_ID,
    iosSound: 'default',
  },
];

/**
 * The adhan the user imported, as the notification layer needs to address it.
 *
 * Everything here is decided by the file itself, which is why none of it can
 * live in the table above. On Android the channel id carries a token derived
 * from the file's bytes, because a channel's sound cannot be changed after it
 * is created — a fixed id would mean importing a second adhan and going on
 * hearing the first. On iOS the same token names the converted clip in
 * `Library/Sounds`, for the same reason.
 */
export type CustomAdhanSound = {
  /** What to show the user — the original file's name. */
  name: string;
  /** Derived from the file's contents; identifies this exact recording. */
  token: string;
  /** Android: the channel built around this file. */
  channelId?: string;
  /** iOS: the converted clip's filename inside `Library/Sounds`. */
  soundName?: string;
  /** iOS: absolute path to the full-length original, for foreground playback. */
  path?: string;
  durationMs: number;
  /** iOS trims to fit the 30s notification-sound ceiling; Android does not. */
  trimmed: boolean;
};

let registeredCustom: CustomAdhanSound | null = null;

/**
 * Tell the notification layer which recording is currently imported, or null
 * when there is none.
 *
 * A setter rather than a native call so this module stays importable — and
 * testable — without a native module behind it.
 */
export function registerCustomAdhan(sound: CustomAdhanSound | null): void {
  registeredCustom = sound;
}

export function getRegisteredCustomAdhan(): CustomAdhanSound | null {
  return registeredCustom;
}

/**
 * ── THE REMINDER'S OWN SOUND (issue #165) ──────────────────────────────
 *
 * The reminder before a prayer played the phone's notification tone and
 * nothing else. A reader may now bring a sound for it: a second imported
 * file, kept apart from the adhan (native `Slot`), with its own Android
 * channel and its own iOS clip. Registered the same way as the adhan and
 * for the same reason: the file is the truth, and it can be gone while
 * the setting that selects it survives.
 *
 * Only the reminder BEFORE a time uses it. Sunrise, the night marks, the
 * iqamah and the second times keep the phone's tone.
 */
let registeredReminder: CustomAdhanSound | null = null;

export function registerCustomReminder(sound: CustomAdhanSound | null): void {
  registeredReminder = sound;
}

export function getRegisteredCustomReminder(): CustomAdhanSound | null {
  return registeredReminder;
}

/**
 * Where the reminder before a prayer points. The phone's tone unless the
 * reader's own sound is wanted AND is there: a channel that was never made
 * is a reminder that never arrives, and a clip that is gone is silence.
 */
export function resolveReminderTargets(wantsCustom: boolean): {
  androidChannelId: string;
  iosSound: string;
} {
  const fallback = getNotificationSoundOption('default');
  return {
    androidChannelId:
      (wantsCustom ? registeredReminder?.channelId : undefined) ?? fallback.androidChannelId,
    iosSound: (wantsCustom ? registeredReminder?.soundName : undefined) ?? fallback.iosSound,
  };
}

/** The stored choice: the imported file's token, or null for the phone's tone. */
export function coerceReminderSoundToken(value: unknown): string | null {
  return typeof value === 'string' && /^[0-9a-f]{6,64}$/.test(value) ? value : null;
}

/**
 * ── THE ALARM-STREAM TWIN THAT WAS NEVER MADE (#129) ───────────────────
 *
 * With "play the adhan when the phone is silent" on, the adhan is addressed
 * to the alarm-stream twin of its channel (`alarmChannelId`). The twin is
 * built natively, and building it can fail: there was no sound to attach
 * when the alert sound was the system's own ("Default notification") or an
 * imported recording whose file had gone. The scheduler addressed the twin
 * all the same — and Android drops a notification posted to a channel that
 * does not exist, without a sound, a card or an error. A prayer set to
 * Adhan with the default sound simply never arrived.
 *
 * So whoever builds the twin says how it went, and `resolveSoundTargets`
 * hands out the twin's id only while it stands: `undefined` — nobody has
 * tried yet this run (a channel made by an earlier run is trusted, as it
 * always was); a channel id — that twin exists; `null` — the attempt
 * failed, and the adhan goes to the ordinary channel, which obeys the
 * ringer but ARRIVES.
 */
let alarmTwin: string | null | undefined;

export function registerAlarmTwin(channelId: string | null | undefined): void {
  alarmTwin = channelId;
}

/** Whether a notification may be addressed to this alarm-stream twin. */
function alarmTwinStands(twinId: string): boolean {
  return alarmTwin === undefined || alarmTwin === twinId;
}

/**
 * What the native side attaches to the alarm twin of the "Default
 * notification" sound: the phone's own notification tone, on the alarm
 * stream (CustomAdhanModule.ensureAlarmChannel). Not a `res/raw` name.
 */
export const SYSTEM_DEFAULT_ALARM_SOUND = '@default';

/**
 * Where a notification should actually point, for a given choice.
 *
 * FALLS BACK TO THE DEFAULT SOUND WHEN 'custom' IS SELECTED BUT NOTHING IS
 * IMPORTED, which is not a hypothetical: the setting persists, the file does
 * not survive a reinstall, and the user can delete the recording from the
 * picker while it is still the selected sound. Scheduling against a channel
 * that was never created is a notification that arrives silently, which reads
 * as a missed prayer rather than as a missing file.
 */
export function resolveSoundTargets(
  id: NotificationSoundId,
  /**
   * Android only: address the ALARM-stream twin of the channel instead
   * (`adhanUsesAlarmStream`, issue #9).
   *
   * A DIFFERENT CHANNEL, not a flag on the same one. A channel's sound and
   * audio attributes are frozen at creation, so the ringer-proof variant
   * has to be its own channel — which is also why this is a suffix on the
   * id rather than a property of the sound option.
   *
   * Pass this only for the adhan itself. The pre-prayer reminder and
   * Sunrise are reminders, not the call to prayer, and should keep obeying
   * a silenced phone.
   */
  alarmStream = false,
): {
  androidChannelId: string;
  iosSound: string;
} {
  const option = getNotificationSoundOption(id);
  // The twin only while it stands (#129, above): otherwise the channel it
  // is the twin of, which always exists.
  const onStream = (base: string) => {
    const twin = alarmChannelId(base);
    return alarmStream && alarmTwinStands(twin) ? twin : base;
  };
  if (id !== 'custom') {
    return {
      androidChannelId: onStream(option.androidChannelId),
      iosSound: option.iosSound,
    };
  }
  const fallback = getNotificationSoundOption('default');
  const base = registeredCustom?.channelId ?? fallback.androidChannelId;
  return {
    androidChannelId: onStream(base),
    iosSound: registeredCustom?.soundName ?? fallback.iosSound,
  };
}

/** The alarm-stream twin of a channel id. One place, because the native
 *  side has to create exactly the id the scheduler will address. */
export function alarmChannelId(base: string): string {
  return `${base}-alarm`;
}

/** Is 'custom' currently a choice the user can actually hear? */
export function isCustomAdhanReady(): boolean {
  return Boolean(registeredCustom?.channelId ?? registeredCustom?.soundName);
}

export function coerceNotificationSoundId(value: unknown): NotificationSoundId {
  if (
    typeof value === 'string' &&
    NOTIFICATION_SOUND_OPTIONS.some(option => option.id === value)
  ) {
    return value as NotificationSoundId;
  }
  return 'default';
}

export function getNotificationSoundOption(
  id: NotificationSoundId,
): NotificationSoundOption {
  return (
    NOTIFICATION_SOUND_OPTIONS.find(option => option.id === id) ??
    NOTIFICATION_SOUND_OPTIONS[0]
  );
}
