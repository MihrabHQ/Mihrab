/**
 * Notifications as the app hands them to the engine that shows them, kept in
 * contract-tests/alerts/posted.json for Android's two engines to be compared on
 * (OwnAlertsTest.kt), and in posted-ios.json for the iPhone's (contract-tests/swift-alerts). Changed the app? `MIHRAB_WRITE_POSTED=1 npx jest alertsPosted`.
 */
import fs from 'fs';
import path from 'path';
import { Platform } from 'react-native';

jest.mock('../src/native/PrayerAlarms', () => ({ ...jest.requireActual('../src/native/PrayerAlarms'), keepsAlertPlan: () => false }));
// The validators ask which system they are on as they load: here, each time.
jest.mock('../src/native/notifee/utils', () => {
  const { Platform: p } = require('react-native');
  const real = jest.requireActual('../src/native/notifee/utils');
  return Object.defineProperties({ ...real }, { isAndroid: { get: () => p.OS === 'android' }, isIOS: { get: () => p.OS === 'ios' } });
});
jest.mock('../src/native/Alerts', () => {
  const trigger = jest.requireActual('../src/native/notifee/validators/validateTrigger').default;
  const notification = jest.requireActual('../src/native/notifee/validators/validateNotification').default;
  return {
    __esModule: true,
    TriggerType: { TIMESTAMP: 0, INTERVAL: 1 },
    AndroidStyle: { BIGTEXT: 1 },
    AndroidCategory: { ALARM: 'alarm', REMINDER: 'reminder' },
    AndroidVisibility: { PUBLIC: 1 },
    AndroidImportance: { DEFAULT: 3, HIGH: 4 },
    AndroidNotificationSetting: { DISABLED: 0, ENABLED: 1 },
    AlarmType: { SET_EXACT_AND_ALLOW_WHILE_IDLE: 3, SET_AND_ALLOW_WHILE_IDLE: 1 },
    AuthorizationStatus: { DENIED: 0, AUTHORIZED: 1, PROVISIONAL: 2 },
    asPosted: (n: object, t: object) => ({ notification: notification(n), trigger: trigger(t) }),
    default: {
      createTriggerNotification: jest.fn(() => Promise.resolve()),
      cancelTriggerNotification: jest.fn(() => Promise.resolve()),
      cancelDisplayedNotification: jest.fn(() => Promise.resolve()),
      createChannel: jest.fn(() => Promise.resolve()),
      deleteChannel: jest.fn(() => Promise.resolve()),
      getChannel: jest.fn(() => Promise.resolve({})),
      getDisplayedNotifications: jest.fn(() => Promise.resolve([])),
      getNotificationSettings: jest.fn(() => Promise.resolve({ android: { alarm: 1 }, authorizationStatus: 1 })),
      getTriggerNotifications: jest.fn(() => Promise.resolve([])),
      getTriggerNotificationIds: jest.fn(() => Promise.resolve([])),
    },
  };
});

import notifee from '../src/native/Alerts';
import { syncPrayerNotifications } from '../src/notifications/prayerNotifications';
import validateNotification from '../src/native/notifee/validators/validateNotification';
import validateTrigger from '../src/native/notifee/validators/validateTrigger';

const FILES = { android: '../contract-tests/alerts/posted.json', ios: '../contract-tests/alerts/posted-ios.json' };
const NOW = new Date(2026, 9, 5, 0, 30);
const DAY = { Fajr: '05:10', Sunrise: '06:50', Dhuhr: '12:10', Asr: '15:00', Maghrib: '18:00', Isha: '19:30' };
const os = Platform.OS;
beforeAll(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
});
afterAll(() => {
  jest.useRealTimers();
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
});

// Its moments are UTC's: the suite is run in other zones too.
(new Date(2026, 9, 5).getTimezoneOffset() === 0 ? it : it.skip).each(['android', 'ios'] as const)('the sample is what the app posts: %s', async system => {
  Object.defineProperty(Platform, 'OS', { value: system, configurable: true });
  const FILE = path.join(__dirname, FILES[system]);
  const create = notifee.createTriggerNotification as jest.Mock;
  const out: object[] = [];
  const kinds: object[] = [
    { notificationSound: 'default' },
    { notificationSound: 'adhan_makkah', prayerAlertFullScreen: true, adhanKeepsPlaying: true, tinted: true, accentColor: '#1d6b52', journalLogActionEnabled: true },
    { notificationSound: 'adhan_makkah', adhanUsesAlarmStream: true, hour12: true },
  ];
  for (const [i, extra] of kinds.entries()) {
    create.mockClear();
    await syncPrayerNotifications({
      enabled: true, prePrayerReminderMinutes: 10, today: DAY, baseDate: NOW, prayed: () => false,
      iqamahMinutes: { Fajr: 20, Dhuhr: 10, Asr: 10, Maghrib: 5, Isha: 10 }, ...extra,
    } as unknown as Parameters<typeof syncPrayerNotifications>[0]);
    for (const [n, t] of create.mock.calls) {
      out.push({ notification: { ...validateNotification(n), id: `${i}-${n.id}` }, trigger: validateTrigger(t) });
    }
  }
  // A download's: ongoing, with its progress, held by the service.
  out.push({
    notification: validateNotification({
      id: 'download', title: 'Quran', body: '12 of 604',
      android: { channelId: 'downloads', smallIcon: 'ic_stat_prayer', ongoing: true, onlyAlertOnce: true, progress: { max: 604, current: 12 }, pressAction: { id: 'default' } },
    }),
  });
  const text = `${JSON.stringify(out, null, 1)}\n`;
  if (process.env.MIHRAB_WRITE_POSTED) {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, text);
  }
  expect(out.length).toBeGreaterThan(30);
  expect(JSON.parse(text)).toEqual(JSON.parse(fs.readFileSync(FILE, 'utf8')));
});
