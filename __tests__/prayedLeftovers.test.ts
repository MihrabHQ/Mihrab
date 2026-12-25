/**
 * A prayer logged as prayed takes with it what was still waiting for it
 * (`notifications/prayedLeftovers`, `notifications/prayedStore`): the
 * snoozed reminder, the iqamah's alert, the reminder before it, and the
 * quiet the phone is in for it. On by default, off by a switch.
 */
import fs from 'fs';
import path from 'path';
import { Platform } from 'react-native';
import notifee from '../src/native/Alerts';
import AsyncStorage from '../src/storage/appStorage';
import {
  clearLeftoversForPrayed,
  shownOwnAlertIds,
  ADHAN_MAY_STILL_SOUND_MS,
  leftoverAlertIds,
  silenceEndIfOn,
  SNOOZED_ALERT_ID_PREFIX,
  type LeftoverTimes,
} from '../src/notifications/prayedLeftovers';
import {
  isPrayedStatus,
  cardDayOfPrayerAt,
  NEVER_PRAYED,
  prayedAt,
  prayedFnFor,
  prayedInPrint,
  prayedOn,
  prayedPrint,
  ymdOf,
} from '../src/notifications/prayedStore';
import { buildSilenceWindows } from '../src/notifications/prayerSilence';
import { syncPrayerNotifications, iqamahAlertId } from '../src/notifications/prayerNotifications';
import { DEFAULT_PRAYER_SILENCE } from '../src/settings/prayerSilence';
import { DEFAULT_SETTINGS } from '../src/settings/types';
import { DEFAULT_IQAMAH_MINUTES } from '../src/prayer/iqamah';
import { LOG_TIMING_KEY } from '../src/journal/logTiming';
import { upsertEntry, type JournalEntry } from '../src/journal/journal';
import * as storage from '../src/settings/storage';
import * as silenceNative from '../src/native/PrayerSilence';
import type { TimingsMap } from '../src/types/prayer';

jest.mock('../src/native/CustomAdhan', () => ({
  ...jest.requireActual('../src/native/CustomAdhan'),
  ensureAlarmAdhanChannel: jest.fn((id: string) => Promise.resolve(id)),
}));

const src = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const at = (y: number, mo: number, d: number, h: number, mi: number) =>
  new Date(y, mo - 1, d, h, mi, 0, 0).getTime();
const DAY = '2026-12-18';
const times: LeftoverTimes = {
  reminderMinutes: 15,
  iqamahMinutes: DEFAULT_IQAMAH_MINUTES,
  iqamahAlertLeadMinutes: 5,
};
const journal = (rows: [string, string, string][]): JournalEntry[] =>
  rows.reduce<JournalEntry[]>(
    (all, [date, prayer, status]) =>
      upsertEntry(all, date, prayer as never, status as never, new Date(at(2026, 12, 18, 13, 0))),
    [],
  );

describe('what counts as prayed', () => {
  test('on time, late and made up are; missed and nothing are not', () => {
    expect(isPrayedStatus('on-time')).toBe(true);
    expect(isPrayedStatus('late')).toBe(true);
    expect(isPrayedStatus('qadha')).toBe(true);
    expect(isPrayedStatus('missed')).toBe(false);
    expect(isPrayedStatus(null)).toBe(false);
  });
  test('by day and by prayer', () => {
    const j = journal([[DAY, 'Dhuhr', 'on-time'], [DAY, 'Asr', 'missed'], ['2026-12-17', 'Isha', 'late']]);
    expect(prayedOn(j, DAY)).toEqual(['Dhuhr']);
    const prayed = prayedFnFor(j);
    expect(prayed(DAY, 'Dhuhr')).toBe(true);
    expect(prayed(DAY, 'Asr')).toBe(false);
    expect(prayed('2026-12-17', 'Isha')).toBe(true);
    expect(prayed(DAY, 'Sunrise')).toBe(false);
    expect(NEVER_PRAYED(DAY, 'Dhuhr')).toBe(false);
  });
  test('a log, a log taken back and the switch are each a different answer to write', () => {
    const now = new Date(at(2026, 12, 18, 13, 0));
    const none = prayedPrint(true, [], now);
    const one = prayedPrint(true, journal([[DAY, 'Dhuhr', 'on-time']]), now);
    expect(one).not.toBe(none);
    expect(prayedPrint(true, journal([[DAY, 'Dhuhr', 'missed']]), now)).toBe(none);
    expect(prayedPrint(false, journal([[DAY, 'Dhuhr', 'on-time']]), now)).toBe('off');
    // Yesterday's Isha is still ahead in the small hours.
    expect(prayedPrint(true, journal([['2026-12-17', 'Isha', 'on-time']]), now)).not.toBe(none);
    // A day the schedule does not cover is not part of it.
    expect(prayedPrint(true, journal([['2026-12-10', 'Isha', 'on-time']]), now)).toBe(none);
  });
});

