/**
 * An iPhone's prayer alerts, a month ahead (notifications/alertPlan.ts).
 *
 *   1. The rules, against the cases the Swift side answers too
 *      (contract-tests/alert-plan.json; scripts/contract-test-native.sh).
 *   2. The scheduler on an iPhone: as many alerts registered as fit, the
 *      whole month left with the native side, the last alert set.
 *   3. Android on a build that keeps none: four days, no plan (alertPlanAndroid.test.ts has the rest).
 */
import fs from 'fs';
import path from 'path';
import { Platform } from 'react-native';
import notifee from '../src/native/Alerts';
import {
  ALERT_DAYS,
  COVERAGE_NOTICE_ID,
  IOS_PENDING_LIMIT,
  alertBudget,
  noticeTimeFor,
  registeredUntil,
} from '../src/notifications/alertPlan';
import { syncPrayerNotifications } from '../src/notifications/prayerNotifications';
import { saveAlertPlan } from '../src/native/PrayerAlarms';

jest.mock('../src/native/PrayerAlarms', () => ({
  prayerAlarmAccess: jest.fn(() => Promise.resolve('unavailable')),
  schedulePrayerAlarms: jest.fn(() => Promise.resolve(0)),
  clearPrayerAlarms: jest.fn(() => Promise.resolve()),
  saveAlertPlan: jest.fn(() => Promise.resolve()),
  keepsAlertPlan: () => false,
}));
jest.mock('../src/native/Alerts', () => {
  const real = jest.requireActual('../src/native/notifee/validators/validateTrigger');
  return {
    __esModule: true,
    TriggerType: { TIMESTAMP: 0, INTERVAL: 1 },
    AndroidStyle: { BIGTEXT: 0 },
    AndroidCategory: { ALARM: 'alarm', REMINDER: 'reminder' },
    AndroidVisibility: { PUBLIC: 1 },
    AndroidImportance: { DEFAULT: 3, HIGH: 4 },
    AndroidNotificationSetting: { DISABLED: 0, ENABLED: 1 },
    AlarmType: { SET_EXACT_AND_ALLOW_WHILE_IDLE: 3, SET_AND_ALLOW_WHILE_IDLE: 1 },
    AuthorizationStatus: { DENIED: 0, AUTHORIZED: 1, PROVISIONAL: 2 },
    asPosted: (notification: object, trigger: never) => ({ notification, trigger: real.default(trigger) }),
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

type Case = Record<string, number | number[] | string | null>;
const cases = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../contract-tests/alert-plan.json'), 'utf8'),
) as Record<'budget' | 'registeredUntil' | 'notice', Case[]>;

describe('the rules, the same as the Swift side’s', () => {
  it('how many fit', () => {
    for (const c of cases.budget) expect(alertBudget(c.others as number)).toBe(c.want);
  });
  it('up to when', () => {
    for (const c of cases.registeredUntil)
      expect(registeredUntil(c.times as number[], c.budget as number)).toBe(c.want ?? Infinity);
  });
  it('when the last alert comes', () => {
    for (const c of cases.notice)
      expect(noticeTimeFor(c.last as number, c.offered as number[], c.now as number)).toBe(c.want);
  });
});

const day = { Fajr: '05:00', Sunrise: '06:30', Dhuhr: '12:00', Asr: '15:00', Maghrib: '18:00', Isha: '20:00' };
const prayers = { Fajr: day.Fajr, Dhuhr: day.Dhuhr, Asr: day.Asr, Maghrib: day.Maghrib, Isha: day.Isha };
const NOW = new Date(2026, 11, 24, 4, 0, 0);
const OS = Platform.OS;
const on = (os: string) => Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });

type Posted = [{ id: string; android?: object }, { timestamp: number }];
const posted = () => (notifee.createTriggerNotification as jest.Mock).mock.calls as Posted[];
const prayersPosted = () => posted().filter(([n]) => n.id.startsWith('pt-'));
type Plan = { alerts: Array<{ at: number; notification: { id: string; android?: object }; trigger: { repeatFrequency?: number } }>; noticeTimes: number[] };
const plan = () => (saveAlertPlan as jest.Mock).mock.calls.at(-1)?.[0] as Plan | null | undefined;

