/**
 * The alerts of days the app has not made (notifications/furtherAlerts.ts):
 * what the plan tells the native side is, filled in with those days' times,
 * what the app itself makes of them when it is opened then.
 *
 * contract-tests/alerts/further.json has a place for each kind of method, in
 * its own time zone, for Kotlin and Swift to make the same alerts from
 * (FurtherAlertsTest.kt, contract-tests/swift-further). The suite answers for
 * the zone it is run in; all of them anew, after a change to the alerts:
 *
 *   for z in Europe/Stockholm Europe/Oslo Africa/Casablanca Asia/Amman Asia/Jakarta Africa/Cairo Europe/Sofia Asia/Riyadh; do
 *     TZ=$z MIHRAB_WRITE_FURTHER=1 npx jest furtherAlerts; done
 */
import fs from 'fs';
import path from 'path';
import { Platform } from 'react-native';

type Plan = { alerts: Alert[]; further: import('../src/notifications/furtherAlerts').FurtherAlerts | null };
type Alert = { at: number; notification: Record<string, never> & { id: string }; trigger: { timestamp: number } };
const mockSave = jest.fn(async (_plan: Plan | null) => {});
jest.mock('../src/native/PrayerAlarms', () => ({
  ...jest.requireActual('../src/native/PrayerAlarms'),
  keepsAlertPlan: () => true,
  saveAlertPlan: (p: never) => mockSave(p),
}));
jest.mock('../src/native/notifee/utils', () => {
  const { Platform: p } = require('react-native');
  const real = jest.requireActual('../src/native/notifee/utils');
  return Object.defineProperties({ ...real }, { isAndroid: { get: () => p.OS === 'android' }, isIOS: { get: () => p.OS === 'ios' } });
});
jest.mock('../src/native/Alerts', () => {
  const trigger = jest.requireActual('../src/native/notifee/validators/validateTrigger').default;
  const notification = jest.requireActual('../src/native/notifee/validators/validateNotification').default;
  const done = jest.fn(() => Promise.resolve());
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
      createTriggerNotification: done, cancelTriggerNotification: done, cancelDisplayedNotification: done, createChannel: done, deleteChannel: done,
      getChannel: jest.fn(() => Promise.resolve({})),
      getDisplayedNotifications: jest.fn(() => Promise.resolve([])),
      getNotificationSettings: jest.fn(() => Promise.resolve({ android: { alarm: 1 }, authorizationStatus: 1 })),
      getTriggerNotifications: jest.fn(() => Promise.resolve([])),
      getTriggerNotificationIds: jest.fn(() => Promise.resolve([])),
    },
  };
});
let mockWindow: object;
let mockNight = false;
let mockSunrise = false;
jest.mock('../src/notifications/afterUpdate', () => ({ alertWindowFromStorage: async () => mockWindow }));

import { alertOf } from '../src/notifications/alertPattern';
import { patternDays } from '../src/notifications/furtherAlerts';
import { syncPrayerNotifications } from '../src/notifications/prayerNotifications';
import { getDatasetPrayerDayOrNull } from '../src/prayer/preparedTimetables';
import { getEffectiveDataProvider } from '../src/settings/effectiveProvider';
import { hydrateMethodPackUse } from '../src/providers/methodPackUse';
import { addDays } from '../src/utils/prayerTimes';
import type { TimingsMap } from '../src/types/prayer';