describe('which alerts are left over', () => {
  const dhuhr = at(2026, 12, 18, 11, 40);
  const held = [
    // Dhuhr snoozed until 12:10, and tomorrow's by the same name.
    { id: `${SNOOZED_ALERT_ID_PREFIX}${at(2026, 12, 18, 12, 10)}`, data: { prayer: 'Dhuhr', targetDate: DAY } },
    { id: `${SNOOZED_ALERT_ID_PREFIX}${at(2026, 12, 19, 12, 10)}`, data: { prayer: 'Dhuhr', targetDate: '2026-12-19' } },
    { id: `${SNOOZED_ALERT_ID_PREFIX}${at(2026, 12, 18, 14, 0)}`, data: { prayer: 'Asr', targetDate: DAY } },
    // Dhuhr's iqamah (15 after the adhan), told 5 before: 11:50.
    { id: iqamahAlertId(dhuhr + 10 * 60_000, 'Dhuhr') },
    { id: iqamahAlertId(dhuhr + 10 * 60_000 + 86_400_000, 'Dhuhr') },
    { id: iqamahAlertId(at(2026, 12, 18, 13, 50), 'Asr') },
    // The reminders before: Dhuhr's at 11:25, tomorrow's, and Asr's.
    { id: `pt-pre-${dhuhr - 15 * 60_000}-Dhuhr` },
    { id: `pt-pre-${dhuhr - 15 * 60_000 + 86_400_000}-Dhuhr` },
    { id: `pt-pre-${at(2026, 12, 18, 13, 25)}-Asr` },
    // The prayer's own alerts, the second times, anything else: never.
    { id: `pt-${dhuhr}-Dhuhr`, data: { prayer: 'Dhuhr', targetDate: DAY } },
    { id: `pt-${at(2026, 12, 18, 13, 40)}-Asr`, data: { prayer: 'Asr', targetDate: DAY } },
    { id: `pt-daruri-${at(2026, 12, 18, 12, 30)}-Dhuhr` },
    { id: 'eod-2026-12-18' },
    {},
  ];
  test('only that prayer on that day: the snooze, the iqamah alert, the reminder before', () => {
    expect(leftoverAlertIds(held, DAY, ['Dhuhr'], times)).toEqual([held[0].id, held[3].id, held[6].id]);
  });
  test('two prayers logged together (joined on a journey)', () => {
    expect(leftoverAlertIds(held, DAY, ['Dhuhr', 'Asr'], times)).toEqual(
      [0, 2, 3, 5, 6, 8].map(i => held[i].id),
    );
  });
  test('nothing of another day, and nothing with no prayer asked about', () => {
    expect(leftoverAlertIds(held, '2026-12-17', ['Dhuhr'], times)).toEqual([]);
    expect(leftoverAlertIds(held, DAY, [], times)).toEqual([]);
    expect(leftoverAlertIds(held, DAY, ['Maghrib'], times)).toEqual([]);
  });
  test('the day is the prayer’s own, not the alert’s: across midnight', () => {
    // Isha at 23:50, iqamah 00:05 the next day, told at 00:00.
    const isha = at(2026, 12, 18, 23, 50);
    const iq = { id: iqamahAlertId(isha + 10 * 60_000, 'Isha') };
    expect(ymdOf(isha + 10 * 60_000)).toBe('2026-12-19');
    expect(leftoverAlertIds([iq], DAY, ['Isha'], times)).toEqual([iq.id]);
    expect(leftoverAlertIds([iq], '2026-12-19', ['Isha'], times)).toEqual([]);
    // A reminder at 23:55 for a 00:10 Fajr is tomorrow's Fajr.
    const pre = { id: `pt-pre-${at(2026, 12, 18, 23, 55)}-Fajr` };
    expect(leftoverAlertIds([pre], DAY, ['Fajr'], times)).toEqual([]);
    expect(leftoverAlertIds([pre], '2026-12-19', ['Fajr'], times)).toEqual([pre.id]);
  });
  test('the ids are the scheduler’s and the snooze’s own', () => {
    expect(src('src/notifications/notificationActions.ts')).toContain(
      `const SNOOZE_ID_PREFIX = '${SNOOZED_ALERT_ID_PREFIX}';`,
    );
    const sched = [src('src/notifications/prayerNotifications.ts'), src('src/notifications/prayerNotificationIds.ts'), src('src/notifications/prayerChannels.ts')].join('\n');
    expect(sched).toContain("const PRAYER_NOTIFICATION_ID_PREFIX = 'pt-';");
    expect(sched).toContain('`${PRAYER_NOTIFICATION_ID_PREFIX}pre-${e.at.getTime()}-${');
    expect(iqamahAlertId(5, 'Asr')).toBe('pt-iqamah-5-Asr');
  });
});