async function sync(days: number, over: Record<string, unknown> = {}) {
  await syncPrayerNotifications({
    enabled: true,
    prePrayerReminderMinutes: 0,
    notificationSound: 'default',
    today: prayers,
    tomorrow: prayers,
    week: Array.from({ length: days }, () => prayers),
    baseDate: new Date(2026, 11, 24),
    ...over,
  } as never);
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
  jest.clearAllMocks();
});
afterEach(() => jest.useRealTimers());
afterAll(() => on(OS));

describe('on an iPhone', () => {
  beforeEach(() => on('ios'));

  it('registers what fits, soonest first, and keeps the month', async () => {
    await sync(30);
    expect(prayersPosted()).toHaveLength(alertBudget(0)); // twelve days of five prayers
    expect(posted().length).toBeLessThanOrEqual(IOS_PENDING_LIMIT);
    expect(plan()!.alerts).toHaveLength(150);
    const ids = plan()!.alerts.map(a => a.notification.id);
    expect(new Set(ids).size).toBe(150);
    // the registered ones are the first of the plan, under the same ids
    const first = [...plan()!.alerts].sort((a, b) => a.at - b.at).slice(0, 60).map(a => a.notification.id);
    expect(prayersPosted().map(([n]) => n.id)).toEqual(first);
    // an alert is once: without this the engine reads "every hour"
    for (const a of plan()!.alerts) expect(a.trigger.repeatFrequency).toBe(-1);
    // and Android's half of it is not kept
    for (const a of plan()!.alerts) expect(a.notification.android).toBeUndefined();
  });

  it('leaves room for the reminders already waiting', async () => {
    (notifee.getTriggerNotificationIds as jest.Mock).mockResolvedValueOnce([
      ...Array.from({ length: 15 }, (_, i) => `dhikr-rem-${i}`), 'pt-1-Fajr', COVERAGE_NOTICE_ID,
    ]);
    await sync(30);
    expect(prayersPosted()).toHaveLength(45);
  });

  it('asks for the app before the alerts end, at half past twelve', async () => {
    await sync(30);
    const notice = posted().find(([n]) => n.id === COVERAGE_NOTICE_ID)!;
    const last = Math.max(...prayersPosted().map(([, t]) => t.timestamp));
    const at = new Date(notice[1].timestamp);
    expect([at.getHours(), at.getMinutes()]).toEqual([12, 30]);
    expect(last - at.getTime()).toBeGreaterThanOrEqual(12 * 3600_000);
    expect(last - at.getTime()).toBeLessThan(36 * 3600_000);
  });

  it('takes the last alert away once it has been answered', async () => {
    await sync(30);
    expect(notifee.cancelDisplayedNotification).toHaveBeenCalledWith(COVERAGE_NOTICE_ID);
  });

  it('alerts off: the plan and the last alert go too', async () => {
    await sync(30, { enabled: false });
    expect(plan()).toBeNull();
    expect(notifee.cancelTriggerNotification).toHaveBeenCalledWith(COVERAGE_NOTICE_ID);
  });

  it('a silenced prayer is nowhere in it', async () => {
    await sync(30, { alertModes: { Dhuhr: 'silent' } });
    expect(plan()!.alerts.some(a => a.notification.id.endsWith('-Dhuhr'))).toBe(false);
    expect(plan()!.alerts).toHaveLength(120);
  });
});

describe('on Android', () => {
  beforeEach(() => on('android'));
  it('is four days, and no plan', async () => {
    await sync(30);
    expect(prayersPosted()).toHaveLength(5 * ALERT_DAYS);
    expect(saveAlertPlan).not.toHaveBeenCalled();
    expect(posted().some(([n]) => n.id === COVERAGE_NOTICE_ID)).toBe(false);
  });
});
