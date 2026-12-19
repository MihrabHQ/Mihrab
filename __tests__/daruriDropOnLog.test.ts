/**
 * The other half: a journal write takes the pending alerts away.
 *
 * The builders skipping a logged prayer only helps at the next resync,
 * and the next resync may be hours after the alert. So logging a prayer
 * drops what is already scheduled — from a background notification
 * action too, where there is no screen and no prayer times, which is why
 * everything the cancel needs is encoded in the notification ids.
 */
const mockGetIds = jest.fn();
const mockCancel = jest.fn();
const mockCreate = jest.fn();
const mockShown = jest.fn();
const mockCancelShown = jest.fn();

jest.mock('../src/native/Alerts', () => ({
  __esModule: true,
  default: {
    getTriggerNotificationIds: (...a: unknown[]) => mockGetIds(...a),
    cancelTriggerNotification: (...a: unknown[]) => mockCancel(...a),
    createTriggerNotification: (...a: unknown[]) => mockCreate(...a),
    getDisplayedNotifications: (...a: unknown[]) => mockShown(...a),
    cancelDisplayedNotification: (...a: unknown[]) => mockCancelShown(...a),
  },
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  AndroidStyle: { BIGTEXT: 1 },
  TriggerType: { TIMESTAMP: 0 },
  AndroidCategory: {},
  AndroidVisibility: {},
  AuthorizationStatus: {},
  EventType: {},
  RepeatFrequency: {},
  AndroidLaunchActivityFlag: {},
}));

import { daruriAlertDay } from '../src/prayer/daruriTimes';
import {
  daruriEndId,
  parseDaruriEndId,
  parseDaruriStartId,
  dropDaruriAlertsForLogged,
} from '../src/notifications/prayerNotifications';

const AT = new Date(2026, 8, 4, 18, 40).getTime();
const MAGHRIB = new Date(2026, 8, 4, 19, 50).getTime();

beforeEach(() => {
  mockGetIds.mockReset();
  mockCancel.mockReset().mockResolvedValue(undefined);
  mockCreate.mockReset().mockResolvedValue(undefined);
  mockShown.mockReset().mockResolvedValue([]);
  mockCancelShown.mockReset().mockResolvedValue(undefined);
  mockGetIds.mockResolvedValue([]);
});

describe('the ids carry what the canceller needs', () => {
  it('round-trip an end id and its prayers', () => {
    const id = daruriEndId(MAGHRIB, ['DhuhrDaruri', 'AsrDaruri']);
    expect(parseDaruriEndId(id)).toEqual({
      ms: MAGHRIB,
      keys: ['DhuhrDaruri', 'AsrDaruri'],
    });
  });

  it('do not confuse a boundary id with an end id', () => {
    expect(parseDaruriEndId(`pt-daruri-${AT}-AsrDaruri`)).toBeNull();
    expect(parseDaruriStartId(daruriEndId(MAGHRIB, ['AsrDaruri']))).toBeNull();
    expect(parseDaruriStartId(`pt-daruri-${AT}-AsrDaruri`)).toEqual({
      ms: AT,
      key: 'AsrDaruri',
    });
  });

  it('ignore ids belonging to anything else', () => {
    expect(parseDaruriStartId(`pt-${AT}-Asr`)).toBeNull();
    expect(parseDaruriEndId('eod-log-2026-09-04')).toBeNull();
  });
});