describe('an Isha past midnight, recorded on the card it closes', () => {
  // A northern summer: Isha at 00:20 on the 19th is the last row of the 18th.
  const isha = at(2026, 6, 19, 0, 20);
  const card = '2026-06-18';
  const instant = '2026-06-19';
  test('its day is its card’s; an evening Isha, a Fajr and a Dhuhr are on their own', () => {
    expect(cardDayOfPrayerAt('Isha', isha)).toBe(card);
    expect(cardDayOfPrayerAt('Isha', at(2026, 6, 18, 22, 40))).toBe(card);
    expect(cardDayOfPrayerAt('Fajr', at(2026, 6, 19, 2, 10))).toBe(instant);
    expect(cardDayOfPrayerAt('Dhuhr', at(2026, 6, 19, 12, 50))).toBe(instant);
    const logged = prayedFnFor(journal([[card, 'Isha', 'on-time']]));
    expect(prayedAt(logged, 'Isha', isha)).toBe(true);
    // Not the next night's, at 00:21 on the 20th (the 19th's card).
    expect(prayedAt(logged, 'Isha', at(2026, 6, 20, 0, 21))).toBe(false);
    expect(prayedAt(prayedFnFor(journal([[instant, 'Isha', 'on-time']])), 'Isha', isha)).toBe(false);
  });
  test('its leftovers go with the card’s day, and the next night’s stay', () => {
    const held = [
      // Snoozed at 00:25 until 00:55; its alert is stamped with the card's day.
      { id: `${SNOOZED_ALERT_ID_PREFIX}${at(2026, 6, 19, 0, 55)}`, data: { prayer: 'Isha', targetDate: card } },
      { id: iqamahAlertId(isha + 10 * 60_000, 'Isha') },
      { id: `pt-pre-${isha - 15 * 60_000}-Isha` },
      // The next night's.
      { id: iqamahAlertId(at(2026, 6, 20, 0, 31), 'Isha') },
      { id: `pt-pre-${at(2026, 6, 20, 0, 6)}-Isha` },
      { id: `${SNOOZED_ALERT_ID_PREFIX}${at(2026, 6, 20, 0, 55)}`, data: { prayer: 'Isha', targetDate: instant } },
    ];
    expect(leftoverAlertIds(held, card, ['Isha'], times)).toEqual([held[0].id, held[1].id, held[2].id]);
    expect(leftoverAlertIds(held, instant, ['Isha'], times)).toEqual([held[3].id, held[4].id, held[5].id]);
  });
  test('the alert is stamped with the card’s day, so "Log prayer" on it writes where the Log does', () => {
    const sched = [src('src/notifications/prayerNotifications.ts'), src('src/notifications/prayerNotificationIds.ts'), src('src/notifications/prayerChannels.ts')].join('\n');
    expect(sched).toContain('targetDate: cardDayOfPrayerAt(e.name, e.at.getTime()),');
    expect(src('src/notifications/adhanMute.ts')).toContain('targetDate: cardDayOfPrayerAt(name, epoch),');
  });
});

