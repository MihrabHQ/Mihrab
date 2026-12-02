/**
 * The Ramadan notices (docs/ramadan-excused-plan.md T8): what is planned on
 * each kind of day, the cap, nothing with every switch off, nothing for a
 * day already recorded, the button writing to the notice's own date, and
 * the scheduler never cancelling an id that is not its own.
 *
 * Arithmetic calendar: 1 Ramadan 1448 is 2027-02-07, the 29th 2027-03-07,
 * and 2027-03-08 the pending day until answered.
 */
const mockDisk = new Map<string, string>();
jest.mock('../src/storage/durableWrite', () => ({
  durableEncryptedGet: jest.fn(async (key: string) => mockDisk.get(key) ?? null),
  durableEncryptedSet: jest.fn(async (key: string, value: string) => {
    mockDisk.set(key, value);
  }),
}));
jest.mock('../src/practice/practiceStore', () => ({
  FASTING_KEY: 'prayerapp.fasting.v1',
  primePractice: jest.fn(),
}));
jest.mock('../src/sync/recordChanged', () => ({ flushRecordSync: jest.fn(() => Promise.resolve()) }));
jest.mock('../src/i18n', () => ({
  __esModule: true,
  default: {
    t: (key: string, opt?: unknown) =>
      typeof opt === 'string' ? opt : (opt as { defaultValue?: string } | undefined)?.defaultValue ?? key,
  },
}));

import notifee from '../src/native/Alerts';
import { setHijriCalendar, setHijriUserMonthStarts } from '../src/hijri/calendar';
import type { UserMonthStart } from '../src/hijri/userMonthStarts';
import type { FastEntry, FastState } from '../src/fasting/fasting';
import { _resetFastWrites, writeFasted } from '../src/fasting/fastWrites';
import {
  RAMADAN_LOOK_AHEAD_DAYS,
  RAMADAN_PENDING_LIMIT,
  planRamadanAlerts,
  type RamadanAlertSwitches,
} from '../src/ramadan/ramadanAlertPlan';
import {
  RAMADAN_FASTED_ACTION_ID,
  RAMADAN_NOT_FASTED_ACTION_ID,
  handleRamadanAlertEvent,
  rescheduleRamadanAlerts,
  type RamadanAlertSettings,
} from '../src/notifications/ramadanAlerts';
import type { TimingsMap } from '../src/types/prayer';

const KEY = 'prayerapp.fasting.v1';
const stored = (): FastEntry[] => JSON.parse(mockDisk.get(KEY) ?? '[]');

let rows: UserMonthStart[] = [];
function setRows(next: UserMonthStart[]) {
  rows = next;
  setHijriCalendar('tabular', 0);
  setHijriUserMonthStarts(rows);
}
const opts = () => ({ confirmEdges: true, rows });

const DAY: TimingsMap = { Imsak: '05:00', Fajr: '05:10', Sunrise: '06:40', Dhuhr: '12:00', Asr: '14:30', Maghrib: '17:00', Isha: '18:30' };
const week = (n = 7) => Array.from({ length: n }, () => ({ ...DAY }));
const at = (ymd: string, hh: number, mm = 0) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d, hh, mm);
};

const ALL: RamadanAlertSwitches = {
  ask: true,
  fastLog: true,
  suhoor: true,
  suhoorLeadMinutes: 45,
  oddNight: true,
  makeUp: true,
  makeUpHour: 20,
};
const OFF: RamadanAlertSwitches = { ...ALL, ask: false, fastLog: false, suhoor: false, oddNight: false, makeUp: false };

function plan(
  base: string,
  now: Date,
  switches: RamadanAlertSwitches = ALL,
  fastState: (d: string) => FastState = () => 'blank',
  owed = 0,
) {
  return planRamadanAlerts({ now, week: week(), baseDate: at(base, 0), opts: opts(), switches, fastState, owed });
}
const brief = (p: ReturnType<typeof plan>) =>
  p.map(a => `${a.kind} ${a.date} ${String(a.at.getHours()).padStart(2, '0')}:${String(a.at.getMinutes()).padStart(2, '0')}`);

beforeEach(() => {
  setRows([]);
  mockDisk.clear();
  _resetFastWrites();
  jest.clearAllMocks();
});
afterAll(() => setRows([]));

