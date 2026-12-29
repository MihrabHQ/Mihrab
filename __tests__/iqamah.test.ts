/**
 * Iqamah (issue #149): adhan plus the reader's own minutes, for the five
 * prayers, off until switched on.
 */
import fs from 'fs';
import path from 'path';
import {
  DEFAULT_IQAMAH_MINUTES,
  IQAMAH_MAX_MINUTES,
  buildIqamahAlertEvents,
  coerceIqamahAlertLead,
  coerceIqamahMinutes,
  currentIqamah,
  iqamahAlertLead,
  iqamahWindows,
} from '../src/prayer/iqamah';
import { DEFAULT_SETTINGS } from '../src/settings/types';
import { todayAlertsJob, type TodayAlertsInput } from '../src/screens/home/writeTodayAlerts';

const day = {
  Fajr: '05:30', Sunrise: '07:57', Dhuhr: '11:40', Asr: '12:54', Maghrib: '15:12', Isha: '17:21',
};
// 2026-12-07 is a Monday; the 11th is the Friday of that week.
const monday = new Date(2026, 11, 7);
const friday = new Date(2026, 11, 11);
const at = (base: Date, h: number, m: number, s = 0) =>
  new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, s);

describe('the defaults', () => {
  test('are the ones asked for, and the feature is off', () => {
    expect(DEFAULT_IQAMAH_MINUTES).toEqual({ Fajr: 20, Dhuhr: 15, Asr: 15, Maghrib: 10, Isha: 15 });
    expect(DEFAULT_SETTINGS.iqamahEnabled).toBe(false);
    expect(DEFAULT_SETTINGS.iqamahAlertsEnabled).toBe(false);
    expect(DEFAULT_SETTINGS.iqamahMinutes).toEqual(DEFAULT_IQAMAH_MINUTES);
  });
});

describe('a stored blob', () => {
  test('comes back as five whole minutes in range', () => {
    expect(coerceIqamahMinutes({ Fajr: 25.4, Dhuhr: -3, Asr: 999, Maghrib: 'x', Isha: NaN })).toEqual({
      Fajr: 25, Dhuhr: 0, Asr: IQAMAH_MAX_MINUTES, Maghrib: 10, Isha: 15,
    });
    expect(coerceIqamahMinutes(null)).toEqual(DEFAULT_IQAMAH_MINUTES);
    expect(coerceIqamahMinutes('20')).toEqual(DEFAULT_IQAMAH_MINUTES);
  });
  test('a lead that is not offered is the default', () => {
    expect(coerceIqamahAlertLead(2)).toBe(2);
    expect(coerceIqamahAlertLead(0)).toBe(0);
    expect(coerceIqamahAlertLead(7)).toBe(5);
    expect(coerceIqamahAlertLead('5')).toBe(5);
  });
});

describe('the iqamah of each prayer', () => {
  test('is its adhan plus its minutes, for the five and not Sunrise', () => {
    const w = iqamahWindows([day], monday, DEFAULT_IQAMAH_MINUTES);
    expect(w.map(x => x.key)).toEqual(['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']);
    expect(w[0].adhanAt).toEqual(at(monday, 5, 30));
    expect(w[0].at).toEqual(at(monday, 5, 50));
    expect(w[3].at).toEqual(at(monday, 15, 22));
  });
  test('a prayer set to 0 has none', () => {
    const w = iqamahWindows([day], monday, { ...DEFAULT_IQAMAH_MINUTES, Asr: 0 });
    expect(w.map(x => x.key)).toEqual(['Fajr', 'Dhuhr', 'Maghrib', 'Isha']);
  });
  test("Friday's Dhuhr has none: Jumuʿah keeps its own time", () => {
    const w = iqamahWindows([day], friday, DEFAULT_IQAMAH_MINUTES);
    expect(w.map(x => x.key)).toEqual(['Fajr', 'Asr', 'Maghrib', 'Isha']);
    // …and only Friday's: Thursday then Friday.
    const two = iqamahWindows([day, day], new Date(2026, 11, 10), DEFAULT_IQAMAH_MINUTES);
    expect(two.filter(x => x.key === 'Dhuhr')).toHaveLength(1);
  });
  test('a missing day is skipped and its date still counted', () => {
    const w = iqamahWindows([undefined, day], monday, DEFAULT_IQAMAH_MINUTES);
    expect(w[0].adhanAt).toEqual(at(new Date(2026, 11, 8), 5, 30));
  });
});

describe('the wait', () => {
  const w = iqamahWindows([day], monday, DEFAULT_IQAMAH_MINUTES);
  test('begins at the adhan and ends at the iqamah', () => {
    expect(currentIqamah(w, at(monday, 11, 39, 59))).toBeNull();
    expect(currentIqamah(w, at(monday, 11, 40))?.key).toBe('Dhuhr');
    expect(currentIqamah(w, at(monday, 11, 54, 59))?.key).toBe('Dhuhr');
    expect(currentIqamah(w, at(monday, 11, 55))).toBeNull();
  });
  test("last night's Isha is still waited for past midnight", () => {
    const late = { ...day, Isha: '23:50' };
    const yesterdayBase = new Date(2026, 11, 6);
    const all = iqamahWindows([late, day], yesterdayBase, DEFAULT_IQAMAH_MINUTES);
    expect(currentIqamah(all, at(monday, 0, 3))?.key).toBe('Isha');
    expect(currentIqamah(all, at(monday, 0, 5))).toBeNull();
  });
  test('a wait longer than the gap to the next prayer hands over at the next adhan', () => {
    const long = iqamahWindows([day], monday, { ...DEFAULT_IQAMAH_MINUTES, Dhuhr: 90 });
    expect(currentIqamah(long, at(monday, 12, 55))?.key).toBe('Asr');
  });
});

