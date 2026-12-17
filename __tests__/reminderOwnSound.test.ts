/**
 * The reminder before a prayer can play a sound the reader brought
 * (issue #165), and nothing else changes sound because of it.
 *
 * What has to hold:
 *   - with a sound chosen and on the phone, the reminder is scheduled on
 *     that sound's channel (Android) and clip (iOS);
 *   - the prayer's own alert, Sunrise and the rest keep theirs;
 *   - a chosen sound whose file has gone, or whose channel cannot be made,
 *     leaves the phone's tone: never a channel that does not exist;
 *   - the reader's reminder sound is a second file, apart from the adhan,
 *     on both platforms;
 *   - changing the file moves the schedule's fingerprint.
 */
import { readFileSync } from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '../src/native/Alerts';
import { Platform } from 'react-native';
import { syncPrayerNotifications } from '../src/notifications/prayerNotifications';
import {
  DEFAULT_PRAYER_CHANNEL_ID,
  coerceReminderSoundToken,
  registerCustomReminder,
  resolveReminderTargets,
} from '../src/notifications/notificationSounds';
import { todayAlertsJob } from '../src/screens/home/writeTodayAlerts';
import type { TimingsMap } from '../src/types/prayer';

const mockCurrent = jest.fn();
const mockEnsure = jest.fn();
jest.mock('../src/native/CustomAdhan', () => {
  const sounds = jest.requireActual('../src/notifications/notificationSounds');
  return {
    ...jest.requireActual('../src/native/CustomAdhan'),
    ensureAlarmAdhanChannel: jest.fn((id: string) => Promise.resolve(id)),
    ensureReminderSoundChannel: (name: string) => mockEnsure(name),
    syncReminderSound: async () => {
      const sound = await mockCurrent();
      sounds.registerCustomReminder(sound);
      return sound;
    },
  };
});

const ROOT = path.join(__dirname, '..');
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf-8');

const ORIGINAL_OS = Platform.OS;
const NOW = new Date(2026, 5, 14, 10, 0, 0);
const today: TimingsMap = {
  Fajr: '05:00', Sunrise: '06:30', Dhuhr: '12:00', Asr: '15:00', Maghrib: '18:00', Isha: '20:00',
};
const TOKEN = 'a1b2c3d4e5f6';
const CHANNEL = `prayer-times-reminder-custom-${TOKEN}`;
const FILE = { name: 'chime.mp3', token: TOKEN, durationMs: 2000, trimmed: false };

const calls = () => (notifee.createTriggerNotification as jest.Mock).mock.calls.map(c => c[0]);
const reminderFor = (name: string) =>
  calls().find(n => String(n.id).includes('pre-') && String(n.id).endsWith(`-${name}`));
const atTimeFor = (name: string) =>
  calls().find(n => !String(n.id).includes('pre-') && String(n.id).endsWith(`-${name}`));
const os = (v: string) => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => v });

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  jest.clearAllMocks();
  await AsyncStorage.clear();
  registerCustomReminder(null);
  os('android');
  mockCurrent.mockResolvedValue({ ...FILE, channelId: CHANNEL });
  mockEnsure.mockResolvedValue(CHANNEL);
  (notifee.getNotificationSettings as jest.Mock).mockResolvedValue({ android: { alarm: 1 }, authorizationStatus: 1 });
  (notifee.getTriggerNotifications as jest.Mock).mockResolvedValue([]);
});
afterEach(() => jest.useRealTimers());
afterAll(() => os(ORIGINAL_OS));

const sync = (extra: Record<string, unknown> = {}) =>
  syncPrayerNotifications({
    enabled: true,
    prePrayerReminderMinutes: 10,
    notificationSound: 'adhan_makkah',
    today,
    tomorrow: today,
    baseDate: NOW,
    ...extra,
  });

describe('on Android', () => {
  it('schedules the reminder on the channel of the reader\'s sound, made first', async () => {
    await sync({ prePrayerReminderSoundToken: TOKEN });
    expect(mockEnsure).toHaveBeenCalledTimes(1);
    expect(String(mockEnsure.mock.calls[0][0])).toContain('chime.mp3');
    expect(reminderFor('Asr').android.channelId).toBe(CHANNEL);
    // A night mark's or Sunrise's reminder is a reminder too.
    for (const n of calls().filter(c => String(c.id).includes('pre-'))) expect(n.android.channelId).toBe(CHANNEL);
  });

  it('leaves the prayer\'s own alert on its own sound', async () => {
    await sync({ prePrayerReminderSoundToken: TOKEN });
    expect(atTimeFor('Asr').android.channelId).toBe('prayer-times-adhan-makkah');
    (notifee.createTriggerNotification as jest.Mock).mockClear();
    await sync({ prePrayerReminderSoundToken: TOKEN, alertModes: { Asr: 'notification' } });
    expect(atTimeFor('Asr').android.channelId).toBe(DEFAULT_PRAYER_CHANNEL_ID);
  });

  it('is the phone\'s tone when none is chosen, and nothing native is asked', async () => {
    await sync();
    expect(reminderFor('Asr').android.channelId).toBe(DEFAULT_PRAYER_CHANNEL_ID);
    await sync({ prePrayerReminderSoundToken: null });
    expect(reminderFor('Asr').android.channelId).toBe(DEFAULT_PRAYER_CHANNEL_ID);
    expect(mockCurrent).not.toHaveBeenCalled();
    expect(mockEnsure).not.toHaveBeenCalled();
  });

  it('is the phone\'s tone when the chosen file has gone', async () => {
    mockCurrent.mockResolvedValue(null);
    await sync({ prePrayerReminderSoundToken: TOKEN });
    expect(reminderFor('Asr').android.channelId).toBe(DEFAULT_PRAYER_CHANNEL_ID);
    expect(mockEnsure).not.toHaveBeenCalled();
  });

  it('is the phone\'s tone when its channel cannot be made, never a channel that is not there', async () => {
    mockEnsure.mockResolvedValue(null);
    await sync({ prePrayerReminderSoundToken: TOKEN });
    expect(reminderFor('Asr').android.channelId).toBe(DEFAULT_PRAYER_CHANNEL_ID);
  });

  it('asks for nothing when no reminder is set', async () => {
    await sync({ prePrayerReminderSoundToken: TOKEN, prePrayerReminderMinutes: 0 });
    expect(mockCurrent).not.toHaveBeenCalled();
  });
});

