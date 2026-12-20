/**
 * "Keep the adhan playing" (Android, off by default — `keepAdhan.ts`).
 *
 * On Android the adhan is the alert's own sound, and Log prayer and Snooze
 * took the alert away, stopping the adhan mid-call (reported from a Pixel 7
 * Pro, Dec 2026). With the setting on, the alert is left exactly as it is —
 * not even posted again, which on the emulator stopped the sound too — and
 * the prayer is logged, or the re-fire placed, all the same; off, nothing
 * changes. What is held here:
 *   - which alerts are marked when scheduled, and only on Android;
 *   - Log prayer, Snooze, and the alarm screen's buttons, kept and not;
 *   - the alarm screen closing without cancelling the alert.
 */
import { readFileSync } from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import notifee from '../src/native/Alerts';

const mockStore = new Map<string, string>();
jest.mock('../src/storage/durableWrite', () => ({
  onDurableWrite: jest.fn(() => () => {}),
  durableEncryptedGet: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  durableEncryptedSet: jest.fn(async (k: string, v: string) => {
    mockStore.set(k, v);
  }),
}));
jest.mock('../src/native/CustomAdhan', () => ({
  ...jest.requireActual('../src/native/CustomAdhan'),
  ensureAlarmAdhanChannel: jest.fn((id: string) => Promise.resolve(id)),
}));

import { keepsAdhan } from '../src/notifications/keepAdhan';
import { handlePrayerLogEvent } from '../src/notifications/prayerLogAction';
import { prayerAlarmActionTask } from '../src/notifications/prayerAlarmTask';
import { _handleAdhanActionForTests } from '../src/notifications/adhanSafetyControls';
import { ADHAN_ACTION_SNOOZE, ADHAN_ACTION_STOP } from '../src/notifications/adhanActionIds';
import { JOURNAL_KEY } from '../src/practice/practiceStore';
import { coerceJournalEntries, getEntryStatus } from '../src/journal/journal';
import { syncPrayerNotifications } from '../src/notifications/prayerNotifications';
import type { TimingsMap } from '../src/types/prayer';

const ORIGINAL_OS = Platform.OS;
const os = (v: string) => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => v });

const NOW = new Date(2026, 11, 20, 18, 0, 0).getTime();
const RANG = NOW - 60_000; // the adhan began a minute ago
const ID = `pt-${RANG}-Maghrib`;
const CHANNEL = 'prayer-times-adhan-makkah';

/** The prayer's alert as Android shows it: kept or not. */
const alert = (keep: boolean, extra: Record<string, unknown> = {}) => ({
  id: ID,
  title: 'Maghrib',
  body: "It's time for Maghrib",
  data: {
    kind: 'prayer_time',
    usesAdhan: '1',
    prayer: 'Maghrib',
    targetDate: '2026-12-20',
    deadline: String(NOW + 90 * 60_000),
    ...(keep ? { keep: '1' } : {}),
  },
  android: {
    channelId: CHANNEL,
    smallIcon: 'ic_stat_prayer',
    fullScreenAction: { id: 'default', launchActivity: 'com.prayer_times.PrayerAlarmActivity' },
    actions: [{ title: 'Snooze', pressAction: { id: ADHAN_ACTION_SNOOZE } }],
    timeoutAfter: 3_600_000,
  },
  ...extra,
});

const display = notifee.displayNotification as jest.Mock;
const cancel = notifee.cancelNotification as jest.Mock;

beforeEach(async () => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  jest.clearAllMocks();
  mockStore.clear();
  await AsyncStorage.clear();
  os('android');
});
afterEach(() => jest.useRealTimers());
afterAll(() => os(ORIGINAL_OS));

describe('which alerts keep their adhan', () => {
  it('a kept adhan alert on Android, and nothing else', () => {
    expect(keepsAdhan(alert(true) as never)).toBe(true);
    expect(keepsAdhan(alert(false) as never)).toBe(false);
    expect(keepsAdhan({ ...alert(true), data: { ...alert(true).data, usesAdhan: '0' } } as never)).toBe(false);
    os('ios');
    expect(keepsAdhan(alert(true) as never)).toBe(false);
  });

});

const press = (actionId: string, notification: unknown, input?: string) => ({
  type: 2,
  detail: { pressAction: { id: actionId }, notification, ...(input ? { input } : {}) },
});
const logged = () => {
  const raw = mockStore.get(JOURNAL_KEY);
  return getEntryStatus(raw ? coerceJournalEntries(JSON.parse(raw)) : [], '2026-12-20', 'Maghrib');
};

