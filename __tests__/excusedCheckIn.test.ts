/**
 * Excused days on the Log (docs/ramadan-excused-plan.md §4.6, T13): the
 * current prayer, the picker's limits, and the check-in — scheduled at
 * midday `checkInDays` after the start, moved with the start, cancelled
 * when the period ends, never sent while the feature is off.
 */
const mockDisk = new Map<string, string>();
jest.mock('../src/storage/durableWrite', () => ({
  durableEncryptedGet: jest.fn(async (key: string) => mockDisk.get(key) ?? null),
  durableEncryptedSet: jest.fn(async (key: string, value: string) => {
    mockDisk.set(key, value);
  }),
  onDurableWrite: jest.fn(() => () => {}),
}));
jest.mock('../src/i18n', () => ({
  __esModule: true,
  default: {
    language: 'en',
    t: (key: string, opt?: unknown) =>
      typeof opt === 'string' ? opt : (opt as { defaultValue?: string } | undefined)?.defaultValue ?? key,
  },
}));

import notifee from '../src/native/Alerts';
import { EMPTY_EXCUSED, type ExcusedStore } from '../src/excused/excused';
import { addSlotDays, checkInAt, currentSlot, slotRefusal } from '../src/excused/excusedSlots';
import {
  EXCUSED_CHECK_IN_ID,
  ROUTE_LOG,
  rescheduleExcusedCheckIn,
} from '../src/notifications/excusedCheckIn';
import {
  _resetExcusedWrites,
  editExcusedPeriod,
  setExcusedPreferences,
  switchExcusedOff,
  switchExcusedOn,
} from '../src/excused/excusedStore';
import { _resetPracticeStore } from '../src/practice/practiceStore';
import { notificationRoute } from '../src/notifications/notificationRoute';
import type { TimingsMap } from '../src/types/prayer';

const times = { Fajr: '05:30', Sunrise: '07:00', Dhuhr: '12:00', Asr: '14:30', Maghrib: '16:50', Isha: '18:30' } as unknown as TimingsMap;
const create = notifee.createTriggerNotification as jest.Mock;
const cancel = notifee.cancelTriggerNotification as jest.Mock;

function store(from: string, prayer: 'Fajr' | 'Asr', patch: Partial<ExcusedStore> = {}): ExcusedStore {
  return {
    ...EMPTY_EXCUSED,
    enabled: true,
    periods: [{ id: 'a', from: { date: from, prayer }, to: null, updatedAt: 'x' }],
    ...patch,
  };
}

beforeEach(() => {
  create.mockClear();
  cancel.mockClear();
  mockDisk.clear();
  _resetExcusedWrites();
  _resetPracticeStore();
});

describe('the current prayer', () => {
  it('is the latest whose time has come', () => {
    expect(currentSlot(new Date(2026, 11, 1, 15, 0), times)).toEqual({ date: '2026-12-01', prayer: 'Asr' });
    expect(currentSlot(new Date(2026, 11, 1, 12, 0), times)).toEqual({ date: '2026-12-01', prayer: 'Dhuhr' });
    expect(currentSlot(new Date(2026, 11, 1, 23, 0), times)).toEqual({ date: '2026-12-01', prayer: 'Isha' });
  });

  it("before today's Fajr it is yesterday's Isha, across a month end", () => {
    expect(currentSlot(new Date(2026, 11, 1, 4, 0), times)).toEqual({ date: '2026-11-30', prayer: 'Isha' });
  });

  it('is null without the times: the picker opens instead of a guess', () => {
    expect(currentSlot(new Date(2026, 11, 1, 15, 0), undefined)).toBeNull();
  });
});