describe('a log that came another way', () => {
  test('the print names the days and prayers Today clears for', () => {
    const now = new Date(at(2026, 12, 18, 13, 0));
    const print = prayedPrint(true, journal([[DAY, 'Fajr', 'on-time'], [DAY, 'Dhuhr', 'late'], ['2026-12-17', 'Isha', 'qadha'], [DAY, 'Asr', 'missed']]), now);
    expect(prayedInPrint(print)).toEqual([
      { date: '2026-12-17', prayers: ['Isha'] },
      { date: DAY, prayers: ['Fajr', 'Dhuhr'] },
    ]);
    expect(prayedInPrint('off')).toEqual([]);
    expect(prayedInPrint('')).toEqual([]);
    expect(prayedInPrint(prayedPrint(true, [], now))).toEqual([]);
  });
  test('Today clears on a changed print, and the hero drops a prayed prayer’s iqamah wait', () => {
    const home = [src('src/screens/HomeScreen.tsx'), src('src/screens/home/homeScreenStyles.ts')].join('\n');
    expect(home).toContain('for (const { date, prayers } of prayedInPrint(prayedSchedulePrint)) {');
    expect(home).toContain('void clearLeftoversForPrayed(date, prayers);');
    expect(home).toContain('}, [practiceForHero.hydrated, prayedSchedulePrint]);');
    expect(home).toContain('return prayedAt(prayedFnFor(practiceForHero.journal), iqamahNow.key, adhanAt);');
    expect(home).toContain('iqamahNow && !iqamahPrayed');
  });
});

describe('the quiet the phone is in', () => {
  const silence = { ...DEFAULT_PRAYER_SILENCE, enabled: true, leadMinutes: 5 as const, durationMinutes: 30 as const };
  const dhuhr = at(2026, 12, 17, 11, 40); // a Thursday
  test('ends where that prayer’s own window does, while it is on', () => {
    expect(silenceEndIfOn('Dhuhr', dhuhr, silence, dhuhr + 10 * 60_000)).toBe(dhuhr + 30 * 60_000);
    expect(silenceEndIfOn('Dhuhr', dhuhr, silence, dhuhr - 2 * 60_000)).toBe(dhuhr + 30 * 60_000);
  });
  test('nothing before it opens, after it closes, off, unchosen or with no time', () => {
    expect(silenceEndIfOn('Dhuhr', dhuhr, silence, dhuhr - 6 * 60_000)).toBeNull();
    expect(silenceEndIfOn('Dhuhr', dhuhr, silence, dhuhr + 30 * 60_000)).toBeNull();
    expect(silenceEndIfOn('Dhuhr', dhuhr, { ...silence, enabled: false }, dhuhr)).toBeNull();
    expect(silenceEndIfOn('Dhuhr', dhuhr, { ...silence, prayers: ['Asr'] }, dhuhr)).toBeNull();
    expect(silenceEndIfOn('Dhuhr', null, silence, dhuhr)).toBeNull();
  });
  test('a Friday Dhuhr is Jumuah, with its own length', () => {
    const friday = at(2026, 12, 18, 11, 40);
    expect(silenceEndIfOn('Dhuhr', friday, silence, friday + 40 * 60_000)).toBe(friday + 60 * 60_000);
  });
  test('the windows the phone is given leave a prayed prayer out, and only it', () => {
    const now = new Date(dhuhr - 60 * 60_000);
    const events = [
      { name: 'Dhuhr', at: new Date(dhuhr) },
      { name: 'Asr', at: new Date(at(2026, 12, 17, 13, 40)) },
    ];
    expect(buildSilenceWindows(events, silence, now).map(s => s.prayers)).toEqual([['Dhuhr'], ['Asr']]);
    expect(
      buildSilenceWindows(events, silence, now, name => name === 'Dhuhr').map(s => s.prayers),
    ).toEqual([['Asr']]);
  });
});