describe('Log prayer on the alert', () => {
  it('kept: logs the prayer, and leaves the alert exactly as it is, its adhan playing', async () => {
    await handlePrayerLogEvent(press('journal-log-prayer:Maghrib', alert(true)) as never);
    expect(logged()).toBe('on-time');
    expect(cancel).not.toHaveBeenCalled();
    // Not posted again either: on Android an update to a sounding alert stops it.
    expect(display).not.toHaveBeenCalled();
  });

  it('not kept: logs, and takes the alert away, as it always did', async () => {
    await handlePrayerLogEvent(press('journal-log-prayer:Maghrib', alert(false)) as never);
    expect(logged()).toBe('on-time');
    expect(cancel).toHaveBeenCalledWith(ID);
  });
});

describe('Snooze on the alert', () => {
  it('kept: the re-fire is placed and the alert is left as it is', async () => {
    await _handleAdhanActionForTests(press(ADHAN_ACTION_SNOOZE, alert(true), '10') as never, true);
    expect(notifee.createTriggerNotification).toHaveBeenCalled();
    expect(cancel).not.toHaveBeenCalled();
    expect(display).not.toHaveBeenCalled();
  });

  it('not kept: the alert goes once the re-fire is placed', async () => {
    await _handleAdhanActionForTests(press(ADHAN_ACTION_SNOOZE, alert(false), '10') as never, true);
    expect(notifee.createTriggerNotification).toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledWith(ID);
  });

  it('Stop on a kept alert still stops it', async () => {
    await _handleAdhanActionForTests(press(ADHAN_ACTION_STOP, alert(true)) as never, true);
    expect(cancel).toHaveBeenCalledWith(ID);
  });
});

describe('the alarm screen', () => {
  it('kept: its Snooze places the re-fire and leaves the alert — the screen only closed', async () => {
    const a = alert(true);
    await prayerAlarmActionTask({
      action: 'snooze',
      minutes: 10,
      id: ID,
      title: a.title,
      body: a.body,
      channelId: CHANNEL,
      data: { ...a.data, fsKeep: '1' },
    });
    expect(notifee.createTriggerNotification).toHaveBeenCalled();
    expect(cancel).not.toHaveBeenCalled();
  });

  it('kept: its Log logs the prayer and leaves the alert', async () => {
    const a = alert(true);
    await prayerAlarmActionTask({ action: 'log', id: ID, title: a.title, channelId: CHANNEL, data: { ...a.data, fsKeep: '1' } });
    expect(logged()).toBe('on-time');
    expect(cancel).not.toHaveBeenCalled();
  });

  it('closes without cancelling the alert only when it keeps its adhan (native)', () => {
    const kt = readFileSync(
      path.join(__dirname, '..', 'android/app/src/main/java/com/prayer_times/PrayerAlarmActivity.kt'),
      'utf8',
    );
    expect(kt).toContain('if (data.getString("fsKeep") == "1") finish() else stop()');
  });
});

describe('scheduling', () => {
  const today: TimingsMap = { Fajr: '05:00', Sunrise: '07:00', Dhuhr: '12:00', Asr: '13:30', Maghrib: '19:00', Isha: '20:30' };
  const sync = (extra: Record<string, unknown>) =>
    syncPrayerNotifications({
      enabled: true,
      prePrayerReminderMinutes: 0,
      notificationSound: 'adhan_makkah',
      today,
      tomorrow: today,
      baseDate: new Date(NOW),
      ...extra,
    } as never);
  const maghrib = () =>
    (notifee.createTriggerNotification as jest.Mock).mock.calls
      .map(c => c[0])
      .find(n => !String(n.id).includes('pre-') && String(n.id).endsWith('-Maghrib'));

  it('marks the adhan\'s alert, and lets a tap leave it, with the setting on', async () => {
    await sync({ adhanKeepsPlaying: true });
    expect(maghrib().data.keep).toBe('1');
    expect(maghrib().android.autoCancel).toBe(false);
  });

  it('changes nothing with it off', async () => {
    await sync({});
    expect(maghrib().data.keep).toBeUndefined();
    expect(maghrib().android.autoCancel).toBeUndefined();
  });

  it('marks nothing on iOS', async () => {
    os('ios');
    await sync({ adhanKeepsPlaying: true });
    expect(maghrib().data.keep).toBeUndefined();
  });
});
