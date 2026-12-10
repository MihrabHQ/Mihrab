/**
 * "Skip adhan" on the reminder before a prayer (issue #152).
 *
 * Someone in a meeting or on a call sees "Asr · starts in 10 min" and should
 * be able to keep the adhan from starting, instead of waiting for it so they
 * can stop it. What has to hold:
 *   - the button is on the reminder only where there is an adhan to skip;
 *   - pressing it makes THIS occurrence the plain alert — the same
 *     one-occurrence override the Live Activity and the home row use, so the
 *     three agree — and leaves every other prayer as it was;
 *   - a prayer already past, or a time that is not a prayer, is left alone;
 *   - the press is handled, and the reminder taken down, with the app closed.
 */
import { readFileSync } from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import notifee from '../src/native/Alerts';
import { Platform } from 'react-native';
import { syncPrayerNotifications } from '../src/notifications/prayerNotifications';
import {
  MUTED_NEXT_ADHAN_KEY,
  getNextAlertOverride,
  skipAdhanOnce,
} from '../src/notifications/adhanMute';
import { ADHAN_ACTION_SKIP } from '../src/notifications/adhanActionIds';
import type { TimingsMap } from '../src/types/prayer';

jest.mock('../src/native/CustomAdhan', () => ({
  ...jest.requireActual('../src/native/CustomAdhan'),
  ensureAlarmAdhanChannel: jest.fn((id: string) => Promise.resolve(id)),
}));
// The resync itself is the scheduler's business and tested there; here it
// only has to be asked for.
jest.mock('../src/notifications/afterUpdate', () => ({
  resyncPrayerAlertsFromStorage: jest.fn(() => Promise.resolve(true)),
}));

const ROOT = path.join(__dirname, '..');
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf-8');

const ORIGINAL_OS = Platform.OS;
const NOW = new Date(2026, 5, 14, 10, 0, 0);
const today: TimingsMap = {
  Fajr: '05:00',
  Sunrise: '06:30',
  Dhuhr: '12:00',
  Asr: '15:00',
  Maghrib: '18:00',
  Isha: '20:00',
};

const calls = () =>
  (notifee.createTriggerNotification as jest.Mock).mock.calls.map(c => c[0]);
const reminderFor = (name: string) =>
  calls().find(n => String(n.id).includes('pre-') && String(n.id).endsWith(`-${name}`));
const atTimeFor = (name: string) =>
  calls().find(
    n =>
      !String(n.id).includes('pre-') &&
      !String(n.id).includes('daruri-') &&
      String(n.id).endsWith(`-${name}`),
  );

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  jest.clearAllMocks();
  await AsyncStorage.clear();
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
  (notifee.getNotificationSettings as jest.Mock).mockResolvedValue({
    android: { alarm: 1 },
    authorizationStatus: 1,
  });
  (notifee.getTriggerNotifications as jest.Mock).mockResolvedValue([]);
});
afterEach(() => jest.useRealTimers());
afterAll(() => {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => ORIGINAL_OS });
});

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

