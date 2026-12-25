/**
 * The Today page waits for ʿIshāʾ before it turns to tomorrow (the default
 * of Settings › Prayer times › Move to tomorrow's times).
 *
 * Turning the moment the last time came took ʿIshāʾ's row and its check off
 * the screen just as it became the prayer to pray. Now, by default, the page
 * turns once ʿIshāʾ is logged or its chosen time is over — Islamic midnight,
 * or the end of its first time where the Mālikī second times are on — and
 * until then the hero counts to that end. 'midnight' keeps today until the
 * date changes. (The page as it was, turning when ʿIshāʾ begins, is pinned
 * in `dayRollsOverAfterLastTime.test.tsx`.)
 *
 * The test card's first lines are that file's mocks.
 *
 * The hero always did: `getNextPrayerDisplay` reads tomorrow as well, so the
 * moment Ishāʾ passes the countdown is pointed at tomorrow's Fajr. The table
 * underneath stayed on the calendar day until midnight, which left the top
 * of the screen counting to a time the rows below it did not contain — for
 * the whole evening, which is exactly when someone is looking ahead.
 *
 * Two things are pinned here: WHEN the day is spent, which is the last row
 * on the card and not Ishāʾ, and what happens then — the table turns, the
 * bar says "Tomorrow" in so many words, and a reader who has chosen a day
 * for themselves is left alone.
 *
 * The turn AT that moment is now the 'isha-begins' choice of Settings ›
 * Prayer times › Move to tomorrow's times; those cards are rendered with it
 * here. The default waits for ʿIshāʾ — `todayTurnWaitsForIsha.test.tsx`.
 */
import * as React from 'react';
import { act } from 'react';
import { create, type ReactTestRenderer } from 'react-test-renderer';

const mockFocused = { value: true };

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused.value,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    isDark: false,
    palette: {
      isDark: false,
      bg: '#FFFFFF',
      card: '#F5F5F5',
      text: '#111111',
      muted: '#666666',
      border: '#DDDDDD',
      accent: '#0F5132',
      accentBg: '#E7F0EB',
      accentSolid: '#0F5132',
      controlBg: '#EEEEEE',
    },
  }),
}));

const mockSettings: { todayTurn?: string } = {};
jest.mock('../src/context/PrayerSettingsContext', () => ({
  ...require('../jest/settingsStandIn').settingsHooks(() => ({
    settings: { prayerAlertModes: {}, notificationSound: 'default', ...mockSettings },
    updateSettings: jest.fn(),
  })),
}));

/** Whether ʿIshāʾ is in the log — the rest of the quick log is the real one. */
const mockIsha = { logged: false };
jest.mock('../src/journal/quickLog', () => {
  const actual = jest.requireActual('../src/journal/quickLog');
  return {
    ...actual,
    useQuickLog: () => ({
      hydrated: true,
      statusOf: (prayer: string) => (prayer === 'Isha' && mockIsha.logged ? 'on-time' : null),
      excusedOn: () => false,
      toggle: async () => 'nothing',
      askedAt: () => ({ phase: 'in-window', answers: [] }),
      record: async () => {},
    }),
  };
});

jest.mock('../src/hooks/useClockFormatter', () => {
  const { makeClockFormatter } = require('../src/utils/clockFormat');
  const formatter = makeClockFormatter(false, 'en');
  return {
    useClockFormatter: () => formatter,
    useSystemIs24Hour: () => true,
  };
});

jest.mock('../src/components/GlassSurface', () => {
  const { View } = require('react-native');
  return { GlassSurface: View };
});

jest.mock('react-i18next', () => ({
  ...jest.requireActual('react-i18next'),
  useTranslation: () => ({
    t: (key: string, second?: unknown) =>
      typeof second === 'string' ? second : key,
    i18n: { language: 'en' },
  }),
}));

import { Text } from 'react-native';
import { TodayCard } from '../src/screens/home/TodayCard';
import { dayTurnsAt, ishaChosenTimeEnd } from '../src/prayer/dayRollover';
import { coerceTodayTurn } from '../src/prayer/todayTurn';

const DAY = new Date(2026, 7, 23);
const at = (h: number, m = 0, d = 23) => new Date(2026, 7, d, h, m);

const TODAY = { Fajr: '05:00', Sunrise: '06:10', Dhuhr: '12:00', Asr: '15:00', Maghrib: '18:00', Isha: '20:00' };
const TOMORROW = { ...TODAY, Fajr: '05:02', Isha: '19:58' };

describe("the end of ʿIshāʾ's chosen time", () => {
  it('is Islamic midnight: halfway from Maghrib to tomorrow\'s Fajr', () => {
    // 18:00 → 05:02 is 11 h 02 min; half of it is 5 h 31 min.
    expect(ishaChosenTimeEnd(TODAY, TOMORROW, DAY)).toEqual(at(23, 31));
  });

  it("is the end of ʿIshāʾ's first time where the card carries it (Mālikī)", () => {
    expect(ishaChosenTimeEnd({ ...TODAY, IshaDaruri: '21:40' }, TOMORROW, DAY)).toEqual(at(21, 40));
  });

  it('goes past midnight with a summer night', () => {
    // Stockholm in June: Maghrib 22:10, ʿIshāʾ 00:15, Fajr 01:55.
    const june = { ...TODAY, Maghrib: '22:10', Isha: '00:15' };
    expect(ishaChosenTimeEnd(june, { ...TOMORROW, Fajr: '02:30' }, DAY)).toEqual(at(0, 20, 24));
  });

  it('says nothing without a tomorrow, or with a night that has no middle after ʿIshāʾ', () => {
    expect(ishaChosenTimeEnd(TODAY, undefined, DAY)).toBeNull();
    expect(ishaChosenTimeEnd({ ...TODAY, Maghrib: '22:10', Isha: '00:15' }, { ...TOMORROW, Fajr: '01:00' }, DAY)).toBeNull();
  });
});