describe("the picker's limits", () => {
  const now = { date: '2026-12-01', prayer: 'Asr' as const };

  it('a start or an end in the future is refused', () => {
    expect(slotRefusal('start', { date: '2026-12-01', prayer: 'Maghrib' }, now, null)).toBe('future');
    expect(slotRefusal('end', { date: '2026-12-02', prayer: 'Fajr' }, now, null)).toBe('future');
    expect(slotRefusal('start', now, now, null)).toBeNull();
  });

  it('an end before (or at) the start is refused, and a start after the end', () => {
    const start = { date: '2026-11-28', prayer: 'Dhuhr' as const };
    expect(slotRefusal('end', { date: '2026-11-28', prayer: 'Fajr' }, now, start)).toBe('before-start');
    expect(slotRefusal('end', start, now, start)).toBe('before-start');
    expect(slotRefusal('end', { date: '2026-11-28', prayer: 'Asr' }, now, start)).toBeNull();
    expect(slotRefusal('start', { date: '2026-11-29', prayer: 'Fajr' }, now, { date: '2026-11-28', prayer: 'Isha' })).toBe('after-end');
  });

  it('steps days across a month end', () => {
    expect(addSlotDays('2026-12-01', -1)).toBe('2026-11-30');
    expect(addSlotDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('when the check-in is due', () => {
  it('checkInDays after the start, at midday', () => {
    expect(checkInAt(store('2026-12-01', 'Asr'))).toEqual(new Date(2026, 11, 8, 12, 0, 0, 0));
    expect(checkInAt(store('2026-12-01', 'Asr', { checkInDays: 3 }))).toEqual(new Date(2026, 11, 4, 12));
  });

  it('never: off, set to never, or nothing on', () => {
    expect(checkInAt(store('2026-12-01', 'Asr', { enabled: false }))).toBeNull();
    expect(checkInAt(store('2026-12-01', 'Asr', { checkInDays: 0 }))).toBeNull();
    expect(checkInAt({ ...EMPTY_EXCUSED, enabled: true })).toBeNull();
  });
});

describe('the check-in notification', () => {
  const now = new Date(2026, 11, 1, 15);

  it('is scheduled once, neutral, opening the Log', async () => {
    const at = await rescheduleExcusedCheckIn(store('2026-12-01', 'Asr'), now);
    expect(at).toEqual(new Date(2026, 11, 8, 12));
    expect(create).toHaveBeenCalledTimes(1);
    const [n, trigger] = create.mock.calls[0];
    expect(n.id).toBe(EXCUSED_CHECK_IN_ID);
    expect(n.body).toBe('A setting on your Log is still on. Tap to review.');
    expect(n.data).toEqual({ route: ROUTE_LOG });
    expect(trigger.timestamp).toBe(at!.getTime());
    // Nothing in it names what the setting is.
    expect(JSON.stringify(n)).not.toMatch(/excus/i);
  });

  it('opens the Log when tapped', async () => {
    expect(await notificationRoute({ data: { route: ROUTE_LOG } } as never)).toMatch(/log$/);
  });

  it('is cancelled first every time, and not scheduled when nothing is on or the time has passed', async () => {
    await rescheduleExcusedCheckIn({ ...EMPTY_EXCUSED, enabled: true }, now);
    expect(cancel).toHaveBeenCalledWith(EXCUSED_CHECK_IN_ID);
    expect(create).not.toHaveBeenCalled();
    await rescheduleExcusedCheckIn(store('2026-11-01', 'Asr'), now);
    expect(create).not.toHaveBeenCalled();
  });

  it('follows the store: scheduled on, moved with the start, cancelled on end', async () => {
    jest.useFakeTimers({ now: new Date(2026, 11, 1, 15), doNotFake: ['nextTick', 'setImmediate'] });
    try {
      const flush = () => new Promise(r => setImmediate(r));
      await setExcusedPreferences({ enabled: true });
      await switchExcusedOn({ date: '2026-12-01', prayer: 'Asr' });
      await flush();
      const firstAt = create.mock.calls.at(-1)?.[1].timestamp;
      expect(firstAt).toBe(new Date(2026, 11, 8, 12).getTime());

      const id = JSON.parse(mockDisk.get('prayerapp.excused.v1')!).periods[0].id;
      await editExcusedPeriod(id, { from: { date: '2026-11-30', prayer: 'Fajr' }, to: null });
      await flush();
      expect(create.mock.calls.at(-1)?.[1].timestamp).toBe(new Date(2026, 11, 7, 12).getTime());

      create.mockClear();
      cancel.mockClear();
      await switchExcusedOff({ date: '2026-12-02', prayer: 'Dhuhr' });
      await flush();
      expect(cancel).toHaveBeenCalledWith(EXCUSED_CHECK_IN_ID);
      expect(create).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
});
