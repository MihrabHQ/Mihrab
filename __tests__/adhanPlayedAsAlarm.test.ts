/**
 * "Play adhan as an alarm" (Android): the app plays the adhan itself, since
 * Android stops a notification's sound when the shade is pulled down
 * (reported by email, Dec 2026; reproduced on Android 17).
 *
 * The playing is native (AdhanAlarmService.kt) and was tried on emulators.
 * Held here: which alerts ask for it, and the ways it has to stop and to
 * step aside — an adhan nobody can quiet, or none at all, is worse than the
 * fault it mends.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { Platform } from 'react-native';
import notifee from '../src/native/Alerts';
import { syncPrayerNotifications } from '../src/notifications/prayerNotifications';

jest.mock('../src/native/CustomAdhan', () => ({
  ...jest.requireActual('../src/native/CustomAdhan'),
  ensureAlarmAdhanChannel: jest.fn((id: string) => Promise.resolve(id)),
}));

const NOW = new Date(2026, 5, 14, 10, 0, 0);
const day = { Fajr: '05:00', Sunrise: '06:30', Dhuhr: '12:00', Asr: '15:00', Maghrib: '18:00', Isha: '20:00' };
const ORIGINAL_OS = Platform.OS;
const kt = (f: string) => readFileSync(join(__dirname, '../android/app/src/main/java/com/prayer_times', f), 'utf8');

async function owned(extra: Record<string, unknown>, os = 'android'): Promise<Record<string, unknown>> {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
  jest.clearAllMocks();
  await syncPrayerNotifications({
    enabled: true, prePrayerReminderMinutes: 15, notificationSound: 'adhan_makkah',
    today: day, tomorrow: day, baseDate: NOW, ...extra,
  });
  return Object.fromEntries(
    (notifee.createTriggerNotification as jest.Mock).mock.calls.map(([n]) => [n.id.replace(/\d+/, '#'), n.data?.ownAdhan]),
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  (notifee.getNotificationSettings as jest.Mock).mockResolvedValue({ android: { alarm: 1 }, authorizationStatus: 1 });
  (notifee.getTriggerNotifications as jest.Mock).mockResolvedValue([]);
});
afterEach(() => jest.useRealTimers());
afterAll(() => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => ORIGINAL_OS }));

it('asked for by an adhan played as an alarm, with the word for stopping it', async () => {
  const got = await owned({ adhanUsesAlarmStream: true, alertModes: { Asr: 'notification' } });
  expect(got['pt-#-Dhuhr']).toBe('Stop');
  expect(got['pt-#-Asr']).toBeUndefined();
  expect(Object.entries(got).filter(([id, v]) => id.includes('pre-') && v)).toEqual([]);
});

it('by none with the setting off, and none on the iPhone', async () => {
  expect(Object.values(await owned({})).filter(Boolean)).toEqual([]);
  expect(Object.values(await owned({ adhanUsesAlarmStream: true }, 'ios')).filter(Boolean)).toEqual([]);
});

describe('the native side', () => {
  const service = kt('alerts/AdhanAlarmService.kt');
  const alerts = kt('alerts/OwnAlerts.kt');

  it('where it may not play, the alert is shown as any other', () => {
    expect(alerts).toContain('if (!playsItself(alert)) show(alert.notification, alert.trigger)');
    expect(service).toContain('currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL');
    expect(service).toContain('audio.mode != AudioManager.MODE_NORMAL');
    expect(service).toContain('next.instead()');
  });

  it('stops with its alert: taken down, swiped away, opened, or answered on the alarm screen', () => {
    expect(alerts).toContain('AdhanAlarmService.stop(id.hashCode())');
    const taps = kt('alerts/AlertTaps.kt');
    expect(taps).toMatch(/if \(kind == AlertEvents\.DISMISSED\) \{\s+AdhanAlarmService\.stop\(id\)/);
    expect(taps).toContain('if (!button && android?.getBoolean("autoCancel") == true) AdhanAlarmService.stop(id)');
    expect(kt('PrayerAlarmActivity.kt')).toContain('AdhanAlarmService.stop(id.hashCode())');
  });

  it('has a Stop button where the alert cannot be swiped away', () => {
    expect(alerts).toMatch(/channel != null && Build\.VERSION\.SDK_INT < 33[\s\S]{0,200}?AlertTaps\.swipedAway\(context, n\)/);
  });
});