describe('the alerts', () => {
  test('come the lead before each iqamah still ahead', () => {
    const e = buildIqamahAlertEvents([day], monday, DEFAULT_IQAMAH_MINUTES, 5, at(monday, 11, 0));
    expect(e.map(x => x.name)).toEqual(['Dhuhr', 'Asr', 'Maghrib', 'Isha']);
    expect(e[0].at).toEqual(at(monday, 11, 50));
    expect(e[0].iqamahAt).toEqual(at(monday, 11, 55));
    expect(e[0].lead).toBe(5);
  });
  test('the prayer whose adhan has just been called keeps its alert', () => {
    // The reason these are built from the days and not from the pending
    // prayer alerts: at 11:45 Dhuhr is past and its iqamah is not.
    const e = buildIqamahAlertEvents([day], monday, DEFAULT_IQAMAH_MINUTES, 5, at(monday, 11, 45));
    expect(e[0].name).toBe('Dhuhr');
    expect(e[0].at).toEqual(at(monday, 11, 50));
  });
  test('never at or before the adhan itself', () => {
    expect(iqamahAlertLead(15, 5)).toBe(5);
    expect(iqamahAlertLead(5, 10)).toBe(4);
    expect(iqamahAlertLead(1, 5)).toBe(0);
    const e = buildIqamahAlertEvents([day], monday, { ...DEFAULT_IQAMAH_MINUTES, Maghrib: 3 }, 10, at(monday, 15, 0));
    expect(e[0].name).toBe('Maghrib');
    expect(e[0].at).toEqual(at(monday, 15, 13));
    expect(e[0].lead).toBe(2);
  });
  test('a silent prayer takes its iqamah with it', () => {
    const e = buildIqamahAlertEvents(
      [day], monday, DEFAULT_IQAMAH_MINUTES, 0, at(monday, 4, 0),
      name => name !== 'Fajr',
    );
    expect(e.map(x => x.name)).toEqual(['Dhuhr', 'Asr', 'Maghrib', 'Isha']);
  });
});

describe('what the scheduler is handed', () => {
  const input = (over: Partial<TodayAlertsInput['settings']>): TodayAlertsInput => ({
    settings: {
      notificationsEnabled: true,
      prePrayerReminderMinutes: 10,
      prePrayerReminderSoundToken: null,
      notificationSound: 'default' as never,
      adhanUsesAlarmStream: false,
    adhanKeepsPlaying: false,
    prayerAlertStay: 'end' as const,
      prayerAlertFullScreen: false,
      malikiSecondTimesEnabled: false,
      malikiSecondTimeAlerts: [],
      malikiSecondTimeAlertMinutes: 15,
      malikiSecondTimeEndAlerts: false,
      malikiSecondTimeAlertsSilent: false,
      iqamahEnabled: false,
      iqamahMinutes: DEFAULT_IQAMAH_MINUTES,
      iqamahAlertsEnabled: false,
      iqamahAlertLeadMinutes: 5,
      prayerAlertModes: {} as never,
      journalNotificationActionsEnabled: true,
      tintedSurfaces: false,
      ...over,
    },
    today: day,
    tomorrow: day,
    baseDate: monday,
    hour12: false,
    accentColor: '#000000',
    alertOverridePrint: '',
  });
  test('no iqamah minutes unless the feature AND its alert are on', () => {
    expect(todayAlertsJob(input({})).params.iqamahMinutes).toBeUndefined();
    expect(todayAlertsJob(input({ iqamahEnabled: true })).params.iqamahMinutes).toBeUndefined();
    expect(todayAlertsJob(input({ iqamahAlertsEnabled: true })).params.iqamahMinutes).toBeUndefined();
    expect(
      todayAlertsJob(input({ iqamahEnabled: true, iqamahAlertsEnabled: true })).params.iqamahMinutes,
    ).toEqual(DEFAULT_IQAMAH_MINUTES);
  });
  test('changing the minutes or the lead is a different schedule', () => {
    const on = { iqamahEnabled: true, iqamahAlertsEnabled: true };
    const now = at(monday, 9, 0);
    const a = todayAlertsJob(input(on), now).print;
    expect(todayAlertsJob(input({ ...on, iqamahAlertLeadMinutes: 0 }), now).print).not.toBe(a);
    expect(
      todayAlertsJob(input({ ...on, iqamahMinutes: { ...DEFAULT_IQAMAH_MINUTES, Fajr: 25 } }), now).print,
    ).not.toBe(a);
    // …and with the alert off the minutes are not part of it at all.
    const off = todayAlertsJob(input({}), now).print;
    expect(
      todayAlertsJob(input({ iqamahMinutes: { ...DEFAULT_IQAMAH_MINUTES, Fajr: 25 } }), now).print,
    ).toBe(off);
  });
});

describe('the words', () => {
  test('every locale has every iqamah string', () => {
    const dir = path.join(__dirname, '../src/i18n/locales');
    const en = JSON.parse(fs.readFileSync(path.join(dir, 'en.json'), 'utf8'));
    const keys = Object.keys(en.iqamah).sort();
    expect(keys).toContain('rowName');
    for (const f of fs.readdirSync(dir).filter(n => n.endsWith('.json'))) {
      const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      expect(Object.keys(d.iqamah).sort()).toEqual(keys);
      expect(d.iqamah.rowName).toContain('{{prayer}}');
      expect(d.iqamah.in).toContain('{{time}}');
      expect(d.iqamah.minutesValue).toContain('{{count}}');
      expect(d.alertCopy.iqamahIn).toContain('{{count}}');
      expect(typeof d.alertCopy.iqamahNow).toBe('string');
    }
  });
});