describe('what each kind of day gets', () => {
  test('the evening before: the start question 30 min after Maghrib; then Suhoor and the fast', () => {
    expect(brief(plan('2027-02-06', at('2027-02-06', 9)))).toEqual([
      'ask-start 2027-02-06 17:30',
      'suhoor 2027-02-07 04:15',
      'fast-log 2027-02-07 17:15',
      'suhoor 2027-02-08 04:15',
      'fast-log 2027-02-08 17:15',
    ]);
  });

  test('no start question once the start is confirmed — and it moves with a "not yet"', () => {
    setRows([{ year: 1448, month: 9, start: '2027-02-07', confirmed: true, at: 'x' }]);
    expect(brief(plan('2027-02-06', at('2027-02-06', 9))).filter(s => s.startsWith('ask'))).toEqual([]);
    // "Not announced yet" writes an unconfirmed placeholder a day later:
    // the question comes back the next evening.
    setRows([{ year: 1448, month: 9, start: '2027-02-08', confirmed: false, at: 'x' }]);
    expect(brief(plan('2027-02-06', at('2027-02-06', 9))).filter(s => s.startsWith('ask'))).toEqual([
      'ask-start 2027-02-07 17:30',
    ]);
  });

  test('the 29th: the end question at Maghrib + 60 and once more two hours later; the pending day gets nothing', () => {
    // At 09:00 the 29th's Suhoor has passed.
    expect(brief(plan('2027-03-07', at('2027-03-07', 9)))).toEqual([
      'fast-log 2027-03-07 17:15',
      'ask-end 2027-03-07 18:00',
      'ask-end-again 2027-03-07 20:00',
    ]);
  });

  test('answered as Eid: no end question, and the day after is not a fast', () => {
    setRows([{ year: 1448, month: 10, start: '2027-03-08', confirmed: true, at: 'x' }]);
    expect(brief(plan('2027-03-07', at('2027-03-07', 9)))).toEqual(['fast-log 2027-03-07 17:15']);
  });

  test('answered as the 30th: the 30th is a fast like any other', () => {
    setRows([{ year: 1448, month: 10, start: '2027-03-09', confirmed: true, at: 'x' }]);
    expect(brief(plan('2027-03-07', at('2027-03-07', 9)))).toEqual([
      'fast-log 2027-03-07 17:15',
      'suhoor 2027-03-08 04:15',
      'fast-log 2027-03-08 17:15',
    ]);
  });

  test('the odd nights: at Maghrib on the 20th, not on the 21st', () => {
    // 2027-02-26 is the 20th; 2027-02-27 the 21st; 2027-02-28 the 22nd.
    const odd = brief(plan('2027-02-26', at('2027-02-26', 9))).filter(s => s.startsWith('odd'));
    expect(odd).toEqual(['odd-night 2027-02-26 17:00', 'odd-night 2027-02-28 17:00']);
  });

  test('the make-up notice: 30 days before the first day, only while days are owed', () => {
    // 2027-02-07 − 30 days = 2027-01-08.
    expect(brief(plan('2027-01-08', at('2027-01-08', 9), ALL, () => 'blank', 3))).toEqual(['make-up 2027-01-08 20:00']);
    expect(brief(plan('2027-01-08', at('2027-01-08', 9), ALL, () => 'blank', 0))).toEqual([]);
  });

  test('outside Ramadan, with every switch on: nothing', () => {
    expect(plan('2027-05-01', at('2027-05-01', 9))).toEqual([]);
  });
});