const FILE = path.join(__dirname, '../contract-tests/alerts/further.json');
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
/** Days made by the app, and days after them. The clocks of Europe change between the two. */
const PLACES: Record<string, { lat: number; lon: number; authority: string; from: string }> = {
  'Europe/Stockholm': { lat: 59.33, lon: 18.06, authority: 'sweden', from: '2027-02-24' },
  'Europe/Oslo': { lat: 59.91, lon: 10.75, authority: 'norway', from: '2027-02-24' },
  'Africa/Casablanca': { lat: 33.57, lon: -7.59, authority: 'morocco', from: '2026-11-20' },
  'Asia/Amman': { lat: 31.95, lon: 35.92, authority: 'jordan', from: '2026-10-18' },
  'Asia/Jakarta': { lat: -6.2, lon: 106.82, authority: 'indonesia', from: '2026-12-10' },
  'Africa/Cairo': { lat: 30.04, lon: 31.24, authority: 'egypt', from: '2026-10-18' },
  'Europe/Sofia': { lat: 42.7, lon: 23.32, authority: 'bulgaria', from: '2027-02-24' },
  'Asia/Riyadh': { lat: 24.69, lon: 46.72, authority: 'saudi', from: '2027-05-10' },
};
const place = PLACES[ZONE];
const os = Platform.OS;
const RAMADAN_OFF = {
  ramadanConfirmEdges: true, hijriUserMonthStarts: [], ramadanAskNotify: false, ramadanFastLogAlert: false,
  ramadanSuhoorAlert: false, ramadanSuhoorLeadMinutes: 45, ramadanOddNightAlert: false, fastMakeUpReminder: false, fastingReminderHour: 9,
};

/** An alert in one line: all of it a reader sees or a tap is read by. */
type Fields = { title?: string; subtitle?: string; body?: string; data?: Record<string, string>; android?: { timeoutAfter?: number; timestamp?: number; style?: { text: string }; actions?: Array<{ title: string; input?: { choices: string[] } }>; channelId: string }; ios?: object };
export const line = (a: Alert): string => {
  const n = a.notification as Fields & { id: string };
  const data = Object.entries(n.data ?? {}).filter(([k]) => k !== 'coveredUntil').sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, v]) => `${k}=${v}`);
  return [a.at, a.trigger.timestamp, n.id, n.title, n.subtitle, n.body, n.android?.timestamp, n.android?.timeoutAfter, n.android?.style?.text, n.android?.actions?.map(x => [x.title, ...(x.input?.choices ?? [])].join(',')).join(';'), ...data].map(x => x ?? '').join('|');
};

async function made(system: 'android' | 'ios', base: Date, extra: object): Promise<{ plan: Plan; week: TimingsMap[] }> {
  Object.defineProperty(Platform, 'OS', { value: system, configurable: true });
  const now = new Date(base.getTime() + 30 * 60_000);
  jest.setSystemTime(now);
  const coords = { latitude: place.lat, longitude: place.lon };
  const source = { provider: getEffectiveDataProvider(true, 'aladhan', coords, 'auto'), ...coords, calculationMethod: 'auto' as const, school: 0 as const };
  const week: TimingsMap[] = [];
  for (let i = 0; i < 30; i++) week.push((await getDatasetPrayerDayOrNull({ ...source, date: addDays(base, i) }))!.timings);
  const alertWeek = week.map(({ Sunrise, ...rest }) => (mockSunrise ? { Sunrise, ...rest } : rest)).map(d => (mockNight ? { ...d, Lastthird: '02:10' } : d));
  mockWindow = { settings: RAMADAN_OFF, alertWeek, windowWeek: week, source };
  mockSave.mockClear();
  await syncPrayerNotifications({
    enabled: true, today: alertWeek[0], tomorrow: alertWeek[1], week: alertWeek.slice(0, 7), windowWeek: week.slice(0, 7), baseDate: base, prayed: () => false, ...extra,
  } as never as Parameters<typeof syncPrayerNotifications>[0]);
  return { plan: mockSave.mock.calls[mockSave.mock.calls.length - 1][0]!, week };
}

const KINDS: Array<[string, 'android' | 'ios', object]> = [
  ['a plain alert, on Android', 'android', { notificationSound: 'default', prePrayerReminderMinutes: 0 }],
  ['the adhan over the whole screen, with a reminder, on a 12-hour clock', 'android', { notificationSound: 'adhan_makkah', prayerAlertFullScreen: true, adhanKeepsPlaying: true, prePrayerReminderMinutes: 15, hour12: true }],
  ['the adhan with a reminder, on an iPhone', 'ios', { notificationSound: 'adhan_makkah', prePrayerReminderMinutes: 10 }],
];

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  await hydrateMethodPackUse();
});
afterEach(() => {
  jest.useRealTimers();
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
});

