/**
 * Every page of the minimal Today's sheet is laid out as today's.
 *
 * Only today's rows have bells, and the bells take room: Fajr's line of
 * second time, Sunrise and Ishraq wrapped on today's page and fit on one
 * line on the others, so every row under it stood higher the moment the
 * day turned, and the pager (as tall as its tallest built page) grew or
 * shrank with it (Hassan's screenshots, 13 December 2026). Another day
 * keeps the bells' room, empty, where today has them, and no dots there.
 */
import React, { act } from 'react';
import { create, type ReactTestRenderer } from 'react-test-renderer';
import { Animated, Text } from 'react-native';
import { DAYS_AFTER_RISE_MS, TodayTimesSheet, type TimesSheetDay, type TimesSheetRow } from '../src/screens/home/TodayTimesSheet';
import { AlertModeRoom } from '../src/screens/home/AlertModeButton';

jest.mock('../src/screens/home/MinimalSheet', () => ({
  MinimalSheet: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('../src/hooks/useAppPalette', () => ({
  useAppPalette: () => ({
    palette: { text: '#fff', muted: '#aaa', accentSolid: '#0f0', card: '#000', border: '#333', textSolid: '#fff', accent: '#0f0' },
    isDark: true,
  }),
}));

const BELLED = ['Fajr', 'Sunrise', 'Ishraq', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
function rowsFor(offset: number): TimesSheetRow[] {
  const alert = offset === 0 ? { mode: 'notification' as const, onCycle: () => {}, emphasised: false } : undefined;
  return ['Fajr', 'Sunrise', 'Ishraq', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map(name => ({
    key: name,
    name,
    time: `d${offset}-${name}`,
    secondary: name === 'Sunrise' || name === 'Ishraq',
    lit: false,
    alert,
  }));
}
const days: TimesSheetDay[] = [-1, 0, 1, 2].map(offset => ({ offset, rows: rowsFor(offset) }));

it('keeps the bells’ room on every other day, and no dots where today has bells', async () => {
  jest.useFakeTimers();
  let root!: ReactTestRenderer;
  await act(async () => {
    root = create(
      <TodayTimesSheet
        visible
        progress={new Animated.Value(1)}
        onClose={() => {}}
        title="Today"
        rows={days[1].rows}
        days={days}
        offset={0}
        onTurn={() => {}}
        isToday
        onBackToToday={() => {}}
      />,
    );
  });
  const pager = root.root.findAll(n => typeof n.props.onLayout === 'function' && n.props.style && !n.props.data)[0];
  await act(async () => {
    pager.props.onLayout({ nativeEvent: { layout: { width: 360, height: 300, x: 0, y: 0 } } });
  });
  const scroller = root.root.findAll(n => typeof n.props.onContentSizeChange === 'function')[0];
  await act(async () => {
    scroller.props.onLayout({ nativeEvent: { layout: { width: 360, height: 300, x: 0, y: 0 } } });
    scroller.props.onContentSizeChange(360 * days.length, 300);
    scroller.props.onScroll({
      timeStamp: 1,
      nativeEvent: {
        contentOffset: { x: 360, y: 0 },
        contentSize: { width: 360 * days.length, height: 300 },
        layoutMeasurement: { width: 360, height: 300 },
      },
    });
  });
  await act(async () => {
    jest.advanceTimersByTime(DAYS_AFTER_RISE_MS);
  });
  for (let i = 0; i < 20; i += 1) {
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
  }
  const built = new Set(
    root.root
      .findAllByType(Text)
      .map(n => (typeof n.props.children === 'string' ? /^d(-?\d+)-/.exec(n.props.children)?.[1] : undefined))
      .filter(Boolean),
  );
  expect(built.size).toBe(days.length);
  // Today's bells, once each; every other built day, the same rooms.
  // The bells by their props (the button is memo'd: its own type is the wrapper's).
  const bells = root.root.findAll(n => typeof n.props.prayerLabel === 'string' && typeof n.props.mode === 'string' && n.props.compact === true && typeof n.type !== 'string').length;
  const rooms = root.root.findAllByType(AlertModeRoom).length;
  expect(bells).toBeGreaterThanOrEqual(BELLED.length);
  expect(rooms).toBe(bells * (days.length - 1));
  // A prayer's row keeps the bell's height and none of its width: the time ends at the
  // sheet's edge on a day without bells. The quiet lines keep the whole room, so they
  // wrap where today's do.
  const all = root.root.findAllByType(AlertModeRoom);
  const flat = all.filter(n => n.props.heightOnly === true);
  expect(flat.length).toBeGreaterThan(0);
  expect(flat.length).toBeLessThan(all.length);
  const src = require('fs').readFileSync(require('path').join(__dirname, '../src/screens/home/TodayTimesSheet.tsx'), 'utf8') as string;
  expect(src).toMatch(/<View style=\{styles\.bellHeight\}>\s*<AlertModeRoom compact heightOnly \/>/);
  expect(src).toContain('bellHeight: { marginStart: -SPACING.sm },');
  expect(require('fs').readFileSync(require('path').join(__dirname, '../src/screens/home/AlertModeButton.tsx'), 'utf8')).toContain('roomHeightOnly: { width: 0 },');
  // The dots that only a bell-less day used to have between its items.
  const dots = root.root.findAllByType(Text).filter(n => n.props.children === '·');
  expect(dots).toHaveLength(0);
  await act(async () => root.unmount());
  jest.useRealTimers();
});
