/**
 * Android's prayer alerts, made fourteen days ahead (notifications/alertPlan.ts):
 * four days are registered as before, the rest are left with the native side
 * whole, none is in both or in neither, and the days end before a Ramadan
 * notice. What the native side does with them: AlertPlanTest.kt.
 */
import { Platform } from 'react-native';

const mockSave = jest.fn(async (_plan: { registeredUntil: number; alerts: Array<{ at: number; notification: { id: string; android: { channelId: string } }; trigger: { timestamp: number } }> } | null) => {});
let mockKeeps = true;
jest.mock('../src/native/PrayerAlarms', () => ({
  ...jest.requireActual('../src/native/PrayerAlarms'),
  keepsAlertPlan: () => mockKeeps,
  saveAlertPlan: (p: never) => mockSave(p),
}));
jest.mock('../src/native/Alerts', () => {
  // The validators ask which system they are on as they load.
  Object.defineProperty(require('react-native').Platform, 'OS', { value: 'android', configurable: true });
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
const day = (i: number) => ({ Fajr: `05:${10 + i}`, Dhuhr: '12:10', Asr: '15:00', Maghrib: '18:00', Isha: '19:30' });
const mockDays = Array.from({ length: 30 }, (_, i) => day(i));
let mockSettings: Record<string, unknown> = {};
jest.mock('../src/notifications/afterUpdate', () => ({
  alertWindowFromStorage: async () => ({ settings: mockSettings, alertWeek: mockDays, windowWeek: mockDays }),
}));

import notifee from '../src/native/Alerts';
import { syncPrayerNotifications } from '../src/notifications/prayerNotifications';
import { daysBeforeRamadanNotice } from '../src/notifications/daysBeforeRamadanNotice';

const OFF = {
  ramadanConfirmEdges: true, hijriUserMonthStarts: [], ramadanAskNotify: false, ramadanFastLogAlert: false,
  ramadanSuhoorAlert: false, ramadanSuhoorLeadMinutes: 45, ramadanOddNightAlert: false, fastMakeUpReminder: false, fastingReminderHour: 9,
} as never as Parameters<typeof daysBeforeRamadanNotice>[0];
const NOW = new Date(2026, 9, 5, 0, 30);
const create = notifee.createTriggerNotification as jest.Mock;
const sync = (extra: object = {}) =>
  syncPrayerNotifications({
    enabled: true, prePrayerReminderMinutes: 10, notificationSound: 'default',
    today: mockDays[0], tomorrow: mockDays[1], week: mockDays.slice(0, 7), windowWeek: mockDays.slice(0, 7), baseDate: NOW, prayed: () => false, ...extra,
  } as Parameters<typeof syncPrayerNotifications>[0]);
const dayOf = (ms: number) => Math.floor((new Date(ms).setHours(0, 0, 0, 0) - new Date(2026, 9, 5).getTime()) / 86_400_000 + 0.5);
const registeredTimes = () => create.mock.calls.map(c => c[1].timestamp as number);

const os = Platform.OS;
beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  mockKeeps = true;
  mockSettings = { ...OFF };
  create.mockClear();
  mockSave.mockClear();
});
afterEach(() => {
  jest.useRealTimers();
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
});

it('four days are registered and ten more kept, each alert in one of the two', async () => {
  await sync();
  const plan = mockSave.mock.calls.at(-1)![0]!;
  expect(Math.max(...registeredTimes())).toBeLessThanOrEqual(plan.registeredUntil);
  expect(Math.min(...plan.alerts.map(a => a.at))).toBeGreaterThan(plan.registeredUntil);
  // Five prayers and a reminder before each.
  const perDay = new Map<number, number>();
  for (const t of [...registeredTimes(), ...plan.alerts.map(a => a.at)]) perDay.set(dayOf(t), (perDay.get(dayOf(t)) ?? 0) + 1);
  expect([...perDay.entries()].sort((a, b) => a[0] - b[0])).toEqual(Array.from({ length: 14 }, (_, i) => [i, 10]));
  expect(new Set(registeredTimes().map(dayOf))).toEqual(new Set([0, 1, 2, 3]));
  for (const a of plan.alerts) {
    expect(a.trigger.timestamp).toBe(a.at);
    expect(a.notification.android.channelId).toBeTruthy();
  }
});

it('a build that cannot keep them writes four days, as before', async () => {
  mockKeeps = false;
  await sync();
  expect(new Set(registeredTimes().map(dayOf))).toEqual(new Set([0, 1, 2, 3]));
  expect(mockSave).not.toHaveBeenCalled();
});

it('days that cannot be read from the phone: four, and nothing kept', async () => {
  await sync({ today: { ...mockDays[0], Fajr: '04:00' }, week: [{ ...mockDays[0], Fajr: '04:00' }, ...mockDays.slice(1, 7)] });
  expect(new Set(registeredTimes().map(dayOf))).toEqual(new Set([0, 1, 2, 3]));
  expect(mockSave).toHaveBeenLastCalledWith(null);
});

it('alerts off: what was kept is forgotten', async () => {
  await sync({ enabled: false });
  expect(mockSave).toHaveBeenCalledWith(null);
});

it('the days end before a Ramadan notice, and not at all with those off', () => {
  // 1 Ramadan 1448 is 7 February 2027 in the arithmetic calendar.
  const base = new Date(2027, 1, 1);
  const days = mockDays.slice(0, 14);
  expect(daysBeforeRamadanNotice(OFF, days, base)).toBe(14);
  const asked = daysBeforeRamadanNotice({ ...OFF, ramadanAskNotify: true }, days, base);
  expect(asked).toBeGreaterThan(3);
  expect(asked).toBeLessThan(9);
  expect(daysBeforeRamadanNotice({ ...OFF, ramadanFastLogAlert: true, ramadanSuhoorAlert: true, ramadanConfirmEdges: false }, days, base)).toBe(6);
  // Ninety days before it there is nothing to say.
  expect(daysBeforeRamadanNotice({ ...OFF, ramadanAskNotify: true, ramadanFastLogAlert: true }, days, new Date(2026, 9, 5))).toBe(14);
});