describe('when the page turns', () => {
  it("'isha-begins': at the last time, as before", () => {
    expect(dayTurnsAt('isha-begins', TODAY, TOMORROW, DAY, false)).toEqual(at(20, 0));
  });

  it("'midnight': not at all — the date turns the page", () => {
    expect(dayTurnsAt('midnight', TODAY, TOMORROW, DAY, false)).toBeNull();
  });

  it("'isha-done': at Islamic midnight while ʿIshāʾ is not logged", () => {
    expect(dayTurnsAt('isha-done', TODAY, TOMORROW, DAY, false)).toEqual(at(23, 31));
  });

  it("'isha-done': at the last time once ʿIshāʾ is logged", () => {
    expect(dayTurnsAt('isha-done', TODAY, TOMORROW, DAY, true)).toEqual(at(20, 0));
  });

  it('never before the last row, the First Third included', () => {
    const third = { ...TODAY, Firstthird: '21:40' };
    expect(dayTurnsAt('isha-done', third, TOMORROW, DAY, true)).toEqual(at(21, 40));
    // The Mālikī end of ʿIshāʾ's first time IS the first third; an earlier
    // one still waits for the row.
    expect(dayTurnsAt('isha-done', { ...third, IshaDaruri: '21:00' }, TOMORROW, DAY, false)).toEqual(at(21, 40));
  });

  it('waits for the date when it cannot say when ʿIshāʾ ends', () => {
    expect(dayTurnsAt('isha-done', TODAY, undefined, DAY, false)).toBeNull();
    expect(dayTurnsAt('isha-done', TODAY, undefined, DAY, true)).toEqual(at(20, 0));
  });

  it('is the default, and a stored value it does not know falls back to it', () => {
    expect(coerceTodayTurn(undefined)).toBe('isha-done');
    expect(coerceTodayTurn('sometime')).toBe('isha-done');
    expect(coerceTodayTurn('midnight')).toBe('midnight');
  });
});

/** The card as HomeScreen draws it; a new element each call, so the memo re-renders. */
const cardElement = () => (
  <TodayCard
    week={[TODAY, TOMORROW]}
    // After ʿIshāʾ the next prayer is tomorrow's Fajr (getNextPrayerDisplay).
    nextInfo={{ name: 'Fajr', at: at(5, 2, 24) }}
    resetKey="test"
    getDayLabel={(offset: number) => (offset === 1 ? 'Tomorrow' : offset === 0 ? 'Today' : 'Some day')}
    getDayDate={(offset: number) => `${23 + offset} August`}
    getWeekday={(offset: number) => ['Sunday', 'Monday', 'Tuesday'][offset] ?? '?'}
  />
);

function renderCard() {
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(cardElement());
  });
  return tree;
}

const shownFajr = (tree: ReactTestRenderer): string | undefined =>
  tree.root.findAllByProps({ prayerKey: 'Fajr' })[0]?.props?.rawTime;

/** Every string the tree draws, flattened. */
function texts(tree: ReactTestRenderer): string[] {
  const out: string[] = [];
  for (const node of tree.root.findAllByType(Text)) {
    const kids = ([] as unknown[]).concat(node.props.children);
    for (const k of kids) if (typeof k === 'string') out.push(k);
  }
  return out;
}

describe('the page, by default', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockIsha.logged = false;
    mockFocused.value = true;
  });
  afterEach(() => {
    jest.useRealTimers();
    delete mockSettings.todayTurn;
  });

  it("stays on today after ʿIshāʾ begins, and the hero counts to its end", () => {
    jest.setSystemTime(at(21, 0));
    const tree = renderCard();
    expect(shownFajr(tree)).toBe('05:00');
    expect(texts(tree)).toContain('Isha ends in');
  });

  it('turns at Islamic midnight, and the hero goes back to Fajr', () => {
    jest.setSystemTime(at(23, 30));
    const tree = renderCard();
    expect(shownFajr(tree)).toBe('05:00');
    act(() => {
      jest.setSystemTime(at(23, 32));
      jest.advanceTimersByTime(2 * 60_000);
    });
    expect(shownFajr(tree)).toBe('05:02');
    expect(texts(tree)).not.toContain('Isha ends in');
  });

  it('opens on tomorrow once ʿIshāʾ is logged', () => {
    mockIsha.logged = true;
    jest.setSystemTime(at(21, 0));
    const tree = renderCard();
    expect(shownFajr(tree)).toBe('05:02');
    expect(texts(tree)).not.toContain('Isha ends in');
  });

  it('does not slide away under the tap that logs ʿIshāʾ — it turns the next time the page is opened', () => {
    jest.setSystemTime(at(21, 0));
    const tree = renderCard();
    mockIsha.logged = true;
    act(() => {
      tree.update(cardElement());
    });
    // The hero answers at once; the table stays where the tick is.
    expect(texts(tree)).not.toContain('Isha ends in');
    expect(shownFajr(tree)).toBe('05:00');
    // Away and back.
    mockFocused.value = false;
    act(() => {
      tree.update(cardElement());
    });
    mockFocused.value = true;
    act(() => {
      tree.update(cardElement());
    });
    expect(shownFajr(tree)).toBe('05:02');
  });

  it("'midnight' keeps today all evening, logged or not", () => {
    mockSettings.todayTurn = 'midnight';
    mockIsha.logged = true;
    jest.setSystemTime(at(23, 50));
    expect(shownFajr(renderCard())).toBe('05:00');
  });
});