describe('at the log', () => {
  const ORIGINAL_OS = Platform.OS;
  const dhuhr = at(2026, 12, 17, 11, 40);
  const date = '2026-12-17';
  const now = dhuhr + 12 * 60_000;
  const snoozed = { id: `${SNOOZED_ALERT_ID_PREFIX}${dhuhr + 25 * 60_000}`, data: { prayer: 'Dhuhr', targetDate: date } };
  const iqamah = { id: iqamahAlertId(dhuhr + 10 * 60_000, 'Dhuhr') };
  const asr = { id: iqamahAlertId(at(2026, 12, 17, 13, 50), 'Asr') };
  const settings = (over: Record<string, unknown> = {}) => ({
    ...DEFAULT_SETTINGS,
    prePrayerReminderMinutes: 15,
    iqamahAlertLeadMinutes: 5,
    prayerSilence: { ...DEFAULT_PRAYER_SILENCE, enabled: true },
    ...over,
  });
  let endSilence: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
    jest.spyOn(storage, 'loadSettings').mockResolvedValue(settings() as never);
    endSilence = jest.spyOn(silenceNative, 'endSilenceEndingAt').mockResolvedValue(true);
    (notifee.getTriggerNotifications as jest.Mock).mockResolvedValue(
      [snoozed, iqamah, asr].map(notification => ({ notification, trigger: {} })),
    );
    (notifee as unknown as Record<string, unknown>).getDisplayedNotifications = jest.fn(() =>
      Promise.resolve([{ id: 'x', notification: { ...snoozed, id: `${snoozed.id}0` } }]),
    );
    (notifee as unknown as Record<string, unknown>).cancelDisplayedNotification = jest.fn(() =>
      Promise.resolve(),
    );
    await AsyncStorage.setItem(
      LOG_TIMING_KEY,
      JSON.stringify({ on: false, windows: [{ d: date, p: 'Dhuhr', s: dhuhr, e: dhuhr + 120 * 60_000 }] }),
    );
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => ORIGINAL_OS });
  });

  test('the default is on', () => {
    expect(DEFAULT_SETTINGS.clearAlertsWhenPrayed).toBe(true);
    expect(src('src/settings/storage.ts')).toContain(
      'merged.clearAlertsWhenPrayed = parsed.clearAlertsWhenPrayed !== false;',
    );
  });

  test('the snooze and the iqamah alert go, in waiting and in the shade; Asr’s stay; the quiet ends', async () => {
    await clearLeftoversForPrayed(date, ['Dhuhr'], now);
    const cancelled = (notifee.cancelTriggerNotification as jest.Mock).mock.calls.map(c => c[0]);
    expect(cancelled).toEqual([snoozed.id, iqamah.id]);
    const shade = ((notifee as unknown as Record<string, jest.Mock>).cancelDisplayedNotification).mock.calls.map(c => c[0]);
    expect(shade).toEqual([`${snoozed.id}0`]);
    expect(endSilence).toHaveBeenCalledTimes(1);
    expect(endSilence).toHaveBeenCalledWith(dhuhr + 30 * 60_000);
  });

  test('the prayer’s own alert, already in the shade, goes with them — and the one still to come is never touched', async () => {
    const own = `pt-${dhuhr}-Dhuhr`;
    const asrOwn = `pt-${dhuhr + 3 * 3_600_000}-Asr`;
    const yesterday = `pt-${dhuhr - 24 * 3_600_000}-Dhuhr`;
    (notifee.getTriggerNotifications as jest.Mock).mockResolvedValue(
      // tomorrow's Dhuhr, and — logged ahead of its time — today's Asr: both still to come
      [{ id: `pt-${dhuhr + 24 * 3_600_000}-Dhuhr` }, { id: asrOwn }, { id: own }].map(notification => ({ notification, trigger: {} })),
    );
    (notifee as unknown as Record<string, unknown>).getDisplayedNotifications = jest.fn(() =>
      Promise.resolve([own, asrOwn, yesterday, `pt-${dhuhr}-Sunrise`, 'eod-log-2026-01-01'].map(id => ({ notification: { id } }))),
    );
    await clearLeftoversForPrayed(date, ['Dhuhr'], now);
    expect(((notifee as unknown as Record<string, jest.Mock>).cancelDisplayedNotification).mock.calls.map(c => c[0])).toEqual([own]);
    expect((notifee.cancelTriggerNotification as jest.Mock).mock.calls.map(c => c[0])).toEqual([]);
  });

  test('not while its adhan may still be sounding: taking the alert away would cut the call off', async () => {
    const own = `pt-${dhuhr}-Dhuhr`;
    (notifee as unknown as Record<string, unknown>).getDisplayedNotifications = jest.fn(() => Promise.resolve([{ notification: { id: own } }]));
    const cancelled = () => ((notifee as unknown as Record<string, jest.Mock>).cancelDisplayedNotification).mock.calls.map(c => c[0]);
    await clearLeftoversForPrayed(date, ['Dhuhr'], dhuhr + 2 * 60_000);
    expect(cancelled()).toEqual([]);
    await clearLeftoversForPrayed(date, ['Dhuhr'], dhuhr + ADHAN_MAY_STILL_SOUND_MS);
    expect(cancelled()).toEqual([own]);
  });

  test('which shown alerts are a prayer’s own', () => {
    const shown = [`pt-${dhuhr}-Dhuhr`, `pt-pre-${dhuhr}-Dhuhr`, `pt-iqamah-${dhuhr}-Dhuhr`, `pt-daruri-${dhuhr}-DhuhrDaruri`, `pt-daruri-end-${dhuhr}-DhuhrDaruri`, `adhan-snooze-${dhuhr}`, `pt-${dhuhr}-Asr`].map(id => ({ id }));
    expect(shownOwnAlertIds(shown, date, ['Dhuhr'])).toEqual([`pt-${dhuhr}-Dhuhr`]);
    expect(shownOwnAlertIds(shown, date, [])).toEqual([]);
    // an Isha at 00:20 is the last row of the day before
    const isha = new Date(2026, 5, 21, 0, 20).getTime();
    expect(shownOwnAlertIds([{ id: `pt-${isha}-Isha` }], '2026-06-20', ['Isha'])).toEqual([`pt-${isha}-Isha`]);
    expect(shownOwnAlertIds([{ id: `pt-${isha}-Isha` }], '2026-06-21', ['Isha'])).toEqual([]);
  });

  test('an Isha past midnight logged on its card: the quiet is found by the window of its instant', async () => {
    const isha = at(2026, 6, 19, 0, 20);
    await AsyncStorage.setItem(
      LOG_TIMING_KEY,
      JSON.stringify({ on: false, windows: [{ d: '2026-06-19', p: 'Isha', s: isha, e: isha + 100 * 60_000 }] }),
    );
    await clearLeftoversForPrayed('2026-06-18', ['Isha'], isha + 10 * 60_000);
    expect(endSilence).toHaveBeenCalledWith(isha + 30 * 60_000);
  });

  test('switched off, nothing is touched', async () => {
    (storage.loadSettings as jest.Mock).mockResolvedValue(settings({ clearAlertsWhenPrayed: false }) as never);
    await clearLeftoversForPrayed(date, ['Dhuhr'], now);
    expect(notifee.getTriggerNotifications).not.toHaveBeenCalled();
    expect(notifee.cancelTriggerNotification).not.toHaveBeenCalled();
    expect(endSilence).not.toHaveBeenCalled();
  });

  test('outside the prayer’s own quiet, or on iOS, the phone’s quiet is left alone', async () => {
    await clearLeftoversForPrayed(date, ['Dhuhr'], dhuhr + 45 * 60_000);
    expect(endSilence).not.toHaveBeenCalled();
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'ios' });
    await clearLeftoversForPrayed(date, ['Dhuhr'], now);
    expect(endSilence).not.toHaveBeenCalled();
    // The alerts are cleared on both.
    expect(notifee.cancelTriggerNotification).toHaveBeenCalledWith(snoozed.id);
  });

  test('one part failing leaves the others to run, and nothing is thrown', async () => {
    (notifee.getTriggerNotifications as jest.Mock).mockRejectedValue(new Error('no'));
    await expect(clearLeftoversForPrayed(date, ['Dhuhr'], now)).resolves.toBeUndefined();
    expect(endSilence).toHaveBeenCalledTimes(1);
    (storage.loadSettings as jest.Mock).mockRejectedValue(new Error('no'));
    await expect(clearLeftoversForPrayed(date, ['Dhuhr'], now)).resolves.toBeUndefined();
  });

  test('every writer of the journal asks for it', () => {
    expect(src('src/journal/quickLog.ts')).toContain('void clearLeftoversForPrayed(date, prayedOn(next, date));');
    expect([src('src/screens/LogScreen.tsx'), src('src/screens/log/logScreenParts.ts')].join('\n')).toContain('void clearLeftoversForPrayed(date, prayedOn(next, date));');
    expect(src('src/notifications/prayerLogAction.ts')).toContain(
      'await clearLeftoversForPrayed(date, [prayer], now.getTime());',
    );
    // "Log all" on the evening prompt, ten minutes after Isha.
    expect(src('src/notifications/endOfDayLog.ts')).toContain(
      'await clearLeftoversForPrayed(date, prayedOn(next, date));',
    );
  });
});