describe('logging a prayer', () => {
  it('cancels that prayer’s boundary alert', async () => {
    mockGetIds.mockResolvedValue([`pt-daruri-${AT}-AsrDaruri`]);
    await dropDaruriAlertsForLogged('2026-09-04', ['Asr']);
    expect(mockCancel).toHaveBeenCalledWith(`pt-daruri-${AT}-AsrDaruri`);
  });

  it('leaves another prayer’s alone', async () => {
    mockGetIds.mockResolvedValue([`pt-daruri-${AT}-DhuhrDaruri`]);
    await dropDaruriAlertsForLogged('2026-09-04', ['Asr']);
    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('leaves another DAY’s alone', async () => {
    mockGetIds.mockResolvedValue([`pt-daruri-${AT}-AsrDaruri`]);
    await dropDaruriAlertsForLogged('2026-09-05', ['Asr']);
    expect(mockCancel).not.toHaveBeenCalled();
  });

  it('redraws a shared end alert without the logged prayer', async () => {
    const id = daruriEndId(MAGHRIB, ['DhuhrDaruri', 'AsrDaruri']);
    mockGetIds.mockResolvedValue([id]);
    await dropDaruriAlertsForLogged('2026-09-04', ['Dhuhr']);
    expect(mockCancel).toHaveBeenCalledWith(id);
    // Same instant, one fewer name — not simply dropped, which would
    // take Asr's warning away with Dhuhr's.
    expect(mockCreate).toHaveBeenCalledTimes(1);
    const [notification, trigger] = mockCreate.mock.calls[0];
    expect(notification.id).toBe(daruriEndId(MAGHRIB, ['AsrDaruri']));
    expect(trigger.timestamp).toBe(MAGHRIB);
  });

  it('removes a shared end alert once both are logged', async () => {
    const id = daruriEndId(MAGHRIB, ['DhuhrDaruri', 'AsrDaruri']);
    mockGetIds.mockResolvedValue([id]);
    await dropDaruriAlertsForLogged('2026-09-04', ['Dhuhr', 'Asr']);
    expect(mockCancel).toHaveBeenCalledWith(id);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('takes away the ones ALREADY SHOWN — "First time until…" and "pray it as qada" for a prayer now in the record', async () => {
    const start = `pt-daruri-${AT}-AsrDaruri`;
    const end = daruriEndId(MAGHRIB, ['DhuhrDaruri', 'AsrDaruri']);
    const other = `pt-daruri-${AT}-DhuhrDaruri`;
    mockShown.mockResolvedValue([{ id: start, notification: { id: start } }, { notification: { id: end } }, { notification: { id: other } }, { notification: { id: `pt-${AT}-Asr` } }]);
    await dropDaruriAlertsForLogged('2026-09-04', ['Asr']);
    // Asr's own; the shared end stays while Dhuhr is unanswered; Dhuhr's and the adhan's alert are not this function's
    expect(mockCancelShown.mock.calls.map(c => c[0])).toEqual([start]);
    mockCancelShown.mockClear();
    await dropDaruriAlertsForLogged('2026-09-04', ['Dhuhr', 'Asr']);
    expect(mockCancelShown.mock.calls.map(c => c[0]).sort()).toEqual([start, end, other].sort());
  });

  it('a shown alert of the same prayer on another day stays', async () => {
    const id = `pt-daruri-${AT}-AsrDaruri`;
    mockShown.mockResolvedValue([{ notification: { id } }]);
    await dropDaruriAlertsForLogged('2026-09-05', ['Asr']);
    expect(mockCancelShown).not.toHaveBeenCalled();
  });

  it('a system that will not list what is shown does not stop the pending ones being cancelled', async () => {
    mockShown.mockRejectedValue(new Error('no'));
    mockGetIds.mockResolvedValue([`pt-daruri-${AT}-AsrDaruri`]);
    await dropDaruriAlertsForLogged('2026-09-04', ['Asr']);
    expect(mockCancel).toHaveBeenCalledWith(`pt-daruri-${AT}-AsrDaruri`);
  });
});

describe('whose day an alert is of', () => {
  const at = (d: number, h: number, m = 0) => new Date(2026, 5, d, h, m).getTime();

  it('Ishāʾ’s first time ending past midnight is the evening before’s', async () => {
    // 20 June's Ishāʾ: its first time ends at 00:23 on the 21st
    const id = `pt-daruri-${at(21, 0, 8)}-IshaDaruri`;
    mockGetIds.mockResolvedValue([id]);
    await dropDaruriAlertsForLogged('2026-06-21', ['Isha']);
    expect(mockCancel).not.toHaveBeenCalled();
    await dropDaruriAlertsForLogged('2026-06-20', ['Isha']);
    expect(mockCancel).toHaveBeenCalledWith(id);
  });

  it('the end of Maghrib’s and Ishāʾ’s second time, at the next Fajr, is the evening before’s — and tomorrow’s is left', async () => {
    const tonight = daruriEndId(at(21, 2, 10), ['MaghribDaruri', 'IshaDaruri']);
    const tomorrow = daruriEndId(at(22, 2, 11), ['MaghribDaruri', 'IshaDaruri']);
    mockGetIds.mockResolvedValue([tonight, tomorrow]);
    await dropDaruriAlertsForLogged('2026-06-20', ['Maghrib', 'Isha']);
    expect(mockCancel.mock.calls.map(c => c[0])).toEqual([tonight]);
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('logging today’s Ẓuhr leaves tomorrow’s end alert whole', async () => {
    const today = daruriEndId(at(20, 22, 5), ['DhuhrDaruri', 'AsrDaruri']);
    const tomorrow = daruriEndId(at(21, 22, 6), ['DhuhrDaruri', 'AsrDaruri']);
    mockGetIds.mockResolvedValue([today, tomorrow]);
    await dropDaruriAlertsForLogged('2026-06-20', ['Dhuhr']);
    // today's is redrawn for ʿAṣr alone; tomorrow's is not touched
    expect(mockCancel.mock.calls.map(c => c[0])).toEqual([today]);
    expect(mockCreate.mock.calls.map(c => c[0].id)).toEqual([daruriEndId(at(20, 22, 5), ['AsrDaruri'])]);
  });

  it('by the prayer: Fajr’s from the evening before, Ẓuhr’s and ʿAṣr’s from 03:00, Maghrib’s and Ishāʾ’s from noon', () => {
    expect(daruriAlertDay('FajrDaruri', at(20, 3, 30))).toBe('2026-06-20');
    expect(daruriAlertDay('FajrDaruri', at(19, 23, 50))).toBe('2026-06-20');
    expect(daruriAlertDay('AsrDaruri', at(20, 18, 0))).toBe('2026-06-20');
    expect(daruriAlertDay('AsrDaruri', at(21, 0, 30))).toBe('2026-06-20');
    expect(daruriAlertDay('MaghribDaruri', at(20, 22, 30))).toBe('2026-06-20');
    expect(daruriAlertDay('IshaDaruri', at(21, 2, 10))).toBe('2026-06-20');
    expect(daruriAlertDay('IshaDaruri', at(21, 23, 0))).toBe('2026-06-21');
  });
});

describe('nothing logged', () => {
  it('does nothing at all when nothing was logged', async () => {
    await dropDaruriAlertsForLogged('2026-09-04', []);
    expect(mockGetIds).not.toHaveBeenCalled();
  });
});