(place ? it : it.skip)('the days after the plan’s are what the app makes of them', async () => {
  const [y, m, d] = place.from.split('-').map(Number);
  const base = new Date(y, m - 1, d);
  const cases = [];
  for (const [kind, system, extra] of KINDS) {
    const { plan } = await made(system, base, extra);
    const { further } = plan;
    expect(further?.place.authority).toBe(place.authority);
    const held = system === 'ios' ? 30 : 14;
    expect(further!.days).toHaveLength(10);
    // Opened two days before the last one made: what the app then writes for those after it.
    const later = addDays(base, held - 6);
    const { plan: truth, week } = await made(system, later, extra);
    const days = patternDays(week, later)!;
    const all = [];
    for (let i = 6; i < 13; i++) {
      const start = addDays(later, i).getTime(), end = addDays(later, i + 1).getTime();
      const want = truth.alerts.filter(a => a.at >= start && a.at < end).map(line).sort();
      const got = further!.pattern.map(p => line(alertOf(p, days, i, further!.clock, further!.snoozes.lengths) as Alert)).sort();
      expect(got).toEqual(want);
      expect(want.length).toBeGreaterThanOrEqual(5);
      all.push(...want);
    }
    cases.push({ kind, further, days: 7, alerts: all });
  }
  const file: Record<string, unknown> = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
  if (process.env.MIHRAB_WRITE_FURTHER) {
    file[ZONE] = cases;
    const rows = Object.entries(file).sort(([a], [b]) => (a < b ? -1 : 1)).map(([zone, of]) => `${JSON.stringify(zone)}: [\n${(of as object[]).map(c => JSON.stringify(c)).join(',\n')}\n]`);
    fs.writeFileSync(FILE, `{\n${rows.join(',\n')}\n}\n`);
  }
  // The corrections in force are renewed by themselves (methods-sync.yml); the file has those it was written with.
  const asWritten = (c: unknown) => JSON.parse(JSON.stringify(c, (k, v) => (k === 'corrections' || k === 'to' && !Array.isArray(v) ? undefined : v)));
  expect(asWritten(cases)).toEqual(asWritten(file[ZONE]));
});

// In midwinter Fajr is at the same minute for days on end: an Isha's "Next: Fajr at 06:04" is tomorrow's, not this morning's.
(place === PLACES['Europe/Stockholm'] ? it : it.skip)('a pattern in every month of the year, with an alert at sunrise', async () => {
  mockSunrise = true;
  const none = [];
  for (let m = 0; m < 12; m++) {
    for (const day of [3, 17]) {
      const { plan } = await made('android', new Date(2027, m, day), { notificationSound: 'adhan_makkah', prePrayerReminderMinutes: 0, hour12: true, alertModes: { Sunrise: 'bell' } });
      if (!plan.further) none.push(`${m + 1}-${day}`);
    }
  }
  mockSunrise = false;
  expect(none).toEqual([]);
});

// A write from storage (after an update, after a move with the app closed) hands over every day at once.
(place ? it : it.skip)('the plan is the same handed a week or every day the phone holds', async () => {
  const [y, m, d] = place.from.split('-').map(Number);
  const base = new Date(y, m - 1, d);
  for (const [, system, extra] of KINDS) {
    const { plan, week } = await made(system, base, extra);
    const { plan: whole } = await made(system, base, { ...extra, week: week.map(({ Sunrise: _, ...rest }) => rest), windowWeek: week });
    expect(whole.further?.place.authority).toBe(place.authority);
    expect(whole).toEqual(plan);
  }
});

describe('no pattern where one day is not like another', () => {
  const sweden = PLACES['Europe/Stockholm'];
  (place === sweden ? it : it.skip)('a prayer already logged on one of them, a night mark', async () => {
    const base = new Date(2027, 1, 24);
    const plain = { notificationSound: 'default', prePrayerReminderMinutes: 10 };
    expect((await made('android', base, plain)).plan.further).not.toBeNull();
    expect((await made('android', base, { ...plain, prayed: (day: string) => day === '2027-03-03' })).plan.further).toBeNull();
    mockNight = true;
    expect((await made('android', base, plain)).plan.further).toBeNull();
    mockNight = false;
  });
});