describe('the schedule does not put them back', () => {
  const ORIGINAL_OS = Platform.OS;
  const NOW = new Date(2026, 5, 15, 10, 0, 0); // a Monday
  const today: TimingsMap = {
    Fajr: '05:00', Sunrise: '06:30', Dhuhr: '12:00', Asr: '15:00', Maghrib: '18:00', Isha: '20:00',
  };
  const ids = () =>
    (notifee.createTriggerNotification as jest.Mock).mock.calls.map(c => String(c[0].id));
  const sync = (prayed?: (date: string, prayer: string) => boolean) =>
    syncPrayerNotifications({
      enabled: true,
      prePrayerReminderMinutes: 15,
      notificationSound: 'adhan_makkah',
      today,
      tomorrow: today,
      baseDate: NOW,
      iqamahMinutes: DEFAULT_IQAMAH_MINUTES,
      iqamahAlertLeadMinutes: 5,
      prayed: prayed ?? NEVER_PRAYED,
    });

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    jest.clearAllMocks();
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => 'android' });
    (notifee.getNotificationSettings as jest.Mock).mockResolvedValue({ android: { alarm: 1 }, authorizationStatus: 1 });
    (notifee.getTriggerNotifications as jest.Mock).mockResolvedValue([]);
  });
  afterEach(() => jest.useRealTimers());
  afterAll(() => {
    Object.defineProperty(Platform, 'OS', { configurable: true, get: () => ORIGINAL_OS });
  });

  const dhuhrToday = new Date(2026, 5, 15, 12, 0).getTime();
  const pre = `pt-pre-${dhuhrToday - 15 * 60_000}-Dhuhr`;
  const iq = iqamahAlertId(dhuhrToday + 10 * 60_000, 'Dhuhr');
  const own = `pt-${dhuhrToday}-Dhuhr`;

  test('with nothing prayed, Dhuhr has its reminder, its alert and its iqamah alert', async () => {
    await sync();
    expect(ids()).toEqual(expect.arrayContaining([pre, own, iq]));
  });

  test('Dhuhr prayed today: no reminder before it and no iqamah alert; its own alert, Asr’s and tomorrow’s stay', async () => {
    await sync((date, prayer) => date === '2026-06-15' && prayer === 'Dhuhr');
    const all = ids();
    expect(all).not.toContain(pre);
    expect(all).not.toContain(iq);
    expect(all).toContain(own);
    const asrToday = new Date(2026, 5, 15, 15, 0).getTime();
    expect(all).toContain(`pt-pre-${asrToday - 15 * 60_000}-Asr`);
    expect(all).toContain(iqamahAlertId(asrToday + 10 * 60_000, 'Asr'));
    const dhuhrTomorrow = dhuhrToday + 86_400_000;
    expect(all).toContain(`pt-pre-${dhuhrTomorrow - 15 * 60_000}-Dhuhr`);
    expect(all).toContain(iqamahAlertId(dhuhrTomorrow + 10 * 60_000, 'Dhuhr'));
  });

  test('an Isha past midnight: stamped with its card’s day, and prayed by that day', async () => {
    const summer = { ...today, Maghrib: '22:05', Isha: '00:20' };
    const run = (prayed: (d: string, p: string) => boolean) =>
      syncPrayerNotifications({
        enabled: true, prePrayerReminderMinutes: 15, notificationSound: 'adhan_makkah',
        today: summer, tomorrow: summer, baseDate: NOW,
        iqamahMinutes: DEFAULT_IQAMAH_MINUTES, iqamahAlertLeadMinutes: 5, prayed,
      });
    const ishaAt = new Date(2026, 5, 16, 0, 20).getTime();
    await run(NEVER_PRAYED);
    const alert = (notifee.createTriggerNotification as jest.Mock).mock.calls
      .map(c => c[0])
      .find(n => n.id === `pt-${ishaAt}-Isha`);
    expect(alert.data.targetDate).toBe('2026-06-15');
    expect(ids()).toContain(iqamahAlertId(ishaAt + 10 * 60_000, 'Isha'));
    jest.clearAllMocks();
    await run((d, p) => d === '2026-06-15' && p === 'Isha');
    expect(ids()).not.toContain(iqamahAlertId(ishaAt + 10 * 60_000, 'Isha'));
    expect(ids()).not.toContain(`pt-pre-${ishaAt - 15 * 60_000}-Isha`);
    // The next night's (the 16th's card) is untouched.
    expect(ids()).toContain(iqamahAlertId(ishaAt + 86_400_000 + 10 * 60_000, 'Isha'));
  });

  test('Today rewrites the schedule when the answer changes', () => {
    const today_ = src('src/screens/home/writeTodayAlerts.ts');
    expect(today_).toContain("i.prayedPrint ?? '',");
    const home = [src('src/screens/HomeScreen.tsx'), src('src/screens/home/homeScreenStyles.ts')].join('\n');
    expect(home.match(/prayedPrint: prayedSchedulePrint,/g)).toHaveLength(2);
    expect(home).toContain('prayedPrint(settings.clearAlertsWhenPrayed, practiceForHero.journal)');
  });
});