describe('on iOS', () => {
  it('names the converted clip on the reminder, and not on the prayer', async () => {
    os('ios');
    mockCurrent.mockResolvedValue({ ...FILE, soundName: `custom_reminder_${TOKEN}.caf` });
    mockEnsure.mockResolvedValue(null);
    await sync({ prePrayerReminderSoundToken: TOKEN });
    expect(reminderFor('Asr').ios.sound).toBe(`custom_reminder_${TOKEN}.caf`);
    expect(atTimeFor('Asr').ios.sound).toBe('adhan_makkah.caf');
  });
});

describe('the choice', () => {
  it('resolves to the phone\'s tone unless the sound is wanted and registered', () => {
    expect(resolveReminderTargets(true)).toEqual({ androidChannelId: DEFAULT_PRAYER_CHANNEL_ID, iosSound: 'default' });
    registerCustomReminder({ ...FILE, channelId: CHANNEL, soundName: 'x.caf' });
    expect(resolveReminderTargets(false)).toEqual({ androidChannelId: DEFAULT_PRAYER_CHANNEL_ID, iosSound: 'default' });
    expect(resolveReminderTargets(true)).toEqual({ androidChannelId: CHANNEL, iosSound: 'x.caf' });
  });

  it('is stored as the file\'s token, and anything else is the phone\'s tone', () => {
    expect(coerceReminderSoundToken(TOKEN)).toBe(TOKEN);
    for (const bad of [undefined, null, '', 'custom', 'default', 12, '../x']) expect(coerceReminderSoundToken(bad)).toBeNull();
  });

  it('moves the schedule\'s fingerprint, so another file is another schedule', () => {
    const settings = {
      notificationsEnabled: true, prePrayerReminderMinutes: 10, prePrayerReminderSoundToken: null as string | null,
      notificationSound: 'default', adhanUsesAlarmStream: false, prayerAlertFullScreen: false,
      malikiSecondTimesEnabled: false, malikiSecondTimeAlerts: [], malikiSecondTimeAlertMinutes: 15,
      malikiSecondTimeEndAlerts: [], malikiSecondTimeAlertsSilent: false, iqamahEnabled: false, iqamahMinutes: {},
      iqamahAlertsEnabled: false, iqamahAlertLeadMinutes: 0, prayerAlertModes: {},
      journalNotificationActionsEnabled: false, tintedSurfaces: false,
    };
    const job = (token: string | null) =>
      todayAlertsJob(
        { settings: { ...settings, prePrayerReminderSoundToken: token } as never, today, tomorrow: today, baseDate: NOW, alertWeek: [today], windowWeek: [today], hour12: false, accentColor: '#000000' } as never,
        NOW,
      );
    expect(job(TOKEN).params.prePrayerReminderSoundToken).toBe(TOKEN);
    expect(job(TOKEN).print).not.toBe(job(null).print);
    expect(job(TOKEN).print).not.toBe(job('ffffffffffff').print);
  });
});

describe('a second file, apart from the adhan', () => {
  const kt = read('android/app/src/main/java/com/prayer_times/CustomAdhanModule.kt');
  const swift = read('ios/PrayerApp/CustomAdhan.swift');

  it('has its own folder and its own channel prefix on Android, and the system may read it', () => {
    expect(kt).toMatch(/REMINDER\(\s*"reminder",\s*"custom_reminder",\s*REMINDER_CHANNEL_PREFIX,\s*RingtoneManager\.TYPE_NOTIFICATION/);
    expect(kt).toContain('const val REMINDER_CHANNEL_PREFIX = "prayer-times-reminder-custom-"');
    // The adhan's import prunes by its prefix; the reminder's must not fall under it.
    expect('prayer-times-reminder-custom-'.startsWith('prayer-times-adhan-custom-')).toBe(false);
    expect(read('android/app/src/main/res/xml/adhan_paths.xml')).toContain('path="custom_reminder/"');
  });

  it('has its own folder and clip prefix on iOS', () => {
    expect(swift).toContain('var dirName: String { self == .adhan ? "custom_adhan" : "custom_reminder" }');
    expect(swift).toContain('var soundPrefix: String { self == .adhan ? "custom_adhan_" : "custom_reminder_" }');
    expect('custom_reminder_'.startsWith('custom_adhan_')).toBe(false);
  });

  it('is offered under the reminder, only while there is one', () => {
    const card = read('src/screens/settings/NotificationsCard.tsx');
    expect(card).toMatch(/on && settings\.prePrayerReminderMinutes > 0 \? \(\s*<SettingsLinkRow\s*title=\{t\('settings\.prePrayerReminderSound'\)\}/);
  });

  it('is what the Live Activity\'s rewrite of a reminder uses too', () => {
    expect(read('src/notifications/adhanMute.ts')).toMatch(/settings\.prePrayerReminderSoundToken\s*\?\s*\(await preReminderSoundTargets\(settings\.prePrayerReminderSoundToken\)\)\.androidChannelId\s*:\s*channelId/);
  });
});
