/**
 * The Log widget and the alert's "Log prayer" for an excused prayer
 * (docs/ramadan-excused-plan.md, T16).
 *
 * The widget is told WHEN logging is paused, never why, and decides at draw
 * time (`logPaused`, held to the same answers in Swift and Kotlin by the
 * `pause` contract fixtures). So what is checked here is the writer's side:
 * which pauses it sends, clamped to today; the count; nothing at all while
 * the feature is off. Then the alert: no Log button, Snooze kept.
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
const mockRepublish = jest.fn(async () => true);
jest.mock('../src/widget/republishWidgetPayload', () => ({
  republishWidgetPayload: (...a: unknown[]) => mockRepublish(...(a as [])),
}));
const mockResync = jest.fn(async () => true);
jest.mock('../src/notifications/afterUpdate', () => ({
  resyncPrayerAlertsFromStorage: (...a: unknown[]) => mockResync(...(a as [])),
}));

import {
  EMPTY_EXCUSED,
  logPauses,
  type ExcusedPeriod,
  type ExcusedStore,
  type Slot,
} from '../src/excused/excused';
import { buildTodayBlock } from '../src/widget/widgetBlocks';
import { logPaused } from '../src/widget/logPause';
import { prayerAlertActions } from '../src/notifications/prayerAlertActions';
import { fullScreenAlarmData } from '../src/notifications/fullScreenAlarm';
import { JOURNAL_LOG_ACTION_ID } from '../src/notifications/prayerLogAction';
import {
  _resetExcusedWrites,
  logOfferedFor,
  switchExcusedOn,
} from '../src/excused/excusedStore';
import { _resetPracticeStore } from '../src/practice/practiceStore';
import { EXCUSED_KEY } from '../src/practice/practiceStore';
import type { JournalEntry } from '../src/journal/journal';
import type { TimingsMap } from '../src/types/prayer';

const s = (date: string, prayer: Slot['prayer']): Slot => ({ date, prayer });
const period = (from: Slot, to: Slot | null, extra: Partial<ExcusedPeriod> = {}): ExcusedPeriod => ({
  id: `${from.date}-${from.prayer}`,
  from,
  to,
  updatedAt: '2027-02-01T00:00:00.000Z',
  ...extra,
});
const on = (...periods: ExcusedPeriod[]): ExcusedStore => ({ ...EMPTY_EXCUSED, enabled: true, periods });

const TODAY = '2027-02-15';
const TIMINGS = {
  Fajr: '05:30',
  Sunrise: '07:00',
  Dhuhr: '12:10',
  Asr: '14:30',
  Maghrib: '17:05',
  Isha: '18:40',
} as unknown as TimingsMap;
const NOW = new Date(2027, 1, 15, 20, 0);
const entry = (prayer: JournalEntry['prayer']): JournalEntry =>
  ({ date: TODAY, prayer, status: 'on-time', loggedAt: '2027-02-15T15:00:00.000Z' }) as JournalEntry;

describe('the pauses a widget is told (logPauses)', () => {
  it('nothing while the feature is off, however many periods there are', () => {
    expect(logPauses({ ...on(period(s('2027-02-10', 'Asr'), null)), enabled: false }, TODAY)).toEqual([]);
  });

  it('never before today: an open period begun days ago starts at today’s Fajr', () => {
    expect(logPauses(on(period(s('2027-02-10', 'Asr'), null)), TODAY)).toEqual([
      { from: s(TODAY, 'Fajr'), to: null },
    ]);
  });

  it('a period that ended before today is not sent; one that ends today is, up to its end', () => {
    expect(logPauses(on(period(s('2027-02-10', 'Asr'), s(TODAY, 'Fajr'))), TODAY)).toEqual([]);
    expect(logPauses(on(period(s('2027-02-10', 'Asr'), s(TODAY, 'Dhuhr'))), TODAY)).toEqual([
      { from: s(TODAY, 'Fajr'), to: s(TODAY, 'Dhuhr') },
    ]);
  });

  it('a period begun today keeps its own start; removed ones are not sent; oldest first', () => {
    const store = on(
      period(s(TODAY, 'Maghrib'), null),
      period(s('2027-02-12', 'Fajr'), s(TODAY, 'Dhuhr')),
      period(s('2027-02-14', 'Fajr'), null, { deleted: true }),
    );
    expect(logPauses(store, TODAY)).toEqual([
      { from: s(TODAY, 'Fajr'), to: s(TODAY, 'Dhuhr') },
      { from: s(TODAY, 'Maghrib'), to: null },
    ]);
  });
});

describe('the Today block (buildTodayBlock)', () => {
  const base = { journal: [] as JournalEntry[], timings: TIMINGS, now: NOW };

  it('with the feature off, the block is the one it always was, byte for byte', () => {
    const without = JSON.stringify(buildTodayBlock(base));
    const off = { ...on(period(s('2027-02-10', 'Asr'), null)), enabled: false };
    expect(JSON.stringify(buildTodayBlock({ ...base, excused: off }))).toBe(without);
    expect(JSON.stringify(buildTodayBlock({ ...base, excused: EMPTY_EXCUSED }))).toBe(without);
    expect(buildTodayBlock(base).pauses).toBeUndefined();
  });

  it('a pause from Asr: three not the day’s to log, the pauses sent, no prayer carries a word of it', () => {
    const block = buildTodayBlock({ ...base, excused: on(period(s(TODAY, 'Asr'), null)) });
    expect(block.loggable).toBe(2);
    expect(block.pauses).toEqual([{ from: s(TODAY, 'Asr'), to: null }]);
    for (const p of block.prayers) expect(Object.keys(p)).not.toContain('excused');
  });

  it('a prayer logged inside a pause is the day’s: the journal wins', () => {
    const block = buildTodayBlock({
      ...base,
      journal: [entry('Asr')],
      excused: on(period(s(TODAY, 'Asr'), null)),
    });
    expect(block.loggable).toBe(3);
    expect(block.prayers.find(p => p.key === 'Asr')?.status).toBe('on-time');
  });

  it('the widget’s own rule agrees with the block on every prayer', () => {
    const block = buildTodayBlock({ ...base, excused: on(period(s('2027-02-12', 'Fajr'), s(TODAY, 'Maghrib'))) });
    const paused = block.prayers.filter(p => logPaused(block.dateKey, p.key, block.pauses)).map(p => p.key);
    expect(paused).toEqual(['Fajr', 'Dhuhr', 'Asr']);
    expect(block.loggable).toBe(2);
  });
});

describe('the alert’s buttons', () => {
  const ids = (a: ReturnType<typeof prayerAlertActions>) => a.map(x => x.pressAction.id);

  it('an excused prayer’s alert offers no Log button; Snooze stays', () => {
    const offered = ids(prayerAlertActions('Dhuhr'));
    const excused = ids(prayerAlertActions('Dhuhr', undefined, undefined, false));
    expect(offered.some(id => id.startsWith(JOURNAL_LOG_ACTION_ID))).toBe(true);
    expect(excused.some(id => id.includes('log'))).toBe(false);
    expect(excused).toEqual(offered.filter(id => !id.includes('log')));
    expect(excused.length).toBeGreaterThan(0);
  });

  it('the alarm screen draws no Log button for one', () => {
    expect(fullScreenAlarmData('Dhuhr').fsLog).toBeTruthy();
    expect(fullScreenAlarmData('Dhuhr', '', undefined, undefined, undefined, false).fsLog).toBeUndefined();
  });
});

describe('logOfferedFor, and the resync after a change', () => {
  beforeEach(() => {
    mockDisk.clear();
    _resetExcusedWrites();
    _resetPracticeStore();
    mockRepublish.mockClear();
    mockResync.mockClear();
  });

  it('asks the stored periods; only ever takes the button away', async () => {
    mockDisk.set(EXCUSED_KEY, JSON.stringify(on(period(s(TODAY, 'Asr'), null))));
    expect(await logOfferedFor('Asr', TODAY)).toBe(false);
    expect(await logOfferedFor('Dhuhr', TODAY)).toBe(true);
    expect(await logOfferedFor('Sunrise', TODAY)).toBe(true);
    expect(await logOfferedFor('Asr', undefined)).toBe(true);
    mockDisk.set(EXCUSED_KEY, JSON.stringify({ ...on(period(s(TODAY, 'Asr'), null)), enabled: false }));
    expect(await logOfferedFor('Asr', TODAY)).toBe(true);
  });

  it('a switch made on the Log rewrites the widget and the alerts, without a visit to Today', async () => {
    mockDisk.set(EXCUSED_KEY, JSON.stringify({ ...EMPTY_EXCUSED, enabled: true }));
    await switchExcusedOn(s(TODAY, 'Asr'));
    await new Promise(r => setImmediate(r));
    await new Promise(r => setImmediate(r));
    expect(mockRepublish).toHaveBeenCalledWith('practice');
    expect(mockResync).toHaveBeenCalled();
  });
});