describe('the native side and the words', () => {
  test('the module, its contract and its wrapper name the same method', () => {
    expect(src('src/native/specs/NativePrayerSilence.ts')).toContain('endNowIfEndsAt(end: number): Promise<boolean>;');
    expect(src('android/app/src/main/java/com/prayer_times/PrayerSilenceModule.kt')).toContain(
      'override fun endNowIfEndsAt(end: Double, promise: Promise)',
    );
    const kt = src('android/app/src/main/java/com/prayer_times/PrayerSilence.kt');
    expect(kt).toContain('fun endNowIfEndsAt(ctx: Context, end: Long): Boolean');
    // Guarded by the end: a window merged with a later prayer's is left on.
    expect(kt).toContain('if (kotlin.math.abs(current.end - end) > 60_000L) return false');
  });
  test('every locale has the switch and its explanation', () => {
    const dir = path.join(__dirname, '../src/i18n/locales');
    const files = fs.readdirSync(dir).filter(n => n.endsWith('.json'));
    expect(files).toHaveLength(13);
    for (const f of files) {
      const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      expect(typeof d.settings.clearAlertsWhenPrayed).toBe('string');
      expect(d.settings.clearAlertsWhenPrayedHelp.length).toBeGreaterThan(40);
    }
    expect(src('src/screens/settings/LogRemindersGroup.tsx')).toContain(
      'onValueChange={v => updateSettings({ clearAlertsWhenPrayed: v })}',
    );
  });
});