describe('the button is there only where there is an adhan to skip', () => {
  it('is on the reminder of a prayer that plays the adhan', async () => {
    await sync();
    const pre = reminderFor('Asr');
    expect(pre.android.actions.map((a: { pressAction: { id: string } }) => a.pressAction.id)).toEqual([
      ADHAN_ACTION_SKIP,
    ]);
    // What the press needs to name the occurrence: the prayer's own instant.
    expect(pre.data.prayer).toBe('Asr');
    expect(Number(pre.data.prayerAt)).toBe(new Date(2026, 5, 14, 15, 0).getTime());
    expect(pre.ios.categoryId).toBe('pre_reminder_skip');
  });

  it('is not on a prayer set to the plain alert', async () => {
    await sync({ alertModes: { Asr: 'notification' } });
    const pre = reminderFor('Asr');
    expect(pre.android.actions).toEqual([]);
    expect(pre.ios.categoryId).toBeUndefined();
  });

  it('is not on Sunrise, which never plays the adhan', async () => {
    await sync({ sunriseEnabled: true });
    const pre = reminderFor('Sunrise');
    if (pre) expect(pre.android.actions).toEqual([]);
  });

  it('is gone once the occurrence has been skipped', async () => {
    const asr = new Date(2026, 5, 14, 15, 0).getTime();
    await skipAdhanOnce(asr, 'Asr', NOW.getTime());
    jest.clearAllMocks();
    (notifee.getTriggerNotifications as jest.Mock).mockResolvedValue([]);
    (notifee.getNotificationSettings as jest.Mock).mockResolvedValue({
      android: { alarm: 1 },
      authorizationStatus: 1,
    });
    await sync();
    expect(reminderFor('Asr').android.actions).toEqual([]);
    // That one Asr comes as the plain alert; Maghrib keeps its adhan.
    expect(atTimeFor('Asr').android.channelId).not.toContain('adhan');
    expect(atTimeFor('Maghrib').android.channelId).toContain('adhan');
  });
});

describe('pressing it', () => {
  it('makes this one occurrence the plain alert, and asks for the resync', async () => {
    const asr = new Date(2026, 5, 14, 15, 0).getTime();
    expect(await skipAdhanOnce(asr, 'Asr', NOW.getTime())).toBe(true);
    expect(await getNextAlertOverride()).toEqual({
      epoch: asr,
      name: 'Asr',
      date: '2026-06-14',
      mode: 'notification',
    });
    const { resyncPrayerAlertsFromStorage } = jest.requireMock(
      '../src/notifications/afterUpdate',
    ) as { resyncPrayerAlertsFromStorage: jest.Mock };
    expect(resyncPrayerAlertsFromStorage).toHaveBeenCalledTimes(1);
  });

  it('leaves a prayer already past alone', async () => {
    const fajr = new Date(2026, 5, 14, 5, 0).getTime();
    expect(await skipAdhanOnce(fajr, 'Fajr', NOW.getTime())).toBe(false);
    expect(await AsyncStorage.getItem(MUTED_NEXT_ADHAN_KEY)).toBeNull();
  });

  it('leaves a time that is not a prayer alone', async () => {
    const sunrise = new Date(2026, 5, 15, 6, 30).getTime();
    expect(await skipAdhanOnce(sunrise, 'Sunrise', NOW.getTime())).toBe(false);
  });

  it('is handled with the app closed, and takes the reminder down', () => {
    const src = read('src/notifications/adhanSafetyControls.ts');
    // In handleAdhanAction, which the background handler reaches, and before
    // the adhan-only guard: the reminder is not an adhan notification.
    const skip = src.indexOf('detail.pressAction?.id === ADHAN_ACTION_SKIP');
    const guard = src.indexOf('if (!isAdhanPrayerNotification(notification))');
    expect(skip).toBeGreaterThan(0);
    expect(skip).toBeLessThan(guard);
    expect(src.slice(skip, guard)).toMatch(/cancelNotification\(notification\.id\)/);
    // iPhone: the button is declared in a category, without opening the app.
    expect(src).toMatch(/id: PRE_REMINDER_SKIP_CATEGORY_ID[\s\S]{0,200}id: ADHAN_ACTION_SKIP[\s\S]{0,120}foreground: false/);
  });

  it('keeps the Live Activity’s copy in step (Android)', () => {
    expect(read('src/native/specs/NativeMihrabLiveActivity.ts')).toMatch(/setAlertOverride\(/);
    expect(read('android/app/src/main/java/com/prayer_times/MihrabLiveActivityModule.kt')).toMatch(
      /override fun setAlertOverride\(/,
    );
    expect(read('src/notifications/adhanMute.ts')).toMatch(/setNativeAlertOverride\(epoch, name, 'notification'\)/);
  });
});