describe('limits', () => {
  test('nothing with every switch off', () => {
    expect(plan('2027-02-06', at('2027-02-06', 9), OFF)).toEqual([]);
    expect(plan('2027-02-26', at('2027-02-26', 9), OFF)).toEqual([]);
  });

  test('no fast notice for a day already recorded, either way', () => {
    const p = brief(plan('2027-02-10', at('2027-02-10', 9), ALL, d =>
      d === '2027-02-10' ? 'fasted' : d === '2027-02-11' ? 'not-fasted' : 'blank',
    ));
    expect(p.filter(s => s.startsWith('fast-log'))).toEqual(['fast-log 2027-02-12 17:15']);
  });

  test('at most three days, at most eight pending, none in the past, soonest first', () => {
    const p = plan('2027-02-26', at('2027-02-26', 12));
    expect(p.length).toBeLessThanOrEqual(RAMADAN_PENDING_LIMIT);
    expect(RAMADAN_LOOK_AHEAD_DAYS).toBe(3);
    expect(p.every(a => a.at.getTime() > at('2027-02-26', 12).getTime())).toBe(true);
    expect(p.every(a => a.date <= '2027-02-28')).toBe(true);
    const times = p.map(a => a.at.getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    // The morning's Suhoor has passed at noon.
    expect(brief(p)).not.toContain('suhoor 2027-02-26 04:15');
  });
});

const SETTINGS: RamadanAlertSettings = {
  ramadanConfirmEdges: true,
  hijriUserMonthStarts: [],
  ramadanAskNotify: true,
  ramadanFastLogAlert: true,
  ramadanSuhoorAlert: true,
  ramadanSuhoorLeadMinutes: 45,
  ramadanOddNightAlert: true,
  fastMakeUpReminder: false,
  fastingReminderHour: 20,
};

describe('the scheduler', () => {
  test('cancels its own ids and no one else’s', async () => {
    const later = at('2027-02-06', 20).getTime();
    (notifee.getTriggerNotifications as jest.Mock).mockResolvedValueOnce(
      [
        'pt-1798000000000-Fajr',
        'eod-log-2027-02-06',
        'fast-rem-mon-2027-02-08',
        'ram-suhoor-2027-02-05',
        'ram-ask-start-2027-02-06',
      ].map(id => ({ notification: { id }, trigger: { timestamp: later } })),
    );
    await rescheduleRamadanAlerts({ settings: SETTINGS, week: week(), baseDate: at('2027-02-06', 0), now: at('2027-02-06', 9), fasts: [] });
    expect(notifee.cancelTriggerNotifications).toHaveBeenCalledWith(['ram-suhoor-2027-02-05', 'ram-ask-start-2027-02-06']);
    expect(notifee.cancelTriggerNotification).not.toHaveBeenCalled();
    const ids = (notifee.createTriggerNotification as jest.Mock).mock.calls.map(c => c[0].id);
    expect(ids.every((id: string) => id.startsWith('ram-'))).toBe(true);
    expect(ids).toContain('ram-ask-start-2027-02-06');
  });

  test('the questions are not sent where notifications are not already allowed', async () => {
    (notifee.getNotificationSettings as jest.Mock).mockResolvedValueOnce({ android: { alarm: 1 }, authorizationStatus: 0 });
    const p = await rescheduleRamadanAlerts({ settings: SETTINGS, week: week(), baseDate: at('2027-02-06', 0), now: at('2027-02-06', 9), fasts: [] });
    expect(p.some(a => a.kind.startsWith('ask'))).toBe(false);
    expect(p.some(a => a.kind === 'suhoor')).toBe(true);
  });

  test('every switch off: cancels, writes nothing', async () => {
    const off = { ...SETTINGS, ramadanAskNotify: false, ramadanFastLogAlert: false, ramadanSuhoorAlert: false, ramadanOddNightAlert: false };
    const p = await rescheduleRamadanAlerts({ settings: off, week: week(), baseDate: at('2027-02-06', 0), now: at('2027-02-06', 9), fasts: [] });
    expect(p).toEqual([]);
    expect(notifee.createTriggerNotification).not.toHaveBeenCalled();
  });

  test('the fast notice carries its date and the two buttons', async () => {
    await rescheduleRamadanAlerts({ settings: SETTINGS, week: week(), baseDate: at('2027-02-10', 0), now: at('2027-02-10', 9), fasts: [] });
    const call = (notifee.createTriggerNotification as jest.Mock).mock.calls.find(c => c[0].id === 'ram-fast-log-2027-02-10');
    expect(call[0].data.targetDate).toBe('2027-02-10');
    // Dated wording: it is often read the next morning.
    expect(call[0].body).toBe('Was this day fasted?');
    // Suhoor's "Imsak in 45 min." goes at Imsak.
    const suhoor = (notifee.createTriggerNotification as jest.Mock).mock.calls.find(c => c[0].id === 'ram-suhoor-2027-02-11');
    expect(suhoor[0].android.timeoutAfter).toBe(45 * 60_000);
    expect(call[0].android.actions.map((a: { pressAction: { id: string } }) => a.pressAction.id)).toEqual([
      RAMADAN_FASTED_ACTION_ID,
      RAMADAN_NOT_FASTED_ACTION_ID,
    ]);
  });
});

const press = (action: string, date: string) => ({
  type: 2, // ACTION_PRESS
  detail: { pressAction: { id: action }, notification: { id: `ram-fast-log-${date}`, data: { targetDate: date } } },
});

describe('the buttons', () => {
  test('"Fasted" pressed the next morning writes the notice’s date, not today', async () => {
    jest.useFakeTimers({ now: at('2027-02-11', 7) });
    try {
      expect(await handleRamadanAlertEvent(press(RAMADAN_FASTED_ACTION_ID, '2027-02-10') as never)).toBe(true);
    } finally {
      jest.useRealTimers();
    }
    expect(stored().map(e => [e.date, e.type, e.completed])).toEqual([['2027-02-10', 'ramadan', true]]);
    expect(notifee.cancelNotification).toHaveBeenCalledWith('ram-fast-log-2027-02-10');
  });

  test('"Not fasted" records the day owed', async () => {
    await handleRamadanAlertEvent(press(RAMADAN_NOT_FASTED_ACTION_ID, '2027-02-10') as never);
    expect(stored()[0]).toMatchObject({ date: '2027-02-10', missed: true });
  });

  test('never overwrites a day the Log already recorded', async () => {
    mockDisk.set(KEY, JSON.stringify([{ date: '2027-02-10', type: 'ramadan', completed: true, loggedAt: 'x' }]));
    await handleRamadanAlertEvent(press(RAMADAN_NOT_FASTED_ACTION_ID, '2027-02-10') as never);
    expect(stored()).toEqual([{ date: '2027-02-10', type: 'ramadan', completed: true, loggedAt: 'x' }]);
  });

  test('another feature’s button is not ours', async () => {
    expect(await handleRamadanAlertEvent(press('log-day-all', '2027-02-10') as never)).toBe(false);
    expect(await handleRamadanAlertEvent({ type: 1, detail: {} } as never)).toBe(false);
  });

  test('recording the fast in the app takes the day’s notice away', async () => {
    await writeFasted('2027-02-10', 'ramadan');
    expect(notifee.cancelTriggerNotification).toHaveBeenCalledWith('ram-fast-log-2027-02-10');
  });
});

test('the headless resync writes the Ramadan notices too, from the unfiltered days', () => {
  const fs = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');
  const src = fs.readFileSync(path.join(__dirname, '../src/notifications/afterUpdate.ts'), 'utf8');
  expect(src).toMatch(/await rescheduleRamadanAlerts\(\{\s*settings,\s*week: windowWeek,/);
});

test('answering in the app clears the question from the shade', async () => {
  const { retireAskAlerts } = require('../src/notifications/ramadanAlertIds') as typeof import('../src/notifications/ramadanAlertIds');
  await retireAskAlerts(['2027-02-06']);
  const ids = (notifee.cancelNotification as jest.Mock).mock.calls.map(c => c[0]);
  expect(ids).toEqual(['ram-ask-start-2027-02-06', 'ram-ask-end-2027-02-06', 'ram-ask-end-again-2027-02-06']);
});

test('the questions alone never read the encrypted fast record', async () => {
  const { durableEncryptedGet } = require('../src/storage/durableWrite') as { durableEncryptedGet: jest.Mock };
  durableEncryptedGet.mockClear();
  const onlyAsk = { ...SETTINGS, ramadanFastLogAlert: false, ramadanSuhoorAlert: false, ramadanOddNightAlert: false };
  const p = await rescheduleRamadanAlerts({ settings: onlyAsk, week: week(), baseDate: at('2027-02-06', 0), now: at('2027-02-06', 9) });
  expect(p.map(a => a.kind)).toEqual(['ask-start']);
  expect(durableEncryptedGet).not.toHaveBeenCalled();
});

test('the first end question goes when the second comes', async () => {
  await rescheduleRamadanAlerts({ settings: SETTINGS, week: week(), baseDate: at('2027-03-07', 0), now: at('2027-03-07', 9), fasts: [] });
  const calls = (notifee.createTriggerNotification as jest.Mock).mock.calls;
  const first = calls.find(c => c[0].id === 'ram-ask-end-2027-03-07');
  const again = calls.find(c => c[0].id === 'ram-ask-end-again-2027-03-07');
  expect(first[0].android.timeoutAfter).toBe(120 * 60_000);
  expect(again[0].android.timeoutAfter).toBeUndefined();
});

describe('a notice that is due is left to arrive', () => {
  const { clearablePending, DUE_GRACE_MS } = require('../src/notifications/ramadanAlerts');
  const now = at('2027-02-26', 18).getTime();
  const min = 60_000;

  test('still to come: cleared, to be planned again', () => {
    expect(clearablePending([{ id: 'ram-odd-night-2027-02-28', at: now + 60 * min }], now)).toEqual(['ram-odd-night-2027-02-28']);
  });

  test('due a minute ago and not shown yet: kept — the rebuild would not plan it again', () => {
    expect(clearablePending([{ id: 'ram-odd-night-2027-02-26', at: now - min }], now)).toEqual([]);
    expect(clearablePending([{ id: 'ram-suhoor-2027-02-26', at: now - 50 * min }], now)).toEqual([]);
  });

  test('long overdue, or with no time on it: cleared', () => {
    expect(clearablePending([{ id: 'ram-odd-night-2027-02-24', at: now - DUE_GRACE_MS - min }], now)).toHaveLength(1);
    expect(clearablePending([{ id: 'ram-suhoor-2027-02-26', at: null }], now)).toHaveLength(1);
  });

  test('the fast’s question is always cleared: it depends on the record', () => {
    expect(clearablePending([{ id: 'ram-fast-log-2027-02-26', at: now - min }], now)).toEqual(['ram-fast-log-2027-02-26']);
  });

  test('never anyone else’s', () => {
    expect(clearablePending([{ id: 'pt-1-Fajr', at: now + min }, { id: 'eod-log-2027-02-26', at: now - min }], now)).toEqual([]);
  });

  test('a rebuild a minute after Maghrib leaves the odd night’s notice pending', async () => {
    (notifee.cancelTriggerNotifications as jest.Mock).mockClear();
    (notifee.getTriggerNotifications as jest.Mock).mockResolvedValueOnce([
      { notification: { id: 'ram-odd-night-2027-02-26' }, trigger: { timestamp: now - min } },
      { notification: { id: 'ram-odd-night-2027-02-28' }, trigger: { timestamp: now + 2 * 24 * 60 * min } },
    ]);
    await rescheduleRamadanAlerts({ settings: { ...SETTINGS, ramadanOddNightAlert: true }, week: week(), baseDate: at('2027-02-26', 0), now: new Date(now), fasts: [] });
    expect(notifee.cancelTriggerNotifications).toHaveBeenCalledWith(['ram-odd-night-2027-02-28']);
  });
});

describe('the notices do not run out', () => {
  // Found auditing the code (2026-12-02): written three days ahead and
  // topped up only by a PRAYER alert, so with prayer alerts off they stopped
  // after three days without the app opened.
  const { coverageRunsLow, COVERED_UNTIL_KEY } = require('../src/notifications/alertCoverage');
  const DAY_MS = 86_400_000;

  beforeEach(() => {
    (notifee.createTriggerNotification as jest.Mock).mockClear();
  });

  it('each carries where its three days end, and asks for more in the last two', async () => {
    const base = at('2027-02-10', 0);
    await rescheduleRamadanAlerts({ settings: SETTINGS, week: week(), baseDate: base, now: at('2027-02-10', 9), fasts: [] });
    const calls = (notifee.createTriggerNotification as jest.Mock).mock.calls.filter(c => !c[0].id.startsWith('ram-ask-'));
    expect(calls.length).toBeGreaterThan(0);
    for (const [n] of calls) {
      expect(Number(n.data[COVERED_UNTIL_KEY])).toBe(base.getTime() + 3 * DAY_MS);
    }
    const data = calls[0][0].data;
    // Shown on the first day: nothing to do. Shown on the second: write on.
    expect(coverageRunsLow(data, base.getTime() + 12 * 3_600_000)).toBe(false);
    expect(coverageRunsLow(data, base.getTime() + DAY_MS + 3_600_000)).toBe(true);
  });

  it('a question starts JavaScript whenever it is shown', async () => {
    await rescheduleRamadanAlerts({ settings: SETTINGS, week: week(), baseDate: at('2027-02-06', 0), now: at('2027-02-06', 9), fasts: [] });
    const ask = (notifee.createTriggerNotification as jest.Mock).mock.calls.find(c => c[0].id === 'ram-ask-start-2027-02-06');
    expect(ask).toBeTruthy();
    const until = Number(ask![0].data[COVERED_UNTIL_KEY]);
    expect(until).toBe(ask![1].timestamp);
    expect(coverageRunsLow(ask![0].data, until)).toBe(true);
  });

  it('the notice that states an announcement is not answered by itself again', async () => {
    const { handleRamadanAskDelivered, ANNOUNCED_MARK } = require('../src/notifications/ramadanAlerts');
    const { EventType } = require('../src/native/Alerts');
    (notifee.displayNotification as jest.Mock | undefined)?.mockClear?.();
    const handled = await handleRamadanAskDelivered({
      type: EventType.DELIVERED,
      detail: { notification: { id: 'ram-ask-end-2027-03-07', data: { [ANNOUNCED_MARK]: '1' } } },
    });
    expect(handled).toBe(true);
    if (notifee.displayNotification) expect(notifee.displayNotification).not.toHaveBeenCalled();
  });
});
